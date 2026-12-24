'use strict';

/*
  MaiPri prototype
  - 四角マーカー（4×4）でキャラクターIDとカード位置を読み取る
  - まいまいの見た目は球体＋顔テクスチャ＋羽＋衣装フック
  - アイドル風のステージリング・キラキラ・回避移動・SE・全画面10段階採点・紙吹雪
  - 楽曲データ・タイムライン・サビノーツ・達成率採点は songs.js（window.SongData）で管理
*/
const CONFIG = {
  bpm: 120,
  firstBeatOffset: 0,
  gameSeconds: 90,
  instructionSeconds: 2.2,
  scanStableMs: 500,
  markerLostGraceMs: 650
};

const SONG_DATA = window.SongData;
const SONGS = SONG_DATA.SONGS;

const CARD_DATA = window.CardData;
const CHARACTERS = CARD_DATA.getCharacterCards();

const COMMANDS = [
  { key: 'left',   x: 0.18, y: 0.5,  arrow: '←', test: p => p.x < 0.38 },
  { key: 'right',  x: 0.82, y: 0.5,  arrow: '→', test: p => p.x > 0.62 },
  { key: 'up',     x: 0.5,  y: 0.22, arrow: '↑', test: p => p.y < 0.38 },
  { key: 'down',   x: 0.5,  y: 0.72, arrow: '↓', test: p => p.y > 0.62 },
  { key: 'center', x: 0.5,  y: 0.5,  arrow: '●', test: p => p.x >= 0.4 && p.x <= 0.6 && p.y >= 0.4 && p.y <= 0.6 }
];

// カード位置・指示位置を避けて移動するためのステージ候補（カメラ枠内の正規化座標）
const STAGE_SPOTS = [
  { x: 0.20, y: 0.36 },
  { x: 0.80, y: 0.36 },
  { x: 0.19, y: 0.53 },
  { x: 0.81, y: 0.53 },
  { x: 0.22, y: 0.68 },
  { x: 0.78, y: 0.68 }
];

const $ = id => document.getElementById(id);
const instructionEl = $('instruction');
const targetGuideEl = $('targetGuide');
const targetArrowEl = $('targetArrow');
const timingRingEl = targetGuideEl.querySelector('.timingRing');
const feedbackEl = $('feedback');
const statusEl = $('status');
const scoreEl = $('score');
const comboEl = $('combo');
const comboCardEl = $('comboCard');
const timeEl = $('time');
const timeCardEl = $('timeCard');
const resultPanelEl = $('resultPanel');
const resultTitleEl = $('resultTitle');
const starRatingBoxEl = $('starRatingBox');
const resultStarsEl = $('resultStars');
const resultStarLabelEl = $('resultStarLabel');
const resultRankEl = $('resultRank');
const resultStageGapEl = $('resultStageGap');
const resultTextEl = $('resultText');
const cameraWrapEl = $('cameraWrap');
const cameraMaskLayerEl = $('cameraMaskLayer');
const cameraMaskRingEl = $('cameraMaskRing');
const videoEl = $('cameraVideo');
const overlayEl = $('cameraOverlay');
const overlayCtx = overlayEl.getContext('2d');
const confettiCanvas = $('confettiCanvas');
const confettiCtx = confettiCanvas.getContext('2d');
const quitBtnEl = $('quitBtn');
const bgm = $('bgm');
const sfx = window.Sound;

const songSelectOverlayEl = $('songSelectOverlay');
const songListEl = $('songList');
const songBackToCharBtnEl = $('songBackToCharBtn');
const songConfirmModalEl = $('songConfirmModal');
const songConfirmTitleEl = $('songConfirmTitle');
const songPlayBtnEl = $('songPlayBtn');
const songCancelBtnEl = $('songCancelBtn');

const introWhiteoutEl = $('introWhiteout');
const introSongTitleEl = $('introSongTitle');
const introSongTitleTextEl = $('introSongTitleText');

const devCatalogOverlayEl = $('devCatalogOverlay');
const devCatalogGridEl = $('devCatalogGrid');
const devCatalogCountEl = $('devCatalogCount');
const devCatalogCloseBtnEl = $('devCatalogCloseBtn');

let mode = 'idle'; // idle | scanning | confirm | songSelect | intro | countdown | playing | result | setup | devCatalog
let debugMode = false;
let cameraStream = null;
let selectedCharacterCard = CARD_DATA.getDefaultCharacterCard();
let selectedCostumeCard = null;
let selectedCharacter = CARD_DATA.buildEquipped(selectedCharacterCard, null);
let selectedSong = SONGS[0];
let pendingSong = null;
let focusedSongIndex = 0;
let songSelectEnteredAt = 0;
let songConfirmOpenedAt = 0;
let characterVisible = false;
let appearProgress = 0;
let score = 0;
let baseScore = 0;
let emittedNormalCount = 0;
let traceSectionBaseScore = 0;
let traceSectionCleared = false;
let combo = 0;
let maxCombo = 0;
let successCount = 0;
let missCount = 0;
let currentCommand = null;
let commandStartedAt = 0;
let commandJudged = true;
let lastCommandKey = '';
let feedbackTimer = 0;
let jumpBoost = 0;
let sparkleBurst = 0;
let currentSpotIndex = 3;
let resultStarTimers = [];
let resultRevealed = false;
let resultStarsCount = 1;
let confettiActive = false;
let confettiParticles = [];

const PREVIEW_TARGET_VOLUME = 0.78;
const previewAudio = new Audio();
previewAudio.preload = 'none';
previewAudio.volume = 0;
let previewSongId = null;
let previewTargetVol = 0;
let previewCurrentVol = 0;
let previewPendingStart = 0;
let previewNeedsSeek = false;
let previewPlayToken = 0;

const marker = {
  id: null,
  candidateId: null,
  candidateSince: 0,
  costumeCandidateId: null,
  costumeCandidateSince: 0,
  x: 0.5,
  y: 0.5,
  rawX: 0.5,
  rawY: 0.5,
  corners: null,
  lastSeenAt: 0,
  visible: false
};

const CONFETTI_COLORS = ['#ff5ca8', '#ffd452', '#70e1ff', '#b28cff', '#ff99cc', '#fff7a8', '#7cf5b7', '#ffffff'];

function getCurrentBpm() {
  return (selectedSong && Number.isFinite(selectedSong.bpm) && selectedSong.bpm > 0)
    ? selectedSong.bpm
    : CONFIG.bpm;
}

function addActionScore(basePts, countTowardAchievement = true) {
  const pts = Math.max(0, Math.round(Number(basePts) || 0));
  if (pts <= 0) return;
  score += CARD_DATA.calcScoreWithPower(pts, selectedCharacter.kirakiraPower);
  if (countTowardAchievement) {
    baseScore += pts;
  }
}

function resizeConfettiCanvas() {
  confettiCanvas.width = innerWidth;
  confettiCanvas.height = innerHeight;
}
resizeConfettiCanvas();

function spawnConfettiBurst(amount = 90) {
  const cx = innerWidth * 0.5;
  const cy = innerHeight * 0.42;
  for (let i = 0; i < amount; i++) {
    const isTop = i < amount * 0.45;
    const isStar = Math.random() < 0.24;
    const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.1;
    const speed = isTop ? 60 + Math.random() * 140 : 240 + Math.random() * 440;
    confettiParticles.push({
      x: isTop ? Math.random() * innerWidth : cx + (Math.random() - 0.5) * 140,
      y: isTop ? -20 - Math.random() * 160 : cy + (Math.random() - 0.5) * 60,
      vx: isTop ? (Math.random() - 0.5) * 90 : Math.cos(angle) * speed,
      vy: isTop ? 70 + Math.random() * 110 : Math.sin(angle) * speed - 80,
      size: isStar ? 9 + Math.random() * 8 : 7 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 8,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 2 + Math.random() * 2.5,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      shape: isStar ? 'star' : 'rect'
    });
  }
}

function clearConfetti() {
  confettiActive = false;
  confettiParticles = [];
  confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
}

function drawStarPath(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function updateAndDrawConfetti(dt, t) {
  if (!confettiActive && confettiParticles.length === 0) return;
  const w = confettiCanvas.width;
  const h = confettiCanvas.height;
  confettiCtx.clearRect(0, 0, w, h);

  if (confettiActive && confettiParticles.length < Math.min(180, 60 + resultStarsCount * 12)) {
    confettiParticles.push({
      x: Math.random() * w,
      y: -18,
      vx: (Math.random() - 0.5) * 70,
      vy: 85 + Math.random() * 95,
      size: 7 + Math.random() * 8,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 6,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 1.8 + Math.random() * 2.2,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      shape: Math.random() < 0.25 ? 'star' : 'rect'
    });
  }

  for (let i = confettiParticles.length - 1; i >= 0; i--) {
    const p = confettiParticles[i];
    p.vy += 170 * dt;
    p.vy = Math.min(p.vy, 230);
    p.vx *= Math.pow(0.55, dt);
    p.x += (p.vx + Math.sin(t * p.swaySpeed + p.swayPhase) * 38) * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;

    if (p.y > h + 30) {
      confettiParticles.splice(i, 1);
      continue;
    }

    confettiCtx.save();
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate(p.rot);
    confettiCtx.fillStyle = p.color;
    if (p.shape === 'star') {
      drawStarPath(confettiCtx, p.size * 0.85);
      confettiCtx.fill();
    } else {
      const flip = 0.35 + 0.65 * Math.abs(Math.cos(p.rot * 1.6));
      confettiCtx.fillRect(-p.size * 0.6, -p.size * 0.35 * flip, p.size * 1.2, p.size * 0.7 * flip);
    }
    confettiCtx.restore();
  }
}

function getGuideIconSvg(symbol) {
  const arrowRot = { '↑': 0, '→': 90, '↓': 180, '←': -90 };
  if (symbol in arrowRot) {
    const rot = arrowRot[symbol];
    const d = 'M60 16 L102 58 L77 58 L77 100 L43 100 L43 58 L18 58 Z';
    return (
      '<svg viewBox="0 0 120 120" aria-hidden="true">' +
        '<g transform="rotate(' + rot + ' 60 60)">' +
          '<path d="' + d + '" fill="#ff3b93" stroke="#ff3b93" stroke-width="24" stroke-linejoin="round" stroke-linecap="round"/>' +
          '<path d="' + d + '" fill="#ffffff" stroke="#ffffff" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>' +
        '</g>' +
      '</svg>'
    );
  }
  if (symbol === '●') {
    return (
      '<svg viewBox="0 0 120 120" aria-hidden="true">' +
        '<circle cx="60" cy="60" r="38" fill="#ff3b93"/>' +
        '<circle cx="60" cy="60" r="28" fill="#ffffff"/>' +
        '<circle cx="60" cy="60" r="14" fill="#ff5ca8"/>' +
      '</svg>'
    );
  }
  return (
    '<svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<rect x="31" y="31" width="58" height="58" rx="16" transform="rotate(45 60 60)" fill="#ff3b93" stroke="#ff3b93" stroke-width="12" stroke-linejoin="round"/>' +
      '<rect x="31" y="31" width="58" height="58" rx="16" transform="rotate(45 60 60)" fill="#ffffff" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"/>' +
      '<circle cx="60" cy="60" r="11" fill="#ff66b0"/>' +
    '</svg>'
  );
}

function setStatus(text) {
  statusEl.textContent = text;
  statusEl.style.opacity = '1';
}

function setInstruction(text) {
  instructionEl.textContent = '';
}

function showTargetGuide(x, y, arrow) {
  targetGuideEl.classList.remove('hidden', 'success', 'miss');
  targetGuideEl.style.left = (x * 100) + '%';
  targetGuideEl.style.top = (y * 100) + '%';
  targetArrowEl.innerHTML = getGuideIconSvg(arrow);
  timingRingEl.style.transform = 'scale(1.28)';
}

function hideTargetGuide() {
  targetGuideEl.classList.add('hidden');
}

function showFeedback(text, good = true) {
  feedbackEl.textContent = text;
  feedbackEl.classList.toggle('miss', !good);
  feedbackEl.classList.add('show');
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => feedbackEl.classList.remove('show'), 720);
}

/* ---------------- 3D まいまい & キラキラステージ ---------------- */
const scene = new THREE.Scene();
const camera3d = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
camera3d.position.set(0, 0.25, 5.2);
camera3d.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.setClearColor(0x000000, 0);
$('stage').appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.95));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
dirLight.position.set(2, 4, 5);
scene.add(dirLight);

const groundShadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.92, 40),
  new THREE.MeshBasicMaterial({ color: 0x8d57a8, transparent: true, opacity: 0.22, depthWrite: false })
);
groundShadow.rotation.x = -Math.PI / 2;
groundShadow.position.y = -1.08;
groundShadow.visible = false;
scene.add(groundShadow);

// ステージ風魔法陣リング
const stageRing = new THREE.Group();
const outerRingMat = new THREE.MeshBasicMaterial({
  color: 0xff80c2,
  transparent: true,
  opacity: 0.62,
  side: THREE.DoubleSide,
  depthWrite: false
});
const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.06, 48), outerRingMat);
outerRing.rotation.x = -Math.PI / 2;
stageRing.add(outerRing);

const innerRingMat = new THREE.MeshBasicMaterial({
  color: 0xfff0a6,
  transparent: true,
  opacity: 0.72,
  side: THREE.DoubleSide,
  depthWrite: false
});
const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.81, 6), innerRingMat);
innerRing.rotation.x = -Math.PI / 2;
stageRing.add(innerRing);
stageRing.position.y = -1.07;
stageRing.visible = false;
scene.add(stageRing);

// 4芒星キラキラテクスチャ
function createSparkleTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const cx = 32;
  const cy = 32;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,244,198,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx, 2);
  ctx.quadraticCurveTo(cx + 4, cy - 4, 62, cy);
  ctx.quadraticCurveTo(cx + 4, cy + 4, cx, 62);
  ctx.quadraticCurveTo(cx - 4, cy + 4, 2, cy);
  ctx.quadraticCurveTo(cx - 4, cy - 4, cx, 2);
  ctx.closePath();
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

const SPARKLE_COUNT = 34;
const sparkleMeta = [];
const sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
const sparkleColors = new Float32Array(SPARKLE_COUNT * 3);
const sparklePalette = [
  new THREE.Color('#fff7b8'),
  new THREE.Color('#ff8ad0'),
  new THREE.Color('#8be9ff'),
  new THREE.Color('#ffffff')
];

for (let i = 0; i < SPARKLE_COUNT; i++) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 0.85 + Math.random() * 0.95;
  const height = -0.75 + Math.random() * 1.95;
  const speed = 0.55 + Math.random() * 0.85;
  const phase = Math.random() * Math.PI * 2;
  sparkleMeta.push({ angle, radius, height, speed, phase });
  const col = sparklePalette[i % sparklePalette.length];
  sparkleColors[i * 3] = col.r;
  sparkleColors[i * 3 + 1] = col.g;
  sparkleColors[i * 3 + 2] = col.b;
}

const sparkleGeo = new THREE.BufferGeometry();
sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
sparkleGeo.setAttribute('color', new THREE.BufferAttribute(sparkleColors, 3));
const sparkleMat = new THREE.PointsMaterial({
  size: 0.34,
  map: createSparkleTexture(),
  vertexColors: true,
  transparent: true,
  opacity: 0.92,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});
const sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
const sparkleGroup = new THREE.Group();
sparkleGroup.add(sparklePoints);
sparkleGroup.visible = false;
scene.add(sparkleGroup);

let maimai = null;
let faceCanvas = null;
let faceCtx = null;
let faceTexture = null;
let expression = 'normal';
let isBlinking = false;
let blinkTimer = 2.4;
let leftWingPivot = null;
let rightWingPivot = null;
let updateOutfit = null;

// キャラの現在位置・目標位置（ワールド座標）
let charBaseX = 0;
let charBaseY = -0.18;
let charScale = 1.45;
let charVelX = 0;

const _projVec = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

function viewportToWorld(vx, vy) {
  const ndcX = (vx / Math.max(1, innerWidth)) * 2 - 1;
  const ndcY = -((vy / Math.max(1, innerHeight)) * 2 - 1);
  _projVec.set(ndcX, ndcY, 0.5).unproject(camera3d);
  _rayDir.copy(_projVec).sub(camera3d.position).normalize();
  const t = Math.abs(_rayDir.z) > 1e-4 ? -camera3d.position.z / _rayDir.z : 0;
  return {
    x: camera3d.position.x + _rayDir.x * t,
    y: camera3d.position.y + _rayDir.y * t
  };
}

function normalizedToWorld(nx, ny) {
  const rect = cameraWrapEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: 0, y: -0.18 };
  return viewportToWorld(rect.left + nx * rect.width, rect.top + ny * rect.height);
}

function chooseCharacterSpot(allowHopSe = false) {
  const prevIdx = currentSpotIndex;
  const cmd = currentCommand;
  const hasMarker = marker.visible;
  let bestIdx = currentSpotIndex;
  let bestScore = -Infinity;

  for (let i = 0; i < STAGE_SPOTS.length; i++) {
    const s = STAGE_SPOTS[i];
    let scoreVal = 0;

    if (cmd) {
      const dx = s.x - cmd.x;
      const dy = s.y - cmd.y;
      const dCmd = Math.hypot(dx, dy);
      scoreVal += Math.min(dCmd, 0.78) * 2.2;
      if (dCmd < 0.36) scoreVal -= 4.0;
    }

    if (hasMarker) {
      const mx = s.x - marker.x;
      const my = s.y - marker.y;
      const dMarker = Math.hypot(mx, my);
      scoreVal += Math.min(dMarker, 0.75) * 1.9;
      if (dMarker < 0.32) scoreVal -= 3.5;
    }

    if (i === currentSpotIndex) scoreVal += 0.24;
    scoreVal += (0.5 - Math.abs(s.y - 0.5)) * 0.12;

    if (scoreVal > bestScore) {
      bestScore = scoreVal;
      bestIdx = i;
    }
  }

  currentSpotIndex = bestIdx;
  if (allowHopSe && bestIdx !== prevIdx && characterVisible && mode === 'playing') {
    sfx.playHop();
  }
  return STAGE_SPOTS[bestIdx];
}

function drawFace() {
  window.MaimaiModel.drawFaceOnCanvas(faceCtx, faceTexture, selectedCharacter, expression, isBlinking);
}

function disposeMaimaiResources(group, extraTexture = null) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  if (extraTexture) textures.add(extraTexture);

  if (group) {
    group.traverse(obj => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach(mat => {
          if (!mat) return;
          materials.add(mat);
          if (mat.map) textures.add(mat.map);
        });
      }
    });
  }

  textures.forEach(tex => {
    if (typeof tex.dispose === 'function') tex.dispose();
  });
  materials.forEach(mat => {
    if (typeof mat.dispose === 'function') mat.dispose();
  });
  geometries.forEach(geo => {
    if (typeof geo.dispose === 'function') geo.dispose();
  });
}

function createMaimai() {
  if (maimai) {
    scene.remove(maimai);
    disposeMaimaiResources(maimai, faceTexture);
    maimai = null;
    faceCanvas = null;
    faceCtx = null;
    faceTexture = null;
    leftWingPivot = null;
    rightWingPivot = null;
    updateOutfit = null;
  }
  const built = window.MaimaiModel.build(selectedCharacter, expression, isBlinking);
  maimai = built.group;
  faceCanvas = built.faceCanvas;
  faceCtx = built.faceCtx;
  faceTexture = built.faceTexture;
  leftWingPivot = built.leftWingPivot;
  rightWingPivot = built.rightWingPivot;
  updateOutfit = typeof built.updateOutfit === 'function' ? built.updateOutfit : null;

  maimai.scale.setScalar(charScale);
  maimai.position.set(charBaseX, charBaseY, 0);

  outerRingMat.color.setHex(selectedCharacter.ringColor);
  scene.add(maimai);
}

function hideCharacter() {
  characterVisible = false;
  appearProgress = 0;
  if (maimai) maimai.visible = false;
  groundShadow.visible = false;
  stageRing.visible = false;
  sparkleGroup.visible = false;
}

function selectCharacter(id, withAppearSound = true, costumeCard = null) {
  const wasHidden = !characterVisible;
  const candidate = CARD_DATA.getCardById(id);
  const nextCharCard = candidate && candidate.type === 'character'
    ? candidate
    : CARD_DATA.getDefaultCharacterCard();
  const nextCostumeCard = costumeCard && costumeCard.type === 'costume' ? costumeCard : null;
  const changedChar = selectedCharacterCard.id !== nextCharCard.id;
  const changedCostume = (selectedCostumeCard ? selectedCostumeCard.id : null) !== (nextCostumeCard ? nextCostumeCard.id : null);

  selectedCharacterCard = nextCharCard;
  selectedCostumeCard = nextCostumeCard;
  selectedCharacter = CARD_DATA.buildEquipped(selectedCharacterCard, selectedCostumeCard);

  if (wasHidden && (mode === 'scanning' || mode === 'countdown')) {
    const p = normalizedToWorld(0.80, 0.54);
    charBaseX = p.x;
    charBaseY = p.y;
    charScale = 1.15;
  }

  if (!maimai || changedChar || changedCostume) {
    createMaimai();
  } else {
    maimai.scale.setScalar(charScale);
    maimai.position.set(charBaseX, charBaseY, 0);
    outerRingMat.color.setHex(selectedCharacter.ringColor);
  }
  characterVisible = true;
  maimai.visible = true;
  groundShadow.visible = true;
  stageRing.visible = true;
  sparkleGroup.visible = true;

  if (wasHidden || changedChar || changedCostume) {
    appearProgress = 0;
    sparkleBurst = 1;
    if (withAppearSound) {
      sfx.playAppear();
    }
  }
}

function applyCostume(costumeCard) {
  if (!costumeCard || costumeCard.type !== 'costume') return;
  selectCharacter(selectedCharacterCard.id, true, costumeCard);
  expression = 'happy';
  drawFace();
  jumpBoost = 0.95;
  sparkleBurst = 1.1;
  if (window.LiveStage3D) window.LiveStage3D.triggerBurst(1.0);
  updateConfirmOverlayUI();
}

/* ---------------- 曲選択 & 試聴フェード制御 ---------------- */
function setPreviewingButton(songId) {
  if (!songListEl) return;
  const items = songListEl.querySelectorAll('.songItem');
  items.forEach(btn => {
    btn.classList.toggle('previewing', Boolean(songId) && btn.dataset.songId === songId);
  });
}

previewAudio.addEventListener('loadedmetadata', () => {
  if (!previewNeedsSeek) return;
  previewNeedsSeek = false;
  if (Number.isFinite(previewAudio.duration) && previewAudio.duration > 0) {
    const safeStart = Math.min(previewPendingStart, Math.max(0, previewAudio.duration - 8));
    try {
      previewAudio.currentTime = Math.max(0, safeStart);
    } catch (e) {}
  }
});

function startPreviewFade(song) {
  if (!song || mode !== 'songSelect') return;
  if (songConfirmModalEl && !songConfirmModalEl.classList.contains('hidden')) return;

  setPreviewingButton(song.id);
  if (previewSongId === song.id) {
    previewTargetVol = PREVIEW_TARGET_VOLUME;
    if (previewAudio.paused) {
      const token = ++previewPlayToken;
      previewAudio.play().catch(err => {
        if (token === previewPlayToken) console.warn('試聴再生に失敗', err);
      });
    }
    return;
  }

  const token = ++previewPlayToken;
  previewSongId = song.id;
  previewPendingStart = Math.max(0, Number(song.previewStart) || 0);
  previewNeedsSeek = true;
  previewCurrentVol = 0;
  previewTargetVol = PREVIEW_TARGET_VOLUME;
  previewAudio.pause();
  previewAudio.volume = 0;
  previewAudio.src = song.src;
  previewAudio.load();
  previewAudio.play().catch(err => {
    if (token === previewPlayToken && err && err.name !== 'AbortError') {
      console.warn('試聴再生に失敗', err);
    }
  });
}

function stopPreviewFade(smooth = true) {
  previewTargetVol = 0;
  if (!smooth) {
    previewPlayToken++;
    previewCurrentVol = 0;
    previewSongId = null;
    previewNeedsSeek = false;
    previewAudio.volume = 0;
    previewAudio.pause();
    setPreviewingButton(null);
  }
}

function updatePreviewFade(dt) {
  if (previewTargetVol === 0 && previewAudio.paused) {
    if (previewCurrentVol !== 0) {
      previewCurrentVol = 0;
      previewAudio.volume = 0;
    }
    return;
  }

  const speed = previewTargetVol > previewCurrentVol ? 1.9 : 2.4;
  if (previewCurrentVol < previewTargetVol) {
    previewCurrentVol = Math.min(previewTargetVol, previewCurrentVol + dt * speed);
  } else if (previewCurrentVol > previewTargetVol) {
    previewCurrentVol = Math.max(previewTargetVol, previewCurrentVol - dt * speed);
  }

  previewAudio.volume = Math.max(0, Math.min(1, previewCurrentVol));

  if (previewTargetVol === 0 && previewCurrentVol <= 0.001) {
    previewCurrentVol = 0;
    previewAudio.volume = 0;
    previewAudio.pause();
    previewSongId = null;
    setPreviewingButton(null);
  }
}

function buildSongList() {
  if (!songListEl || songListEl.dataset.built) return;
  songListEl.dataset.built = '1';
  SONGS.forEach((song, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'songItem';
    btn.dataset.songId = song.id;
    btn.setAttribute('role', 'listitem');
    btn.innerHTML =
      '<span class="songItemIcon" aria-hidden="true">♪</span>' +
      '<span class="songItemTitle">' + song.title + '</span>' +
      '<span class="songItemArrow" aria-hidden="true">▶</span>';

    btn.addEventListener('pointerenter', () => {
      focusedSongIndex = idx;
      sfx.unlock();
      startPreviewFade(song);
    });
    btn.addEventListener('pointerleave', () => {
      if (previewSongId === song.id) {
        stopPreviewFade(true);
      }
    });
    btn.addEventListener('focus', () => {
      focusedSongIndex = idx;
      startPreviewFade(song);
    });
    btn.addEventListener('blur', () => {
      if (previewSongId === song.id) {
        stopPreviewFade(true);
      }
    });
    btn.addEventListener('click', () => {
      focusedSongIndex = idx;
      sfx.unlock();
      sfx.playButton();
      openSongConfirmModal(song);
    });
    songListEl.appendChild(btn);
  });
}

function openSongConfirmModal(song) {
  pendingSong = song;
  songConfirmOpenedAt = performance.now();
  stopPreviewFade(true);
  if (songConfirmTitleEl) {
    songConfirmTitleEl.textContent = '「' + song.title + '」';
  }
  if (songConfirmModalEl) {
    songConfirmModalEl.classList.remove('hidden');
  }
}

function closeSongConfirmModal() {
  pendingSong = null;
  if (songConfirmModalEl) {
    songConfirmModalEl.classList.add('hidden');
  }
}

function hideSongSelectOverlay() {
  closeSongConfirmModal();
  document.body.classList.remove('mode-song-select');
  if (songSelectOverlayEl) {
    songSelectOverlayEl.classList.add('hidden');
  }
}

function enterSongSelectMode() {
  buildSongList();
  hideConfirmOverlay();
  closeSongConfirmModal();
  stopPreviewFade(false);
  mode = 'songSelect';
  focusedSongIndex = 0;
  songSelectEnteredAt = performance.now();
  expression = 'happy';
  drawFace();
  jumpBoost = 0.55;
  sparkleBurst = 0.65;
  hideTargetGuide();
  document.body.classList.remove('mode-result', 'mode-setup');
  document.body.classList.add('mode-song-select');
  if (songSelectOverlayEl) {
    songSelectOverlayEl.classList.remove('hidden');
  }
}

function prepareBgmForSong(song) {
  if (!song) return;
  bgm.pause();
  bgm.loop = false;
  bgm.volume = 1;
  bgm.src = song.src;
  bgm.load();
  const initialSec = SONG_DATA.getSongDuration(song, CONFIG.gameSeconds);
  applyLiveTimeline(initialSec);
}

function startSelectedSong() {
  if (mode !== 'songSelect' || !pendingSong) return;
  sfx.unlock();
  sfx.playButton();
  selectedSong = pendingSong;
  stopPreviewFade(false);
  prepareBgmForSong(selectedSong);
  startSongIntro(selectedCharacter.id, selectedSong);
}

/* ---------------- カメラとマーカー認識 ----------------
   検出本体は marker.js（window.MarkerDetector）へ分離。 */

const detectCanvas = document.createElement('canvas');
const detectCtx = detectCanvas.getContext('2d', { willReadFrequently: true });
let lastDetectAt = 0;

const CAMERA_SETTINGS_KEY = 'maipri_camera_settings_v1';
const DEFAULT_CAMERA_SETTINGS = {
  deviceId: '',
  flipX: true,
  flipY: false,
  brightness: 0.72,
  zoom: 1.0
};

const cameraSelectEl = $('cameraSelect');
const refreshCameraBtnEl = $('refreshCameraBtn');
const openSetupBtnEl = $('openSetupBtn');
const cameraSetupPanelEl = $('cameraSetupPanel');
const setupCameraSelectEl = $('setupCameraSelect');
const setupRefreshCameraBtnEl = $('setupRefreshCameraBtn');
const flipXToggleEl = $('flipXToggle');
const flipYToggleEl = $('flipYToggle');
const brightnessRangeEl = $('brightnessRange');
const brightnessValueEl = $('brightnessValue');
const zoomRangeEl = $('zoomRange');
const zoomValueEl = $('zoomValue');
const setupStatusEl = $('setupStatus');
const setupSaveBtnEl = $('setupSaveBtn');
const setupStartBtnEl = $('setupStartBtn');
const setupCloseBtnEl = $('setupCloseBtn');

function clampBrightness(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_CAMERA_SETTINGS.brightness;
  return Math.max(0.3, Math.min(2.0, n));
}

function clampZoom(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_CAMERA_SETTINGS.zoom;
  return Math.max(0.5, Math.min(2.5, n));
}

function loadCameraSettings() {
  try {
    const raw = localStorage.getItem(CAMERA_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CAMERA_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : '',
      flipX: typeof parsed.flipX === 'boolean' ? parsed.flipX : DEFAULT_CAMERA_SETTINGS.flipX,
      flipY: typeof parsed.flipY === 'boolean' ? parsed.flipY : DEFAULT_CAMERA_SETTINGS.flipY,
      brightness: clampBrightness(parsed.brightness),
      zoom: clampZoom(parsed.zoom)
    };
  } catch (err) {
    console.warn('カメラ設定の読み込みに失敗', err);
    return { ...DEFAULT_CAMERA_SETTINGS };
  }
}

let cameraSettings = loadCameraSettings();
let selectedCameraId = cameraSettings.deviceId;

function saveCameraSettings() {
  cameraSettings.brightness = clampBrightness(cameraSettings.brightness);
  cameraSettings.zoom = clampZoom(cameraSettings.zoom);
  selectedCameraId = cameraSettings.deviceId;
  try {
    localStorage.setItem(CAMERA_SETTINGS_KEY, JSON.stringify(cameraSettings));
    return true;
  } catch (err) {
    console.warn('カメラ設定の保存に失敗', err);
    return false;
  }
}

function setSetupStatus(text, isSaved = false) {
  if (!setupStatusEl) return;
  setupStatusEl.textContent = text;
  setupStatusEl.classList.toggle('saved', isSaved);
}

function getMarkerPositionGuideText() {
  return '左下';
}

function applyCameraSettings() {
  cameraSettings.brightness = clampBrightness(cameraSettings.brightness);
  cameraSettings.zoom = clampZoom(cameraSettings.zoom);
  selectedCameraId = cameraSettings.deviceId;

  cameraWrapEl.classList.toggle('flip-x', cameraSettings.flipX);
  cameraWrapEl.classList.toggle('flip-y', cameraSettings.flipY);

  const sx = (cameraSettings.flipX ? -1 : 1) * cameraSettings.zoom;
  const sy = (cameraSettings.flipY ? -1 : 1) * cameraSettings.zoom;
  videoEl.style.transform = 'scaleX(' + sx + ') scaleY(' + sy + ')';
  videoEl.style.filter = 'brightness(' + cameraSettings.brightness + ') contrast(1.04) saturate(0.95)';

  if (flipXToggleEl) {
    flipXToggleEl.classList.toggle('active', cameraSettings.flipX);
    flipXToggleEl.setAttribute('aria-pressed', String(cameraSettings.flipX));
    flipXToggleEl.textContent = '↔ 左右反転: ' + (cameraSettings.flipX ? 'ON' : 'OFF');
  }
  if (flipYToggleEl) {
    flipYToggleEl.classList.toggle('active', cameraSettings.flipY);
    flipYToggleEl.setAttribute('aria-pressed', String(cameraSettings.flipY));
    flipYToggleEl.textContent = '↕ 上下反転: ' + (cameraSettings.flipY ? 'ON' : 'OFF');
  }
  if (brightnessRangeEl) {
    brightnessRangeEl.value = String(cameraSettings.brightness);
  }
  if (brightnessValueEl) {
    brightnessValueEl.textContent = Math.round(cameraSettings.brightness * 100) + '%';
  }
  if (zoomRangeEl) {
    zoomRangeEl.value = String(cameraSettings.zoom);
  }
  if (zoomValueEl) {
    zoomValueEl.textContent = Math.round(cameraSettings.zoom * 100) + '%';
  }
  if (cameraSelectEl && cameraSelectEl.value !== cameraSettings.deviceId) {
    cameraSelectEl.value = cameraSettings.deviceId;
  }
  if (setupCameraSelectEl && setupCameraSelectEl.value !== cameraSettings.deviceId) {
    setupCameraSelectEl.value = cameraSettings.deviceId;
  }
}

function populateCameraSelect(selectEl, usableDevices, totalVideoCount, currentValue) {
  if (!selectEl) return;
  selectEl.innerHTML = '';

  const autoOpt = document.createElement('option');
  autoOpt.value = '';
  autoOpt.textContent = '自動（標準カメラ）';
  selectEl.appendChild(autoOpt);

  if (usableDevices.length > 0) {
    usableDevices.forEach((d, idx) => {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      opt.textContent = d.label || 'カメラ ' + (idx + 1);
      selectEl.appendChild(opt);
    });
  } else if (totalVideoCount > 0) {
    const hintOpt = document.createElement('option');
    hintOpt.value = '';
    hintOpt.disabled = true;
    hintOpt.textContent = '↻ ボタンでカメラ名を読み込み';
    selectEl.appendChild(hintOpt);
  }

  selectEl.value = currentValue;
}

async function loadCameraDevices(preferredDeviceId = '') {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter(d => d.kind === 'videoinput');
    const usableDevices = videoDevices.filter(d => Boolean(d.deviceId));
    const currentValue = preferredDeviceId || cameraSettings.deviceId || selectedCameraId;
    const exists = usableDevices.some(d => d.deviceId === currentValue);
    const resolvedId = exists ? currentValue : '';

    if (preferredDeviceId || !cameraSettings.deviceId || usableDevices.length > 0) {
      cameraSettings.deviceId = resolvedId;
      selectedCameraId = resolvedId;
    }

    populateCameraSelect(cameraSelectEl, usableDevices, videoDevices.length, resolvedId);
    populateCameraSelect(setupCameraSelectEl, usableDevices, videoDevices.length, resolvedId);
    return videoDevices;
  } catch (err) {
    console.warn('カメラ一覧の取得に失敗', err);
    return [];
  }
}

async function requestCameraListWithPermission() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const msg = 'このブラウザはカメラ選択に対応していません。';
    setStatus(msg);
    setSetupStatus(msg);
    return;
  }
  try {
    const devices = await loadCameraDevices();
    const hasLabels = devices.some(d => Boolean(d.deviceId) && Boolean(d.label));
    if (!hasLabels) {
      const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      tempStream.getTracks().forEach(t => t.stop());
      await loadCameraDevices();
    }
    const msg = '使用するカメラを選択してください。';
    setStatus(msg);
    setSetupStatus(msg);
  } catch (err) {
    console.error(err);
    const msg = 'カメラ一覧を取得できませんでした。ブラウザのカメラ許可を確認してください。';
    setStatus(msg);
    setSetupStatus(msg);
  }
}

async function ensureCameraStream(preferredDeviceId = cameraSettings.deviceId) {
  if (cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }

  const videoConstraints = {
    width: { ideal: 1920 },
    height: { ideal: 1080 }
  };
  if (preferredDeviceId) {
    videoConstraints.deviceId = { exact: preferredDeviceId };
  } else {
    videoConstraints.facingMode = 'user';
  }

  cameraStream = await navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: false
  });
  videoEl.srcObject = cameraStream;
  await videoEl.play();

  const track = cameraStream.getVideoTracks()[0];
  const settings = track && track.getSettings ? track.getSettings() : {};
  await loadCameraDevices(settings.deviceId || preferredDeviceId);

  const caps = track && track.getCapabilities ? track.getCapabilities() : {};
  if (track && caps.focusMode && caps.focusMode.includes('continuous')) {
    try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
  }

  applyCameraSettings();
}

const charConfirmOverlayEl = $('charConfirmOverlay');
const confirmCharGapEl = $('confirmCharGap');
const confirmCharNameEl = $('confirmCharName');
const confirmCostumeBadgeEl = $('confirmCostumeBadge');
const confirmRarityBadgeEl = $('confirmRarityBadge');
const confirmPowerBadgeEl = $('confirmPowerBadge');
const confirmBackBtnEl = $('confirmBackBtn');
let confirmEnteredAt = 0;

function updateConfirmOverlayUI() {
  if (charConfirmOverlayEl) {
    charConfirmOverlayEl.dataset.outfit = selectedCharacter.outfitKey || 'default';
    charConfirmOverlayEl.style.setProperty('--char-accent', selectedCharacter.cardAccent);
    charConfirmOverlayEl.style.setProperty('--char-accent2', selectedCharacter.cardAccent2);
    charConfirmOverlayEl.style.setProperty('--char-light', selectedCharacter.cardLight);
    charConfirmOverlayEl.style.setProperty('--char-dark', selectedCharacter.cardDark);
  }
  if (confirmCharNameEl) {
    confirmCharNameEl.textContent = selectedCharacter.name;
  }
  if (confirmCostumeBadgeEl) {
    confirmCostumeBadgeEl.textContent = 'いしょう：' + (selectedCharacter.costumeName || 'ノーマル');
  }
  if (confirmRarityBadgeEl) {
    confirmRarityBadgeEl.textContent = '★'.repeat(Math.max(1, Math.min(5, selectedCharacter.rarity || 1)));
  }
  if (confirmPowerBadgeEl) {
    confirmPowerBadgeEl.textContent = selectedCharacter.kirakiraPower + ' KP';
  }
}

function hideConfirmOverlay() {
  document.body.classList.remove('mode-confirm');
  if (charConfirmOverlayEl) charConfirmOverlayEl.classList.add('hidden');
}

function enterConfirmMode(characterId) {
  if (mode === 'confirm' || mode === 'songSelect' || mode === 'countdown' || mode === 'playing') return;
  const wasVisible = characterVisible;
  selectCharacter(characterId, !wasVisible, null);
  mode = 'confirm';
  confirmEnteredAt = performance.now();
  marker.costumeCandidateId = null;
  expression = 'happy';
  drawFace();
  jumpBoost = 0.85;
  sparkleBurst = 0.95;
  hideTargetGuide();
  hideSongSelectOverlay();
  document.body.classList.remove('mode-result', 'mode-setup');
  document.body.classList.add('mode-confirm');
  updateConfirmOverlayUI();
  if (charConfirmOverlayEl) {
    charConfirmOverlayEl.classList.remove('hidden');
  }
}

function confirmCharacterStart() {
  if (mode !== 'confirm') return;
  if (performance.now() - confirmEnteredAt < 250) return;
  sfx.unlock();
  sfx.playButton();
  enterSongSelectMode();
}

function returnToCharacterScan() {
  stopPreviewFade(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  hideCharacter();
  selectedCostumeCard = null;
  marker.candidateId = null;
  marker.costumeCandidateId = null;
  mode = 'scanning';
  showTargetGuide(0.5, 0.5, '◇');
  setStatus('カードのマーカーを、中央の枠（' + getMarkerPositionGuideText() + 'の小さい四角）に合わせて見せてください。');
}

function enterScanningMode() {
  debugMode = false;
  stopPreviewFade(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  document.body.classList.remove('mode-result', 'mode-setup');
  $('startPanel').classList.add('hidden');
  resultPanelEl.classList.add('hidden');
  if (cameraSetupPanelEl) cameraSetupPanelEl.classList.add('hidden');
  clearConfetti();
  hideCharacter();
  mode = 'scanning';
  marker.candidateId = null;
  applyCameraSettings();
  showTargetGuide(0.5, 0.5, '◇');
  setStatus('カメラ ' + videoEl.videoWidth + '×' + videoEl.videoHeight +
    '。カードのマーカーを、中央の枠（' + getMarkerPositionGuideText() + 'の小さい四角）に合わせて見せてください。');
}

async function openCameraSetup() {
  debugMode = false;
  stopPreviewFade(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  document.body.classList.remove('mode-result');
  document.body.classList.add('mode-setup');
  $('startPanel').classList.add('hidden');
  resultPanelEl.classList.add('hidden');
  if (cameraSetupPanelEl) cameraSetupPanelEl.classList.remove('hidden');
  clearConfetti();
  hideCharacter();
  mode = 'setup';
  applyCameraSettings();
  showTargetGuide(0.5, 0.5, '◇');
  setSetupStatus('カメラを起動しています…');
  try {
    await ensureCameraStream(cameraSettings.deviceId);
    setSetupStatus('中央の枠（' + getMarkerPositionGuideText() + 'の小さい四角）にカードのマーカーが合うように調整してね。');
  } catch (err) {
    console.error(err);
    await loadCameraDevices();
    setSetupStatus('カメラを起動できませんでした。選択中のカメラと許可を確認してください。');
  }
}

function closeCameraSetup() {
  cameraSettings = loadCameraSettings();
  selectedCameraId = cameraSettings.deviceId;
  applyCameraSettings();
  document.body.classList.remove('mode-setup');
  if (cameraSetupPanelEl) cameraSetupPanelEl.classList.add('hidden');
  hideTargetGuide();
  mode = 'idle';
  $('startPanel').classList.remove('hidden');
  setStatus('「カメラ設定」で調整するか、「カメラ開始」を押してね。');
}

if (cameraSelectEl) {
  cameraSelectEl.addEventListener('change', () => {
    cameraSettings.deviceId = cameraSelectEl.value;
    selectedCameraId = cameraSettings.deviceId;
    if (setupCameraSelectEl) setupCameraSelectEl.value = cameraSettings.deviceId;
  });
}

if (setupCameraSelectEl) {
  setupCameraSelectEl.addEventListener('change', async () => {
    cameraSettings.deviceId = setupCameraSelectEl.value;
    selectedCameraId = cameraSettings.deviceId;
    if (cameraSelectEl) cameraSelectEl.value = cameraSettings.deviceId;
    if (mode !== 'setup') return;
    setSetupStatus('カメラを切り替えています…');
    try {
      await ensureCameraStream(cameraSettings.deviceId);
      setSetupStatus('カメラを切り替えました。中央の枠に合わせて調整してね。');
    } catch (err) {
      console.error(err);
      setSetupStatus('選択したカメラを起動できませんでした。');
    }
  });
}

if (refreshCameraBtnEl) {
  refreshCameraBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    requestCameraListWithPermission();
  });
}

if (setupRefreshCameraBtnEl) {
  setupRefreshCameraBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    requestCameraListWithPermission();
  });
}

if (openSetupBtnEl) {
  openSetupBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    openCameraSetup();
  });
}

if (flipXToggleEl) {
  flipXToggleEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    cameraSettings.flipX = !cameraSettings.flipX;
    applyCameraSettings();
    setSetupStatus('左右反転を ' + (cameraSettings.flipX ? 'ON' : 'OFF') + ' にしました。カードのマーカーが左下の枠に合うように調整してね。');
  });
}

if (flipYToggleEl) {
  flipYToggleEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    cameraSettings.flipY = !cameraSettings.flipY;
    applyCameraSettings();
    setSetupStatus('上下反転を ' + (cameraSettings.flipY ? 'ON' : 'OFF') + ' にしました。カードのマーカーが左下の枠に合うように調整してね。');
  });
}

if (brightnessRangeEl) {
  brightnessRangeEl.addEventListener('input', () => {
    cameraSettings.brightness = clampBrightness(brightnessRangeEl.value);
    applyCameraSettings();
    setSetupStatus('明るさ: ' + Math.round(cameraSettings.brightness * 100) + '%');
  });
}

if (zoomRangeEl) {
  zoomRangeEl.addEventListener('input', () => {
    cameraSettings.zoom = clampZoom(zoomRangeEl.value);
    applyCameraSettings();
    setSetupStatus('カメラサイズ: ' + Math.round(cameraSettings.zoom * 100) + '%');
  });
}

if (setupSaveBtnEl) {
  setupSaveBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    if (saveCameraSettings()) {
      setSetupStatus('カメラ設定を保存しました！', true);
    } else {
      setSetupStatus('設定の保存に失敗しました（ブラウザ設定を確認してください）。');
    }
  });
}

if (setupStartBtnEl) {
  setupStartBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    saveCameraSettings();
    if (cameraStream && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      enterScanningMode();
    } else {
      startCamera();
    }
  });
}

if (setupCloseBtnEl) {
  setupCloseBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    closeCameraSetup();
  });
}

if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === 'function') {
  navigator.mediaDevices.addEventListener('devicechange', () => {
    loadCameraDevices();
  });
}

applyCameraSettings();
loadCameraDevices();

async function startCamera() {
  debugMode = false;
  stopPreviewFade(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  document.body.classList.remove('mode-result', 'mode-setup');
  $('startPanel').classList.add('hidden');
  resultPanelEl.classList.add('hidden');
  if (cameraSetupPanelEl) cameraSetupPanelEl.classList.add('hidden');
  clearConfetti();
  hideCharacter();
  mode = 'scanning';
  marker.candidateId = null;
  applyCameraSettings();
  showTargetGuide(0.5, 0.5, '◇');
  setStatus('カメラを起動しています…');
  try {
    await ensureCameraStream(cameraSettings.deviceId);
    setStatus('カメラ ' + videoEl.videoWidth + '×' + videoEl.videoHeight +
      '。カードのマーカーを、中央の枠（' + getMarkerPositionGuideText() + 'の小さい四角）に合わせて見せてください。');
  } catch (err) {
    console.error(err);
    mode = 'idle';
    $('startPanel').classList.remove('hidden');
    loadCameraDevices();
    setStatus('カメラを起動できませんでした。選択中のカメラとブラウザの許可を確認してください。');
  }
}

let detectGray = null;

function detectMarker(now) {
  if (debugMode || !cameraStream || videoEl.readyState < 2 || !videoEl.videoWidth) return;
  if (now - lastDetectAt < 33) return;
  lastDetectAt = now;

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;

  // object-fit: cover による表示クロップ範囲を再現し、続けて zoom を適用
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  const wrapRect = cameraWrapEl.getBoundingClientRect();
  if (wrapRect.width > 0 && wrapRect.height > 0) {
    const wrapAspect = wrapRect.width / wrapRect.height;
    const srcAspect = vw / vh;
    if (srcAspect > wrapAspect) {
      sw = vh * wrapAspect;
      sx = (vw - sw) * 0.5;
    } else if (srcAspect < wrapAspect) {
      sh = vw / wrapAspect;
      sy = (vh - sh) * 0.5;
    }
  }
  if (cameraSettings.zoom > 1) {
    const zsw = sw / cameraSettings.zoom;
    const zsh = sh / cameraSettings.zoom;
    sx += (sw - zsw) * 0.5;
    sy += (sh - zsh) * 0.5;
    sw = zsw;
    sh = zsh;
  }

  const scale = Math.min(1, 640 / sw);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  if (detectCanvas.width !== dw || detectCanvas.height !== dh) {
    detectCanvas.width = dw;
    detectCanvas.height = dh;
    detectGray = new Uint8Array(dw * dh);
  }

  detectCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, dw, dh);
  const image = detectCtx.getImageData(0, 0, dw, dh);
  const data = image.data;
  const len = detectGray.length;
  const detectBrightness = Math.max(0.6, Math.min(2.2, cameraSettings.brightness / DEFAULT_CAMERA_SETTINGS.brightness));
  if (Math.abs(detectBrightness - 1) > 0.08) {
    for (let i = 0, j = 0; i < len; i++, j += 4) {
      const luma = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
      const v = luma * detectBrightness;
      detectGray[i] = v > 255 ? 255 : v;
    }
  } else {
    for (let i = 0, j = 0; i < len; i++, j += 4) {
      detectGray[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
    }
  }

  const found = window.MarkerDetector.detect(detectGray, dw, dh, CARD_DATA.MARKER_ENTRIES);
  if (!found.length) return;

  const coordScale = cameraSettings.zoom < 1 ? cameraSettings.zoom : 1;
  const mapX = x => 0.5 + ((cameraSettings.flipX ? 1 - x : x) - 0.5) * coordScale;
  const mapY = y => 0.5 + ((cameraSettings.flipY ? 1 - y : y) - 0.5) * coordScale;

  function updateMarkerPose(target) {
    const corners = target.corners;
    const cx = corners.reduce((sum, pt) => sum + pt.x, 0) / 4;
    const cy = corners.reduce((sum, pt) => sum + pt.y, 0) / 4;
    const nextX = mapX(cx);
    const nextY = mapY(cy);
    const moveDist = Math.hypot(nextX - marker.x, nextY - marker.y);
    const wasLost = performance.now() - marker.lastSeenAt >= CONFIG.markerLostGraceMs;
    marker.id = target.id;
    marker.rawX = nextX;
    marker.rawY = nextY;
    // 静止時の微小なブレだけ弱く抑え、移動時は遅延ゼロで即反映する
    if (!wasLost && moveDist < 0.015) {
      marker.x += (nextX - marker.x) * 0.45;
      marker.y += (nextY - marker.y) * 0.45;
    } else {
      marker.x = nextX;
      marker.y = nextY;
    }
    marker.corners = corners.map(pt => ({ x: mapX(pt.x), y: mapY(pt.y) }));
    marker.lastSeenAt = performance.now();
    marker.visible = true;
  }

  if (mode === 'scanning') {
    const charHit = found.find(m => {
      const card = CARD_DATA.getCardById(m.id);
      return card && card.type === 'character';
    });
    if (!charHit) {
      setStatus('先にキャラカード（ノーマル）をカメラに見せてください。');
      return;
    }
    const id = charHit.id;
    const card = CARD_DATA.getCardById(id);
    updateMarkerPose(charHit);
    if (marker.candidateId !== id) {
      marker.candidateId = id;
      marker.candidateSince = performance.now();
      sfx.playScan();
      selectCharacter(id, true, null);
      setStatus(card.name + ' のカードを読み取りました。そのまま少し待ってね。');
    } else if (performance.now() - marker.candidateSince >= CONFIG.scanStableMs) {
      enterConfirmMode(id);
    }
    return;
  }

  if (mode === 'confirm') {
    const costumeHit = found.find(m => {
      const card = CARD_DATA.getCardById(m.id);
      return card && card.type === 'costume';
    });
    if (costumeHit) {
      const costumeCard = CARD_DATA.getCardById(costumeHit.id);
      updateMarkerPose(costumeHit);
      if (selectedCostumeCard && selectedCostumeCard.id === costumeCard.id) return;
      if (marker.costumeCandidateId !== costumeCard.id) {
        marker.costumeCandidateId = costumeCard.id;
        marker.costumeCandidateSince = performance.now();
        sfx.playScan();
      } else if (performance.now() - marker.costumeCandidateSince >= CONFIG.scanStableMs) {
        marker.costumeCandidateId = null;
        applyCostume(costumeCard);
      }
      return;
    }
    const ownCharHit = found.find(m => m.id === selectedCharacterCard.id);
    if (ownCharHit) {
      updateMarkerPose(ownCharHit);
    }
    return;
  }

  const chosen = found.find(m => mode === 'playing' && m.id === selectedCharacterCard.id) || found[0];
  updateMarkerPose(chosen);
}

let lastMaskKey = '';

function updateCameraMask(stage3dActive, now) {
  if (!cameraMaskLayerEl || !cameraMaskRingEl) return;

  if (!stage3dActive) {
    if (lastMaskKey !== 'off') {
      lastMaskKey = 'off';
      cameraMaskLayerEl.classList.remove('mask-active', 'mask-lost', 'mask-hidden');
      cameraMaskLayerEl.style.webkitMaskImage = '';
      cameraMaskLayerEl.style.maskImage = '';
      cameraMaskRingEl.classList.remove('show');
    }
    return;
  }

  if (mode === 'intro' || mode === 'countdown') {
    if (lastMaskKey !== 'hidden') {
      lastMaskKey = 'hidden';
      cameraMaskLayerEl.classList.remove('mask-active', 'mask-lost');
      cameraMaskLayerEl.classList.add('mask-hidden');
      cameraMaskLayerEl.style.webkitMaskImage = '';
      cameraMaskLayerEl.style.maskImage = '';
      cameraMaskRingEl.classList.remove('show');
    }
    return;
  }

  const markerFresh = debugMode || (now - marker.lastSeenAt < CONFIG.markerLostGraceMs);
  if (!markerFresh) {
    if (lastMaskKey !== 'lost') {
      lastMaskKey = 'lost';
      cameraMaskLayerEl.classList.remove('mask-active', 'mask-hidden');
      cameraMaskLayerEl.classList.add('mask-lost');
      cameraMaskLayerEl.style.webkitMaskImage = '';
      cameraMaskLayerEl.style.maskImage = '';
      cameraMaskRingEl.classList.remove('show');
    }
    return;
  }

  const rect = cameraWrapEl.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  if (w <= 0 || h <= 0) return;

  const px = Math.round(marker.x * w);
  const py = Math.round(marker.y * h);
  const outerR = Math.round(Math.min(w, h) * 0.245);
  const innerR = Math.round(outerR * 0.68);
  const ringSize = Math.round(outerR * 1.84);
  const key = 'active:' + px + ':' + py + ':' + outerR;

  if (key === lastMaskKey) return;
  lastMaskKey = key;

  const grad = 'radial-gradient(circle at ' + px + 'px ' + py + 'px, rgba(0,0,0,1) 0px, rgba(0,0,0,1) ' + innerR + 'px, rgba(0,0,0,0) ' + outerR + 'px)';
  cameraMaskLayerEl.classList.remove('mask-lost', 'mask-hidden');
  cameraMaskLayerEl.classList.add('mask-active');
  cameraMaskLayerEl.style.webkitMaskImage = grad;
  cameraMaskLayerEl.style.maskImage = grad;

  cameraMaskRingEl.style.left = px + 'px';
  cameraMaskRingEl.style.top = py + 'px';
  cameraMaskRingEl.style.width = ringSize + 'px';
  cameraMaskRingEl.style.height = ringSize + 'px';
  cameraMaskRingEl.classList.add('show');
}

function drawCameraOverlay() {
  const w = overlayEl.width;
  const h = overlayEl.height;
  overlayCtx.clearRect(0, 0, w, h);

  if (mode === 'result' || mode === 'confirm' || mode === 'songSelect' || mode === 'intro' || mode === 'devCatalog') return;

  const fresh = performance.now() - marker.lastSeenAt < CONFIG.markerLostGraceMs;
  marker.visible = debugMode || fresh;
  if (!marker.visible) return;

  const px = marker.x * w;
  const py = marker.y * h;
  overlayCtx.beginPath();
  overlayCtx.arc(px, py, 16, 0, Math.PI * 2);
  overlayCtx.fillStyle = 'rgba(255, 212, 82, 0.35)';
  overlayCtx.fill();

  overlayCtx.beginPath();
  overlayCtx.arc(px, py, 10, 0, Math.PI * 2);
  overlayCtx.fillStyle = '#ff4fa3';
  overlayCtx.fill();
  overlayCtx.lineWidth = 3;
  overlayCtx.strokeStyle = '#fff';
  overlayCtx.stroke();
}

/* ---------------- ゲーム進行（タイムライン・なぞり・サビ特殊演奏） ---------------- */
function clearResultTimers() {
  resultStarTimers.forEach(t => clearTimeout(t));
  resultStarTimers = [];
}

const traceOverlayEl = $('traceOverlay');
const traceShapeIconEl = $('traceShapeIcon');
const traceShapeNameEl = $('traceShapeName');
const traceGuideGlowEl = $('traceGuideGlow');
const traceGuidePathEl = $('traceGuidePath');
const traceProgressPathEl = $('traceProgressPath');
const tracePointsLayerEl = $('tracePointsLayer');

const chorusOverlayEl = $('chorusOverlay');
const chorusBadgeTitleEl = $('chorusBadgeTitle');
const chorusBadgeSubEl = $('chorusBadgeSub');
const chorusLanesEl = $('chorusLanes');
const chorusNotesLayerEl = $('chorusNotesLayer');

const phaseBannerEl = $('phaseBanner');
const phaseBannerRibbonEl = $('phaseBannerRibbon');
const phaseBannerTitleEl = $('phaseBannerTitle');
const phaseBannerSubEl = $('phaseBannerSub');
const phaseBannerCountEl = $('phaseBannerCount');

let liveStartedAt = 0;
let liveElapsedSec = 0;
let livePhase = '';
let currentSegment = null;
let currentSegmentKey = '';
let lastBannerCount = -1;
let traceShapeIndex = 0;
let traceCheckpoints = [];
let traceGuidePoints = [];
let traceProgress = 0;
let traceCompleting = false;
let traceNextTimer = 0;
let nextCommandTimer = 0;
let activeChorusState = null;

let liveTimeline = {
  gameSeconds: CONFIG.gameSeconds,
  duration: CONFIG.gameSeconds,
  events: [],
  segments: [],
  chorusPlans: new Map(),
  traceCount: 0,
  totalChorusNotes: 0,
  totalNormalSeconds: CONFIG.gameSeconds,
  commandGapMs: 560
};

function applyLiveTimeline(totalSeconds) {
  const fallback = SONG_DATA.getSongDuration(selectedSong, CONFIG.gameSeconds);
  const total = Math.max(20, Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : fallback);
  const built = SONG_DATA.buildSegments(selectedSong, total);
  const chorusPlans = new Map();
  let traceCount = 0;
  let totalChorusNotes = 0;

  built.events.forEach(ev => {
    if (ev.type === 'chorus') {
      const plan = SONG_DATA.buildChorusNotes(selectedSong, ev);
      chorusPlans.set(ev.id, plan);
      totalChorusNotes += plan.notes.length;
    } else if (ev.type === 'trace') {
      traceCount += 1;
    }
  });

  liveTimeline = {
    gameSeconds: built.duration,
    duration: built.duration,
    events: built.events,
    segments: built.segments,
    chorusPlans,
    traceCount,
    totalChorusNotes,
    totalNormalSeconds: SONG_DATA.calcTotalNormalSeconds(built),
    commandGapMs: 560
  };
}

bgm.addEventListener('loadedmetadata', () => {
  if ((mode === 'countdown' || mode === 'playing') && Number.isFinite(bgm.duration) && bgm.duration > 0) {
    if (Math.abs(bgm.duration - liveTimeline.gameSeconds) > 1.2) {
      applyLiveTimeline(bgm.duration);
      if (mode === 'countdown') {
        updateHud(liveTimeline.gameSeconds);
      }
    }
  }
});

bgm.addEventListener('ended', () => {
  if (mode === 'playing') {
    finishGame();
  }
});

function resampleClosedCheckpoints(guide, count) {
  const n = guide.length;
  const cumLen = [0];
  let totalLen = 0;
  for (let i = 0; i < n; i++) {
    const a = guide[i];
    const b = guide[(i + 1) % n];
    totalLen += Math.hypot(b.x - a.x, b.y - a.y);
    cumLen.push(totalLen);
  }
  const checkpoints = [];
  let segIdx = 0;
  for (let k = 0; k < count; k++) {
    const targetDist = (k / count) * totalLen;
    while (segIdx < n - 1 && cumLen[segIdx + 1] < targetDist) {
      segIdx++;
    }
    const segStart = cumLen[segIdx];
    const segLen = Math.max(1e-6, cumLen[segIdx + 1] - segStart);
    const f = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
    const a = guide[segIdx];
    const b = guide[(segIdx + 1) % n];
    const x = a.x + (b.x - a.x) * f;
    const y = a.y + (b.y - a.y) * f;
    checkpoints.push({ x, y, nx: x / 160, ny: y / 90 });
  }
  return checkpoints;
}

function buildHeartShape() {
  const cx = 80;
  const cy = 46;
  const sx = 1.845;
  const sy = 1.548;
  const guide = [];
  for (let i = 0; i < 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const x = cx + 16 * Math.pow(Math.sin(t), 3) * sx;
    const y = cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sy;
    guide.push({ x, y });
  }
  // 弧長等間隔で24点を配置し、下端の引っかかりを防ぐ
  const checkpoints = resampleClosedCheckpoints(guide, 24);
  return { key: 'heart', name: 'ハート', icon: '♥', guide, checkpoints };
}

function buildDiamondShape() {
  const cx = 80;
  const cy = 47;
  const rx = 30;
  const ry = 26;
  const verts = [
    { x: cx, y: cy - ry },
    { x: cx + rx, y: cy },
    { x: cx, y: cy + ry },
    { x: cx - rx, y: cy }
  ];
  const checkpoints = [];
  for (let side = 0; side < 4; side++) {
    const a = verts[side];
    const b = verts[(side + 1) % 4];
    for (let k = 0; k < 6; k++) {
      const f = k / 6;
      const x = a.x + (b.x - a.x) * f;
      const y = a.y + (b.y - a.y) * f;
      checkpoints.push({ x, y, nx: x / 160, ny: y / 90 });
    }
  }
  return { key: 'rhombus', name: 'ひし形', icon: '◇', guide: verts, checkpoints };
}

function buildJewelShape() {
  const verts = [
    { x: 59, y: 29 },  // 左上肩
    { x: 101, y: 29 }, // 右上肩
    { x: 115, y: 43 }, // 右端（ガードル）
    { x: 80, y: 72 },  // 下頂点（キュレット）
    { x: 45, y: 43 }   // 左端（ガードル）
  ];
  const checkpoints = resampleClosedCheckpoints(verts, 24);
  return { key: 'jewel', name: 'ダイヤ', icon: '💎', guide: verts, checkpoints };
}

const TRACE_SHAPES = [buildHeartShape(), buildDiamondShape(), buildJewelShape()];
const TRACE_MAX_SHAPES_PER_SECTION = 3;

function pointsToSvgPath(pts, closed = true) {
  if (!pts.length) return '';
  let d = 'M ' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
  for (let i = 1; i < pts.length; i++) {
    d += ' L ' + pts[i].x.toFixed(2) + ' ' + pts[i].y.toFixed(2);
  }
  if (closed) d += ' Z';
  return d;
}

function showPhaseBanner(ribbon, title, sub, isLastSpurt = false) {
  if (!phaseBannerEl) return;
  phaseBannerRibbonEl.textContent = ribbon;
  phaseBannerTitleEl.textContent = title;
  phaseBannerSubEl.textContent = sub;
  phaseBannerEl.classList.toggle('lastSpurt', isLastSpurt);
  phaseBannerEl.classList.remove('hidden');
}

function hidePhaseBanner() {
  if (phaseBannerEl) phaseBannerEl.classList.add('hidden');
  lastBannerCount = -1;
}

function hideTraceOverlay() {
  clearTimeout(traceNextTimer);
  traceCompleting = false;
  traceCheckpoints = [];
  traceGuidePoints = [];
  traceProgress = 0;
  if (traceOverlayEl) {
    traceOverlayEl.classList.remove('complete');
    traceOverlayEl.classList.add('hidden');
  }
}

function renderTraceProgress() {
  if (!tracePointsLayerEl || !traceProgressPathEl) return;
  const len = traceCheckpoints.length;
  if (!len) return;

  if (traceProgress <= 0) {
    traceProgressPathEl.setAttribute('d', '');
  } else if (traceProgress >= len) {
    traceProgressPathEl.setAttribute('d', pointsToSvgPath(traceGuidePoints, true));
  } else {
    const subPts = traceCheckpoints.slice(0, traceProgress);
    traceProgressPathEl.setAttribute('d', pointsToSvgPath(subPts, false));
  }

  const activeIdx = traceProgress < len ? traceProgress : -1;
  const svgNs = 'http://www.w3.org/2000/svg';
  tracePointsLayerEl.innerHTML = '';

  traceCheckpoints.forEach((cp, i) => {
    const isDone = i < traceProgress;
    const isActive = i === activeIdx;

    if (isActive) {
      const ring = document.createElementNS(svgNs, 'circle');
      ring.setAttribute('class', 'traceActiveRing');
      ring.setAttribute('cx', cp.x.toFixed(2));
      ring.setAttribute('cy', cp.y.toFixed(2));
      ring.setAttribute('r', '5.2');
      tracePointsLayerEl.appendChild(ring);
    }

    const dot = document.createElementNS(svgNs, 'circle');
    dot.setAttribute('class', 'tracePoint' + (isDone ? ' done' : '') + (isActive ? ' active' : ''));
    dot.setAttribute('cx', cp.x.toFixed(2));
    dot.setAttribute('cy', cp.y.toFixed(2));
    dot.setAttribute('r', isActive ? '3.8' : (isDone ? '2.0' : '1.55'));
    tracePointsLayerEl.appendChild(dot);

    if (isActive) {
      const star = document.createElementNS(svgNs, 'text');
      star.setAttribute('class', 'traceActiveStar');
      star.setAttribute('x', cp.x.toFixed(2));
      star.setAttribute('y', cp.y.toFixed(2));
      star.textContent = '★';
      tracePointsLayerEl.appendChild(star);
    }
  });
}

function startTraceShape(index) {
  const shape = TRACE_SHAPES[index % TRACE_SHAPES.length];
  clearTimeout(traceNextTimer);
  traceCompleting = false;
  traceGuidePoints = shape.guide;
  traceCheckpoints = shape.checkpoints;
  traceProgress = 0;

  if (traceShapeIconEl) traceShapeIconEl.textContent = shape.icon;
  if (traceShapeNameEl) traceShapeNameEl.textContent = shape.name;
  const d = pointsToSvgPath(shape.guide, true);
  if (traceGuideGlowEl) traceGuideGlowEl.setAttribute('d', d);
  if (traceGuidePathEl) traceGuidePathEl.setAttribute('d', d);
  if (traceOverlayEl) {
    traceOverlayEl.classList.remove('complete', 'hidden');
  }
  renderTraceProgress();
}

let traceShapesClearedInSection = 0;
let traceSectionEndedEarly = false;

function updateTrace() {
  if (mode !== 'playing' || livePhase !== 'trace' || traceCompleting || traceSectionEndedEarly) return;
  const fresh = debugMode || performance.now() - marker.lastSeenAt < CONFIG.markerLostGraceMs;
  if (!fresh || !traceCheckpoints.length) return;

  const len = traceCheckpoints.length;
  const baseHitRadius = 0.062;
  const skipHitRadius = 0.048;
  const aspectX = 16 / 9;
  let hit = false;

  const checkIndices = [traceProgress];
  if (traceProgress > 0) {
    for (let offset = 1; offset <= 2; offset++) {
      if (traceProgress + offset < len) {
        checkIndices.push(traceProgress + offset);
      }
    }
  }

  for (let i = 0; i < checkIndices.length; i++) {
    const idx = checkIndices[i];
    const cp = traceCheckpoints[idx % len];
    const radius = i === 0 ? baseHitRadius : skipHitRadius;
    const dx = (marker.x - cp.nx) * aspectX;
    const dy = marker.y - cp.ny;
    if (Math.hypot(dx, dy) <= radius) {
      traceProgress = idx + 1;
      hit = true;
      break;
    }
  }

  if (!hit) return;

  if (traceProgress < len) {
    const cpPts = SONG_DATA.SCORE_WEIGHTS.traceCheckpoint;
    if (!traceSectionCleared && traceSectionBaseScore + cpPts <= SONG_DATA.SCORE_WEIGHTS.traceMaxPerSection - 1) {
      traceSectionBaseScore += cpPts;
      addActionScore(cpPts, true);
    } else {
      addActionScore(cpPts, false);
    }
    jumpBoost = Math.max(jumpBoost, 0.35);
    sparkleBurst = Math.max(sparkleBurst, 0.42);
    if (window.LiveStage3D) window.LiveStage3D.triggerBurst(0.45);
    sfx.playStarPop(traceProgress % 10);
    renderTraceProgress();
    return;
  }

  traceProgress = len;
  traceCompleting = true;
  traceShapesClearedInSection += 1;
  combo += 1;
  maxCombo = Math.max(maxCombo, combo);
  successCount += 1;

  if (!traceSectionCleared) {
    const remaining = Math.max(0, SONG_DATA.SCORE_WEIGHTS.traceMaxPerSection - traceSectionBaseScore);
    traceSectionBaseScore = SONG_DATA.SCORE_WEIGHTS.traceMaxPerSection;
    traceSectionCleared = true;
    addActionScore(remaining, true);
  } else {
    // 同一なぞり区間での2周目以降はスコアと演出のみ加算（達成率100%超過を防止）
    addActionScore(SONG_DATA.SCORE_WEIGHTS.traceMaxPerSection, false);
  }

  jumpBoost = 1.1;
  sparkleBurst = 1.2;
  if (window.LiveStage3D) window.LiveStage3D.triggerBurst(1.25);
  sfx.playSuccess(combo);
  comboCardEl.classList.remove('hot');
  void comboCardEl.offsetWidth;
  if (combo >= 2) comboCardEl.classList.add('hot');
  if (traceOverlayEl) traceOverlayEl.classList.add('complete');
  renderTraceProgress();

  const finishedAll = traceShapesClearedInSection >= TRACE_MAX_SHAPES_PER_SECTION;
  if (finishedAll) {
    traceSectionEndedEarly = true;
    showFeedback('なぞりコンプリート！ ★', true);
    traceNextTimer = setTimeout(() => {
      if (mode !== 'playing' || livePhase !== 'trace') return;
      hideTraceOverlay();
    }, 520);
    return;
  }

  showFeedback('きらきらクリア！ ★', true);
  traceNextTimer = setTimeout(() => {
    if (mode !== 'playing' || livePhase !== 'trace' || traceSectionEndedEarly) return;
    traceShapeIndex += 1;
    startTraceShape(traceShapeIndex);
  }, 520);
}

/* ---------------- サビ特殊演奏（縦/横フローノーツ） ---------------- */
function hideChorusOverlay() {
  activeChorusState = null;
  if (chorusNotesLayerEl) chorusNotesLayerEl.innerHTML = '';
  if (chorusLanesEl) chorusLanesEl.innerHTML = '';
  if (chorusOverlayEl) {
    chorusOverlayEl.classList.remove('vertical', 'horizontal');
    chorusOverlayEl.classList.add('hidden');
  }
}

function startChorus(eventId) {
  hideChorusOverlay();
  const plan = liveTimeline.chorusPlans.get(eventId);
  if (!plan || !chorusOverlayEl || !chorusLanesEl || !chorusNotesLayerEl) return;

  // 再プレイ時にも正しく動くよう判定状態を初期化
  const notes = plan.notes.map(n => ({
    ...n,
    judged: false,
    result: null,
    el: null
  }));
  const lanes = SONG_DATA.getLanesForDirection(plan.direction);
  const laneEls = [];

  chorusOverlayEl.classList.add(plan.direction);
  if (chorusBadgeTitleEl) {
    chorusBadgeTitleEl.textContent = '';
    chorusBadgeTitleEl.classList.add('hidden');
  }
  if (chorusBadgeSubEl) {
    chorusBadgeSubEl.textContent = plan.direction === 'horizontal'
      ? '横からくるノーツに合わせよう！'
      : '上からくるノーツに合わせよう！';
  }

  chorusLanesEl.innerHTML = '';
  lanes.forEach(lane => {
    const laneEl = document.createElement('div');
    laneEl.className = 'chorusLaneGuide';
    if (plan.direction === 'horizontal') {
      laneEl.style.top = (lane.pos * 100) + '%';
    } else {
      laneEl.style.left = (lane.pos * 100) + '%';
    }
    chorusLanesEl.appendChild(laneEl);
    laneEls.push({ lane, el: laneEl });
  });

  chorusNotesLayerEl.innerHTML = '';
  notes.forEach(note => {
    const el = document.createElement('div');
    el.className = 'chorusNote';
    el.style.display = 'none';
    el.innerHTML = getGuideIconSvg(note.arrow);
    chorusNotesLayerEl.appendChild(el);
    note.el = el;
  });

  activeChorusState = {
    eventId: plan.eventId,
    direction: plan.direction,
    notes,
    laneEls
  };
  chorusOverlayEl.classList.remove('hidden');
}

function updateChorus(nowSec) {
  if (mode !== 'playing' || livePhase !== 'chorus' || !activeChorusState) return;
  const fresh = debugMode || performance.now() - marker.lastSeenAt < CONFIG.markerLostGraceMs;
  const { direction, notes, laneEls } = activeChorusState;
  const windowSec = SONG_DATA.CHORUS_NOTE_WINDOW_SEC;

  // 現在マーカーが入っているレーンをハイライト
  for (let i = 0; i < laneEls.length; i++) {
    const item = laneEls[i];
    item.el.classList.toggle('active', fresh && item.lane.test(marker));
  }

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const el = note.el;
    if (!el) continue;

    if (nowSec < note.spawnTime - 0.05) {
      el.style.display = 'none';
      continue;
    }

    const timeLeft = note.hitTime - nowSec;
    const progress = (nowSec - note.spawnTime) / Math.max(0.1, note.travelSec);

    if (progress > 1.38 && note.judged) {
      el.style.display = 'none';
      continue;
    }

    el.style.display = 'grid';
    if (direction === 'horizontal') {
      const xPct = 94 - progress * 76; // spawn=94% -> hit=18%
      el.style.left = xPct.toFixed(2) + '%';
      el.style.top = (note.lanePos * 100).toFixed(2) + '%';
    } else {
      const yPct = 6 + progress * 76; // spawn=6% -> hit=82%
      el.style.left = (note.lanePos * 100).toFixed(2) + '%';
      el.style.top = yPct.toFixed(2) + '%';
    }

    if (note.judged) continue;

    const inWindow = Math.abs(timeLeft) <= windowSec;
    el.classList.toggle('inWindow', inWindow);

    if (inWindow && fresh && note.test(marker)) {
      note.judged = true;
      note.result = 'hit';
      el.classList.remove('inWindow');
      el.classList.add('hit');
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      successCount += 1;
      addActionScore(SONG_DATA.SCORE_WEIGHTS.chorusNote, true);
      jumpBoost = 0.95;
      sparkleBurst = 1.05;
      if (window.LiveStage3D) window.LiveStage3D.triggerBurst(combo >= 5 ? 1.25 : 0.95);
      sfx.playSuccess(combo);
      comboCardEl.classList.remove('hot');
      void comboCardEl.offsetWidth;
      if (combo >= 2) comboCardEl.classList.add('hot');
      showFeedback(combo >= 5 ? 'シャイニー！ ★' : 'グッド！ ♪', true);
      continue;
    }

    if (timeLeft < -windowSec) {
      note.judged = true;
      note.result = 'miss';
      el.classList.remove('inWindow');
      el.classList.add('miss');
      combo = 0;
      missCount += 1;
      sfx.playMiss();
      comboCardEl.classList.remove('hot');
      showFeedback('おしい！', false);
    }
  }
}

function setLiveSegment(seg) {
  if (!seg || seg.key === currentSegmentKey) return;
  currentSegment = seg;
  currentSegmentKey = seg.key;
  livePhase = seg.phase;
  lastBannerCount = -1;
  clearTimeout(nextCommandTimer);

  if (seg.phase === 'normal') {
    hidePhaseBanner();
    hideTraceOverlay();
    hideChorusOverlay();
    nextCommand();
  } else if (seg.phase === 'traceIntro') {
    hideTargetGuide();
    hideTraceOverlay();
    hideChorusOverlay();
    currentCommand = null;
    commandJudged = true;
    showPhaseBanner('✦ TRACE TIME ✦', '形をなぞってね', 'ハートやダイヤをなぞってキラキラさせよう！', false);
    sfx.playAppear();
  } else if (seg.phase === 'trace') {
    hidePhaseBanner();
    hideTargetGuide();
    hideChorusOverlay();
    currentCommand = null;
    commandJudged = true;
    traceSectionBaseScore = 0;
    traceSectionCleared = false;
    traceShapesClearedInSection = 0;
    traceSectionEndedEarly = false;
    traceShapeIndex = 0;
    startTraceShape(traceShapeIndex);
    sfx.playStart();
  } else if (seg.phase === 'chorusIntro') {
    hideTraceOverlay();
    hideTargetGuide();
    hideChorusOverlay();
    currentCommand = null;
    commandJudged = true;
    const isHoriz = seg.direction === 'horizontal';
    showPhaseBanner(
      '★ CHORUS LIVE ★',
      'さぁ！もりあがっていくよー！！',
      isHoriz ? '横からくるノーツに合わせよう！' : '上からくるノーツに合わせよう！',
      true
    );
    expression = 'happy';
    drawFace();
    jumpBoost = 1.1;
    sparkleBurst = 1.15;
    sfx.playAppear();
  } else if (seg.phase === 'chorus') {
    hidePhaseBanner();
    hideTraceOverlay();
    hideTargetGuide();
    currentCommand = null;
    commandJudged = true;
    startChorus(seg.eventId);
    sfx.playStart();
    sparkleBurst = 1.2;
    if (window.LiveStage3D) window.LiveStage3D.triggerBurst(1.3);
  } else if (seg.phase === 'outro') {
    hidePhaseBanner();
    hideTraceOverlay();
    hideChorusOverlay();
    hideTargetGuide();
    currentCommand = null;
    commandJudged = true;
    expression = 'happy';
    drawFace();
    sparkleBurst = 1.0;
    if (window.LiveStage3D) window.LiveStage3D.triggerBurst(1.1);
  }
}

function resetScore() {
  clearTimeout(nextCommandTimer);
  score = 0;
  baseScore = 0;
  emittedNormalCount = 0;
  traceSectionBaseScore = 0;
  traceSectionCleared = false;
  combo = 0;
  maxCombo = 0;
  successCount = 0;
  missCount = 0;
  currentCommand = null;
  commandJudged = true;
  lastCommandKey = '';
  livePhase = '';
  currentSegment = null;
  currentSegmentKey = '';
  liveElapsedSec = 0;
  hideTraceOverlay();
  hideChorusOverlay();
  hidePhaseBanner();
  comboCardEl.classList.remove('hot');
  timeCardEl.classList.remove('urgent');
  updateHud(liveTimeline.gameSeconds);
}

function updateHud(secondsLeft) {
  const ceilLeft = Math.max(0, Math.ceil(secondsLeft));
  scoreEl.textContent = score;
  comboEl.textContent = combo;
  timeEl.textContent = ceilLeft;
  timeCardEl.classList.toggle('urgent', mode === 'playing' && ceilLeft <= 10);
}

const INTRO_WHITEOUT_IN_MS = 280;
const INTRO_WHITEOUT_HOLD_MS = 1000;
const INTRO_ZOOM_MS = 4000;
const INTRO_TITLE_SHOW_DELAY_MS = 550;
const INTRO_OPEN_EYE_MS = 450;

const KANSEI_AUDIO_SRC = 'sounds/kansei.mp3';
const KANSEI_TARGET_VOLUME = 0.85;
const kanseiAudio = new Audio(KANSEI_AUDIO_SRC);
kanseiAudio.preload = 'auto';
kanseiAudio.loop = false;
kanseiAudio.volume = 0;
let kanseiTargetVol = 0;
let kanseiCurrentVol = 0;

function startKanseiAudio() {
  kanseiCurrentVol = KANSEI_TARGET_VOLUME;
  kanseiTargetVol = KANSEI_TARGET_VOLUME;
  kanseiAudio.pause();
  try {
    kanseiAudio.currentTime = 0;
  } catch (e) {}
  kanseiAudio.volume = KANSEI_TARGET_VOLUME;
  kanseiAudio.play().catch(err => {
    console.warn('歓声SEの再生に失敗', err);
  });
}

function stopKanseiAudio(smooth = true) {
  kanseiTargetVol = 0;
  if (!smooth) {
    kanseiCurrentVol = 0;
    kanseiAudio.volume = 0;
    kanseiAudio.pause();
    try {
      kanseiAudio.currentTime = 0;
    } catch (e) {}
  }
}

function updateKanseiFade(dt) {
  if (kanseiTargetVol === 0 && kanseiAudio.paused) {
    if (kanseiCurrentVol !== 0) {
      kanseiCurrentVol = 0;
      kanseiAudio.volume = 0;
    }
    return;
  }
  if (kanseiCurrentVol > kanseiTargetVol) {
    kanseiCurrentVol = Math.max(kanseiTargetVol, kanseiCurrentVol - dt * 2.2);
    kanseiAudio.volume = Math.max(0, Math.min(1, kanseiCurrentVol));
  }
  if (kanseiTargetVol === 0 && kanseiCurrentVol <= 0.001) {
    stopKanseiAudio(false);
  }
}

const COUNTDOWN_STEP_MS = 650;
const COUNTDOWN_CAMERA_CUTS = [
  // 3: 左斜め下からのローアングル（横顔・羽・衣装の下側）
  {
    from: { x: -3.1, y: -0.55, z: 3.8 },
    to:   { x: -2.4, y: -0.32, z: 3.3 },
    lookY: 0.06,
    fov: 42
  },
  // 2: 右斜め後ろ上からのハイアングル（羽・背中・衣装の後ろ姿）
  {
    from: { x: 3.2, y: 1.85, z: -2.1 },
    to:   { x: 2.5, y: 1.50, z: -2.6 },
    lookY: 0.02,
    fov: 44
  },
  // 1: 正面やや下からのクローズアップ・ドリーイン
  {
    from: { x: 0.35, y: -0.20, z: 4.6 },
    to:   { x: 0.0,  y:  0.10, z: 3.7 },
    lookY: 0.04,
    fov: 42
  }
];
let introStage = ''; // '' | 'whiteout' | 'zoom' | 'openEye'
let introZoomStartedAt = 0;
let countdownStep = 0;
let countdownStepStartedAt = 0;
let countdownCameraActive = false;

function waitMs(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function resetCamera3d() {
  camera3d.position.set(0, 0.25, 5.2);
  if (camera3d.fov !== 42) {
    camera3d.fov = 42;
    camera3d.updateProjectionMatrix();
  }
  camera3d.lookAt(0, 0, 0);
}

function applyIntroCamera3d(progress) {
  const p = Math.max(0, Math.min(1, progress));
  const ease = 0.5 - 0.5 * Math.cos(p * Math.PI);
  const cx = 0;
  const cy = 0.28 + (0.08 - 0.28) * ease;
  const cz = 6.2 + (3.15 - 6.2) * ease;
  const fov = 44 + (40 - 44) * ease;
  camera3d.position.set(cx, cy, cz);
  if (Math.abs(camera3d.fov - fov) > 0.05) {
    camera3d.fov = fov;
    camera3d.updateProjectionMatrix();
  }
  camera3d.lookAt(charBaseX, charBaseY + 0.02, 0);
}

function applyCountdownCamera3d(step, progress) {
  const cut = COUNTDOWN_CAMERA_CUTS[step % COUNTDOWN_CAMERA_CUTS.length];
  const p = Math.max(0, Math.min(1, progress));
  const ease = 0.5 - 0.5 * Math.cos(p * Math.PI);
  const cx = cut.from.x + (cut.to.x - cut.from.x) * ease;
  const cy = cut.from.y + (cut.to.y - cut.from.y) * ease;
  const cz = cut.from.z + (cut.to.z - cut.from.z) * ease;
  camera3d.position.set(cx, cy, cz);
  if (Math.abs(camera3d.fov - cut.fov) > 0.05) {
    camera3d.fov = cut.fov;
    camera3d.updateProjectionMatrix();
  }
  camera3d.lookAt(charBaseX, charBaseY + cut.lookY, 0);
}

function hideIntroSongTitle() {
  if (!introSongTitleEl) return;
  introSongTitleEl.classList.remove('show');
  introSongTitleEl.classList.add('hidden');
}

async function startSongIntro(characterId, song) {
  if (mode === 'intro' || mode === 'countdown' || mode === 'playing') return;
  stopKanseiAudio(false);
  mode = 'intro';
  introStage = 'whiteout';
  introZoomStartedAt = 0;
  document.body.classList.remove('mode-result', 'mode-setup');
  document.body.classList.add('mode-intro');
  hideTargetGuide();
  hideIntroSongTitle();

  if (introWhiteoutEl) {
    introWhiteoutEl.classList.remove('clearing');
    void introWhiteoutEl.offsetWidth;
    introWhiteoutEl.classList.add('active');
  }

  await waitMs(INTRO_WHITEOUT_IN_MS);

  // 真っ白になったタイミングで画面を切り替え、まいまいを中央で目を閉じて待機させる
  hideSongSelectOverlay();
  hideConfirmOverlay();
  clearConfetti();
  selectCharacter(characterId, false, selectedCostumeCard);
  charBaseX = 0;
  charBaseY = -0.05;
  charScale = 1.32;
  appearProgress = 1;
  jumpBoost = 0;
  sparkleBurst = 0;
  expression = 'normal';
  isBlinking = true;
  blinkTimer = 99;
  drawFace();

  if (introSongTitleTextEl) {
    introSongTitleTextEl.textContent = song ? song.title : '';
  }

  await waitMs(INTRO_WHITEOUT_HOLD_MS);

  // 白が明けて4秒かけてゆっくりズームイン（歓声再生開始）
  introStage = 'zoom';
  introZoomStartedAt = performance.now();
  startKanseiAudio();
  if (introWhiteoutEl) {
    introWhiteoutEl.classList.remove('active');
    introWhiteoutEl.classList.add('clearing');
  }

  await waitMs(INTRO_TITLE_SHOW_DELAY_MS);
  if (introSongTitleEl && mode === 'intro') {
    introSongTitleEl.classList.remove('hidden');
    void introSongTitleEl.offsetWidth;
    introSongTitleEl.classList.add('show');
  }

  await waitMs(Math.max(0, INTRO_ZOOM_MS - INTRO_TITLE_SHOW_DELAY_MS));

  // ズーム完了：曲タイトルを消し、目を開け、歓声をフェードアウトしてからカウントダウンへ
  hideIntroSongTitle();
  stopKanseiAudio(true);
  if (introWhiteoutEl) {
    introWhiteoutEl.classList.remove('active', 'clearing');
  }
  introStage = 'openEye';
  isBlinking = false;
  blinkTimer = 2.4;
  expression = 'happy';
  drawFace();
  jumpBoost = 0.35;
  sparkleBurst = 0.72;
  if (window.LiveStage3D) window.LiveStage3D.triggerBurst(0.7);

  await waitMs(INTRO_OPEN_EYE_MS);
  stopKanseiAudio(false);
  introStage = '';
  document.body.classList.remove('mode-intro');
  startCountdown(characterId);
}

async function startCountdown(characterId) {
  if (mode === 'countdown' || mode === 'playing') return;
  stopPreviewFade(false);
  stopKanseiAudio(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  hideIntroSongTitle();
  document.body.classList.remove('mode-result', 'mode-intro');
  clearConfetti();
  selectCharacter(characterId, !characterVisible, selectedCostumeCard);
  mode = 'countdown';
  charBaseX = 0;
  charBaseY = -0.08;
  charScale = 1.38;
  countdownStep = 0;
  countdownStepStartedAt = performance.now();
  resetScore();
  isBlinking = false;
  blinkTimer = 2.4;
  expression = 'happy';
  drawFace();
  hideTargetGuide();
  setStatus('カードを持ったまま待ってね。曲が始まったら、光るカード枠へカードを動かしてください。');

  const cd = $('countdown');
  const counts = ['3', '2', '1'];
  cd.classList.remove('hidden');
  for (let i = 0; i < counts.length; i++) {
    countdownStep = i;
    countdownStepStartedAt = performance.now();
    cd.textContent = counts[i];
    sfx.playCountdown();
    await waitMs(COUNTDOWN_STEP_MS);
  }
  cd.classList.add('hidden');
  startPlaying();
}

async function startPlaying() {
  mode = 'playing';
  quitBtnEl.classList.remove('hidden');
  sfx.playStart();
  if (selectedSong && selectedSong.src && (!bgm.src || !bgm.src.includes(encodeURI(selectedSong.src).replace(/%20/g, ' ')) && !bgm.currentSrc.endsWith(selectedSong.src))) {
    prepareBgmForSong(selectedSong);
  }
  bgm.loop = false;
  bgm.volume = 1;
  bgm.currentTime = 0;
  if (Number.isFinite(bgm.duration) && bgm.duration > 0) {
    applyLiveTimeline(bgm.duration);
  }
  try {
    await bgm.play();
  } catch (err) {
    console.warn('BGM再生に失敗', err);
    setStatus('曲の再生がブロックされました。画面を一度クリックしてください。');
  }
  liveStartedAt = performance.now();
  liveElapsedSec = 0;
  livePhase = '';
  currentSegment = null;
  currentSegmentKey = '';
  const initialSeg = SONG_DATA.findSegmentAt(liveTimeline, 0);
  setLiveSegment(initialSeg);
}

function nextCommand() {
  if (mode !== 'playing' || livePhase !== 'normal' || !currentSegment) return;
  // 現在の通常区間終了まで1秒未満なら新規コマンドを出さない
  if (currentSegment.end - liveElapsedSec < 1.0) {
    currentCommand = null;
    commandJudged = true;
    hideTargetGuide();
    return;
  }
  let cmd;
  do {
    cmd = COMMANDS[Math.floor(Math.random() * COMMANDS.length)];
  } while (cmd.key === lastCommandKey);
  lastCommandKey = cmd.key;
  currentCommand = cmd;
  commandStartedAt = liveElapsedSec;
  commandJudged = false;
  emittedNormalCount += 1;
  showTargetGuide(cmd.x, cmd.y, cmd.arrow);
  chooseCharacterSpot(true);
}

function judgeCommand(nowSec) {
  if (mode !== 'playing' || livePhase !== 'normal' || !currentCommand || commandJudged) return;
  const fresh = debugMode || performance.now() - marker.lastSeenAt < CONFIG.markerLostGraceMs;
  if (fresh && currentCommand.test(marker)) {
    commandJudged = true;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    successCount += 1;
    addActionScore(SONG_DATA.SCORE_WEIGHTS.normalCommand, true);
    jumpBoost = 1;
    sparkleBurst = 1;
    if (window.LiveStage3D) window.LiveStage3D.triggerBurst(combo >= 5 ? 1.15 : 0.85);
    sfx.playSuccess(combo);
    comboCardEl.classList.remove('hot');
    void comboCardEl.offsetWidth;
    if (combo >= 2) comboCardEl.classList.add('hot');
    targetGuideEl.classList.add('success');
    showFeedback(combo >= 5 ? 'パーフェクト！ ★' : 'グレート！ ♪', true);
    clearTimeout(nextCommandTimer);
    nextCommandTimer = setTimeout(() => {
      if (mode === 'playing' && livePhase === 'normal') nextCommand();
    }, liveTimeline.commandGapMs);
    return;
  }
  if (nowSec - commandStartedAt >= CONFIG.instructionSeconds) {
    commandJudged = true;
    combo = 0;
    missCount += 1;
    sfx.playMiss();
    comboCardEl.classList.remove('hot');
    targetGuideEl.classList.add('miss');
    showFeedback('ナイストライ！', false);
    clearTimeout(nextCommandTimer);
    nextCommandTimer = setTimeout(() => {
      if (mode === 'playing' && livePhase === 'normal') nextCommand();
    }, liveTimeline.commandGapMs);
  }
}

// 途中終了でも公平な理論値（未消化の通常区間時間分を見込み加算）
function calcRemainingNormalSecondsAt(elapsedSec) {
  let rem = 0;
  const segs = liveTimeline.segments || [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (s.phase !== 'normal') continue;
    if (s.end <= elapsedSec) continue;
    const from = Math.max(elapsedSec, s.start);
    rem += Math.max(0, s.end - from);
  }
  return rem;
}

function calcExpectedTotals() {
  const avgCmdSec = CONFIG.instructionSeconds + liveTimeline.commandGapMs / 1000;
  const remNormalSec = calcRemainingNormalSecondsAt(liveElapsedSec);
  const estRemainingNormal = remNormalSec > 1.0 ? Math.ceil(remNormalSec / avgCmdSec) : 0;
  const totalNormalExpected = emittedNormalCount + estRemainingNormal;

  const traceMax = liveTimeline.traceCount * SONG_DATA.SCORE_WEIGHTS.traceMaxPerSection;
  const chorusMax = liveTimeline.totalChorusNotes * SONG_DATA.SCORE_WEIGHTS.chorusNote;
  const normalMax = totalNormalExpected * SONG_DATA.SCORE_WEIGHTS.normalCommand;
  const maxBaseScore = Math.max(100, traceMax + chorusMax + normalMax);

  const totalNotes = Math.max(1, totalNormalExpected + liveTimeline.traceCount + liveTimeline.totalChorusNotes);
  return { maxBaseScore, totalNotes };
}

function calcStarEvaluation() {
  const { maxBaseScore, totalNotes } = calcExpectedTotals();
  const achievementPct = SONG_DATA.calcAchievementPercent(baseScore, maxBaseScore, maxCombo, totalNotes);
  const stars = SONG_DATA.calcStarsFromAchievement(achievementPct);
  return { stars, achievementPct, maxBaseScore };
}

function getStarRankText(stars) {
  if (stars >= 10) return '✦ 伝説のトップアイドル！ ✦';
  if (stars >= 8) return '★ スーパーアイドル！ ★';
  if (stars >= 6) return '♪ きらきらアイドル！ ♪';
  if (stars >= 4) return '♥ すてきなライブ！ ♥';
  return '次はもっときらきらを目指そう！';
}

function animateNumber(el, targetValue, durationMs, suffix = '') {
  const startAt = performance.now();
  function step(now) {
    if (mode !== 'result') return;
    const p = Math.min(1, (now - startAt) / durationMs);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(targetValue * eased) + suffix;
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function runResultPresentation(stars, achievementPct) {
  clearResultTimers();
  clearConfetti();
  resultRevealed = false;
  resultStarsCount = stars;

  resultPanelEl.classList.remove('revealed');
  starRatingBoxEl.classList.remove('revealed');
  resultTitleEl.textContent = 'けっかはっぴょう！';
  resultStarLabelEl.classList.remove('show');
  resultRankEl.classList.remove('show');
  resultStarLabelEl.textContent = '';
  resultRankEl.textContent = '';

  resultStarsEl.innerHTML = '';
  const starNodes = [];
  for (let i = 0; i < 10; i++) {
    const el = document.createElement('span');
    el.className = 'rateStar';
    el.textContent = '★';
    resultStarsEl.appendChild(el);
    starNodes.push(el);
  }

  resultTextEl.innerHTML =
    '<div class="rStatCard highlight"><span class="rStatLabel">SCORE</span><span class="rStatValue" id="rScoreVal">0</span></div>' +
    '<div class="rStatCard"><span class="rStatLabel">MAX COMBO</span><span class="rStatValue" id="rComboVal">0</span></div>' +
    '<div class="rStatCard"><span class="rStatLabel">SUCCESS</span><span class="rStatValue" id="rSuccessVal">0回</span></div>' +
    '<div class="rStatCard"><span class="rStatLabel">NICE TRY</span><span class="rStatValue" id="rMissVal">0回</span></div>' +
    '<div class="rStatCard achievement"><span class="rStatLabel">達成率</span><span class="rStatValue" id="rRateVal">0%</span></div>';

  // Step 1: スコア類のカウントアップ
  resultStarTimers.push(setTimeout(() => {
    if (mode !== 'result') return;
    animateNumber($('rScoreVal'), score, 720);
    animateNumber($('rComboVal'), maxCombo, 650);
    animateNumber($('rSuccessVal'), successCount, 650, '回');
    animateNumber($('rMissVal'), missCount, 650, '回');
    animateNumber($('rRateVal'), achievementPct, 780, '%');
  }, 420));

  // Step 2: 星を1つずつ丁寧に点灯（キャラも小さく喜んでジャンプ）
  const starStartDelay = 1200;
  const starInterval = 260;
  for (let i = 0; i < stars; i++) {
    resultStarTimers.push(setTimeout(() => {
      if (mode !== 'result') return;
      starNodes[i].classList.add('lit');
      sfx.playStarPop(i);
      jumpBoost = Math.max(jumpBoost, 0.52);
      sparkleBurst = Math.max(sparkleBurst, 0.55);
    }, starStartDelay + i * starInterval));
  }

  // Step 3: タメを置いてフィナーレ（ランク発表＋大喜びダンス＋紙吹雪）
  const revealDelay = starStartDelay + stars * starInterval + 380;
  resultStarTimers.push(setTimeout(() => {
    if (mode !== 'result') return;
    resultRevealed = true;
    resultPanelEl.classList.add('revealed');
    starRatingBoxEl.classList.add('revealed');
    resultTitleEl.textContent = selectedCharacter.name + ' と大成功！';
    resultStarLabelEl.textContent = '★ ' + stars + ' / 10（' + achievementPct + '%）';
    resultRankEl.textContent = getStarRankText(stars);
    resultStarLabelEl.classList.add('show');
    resultRankEl.classList.add('show');
    sfx.playResultReveal(stars);
    jumpBoost = 1.25;
    sparkleBurst = 1.3;
    confettiActive = true;
    spawnConfettiBurst(60 + stars * 8);
  }, revealDelay));
}

function finishGame() {
  clearTimeout(nextCommandTimer);
  stopPreviewFade(false);
  hideSongSelectOverlay();
  mode = 'result';
  quitBtnEl.classList.add('hidden');
  document.body.classList.add('mode-result');
  bgm.loop = false;
  bgm.pause();
  sfx.playFinish();
  expression = 'happy';
  drawFace();
  hideTargetGuide();
  hideTraceOverlay();
  hideChorusOverlay();
  hidePhaseBanner();
  comboCardEl.classList.remove('hot');
  timeCardEl.classList.remove('urgent');

  resultPanelEl.classList.remove('hidden');
  const { stars, achievementPct } = calcStarEvaluation();
  runResultPresentation(stars, achievementPct);
  setStatus('もう1回遊ぶ場合は「もう1回ライブ」を押して、カードをカメラに見せてください。');
}

/* ---------------- 印刷用カード & 開発者用一覧 ----------------
   描画本体は cardView.js（window.CardView）へ分離。 */
function printCards() {
  window.CardView.openPrintSelector();
}

function openDevCatalog() {
  if (mode !== 'idle') return;
  window.CardView.buildDevCatalog();
  mode = 'devCatalog';
  document.body.classList.add('mode-dev-catalog');
  $('startPanel').classList.add('hidden');
  if (devCatalogOverlayEl) devCatalogOverlayEl.classList.remove('hidden');
  window.CardView.renderDevCatalogPreviews(performance.now() / 1000);
}

function closeDevCatalog() {
  if (mode !== 'devCatalog') return;
  mode = 'idle';
  document.body.classList.remove('mode-dev-catalog');
  if (devCatalogOverlayEl) devCatalogOverlayEl.classList.add('hidden');
  $('startPanel').classList.remove('hidden');
}

/* ---------------- 入力・ボタン ---------------- */
$('startCameraBtn').addEventListener('click', () => {
  sfx.unlock();
  sfx.playButton();
  startCamera();
});
$('printBtn').addEventListener('click', () => {
  sfx.unlock();
  sfx.playButton();
  printCards();
});
if (devCatalogCloseBtnEl) {
  devCatalogCloseBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    closeDevCatalog();
  });
}
$('resultTitleBtn').addEventListener('click', () => {
  sfx.unlock();
  sfx.playButton();
  clearResultTimers();
  clearConfetti();
  stopPreviewFade(false);
  resultRevealed = false;
  hideConfirmOverlay();
  hideSongSelectOverlay();
  hideTraceOverlay();
  hideChorusOverlay();
  hidePhaseBanner();
  bgm.loop = false;
  bgm.pause();
  bgm.currentTime = 0;
  document.body.classList.remove('mode-result', 'mode-setup');
  resultPanelEl.classList.add('hidden');
  if (cameraSetupPanelEl) cameraSetupPanelEl.classList.add('hidden');
  quitBtnEl.classList.add('hidden');
  hideTargetGuide();
  hideCharacter();
  marker.candidateId = null;
  mode = 'idle';
  $('startPanel').classList.remove('hidden');
  setStatus('「カメラ設定」で調整するか、「ゲームスタート」を押してね。');
});
$('againBtn').addEventListener('click', () => {
  sfx.unlock();
  sfx.playButton();
  clearResultTimers();
  clearConfetti();
  stopPreviewFade(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  hideTraceOverlay();
  hideChorusOverlay();
  hidePhaseBanner();
  resultRevealed = false;
  document.body.classList.remove('mode-result');
  resultPanelEl.classList.add('hidden');
  if (debugMode) {
    startCountdown(selectedCharacter.id);
  } else {
    hideCharacter();
    mode = 'scanning';
    marker.candidateId = null;
    showTargetGuide(0.5, 0.5, '◇');
    setStatus('マーカーが映るようにカードを持って、中央の枠に合わせてください。');
  }
});

if (charConfirmOverlayEl) {
  charConfirmOverlayEl.addEventListener('click', () => {
    confirmCharacterStart();
  });
}

if (confirmBackBtnEl) {
  confirmBackBtnEl.addEventListener('click', e => {
    e.stopPropagation();
    sfx.unlock();
    sfx.playButton();
    returnToCharacterScan();
  });
}

if (songBackToCharBtnEl) {
  songBackToCharBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    returnToCharacterScan();
  });
}

if (songPlayBtnEl) {
  songPlayBtnEl.addEventListener('click', () => {
    startSelectedSong();
  });
}

if (songCancelBtnEl) {
  songCancelBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    closeSongConfirmModal();
  });
}

if (songConfirmModalEl) {
  songConfirmModalEl.addEventListener('click', e => {
    if (e.target === songConfirmModalEl) {
      sfx.unlock();
      sfx.playButton();
      closeSongConfirmModal();
    }
  });
}

quitBtnEl.addEventListener('click', () => {
  sfx.unlock();
  if (mode !== 'playing') return;
  sfx.playButton();
  finishGame();
});

document.addEventListener('click', () => {
  sfx.unlock();
  if (mode === 'playing' && bgm.paused) bgm.play().catch(() => {});
});

const keyState = {};
addEventListener('keydown', e => {
  sfx.unlock();
  if (!e.repeat && e.key === '9') {
    if (mode === 'idle') {
      e.preventDefault();
      openDevCatalog();
      return;
    }
    if (mode === 'devCatalog') {
      e.preventDefault();
      closeDevCatalog();
      return;
    }
  }
  if (!e.repeat && e.key === 'Escape' && window.CardView && typeof window.CardView.isPrintSelectorOpen === 'function' && window.CardView.isPrintSelectorOpen()) {
    e.preventDefault();
    window.CardView.closePrintSelector();
    return;
  }
  if (mode === 'devCatalog' && !e.repeat && e.key === 'Escape') {
    e.preventDefault();
    if (window.CardView && typeof window.CardView.isDevCardZoomOpen === 'function' && window.CardView.isDevCardZoomOpen()) {
      window.CardView.closeDevCardZoom();
      return;
    }
    closeDevCatalog();
    return;
  }
  if (mode === 'confirm' && !e.repeat && (e.key === 'Enter' || e.code === 'Space' || e.key === ' ')) {
    e.preventDefault();
    confirmCharacterStart();
    return;
  }
  if (mode === 'songSelect' && !e.repeat && (e.key === 'Enter' || e.code === 'Space' || e.key === ' ')) {
    e.preventDefault();
    const modalOpen = songConfirmModalEl && !songConfirmModalEl.classList.contains('hidden');
    if (modalOpen) {
      if (performance.now() - songConfirmOpenedAt >= 200) {
        startSelectedSong();
      }
    } else if (performance.now() - songSelectEnteredAt >= 250) {
      const song = SONGS[focusedSongIndex] || SONGS[0];
      if (song) {
        sfx.playButton();
        openSongConfirmModal(song);
      }
    }
    return;
  }
  if (!debugMode) return;
  keyState[e.key] = true;
  if (e.key.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => { keyState[e.key] = false; });

function updateDebugMarker() {
  if (!debugMode) return;
  let x = 0.5;
  let y = 0.5;
  if (keyState.ArrowLeft) x = 0.2;
  if (keyState.ArrowRight) x = 0.8;
  if (keyState.ArrowUp) y = 0.2;
  if (keyState.ArrowDown) y = 0.8;
  marker.x += (x - marker.x) * 0.35;
  marker.y += (y - marker.y) * 0.35;
  marker.visible = true;
  marker.lastSeenAt = performance.now();
}

/* ---------------- 描画ループ ---------------- */
let lastFrameAt = performance.now();
let lastStage3dActive = null;
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
  lastFrameAt = now;

  updatePreviewFade(dt);
  updateKanseiFade(dt);
  detectMarker(now);
  if (mode === 'scanning' && marker.candidateId !== null &&
      performance.now() - marker.lastSeenAt >= CONFIG.markerLostGraceMs) {
    marker.candidateId = null;
  } else if (mode === 'confirm' && marker.costumeCandidateId !== null &&
      performance.now() - marker.lastSeenAt >= CONFIG.markerLostGraceMs) {
    marker.costumeCandidateId = null;
  }
  updateDebugMarker();
  drawCameraOverlay();

  const t = now / 1000;
  if (mode === 'devCatalog') {
    window.CardView.renderDevCatalogPreviews(t);
  }
  updateAndDrawConfetti(dt, t);

  const rawBpm = getCurrentBpm();
  const danceBpm = rawBpm > 145 ? rawBpm * 0.5 : rawBpm;
  let beatPhase = t * danceBpm / 60;
  let rawBeatPhase = t * rawBpm / 60;

  if (mode === 'playing') {
    liveElapsedSec = (now - liveStartedAt) / 1000;
    const elapsedBeat = Math.max(0, liveElapsedSec - CONFIG.firstBeatOffset);
    beatPhase = elapsedBeat * danceBpm / 60;
    rawBeatPhase = elapsedBeat * rawBpm / 60;
    const left = liveTimeline.gameSeconds - liveElapsedSec;
    updateHud(left);

    const seg = SONG_DATA.findSegmentAt(liveTimeline, liveElapsedSec);
    if (seg.key !== currentSegmentKey) {
      setLiveSegment(seg);
    }

    if (livePhase === 'normal') {
      if (currentCommand && !commandJudged) {
        const progress = Math.min(1, Math.max(0,
          (liveElapsedSec - commandStartedAt) / CONFIG.instructionSeconds));
        timingRingEl.style.transform = 'scale(' + (1.28 - progress * 0.28) + ')';
      }
      judgeCommand(liveElapsedSec);
    } else if (livePhase === 'traceIntro' || livePhase === 'chorusIntro') {
      const remain = Math.max(1, Math.ceil(seg.end - liveElapsedSec));
      if (remain !== lastBannerCount) {
        lastBannerCount = remain;
        if (phaseBannerCountEl) phaseBannerCountEl.textContent = String(remain);
        sfx.playCountdown();
      }
    } else if (livePhase === 'trace') {
      updateTrace();
    } else if (livePhase === 'chorus') {
      updateChorus(liveElapsedSec);
    }

    if (left <= 0) finishGame();
    if (livePhase === 'outro') {
      statusEl.style.opacity = '0';
    } else if (!debugMode && performance.now() - marker.lastSeenAt >= CONFIG.markerLostGraceMs) {
      setStatus('カードが見えていません。マーカーをカメラに向けてね。');
    } else {
      statusEl.style.opacity = '0';
    }
  }

  const introProgress = mode === 'intro'
    ? (introStage === 'openEye'
      ? 1
      : (introStage === 'zoom' && introZoomStartedAt > 0
        ? Math.min(1, Math.max(0, (now - introZoomStartedAt) / INTRO_ZOOM_MS))
        : 0))
    : 0;

  const countdownStepProgress = mode === 'countdown'
    ? Math.min(1, Math.max(0, (now - countdownStepStartedAt) / COUNTDOWN_STEP_MS))
    : 0;

  if (mode === 'intro' || mode === 'countdown') {
    countdownCameraActive = true;
  } else if (countdownCameraActive) {
    resetCamera3d();
    countdownCameraActive = false;
  }

  const stage3dActive = mode === 'confirm' || mode === 'songSelect' || mode === 'intro' || mode === 'countdown' || mode === 'playing';
  if (stage3dActive !== lastStage3dActive) {
    lastStage3dActive = stage3dActive;
    document.body.classList.toggle('mode-stage3d', stage3dActive);
  }
  updateCameraMask(stage3dActive, now);
  if (window.LiveStage3D) {
    let stagePhase = livePhase;
    if (livePhase === 'traceIntro') stagePhase = 'interval1';
    else if (livePhase === 'chorusIntro') stagePhase = 'interval2';
    else if (livePhase === 'chorus') stagePhase = 'normal2';
    window.LiveStage3D.update({
      active: stage3dActive,
      dt,
      t,
      beatPhase,
      rawBeatPhase,
      phase: stagePhase,
      rawPhase: livePhase,
      mode,
      character: selectedCharacter,
      introProgress,
      countdownStep,
      countdownStepProgress
    });
  }

  if (maimai && characterVisible) {
    const isIntroFocusing = mode === 'intro' && introStage !== 'openEye';
    if (!isIntroFocusing) {
      blinkTimer -= dt;
      if (blinkTimer <= 0) {
        isBlinking = !isBlinking;
        blinkTimer = isBlinking ? 0.11 : 2.2 + Math.random() * 2.5;
        drawFace();
      }
    }

    appearProgress = Math.min(1, appearProgress + dt * 3.2);
    const popEase = appearProgress >= 1
      ? 1
      : 1 + Math.pow(appearProgress - 1, 3) * 2.2 + Math.pow(appearProgress - 1, 2) * 1.2;
    const appearScale = Math.max(0.01, popEase);

    let goalX = 0;
    let goalY = -0.18;
    let goalScale = 1.42;

    if (mode === 'scanning') {
      const p = normalizedToWorld(0.80, 0.54);
      goalX = p.x;
      goalY = p.y;
      goalScale = 1.15;
    } else if (mode === 'intro') {
      goalX = 0;
      goalY = -0.05;
      goalScale = 1.32;
    } else if (mode === 'countdown') {
      goalX = 0;
      goalY = -0.08;
      goalScale = 1.38;
    } else if (mode === 'confirm') {
      const gapRect = confirmCharGapEl ? confirmCharGapEl.getBoundingClientRect() : null;
      if (gapRect && gapRect.width > 0 && gapRect.height > 0) {
        const p = viewportToWorld(
          gapRect.left + gapRect.width * 0.5,
          gapRect.top + gapRect.height * 0.58
        );
        goalX = p.x;
        goalY = p.y;
        goalScale = Math.min(1.62, Math.max(1.02, gapRect.height / 180));
      } else {
        goalX = 0;
        goalY = 0.12;
        goalScale = 1.42;
      }
    } else if (mode === 'songSelect') {
      const p = normalizedToWorld(0.75, 0.54);
      goalX = p.x;
      goalY = p.y;
      goalScale = 1.32;
    } else if (mode === 'playing') {
      if (livePhase === 'outro') {
        const p = normalizedToWorld(0.5, 0.52);
        goalX = p.x;
        goalY = p.y;
        goalScale = 1.46;
      } else if (livePhase === 'chorusIntro') {
        const hopT = liveElapsedSec * 3.8;
        const nx = 0.5 + Math.sin(hopT * 1.05) * 0.34;
        const ny = 0.66 - Math.abs(Math.sin(hopT)) * 0.36;
        const p = normalizedToWorld(nx, ny);
        goalX = p.x;
        goalY = p.y;
        goalScale = 1.24;
      } else if (livePhase === 'chorus') {
        const isHoriz = activeChorusState && activeChorusState.direction === 'horizontal';
        const p = isHoriz ? normalizedToWorld(0.88, 0.80) : normalizedToWorld(0.91, 0.36);
        goalX = p.x;
        goalY = p.y;
        goalScale = 0.74;
      } else if (livePhase === 'trace' || livePhase === 'traceIntro') {
        const p = normalizedToWorld(0.88, 0.68);
        goalX = p.x;
        goalY = p.y;
        goalScale = 0.88;
      } else {
        const spot = STAGE_SPOTS[currentSpotIndex] || STAGE_SPOTS[0];
        const p = normalizedToWorld(spot.x, spot.y);
        goalX = p.x;
        goalY = p.y;
        goalScale = 1.16;
      }
    } else if (mode === 'result') {
      const gapRect = resultStageGapEl.getBoundingClientRect();
      if (gapRect.width > 0 && gapRect.height > 0) {
        const p = viewportToWorld(
          gapRect.left + gapRect.width * 0.5,
          gapRect.top + gapRect.height * 0.58
        );
        goalX = p.x;
        goalY = p.y;
        goalScale = Math.min(1.55, Math.max(0.95, gapRect.height / 185));
      } else {
        goalX = 0;
        goalY = -0.22;
        goalScale = 1.45;
      }
    }

    const isChorusIntro = mode === 'playing' && livePhase === 'chorusIntro';
    const moveLerp = 1 - Math.exp(-dt * (isChorusIntro ? 11.0 : (mode === 'playing' ? 5.2 : 4.5)));
    const prevX = charBaseX;
    charBaseX += (goalX - charBaseX) * moveLerp;
    charBaseY += (goalY - charBaseY) * moveLerp;
    charScale += (goalScale - charScale) * moveLerp;
    charVelX = Math.max(-4, Math.min(4, (charBaseX - prevX) / Math.max(0.001, dt)));

    const bounce = isIntroFocusing ? 0 : Math.abs(Math.sin(Math.PI * beatPhase));
    jumpBoost = Math.max(0, jumpBoost - dt * (mode === 'result' ? 1.8 : 2.4));
    sparkleBurst = Math.max(0, sparkleBurst - dt * (mode === 'result' ? 1.15 : 1.9));

    const isCelebrate = mode === 'result' && resultRevealed;
    const isPreviewDancing = mode === 'songSelect' && previewTargetVol > 0;
    const danceAmount = isIntroFocusing
      ? 0
      : (isCelebrate ? 1.35 : (mode === 'playing' ? (isChorusIntro ? 1.45 : (livePhase === 'outro' || livePhase === 'chorus' ? 1.2 : 1)) : (mode === 'confirm' ? 0.72 : (isPreviewDancing ? 0.85 : 0.45))));
    const celebrateHop = isCelebrate
      ? Math.pow(Math.abs(Math.sin(t * 5.2)), 1.4) * 0.42
      : (isChorusIntro ? Math.abs(Math.sin(t * 7.6)) * 0.28 : 0);

    const introBreath = isIntroFocusing ? Math.sin(t * 2.1) * 0.045 : 0;
    const danceOffsetX = Math.sin(beatPhase * Math.PI) * 0.12 * danceAmount;
    const danceOffsetY = bounce * 0.22 * danceAmount + jumpBoost * 0.36 + celebrateHop + introBreath;
    maimai.position.x = charBaseX + danceOffsetX;
    maimai.position.y = charBaseY + danceOffsetY;
    maimai.rotation.z = isIntroFocusing ? 0 : (Math.sin(beatPhase * Math.PI * 2) * 0.1 * danceAmount - charVelX * 0.055);
    maimai.rotation.y = isIntroFocusing ? 0 : (Math.sin(beatPhase * Math.PI) * 0.24 * danceAmount + charVelX * 0.08);

    const beatInBar = Math.floor(beatPhase) % 8;
    if (mode === 'playing' && beatInBar === 7) {
      const spin = beatPhase - Math.floor(beatPhase);
      maimai.rotation.y += spin * Math.PI * 2;
    } else if (isCelebrate) {
      const cycle = t % 2.4;
      if (cycle < 0.72) {
        const p = cycle / 0.72;
        maimai.rotation.y += (1 - Math.pow(1 - p, 2)) * Math.PI * 2;
      }
    }

    const activeScale = charScale * appearScale;
    const squash = isIntroFocusing
      ? 1 + Math.sin(t * 2.1) * 0.02
      : 1 - bounce * 0.07 * Math.min(1.1, danceAmount) + jumpBoost * 0.09;
    maimai.scale.set(activeScale / Math.sqrt(squash), activeScale * squash, activeScale / Math.sqrt(squash));

    const wingSpeed = isIntroFocusing ? 2.4 : (isCelebrate || isChorusIntro ? 18 : (mode === 'playing' ? 13 : (isPreviewDancing ? 11 : 7)));
    const wingAmp = isIntroFocusing ? 0.12 : (isCelebrate || isChorusIntro ? 0.68 : (mode === 'playing' ? 0.5 : (isPreviewDancing ? 0.4 : 0.25)));
    const flap = Math.sin(t * wingSpeed) * wingAmp;
    if (leftWingPivot && rightWingPivot) {
      leftWingPivot.rotation.y = -0.58 + flap * 0.62;
      rightWingPivot.rotation.y = 0.58 - flap * 0.62;
    }
    if (updateOutfit) {
      updateOutfit(t, dt);
    }

    const floorOffset = 0.62 * charScale;
    groundShadow.position.x = maimai.position.x;
    groundShadow.position.y = charBaseY - floorOffset;
    groundShadow.scale.setScalar((activeScale / 1.45) * (1 - bounce * 0.12 * Math.min(1, danceAmount)));
    groundShadow.material.opacity = 0.22 - bounce * 0.05;

    stageRing.position.x = maimai.position.x;
    stageRing.position.y = charBaseY - floorOffset + 0.01;
    const ringScale = (activeScale / 1.45) * (1 + Math.sin(beatPhase * Math.PI * 2) * 0.04 + sparkleBurst * 0.18 + (isCelebrate ? 0.16 : 0));
    stageRing.scale.setScalar(ringScale);
    outerRing.rotation.z = t * (isCelebrate ? 1.5 : 0.55);
    innerRing.rotation.z = -t * (isCelebrate ? 2.1 : 0.8);
    outerRingMat.opacity = isCelebrate ? 0.92 : (mode === 'playing' ? 0.68 + sparkleBurst * 0.25 : 0.48);
    innerRingMat.opacity = isCelebrate ? 0.96 : (mode === 'playing' ? 0.78 : 0.52);

    sparkleGroup.position.set(maimai.position.x, charBaseY, 0);
    sparkleGroup.scale.setScalar(activeScale / 1.32);
    const posAttr = sparkleGeo.attributes.position;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const m = sparkleMeta[i];
      const ang = m.angle + t * m.speed * (isCelebrate ? 1.85 : (mode === 'playing' ? 1.25 : (isIntroFocusing ? 0.42 : 0.65)));
      const rad = m.radius + Math.sin(t * 1.8 + m.phase) * 0.16 + sparkleBurst * 0.55 + (isCelebrate ? 0.2 : 0);
      const py = m.height + Math.sin(t * 2.1 + m.phase) * 0.22 + sparkleBurst * 0.35;
      posAttr.setXYZ(i, Math.cos(ang) * rad, py, Math.sin(ang) * rad * 0.65);
    }
    posAttr.needsUpdate = true;
    sparkleMat.size = (isCelebrate ? 0.44 : 0.30) + Math.sin(t * 5) * 0.03 + sparkleBurst * 0.22;
    sparkleMat.opacity = isCelebrate ? 1 : (mode === 'playing' ? 0.94 : 0.75);
  }

  if (mode === 'intro') {
    applyIntroCamera3d(introProgress);
  } else if (mode === 'countdown') {
    applyCountdownCamera3d(countdownStep, countdownStepProgress);
  }

  renderer.render(scene, camera3d);
}
requestAnimationFrame(animate);

addEventListener('resize', () => {
  camera3d.aspect = innerWidth / innerHeight;
  camera3d.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  resizeConfettiCanvas();
  if (window.LiveStage3D) window.LiveStage3D.resize();
});