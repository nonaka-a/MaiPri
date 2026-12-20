'use strict';

/*
  MaiPri prototype
  - 四角マーカー（4×4）でキャラクターIDとカード位置を読み取る
  - まいまいの見た目は球体＋顔テクスチャ＋羽＋衣装フック
  - アイドル風のステージリング・キラキラ・回避移動・SE・全画面10段階採点・紙吹雪
*/
const CONFIG = {
  bpm: 120,
  firstBeatOffset: 0,
  gameSeconds: 90,
  normal1End: 30,
  interval1End: 35,
  traceEnd: 55,
  interval2End: 60,
  instructionSeconds: 2.2,
  commandsPerSection: 10,
  scanStableMs: 500,
  markerLostGraceMs: 650
};

const SONGS = [
  {
    id: 'you-cant-be-an-idol',
    title: 'アイドルになれない',
    src: 'sounds/bgm_you-canx27t-be-an-idol.mp3',
    previewStart: 35,
    gameSeconds: null
  },
  {
    id: 'you-and-the-future',
    title: 'キミと未来へ',
    src: 'sounds/bgm_you-and-the-future.mp3',
    previewStart: 35,
    gameSeconds: null
  },
  {
    id: 'give-you-my-heart',
    title: '私の心をあげる',
    src: 'sounds/bgm_give-you-my-heart.mp3',
    previewStart: 35,
    gameSeconds: null
  },
  {
    id: 'memories-of-that-summer-day',
    title: 'あの夏の日の記憶',
    src: 'sounds/bgm_memories-of-that-summer-day.mp3',
    previewStart: 35,
    gameSeconds: null
  },
  {
    id: 'i-want-to-tell-you',
    title: '言いたいんだけど',
    src: 'sounds/bgm_i-want-to-tell-you.mp3',
    previewStart: 35,
    gameSeconds: null
  },
  {
    id: 'i-wish-summer-would-come-soon',
    title: '早く夏になればいいのに',
    src: 'sounds/bgm_i-wish-summer-would-come-soon-.mp3',
    previewStart: 35,
    gameSeconds: null
  }
];

const CARD_DATA = window.CardData;
const CHARACTERS = CARD_DATA.CATALOG;

const COMMANDS = [
  { key: 'left',   x: 0.18, y: 0.5,  arrow: '←', test: p => p.x < 0.38 },
  { key: 'right',  x: 0.82, y: 0.5,  arrow: '→', test: p => p.x > 0.62 },
  { key: 'up',     x: 0.5,  y: 0.22, arrow: '↑', test: p => p.y < 0.38 },
  { key: 'down',   x: 0.5,  y: 0.78, arrow: '↓', test: p => p.y > 0.62 },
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

const devCatalogOverlayEl = $('devCatalogOverlay');
const devCatalogGridEl = $('devCatalogGrid');
const devCatalogCountEl = $('devCatalogCount');
const devCatalogCloseBtnEl = $('devCatalogCloseBtn');

let mode = 'idle'; // idle | scanning | confirm | songSelect | countdown | playing | result | setup | devCatalog
let debugMode = false;
let cameraStream = null;
let selectedCharacter = CHARACTERS[0];
let selectedSong = SONGS[0];
let pendingSong = null;
let focusedSongIndex = 0;
let songSelectEnteredAt = 0;
let songConfirmOpenedAt = 0;
let characterVisible = false;
let appearProgress = 0;
let score = 0;
let combo = 0;
let maxCombo = 0;
let successCount = 0;
let missCount = 0;
let currentCommand = null;
let commandStartedAt = 0;
let commandJudged = true;
let lastCommandKey = '';
let normalCommandsDone = 0;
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
  x: 0.5,
  y: 0.5,
  rawX: 0.5,
  rawY: 0.5,
  corners: null,
  lastSeenAt: 0,
  visible: false
};

const CONFETTI_COLORS = ['#ff5ca8', '#ffd452', '#70e1ff', '#b28cff', '#ff99cc', '#fff7a8', '#7cf5b7', '#ffffff'];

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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

function drawFaceOnCanvas(ctx, texture, character, expr = 'normal', blinking = false) {
  if (!ctx || !texture || !character) return;
  const w = 1024;
  const h = 512;
  const c = character;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = c.body;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.49;
  ctx.fillStyle = c.cheek;
  ctx.beginPath();
  ctx.ellipse(cx - 82, cy + 20, 20, 11, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 82, cy + 20, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  const eyeY = cy - 24;
  const eyeOffsetX = 48;
  if (blinking) {
    ctx.strokeStyle = '#330808';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    [-1, 1].forEach(side => {
      ctx.beginPath();
      ctx.arc(cx + side * eyeOffsetX, eyeY + 6, 17, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    });
  } else {
    [-1, 1].forEach(side => {
      const ex = cx + side * eyeOffsetX;
      const eyeRadius = 22;
      const grad = ctx.createLinearGradient(ex, eyeY - eyeRadius, ex, eyeY + eyeRadius);
      grad.addColorStop(0, '#1e0404');
      grad.addColorStop(0.7, '#330808');
      grad.addColorStop(1, '#6b1919');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex - 7, eyeY - 8, expr === 'happy' ? 8.5 : 7, 0, Math.PI * 2);
      ctx.fill();
      if (expr === 'happy') {
        ctx.beginPath();
        ctx.arc(ex + 7, eyeY + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  const mouthY = cy + 20;
  const mouthW = expr === 'happy' ? 66 : 58;
  const mouthH = expr === 'happy' ? 38 : 32;
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#330808';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fillStyle = c.mouth;
  ctx.beginPath();
  ctx.moveTo(cx - mouthW, mouthY);
  ctx.quadraticCurveTo(cx, mouthY + 10, cx + mouthW, mouthY);
  ctx.quadraticCurveTo(cx + mouthW * 0.75, mouthY + mouthH * 1.4, cx, mouthY + mouthH * 1.4);
  ctx.quadraticCurveTo(cx - mouthW * 0.75, mouthY + mouthH * 1.4, cx - mouthW, mouthY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c.tongue;
  ctx.beginPath();
  ctx.ellipse(cx, mouthY + mouthH * 1.25, mouthW * 0.7, mouthH * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  texture.needsUpdate = true;
}

function drawFace() {
  drawFaceOnCanvas(faceCtx, faceTexture, selectedCharacter, expression, isBlinking);
}

function createWingGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.16, 0.16, -0.44, 0.34, -0.68, 0.25);
  shape.bezierCurveTo(-0.80, 0.17, -0.72, -0.02, -0.50, -0.08);
  shape.bezierCurveTo(-0.57, -0.18, -0.45, -0.30, -0.23, -0.20);
  shape.bezierCurveTo(-0.12, -0.14, -0.05, -0.07, 0, -0.07);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 10
  });
  geo.translate(0, 0, -0.0225);
  return geo;
}

// 衣装・アクセサリ差し替え用フック（outfitKey ごとに3Dパーツを追加する）
function attachOutfitParts(group, card) {
  const outfitKey = card && card.outfitKey ? card.outfitKey : 'default';
  if (outfitKey === 'default') return;
  // 今後、衣装キーに応じたリボン・ティアラ・ドレスパーツ等をここに追加する
}

function buildMaimaiModel(card, expr = 'normal', blinking = false) {
  const group = new THREE.Group();

  const fCanvas = document.createElement('canvas');
  fCanvas.width = 1024;
  fCanvas.height = 512;
  const fCtx = fCanvas.getContext('2d');
  const fTexture = new THREE.CanvasTexture(fCanvas);
  fTexture.encoding = THREE.sRGBEncoding;
  drawFaceOnCanvas(fCtx, fTexture, card, expr, blinking);

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 36, 36),
    new THREE.MeshBasicMaterial({ map: fTexture })
  );
  body.rotation.y = -Math.PI / 2;
  group.add(body);

  const outline = new THREE.Mesh(
    new THREE.SphereGeometry(0.6 * 1.075, 32, 32),
    new THREE.MeshBasicMaterial({ color: card.outline, side: THREE.BackSide })
  );
  group.add(outline);

  const wingGeo = createWingGeometry();
  const wingMat = new THREE.MeshToonMaterial({ color: 0xf4f9ff });
  const wingOutlineMat = new THREE.MeshBasicMaterial({ color: 0x465275, side: THREE.BackSide });

  const lWing = new THREE.Group();
  lWing.position.set(-0.14, 0.12, -0.52);
  lWing.add(new THREE.Mesh(wingGeo, wingMat));
  const leftOut = new THREE.Mesh(wingGeo, wingOutlineMat);
  leftOut.scale.set(1.08, 1.08, 1.28);
  lWing.add(leftOut);
  group.add(lWing);

  const rWing = new THREE.Group();
  rWing.position.set(0.14, 0.12, -0.52);
  rWing.scale.x = -1;
  rWing.add(new THREE.Mesh(wingGeo, wingMat));
  const rightOut = new THREE.Mesh(wingGeo, wingOutlineMat);
  rightOut.scale.set(1.08, 1.08, 1.28);
  rWing.add(rightOut);
  group.add(rWing);

  attachOutfitParts(group, card);

  return {
    group,
    faceCanvas: fCanvas,
    faceCtx: fCtx,
    faceTexture: fTexture,
    leftWingPivot: lWing,
    rightWingPivot: rWing
  };
}

function createMaimai() {
  if (maimai) scene.remove(maimai);
  const built = buildMaimaiModel(selectedCharacter, expression, isBlinking);
  maimai = built.group;
  faceCanvas = built.faceCanvas;
  faceCtx = built.faceCtx;
  faceTexture = built.faceTexture;
  leftWingPivot = built.leftWingPivot;
  rightWingPivot = built.rightWingPivot;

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

function selectCharacter(id, withAppearSound = true) {
  const wasHidden = !characterVisible;
  const changedChar = selectedCharacter.id !== id;
  selectedCharacter = CHARACTERS.find(c => c.id === id) || CHARACTERS[0];

  if (wasHidden && (mode === 'scanning' || mode === 'countdown')) {
    const p = normalizedToWorld(0.80, 0.54);
    charBaseX = p.x;
    charBaseY = p.y;
    charScale = 1.15;
  }

  createMaimai();
  characterVisible = true;
  maimai.visible = true;
  groundShadow.visible = true;
  stageRing.visible = true;
  sparkleGroup.visible = true;

  if (wasHidden || changedChar) {
    appearProgress = 0;
    sparkleBurst = 1;
    if (withAppearSound) {
      sfx.playAppear();
    }
  }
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
  const initialSec = Number.isFinite(song.gameSeconds) && song.gameSeconds > 0
    ? song.gameSeconds
    : CONFIG.gameSeconds;
  applyLiveTimeline(initialSec);
}

function startSelectedSong() {
  if (mode !== 'songSelect' || !pendingSong) return;
  sfx.unlock();
  sfx.playButton();
  selectedSong = pendingSong;
  stopPreviewFade(false);
  hideSongSelectOverlay();
  prepareBgmForSong(selectedSong);
  startCountdown(selectedCharacter.id);
}

/* ---------------- カメラとマーカー認識 ----------------
   ArUco系の四角マーカー（黒枠＋内側4×4コード）を自前で検出する。 */
const MARKER_CODES = CARD_DATA.MARKER_CODES;

function rotateCode(bits) {
  const out = new Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[r * 4 + c] = bits[(3 - c) * 4 + r];
  return out;
}

function solveHomography(src, dst) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    if (Math.abs(A[pivot][col]) < 1e-9) return null;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    const d = A[col][col];
    for (let c = col; c < 9; c++) A[col][c] /= d;
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col];
      for (let c = col; c < 9; c++) A[r][c] -= f * A[col][c];
    }
  }
  const h = A.map(row => row[8]);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function applyHomography(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return { x: (H[0] * x + H[1] * y + H[2]) / w, y: (H[3] * x + H[4] * y + H[5]) / w };
}

function detectMarkers(gray, width, height) {
  const integral = new Int32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1] + rowSum;
    }
  }
  const black = new Uint8Array(width * height);
  const R = Math.max(14, Math.round(width / 32));
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(height, y + R + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - R), x1 = Math.min(width, x + R + 1);
      const sum = integral[y1 * (width + 1) + x1] - integral[y0 * (width + 1) + x1]
                - integral[y1 * (width + 1) + x0] + integral[y0 * (width + 1) + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      black[y * width + x] = gray[y * width + x] < mean - 11 ? 1 : 0;
    }
  }

  const labels = new Int32Array(width * height);
  const parent = [0];
  function find(a) {
    while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
    return a;
  }
  function union(a, b) {
    a = find(a); b = find(b);
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!black[i]) continue;
      const left = x > 0 ? labels[i - 1] : 0;
      const top = y > 0 ? labels[i - width] : 0;
      if (!left && !top) {
        parent.push(parent.length);
        labels[i] = parent.length - 1;
      } else if (left && top) {
        labels[i] = Math.min(left, top);
        union(left, top);
      } else {
        labels[i] = left || top;
      }
    }
  }

  const comps = new Map();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!labels[i]) continue;
      const root = find(labels[i]);
      let c = comps.get(root);
      if (!c) {
        c = { area: 0, minX: x, maxX: x, minY: y, maxY: y,
              tl: null, tr: null, br: null, bl: null,
              tlV: 1e9, trV: -1e9, brV: -1e9, blV: 1e9 };
        comps.set(root, c);
      }
      c.area++;
      if (x < c.minX) c.minX = x;
      if (x > c.maxX) c.maxX = x;
      if (y < c.minY) c.minY = y;
      if (y > c.maxY) c.maxY = y;
      const s = x + y, d = x - y;
      if (s < c.tlV) { c.tlV = s; c.tl = { x, y }; }
      if (d > c.trV) { c.trV = d; c.tr = { x, y }; }
      if (s > c.brV) { c.brV = s; c.br = { x, y }; }
      if (d < c.blV) { c.blV = d; c.bl = { x, y }; }
    }
  }

  const results = [];
  const minArea = width * height * 0.00035;
  const maxArea = width * height * 0.22;
  for (const c of comps.values()) {
    const bw = c.maxX - c.minX + 1;
    const bh = c.maxY - c.minY + 1;
    if (c.area < minArea || c.area > maxArea) continue;
    if (bw < 24 || bh < 24) continue;
    const ratio = bw / bh;
    if (ratio < 0.5 || ratio > 2.0) continue;
    const fill = c.area / (bw * bh);
    if (fill < 0.16 || fill > 0.9) continue;

    const corners = [c.tl, c.tr, c.br, c.bl];
    const H = solveHomography(
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], corners);
    if (!H) continue;

    const samples = [];
    let lo = 255, hi = 0;
    for (let r = 0; r < 6; r++) {
      for (let col = 0; col < 6; col++) {
        const p = applyHomography(H, (col + 0.5) / 6, (r + 0.5) / 6);
        let sum = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const px = Math.round(p.x) + dx, py = Math.round(p.y) + dy;
          if (px >= 0 && px < width && py >= 0 && py < height) { sum += gray[py * width + px]; n++; }
        }
        const v = n ? sum / n : 255;
        samples.push(v);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (hi - lo < 45) continue;
    const threshold = (lo + hi) / 2;
    const cells = samples.map(v => v > threshold ? 1 : 0);

    let borderErrors = 0;
    for (let i = 0; i < 6; i++) {
      borderErrors += cells[i] + cells[30 + i] + cells[i * 6] + cells[i * 6 + 5];
    }
    if (borderErrors > 3) continue;

    const inner = [];
    for (let r = 1; r < 5; r++) for (let col = 1; col < 5; col++) inner.push(cells[r * 6 + col]);

    let best = null;
    for (let id = 0; id < MARKER_CODES.length; id++) {
      let code = MARKER_CODES[id];
      for (let rot = 0; rot < 4; rot++) {
        let dist = 0;
        for (let i = 0; i < 16; i++) if (inner[i] !== code[i]) dist++;
        if (!best || dist < best.dist) best = { id, rot, dist };
        code = rotateCode(code);
      }
    }
    if (!best || best.dist > 2) continue;

    results.push({
      id: best.id,
      rotation: best.rot,
      distance: best.dist,
      corners: corners.map(p => ({ x: p.x / width, y: p.y / height }))
    });
  }

  results.sort((a, b) => a.distance - b.distance);
  const seen = new Set();
  return results.filter(r => !seen.has(r.id) && seen.add(r.id));
}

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
let confirmEnteredAt = 0;

function hideConfirmOverlay() {
  document.body.classList.remove('mode-confirm');
  if (charConfirmOverlayEl) charConfirmOverlayEl.classList.add('hidden');
}

function enterConfirmMode(characterId) {
  if (mode === 'confirm' || mode === 'songSelect' || mode === 'countdown' || mode === 'playing') return;
  const wasVisible = characterVisible;
  selectCharacter(characterId, !wasVisible);
  mode = 'confirm';
  confirmEnteredAt = performance.now();
  expression = 'happy';
  drawFace();
  jumpBoost = 0.85;
  sparkleBurst = 0.95;
  hideTargetGuide();
  hideSongSelectOverlay();
  document.body.classList.remove('mode-result', 'mode-setup');
  document.body.classList.add('mode-confirm');
  if (charConfirmOverlayEl) {
    charConfirmOverlayEl.style.setProperty('--char-accent', selectedCharacter.cardAccent);
    charConfirmOverlayEl.style.setProperty('--char-accent2', selectedCharacter.cardAccent2);
    charConfirmOverlayEl.style.setProperty('--char-light', selectedCharacter.cardLight);
    charConfirmOverlayEl.style.setProperty('--char-dark', selectedCharacter.cardDark);
    charConfirmOverlayEl.classList.remove('hidden');
  }
  if (confirmCharNameEl) {
    confirmCharNameEl.textContent = selectedCharacter.name;
  }
}

function confirmCharacterStart() {
  if (mode !== 'confirm') return;
  if (performance.now() - confirmEnteredAt < 250) return;
  sfx.unlock();
  sfx.playButton();
  enterSongSelectMode();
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

function detectMarker(now) {
  if (debugMode || !cameraStream || videoEl.readyState < 2 || !videoEl.videoWidth) return;
  if (now - lastDetectAt < 70) return;
  lastDetectAt = now;

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const scale = Math.min(1, 800 / vw);
  detectCanvas.width = Math.round(vw * scale);
  detectCanvas.height = Math.round(vh * scale);
  detectCtx.save();
  if ('filter' in detectCtx) {
    const detectBrightness = Math.max(0.6, Math.min(2.2, cameraSettings.brightness / DEFAULT_CAMERA_SETTINGS.brightness));
    detectCtx.filter = 'brightness(' + detectBrightness + ')';
  }
  if (cameraSettings.zoom > 1) {
    const sw = vw / cameraSettings.zoom;
    const sh = vh / cameraSettings.zoom;
    const sx = (vw - sw) * 0.5;
    const sy = (vh - sh) * 0.5;
    detectCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, detectCanvas.width, detectCanvas.height);
  } else {
    detectCtx.drawImage(videoEl, 0, 0, detectCanvas.width, detectCanvas.height);
  }
  detectCtx.restore();
  const image = detectCtx.getImageData(0, 0, detectCanvas.width, detectCanvas.height);
  const gray = new Uint8Array(detectCanvas.width * detectCanvas.height);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (image.data[j] * 77 + image.data[j + 1] * 150 + image.data[j + 2] * 29) >> 8;
  }

  const found = detectMarkers(gray, detectCanvas.width, detectCanvas.height);
  if (!found.length) return;
  const chosen = found.find(m => (mode === 'playing' || mode === 'confirm') && m.id === selectedCharacter.id) || found[0];
  if (mode === 'confirm' && chosen.id !== selectedCharacter.id) return;
  const id = chosen.id;
  const corners = chosen.corners;
  const cx = corners.reduce((sum, pt) => sum + pt.x, 0) / 4;
  const cy = corners.reduce((sum, pt) => sum + pt.y, 0) / 4;

  const coordScale = cameraSettings.zoom < 1 ? cameraSettings.zoom : 1;
  const mapX = x => 0.5 + ((cameraSettings.flipX ? 1 - x : x) - 0.5) * coordScale;
  const mapY = y => 0.5 + ((cameraSettings.flipY ? 1 - y : y) - 0.5) * coordScale;

  marker.id = id;
  marker.rawX = mapX(cx);
  marker.rawY = mapY(cy);
  marker.x += (marker.rawX - marker.x) * 0.45;
  marker.y += (marker.rawY - marker.y) * 0.45;
  marker.corners = corners.map(pt => ({ x: mapX(pt.x), y: mapY(pt.y) }));
  marker.lastSeenAt = performance.now();
  marker.visible = true;

  if (mode === 'scanning') {
    if (marker.candidateId !== id) {
      marker.candidateId = id;
      marker.candidateSince = performance.now();
      sfx.playScan();
      selectCharacter(id, true);
      setStatus(CHARACTERS[id].name + ' のカードを読み取りました。そのまま少し待ってね。');
    } else if (performance.now() - marker.candidateSince >= CONFIG.scanStableMs) {
      enterConfirmMode(id);
    }
  }
}

function drawCameraOverlay() {
  const w = overlayEl.width;
  const h = overlayEl.height;
  overlayCtx.clearRect(0, 0, w, h);

  if (mode === 'result' || mode === 'confirm' || mode === 'songSelect' || mode === 'devCatalog') return;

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

/* ---------------- ゲーム進行 ---------------- */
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
const phaseBannerEl = $('phaseBanner');
const phaseBannerRibbonEl = $('phaseBannerRibbon');
const phaseBannerTitleEl = $('phaseBannerTitle');
const phaseBannerSubEl = $('phaseBannerSub');
const phaseBannerCountEl = $('phaseBannerCount');

let liveStartedAt = 0;
let liveElapsedSec = 0;
let livePhase = '';
let lastBannerCount = -1;
let traceShapeIndex = 0;
let traceCheckpoints = [];
let traceGuidePoints = [];
let traceProgress = 0;
let traceCompleting = false;
let traceNextTimer = 0;
let nextCommandTimer = 0;

let liveTimeline = {
  gameSeconds: CONFIG.gameSeconds,
  normal1End: CONFIG.normal1End,
  interval1End: CONFIG.interval1End,
  traceEnd: CONFIG.traceEnd,
  interval2End: CONFIG.interval2End,
  normal2End: CONFIG.gameSeconds,
  commandGapMs: 420
};

function applyLiveTimeline(totalSeconds) {
  const total = Math.max(30, Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : CONFIG.gameSeconds);
  const scale = total < CONFIG.gameSeconds ? total / CONFIG.gameSeconds : 1;
  const extra = Math.max(0, total - CONFIG.gameSeconds);
  const extraInterval = extra >= 20 ? 2 : 0;

  const normal1Len = CONFIG.normal1End * scale;
  const interval1Len = (CONFIG.interval1End - CONFIG.normal1End) * scale + extraInterval;
  const traceLen = (CONFIG.traceEnd - CONFIG.interval1End) * scale;
  const interval2Len = (CONFIG.interval2End - CONFIG.traceEnd) * scale + extraInterval;
  const normal2Len = (CONFIG.gameSeconds - CONFIG.interval2End) * scale;

  const normal1End = normal1Len;
  const interval1End = normal1End + interval1Len;
  const traceEnd = interval1End + traceLen;
  const interval2End = traceEnd + interval2Len;
  const normal2End = Math.min(total, interval2End + normal2Len);

  liveTimeline = {
    gameSeconds: total,
    normal1End,
    interval1End,
    traceEnd,
    interval2End,
    normal2End,
    commandGapMs: Math.round(420 + Math.min(780, extra * 10))
  };
}

bgm.addEventListener('loadedmetadata', () => {
  if ((mode === 'countdown' || mode === 'playing') && selectedSong && !selectedSong.gameSeconds) {
    if (Number.isFinite(bgm.duration) && bgm.duration > 0) {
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

function buildHeartShape() {
  const cx = 80;
  const cy = 47;
  const sx = 2.35;
  const sy = 2.12;
  const guide = [];
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * Math.PI * 2;
    const x = cx + 16 * Math.pow(Math.sin(t), 3) * sx;
    const y = cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sy;
    guide.push({ x, y });
  }
  const checkpoints = [];
  for (let i = 0; i < 24; i++) {
    const idx = i * 3;
    const p = guide[idx];
    checkpoints.push({ x: p.x, y: p.y, nx: p.x / 160, ny: p.y / 90 });
  }
  return { key: 'heart', name: 'ハート', icon: '♥', guide, checkpoints };
}

function buildDiamondShape() {
  const cx = 80;
  const cy = 51;
  const rx = 38;
  const ry = 33;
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
  return { key: 'diamond', name: 'ダイヤ', icon: '◇', guide: verts, checkpoints };
}

const TRACE_SHAPES = [buildHeartShape(), buildDiamondShape()];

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

function updateTrace() {
  if (mode !== 'playing' || livePhase !== 'trace' || traceCompleting) return;
  const fresh = debugMode || performance.now() - marker.lastSeenAt < CONFIG.markerLostGraceMs;
  if (!fresh || !traceCheckpoints.length) return;

  const len = traceCheckpoints.length;
  const hitRadius = 0.12;
  let hit = false;

  const checkIndices = [traceProgress];
  if (traceProgress > 0 && traceProgress + 1 < len) {
    checkIndices.push(traceProgress + 1);
  }
  if (traceProgress > 0 && traceProgress + 2 < len) {
    checkIndices.push(traceProgress + 2);
  }

  for (const idx of checkIndices) {
    const cp = traceCheckpoints[idx % len];
    if (Math.hypot(marker.x - cp.nx, marker.y - cp.ny) <= hitRadius) {
      traceProgress = idx + 1;
      hit = true;
      break;
    }
  }

  if (!hit) return;

  if (traceProgress < len) {
    score += CARD_DATA.calcScoreWithPower(30, selectedCharacter.kirakiraPower);
    jumpBoost = Math.max(jumpBoost, 0.35);
    sparkleBurst = Math.max(sparkleBurst, 0.42);
    if (window.LiveStage3D) window.LiveStage3D.triggerBurst(0.45);
    sfx.playStarPop(traceProgress % 10);
    renderTraceProgress();
    return;
  }

  traceProgress = len;
  traceCompleting = true;
  combo += 1;
  maxCombo = Math.max(maxCombo, combo);
  successCount += 1;
  score += CARD_DATA.calcScoreWithPower(300 + Math.min(combo, 20) * 10, selectedCharacter.kirakiraPower);
  jumpBoost = 1.1;
  sparkleBurst = 1.2;
  if (window.LiveStage3D) window.LiveStage3D.triggerBurst(1.25);
  sfx.playSuccess(combo);
  comboCardEl.classList.remove('hot');
  void comboCardEl.offsetWidth;
  if (combo >= 2) comboCardEl.classList.add('hot');
  if (traceOverlayEl) traceOverlayEl.classList.add('complete');
  renderTraceProgress();
  showFeedback('きらきらクリア！ ★', true);

  traceNextTimer = setTimeout(() => {
    if (mode !== 'playing' || livePhase !== 'trace') return;
    traceShapeIndex = (traceShapeIndex + 1) % TRACE_SHAPES.length;
    startTraceShape(traceShapeIndex);
  }, 520);
}

function getLivePhase(elapsedSec) {
  if (elapsedSec < liveTimeline.normal1End) return 'normal1';
  if (elapsedSec < liveTimeline.interval1End) return 'interval1';
  if (elapsedSec < liveTimeline.traceEnd) return 'trace';
  if (elapsedSec < liveTimeline.interval2End) return 'interval2';
  if (elapsedSec < liveTimeline.normal2End) return 'normal2';
  return 'outro';
}

function setLivePhase(nextPhase) {
  if (nextPhase === livePhase) return;
  livePhase = nextPhase;
  lastBannerCount = -1;
  clearTimeout(nextCommandTimer);

  if (nextPhase === 'normal1') {
    normalCommandsDone = 0;
    hidePhaseBanner();
    hideTraceOverlay();
    nextCommand();
  } else if (nextPhase === 'interval1') {
    hideTargetGuide();
    hideTraceOverlay();
    currentCommand = null;
    commandJudged = true;
    showPhaseBanner('✦ SPECIAL TIME ✦', '形をなぞってね', 'ハートやダイヤをなぞってキラキラさせよう！', false);
    sfx.playAppear();
  } else if (nextPhase === 'trace') {
    hidePhaseBanner();
    hideTargetGuide();
    currentCommand = null;
    commandJudged = true;
    traceShapeIndex = 0;
    startTraceShape(traceShapeIndex);
    sfx.playStart();
  } else if (nextPhase === 'interval2') {
    hideTraceOverlay();
    hideTargetGuide();
    currentCommand = null;
    commandJudged = true;
    showPhaseBanner('✦ LAST SPURT ✦', 'ラストスパート！', 'もうすぐ通常ライブにもどるよ！', true);
    sfx.playAppear();
  } else if (nextPhase === 'normal2') {
    normalCommandsDone = 0;
    hidePhaseBanner();
    hideTraceOverlay();
    sfx.playStart();
    nextCommand();
  } else if (nextPhase === 'outro') {
    hidePhaseBanner();
    hideTraceOverlay();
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
  combo = 0;
  maxCombo = 0;
  successCount = 0;
  missCount = 0;
  currentCommand = null;
  commandJudged = true;
  lastCommandKey = '';
  normalCommandsDone = 0;
  livePhase = '';
  liveElapsedSec = 0;
  hideTraceOverlay();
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

async function startCountdown(characterId) {
  if (mode === 'countdown' || mode === 'playing') return;
  stopPreviewFade(false);
  hideConfirmOverlay();
  hideSongSelectOverlay();
  document.body.classList.remove('mode-result');
  clearConfetti();
  selectCharacter(characterId, !characterVisible);
  mode = 'countdown';
  resetScore();
  expression = 'happy';
  drawFace();
  hideTargetGuide();
  setStatus('カードを持ったまま待ってね。曲が始まったら、光るカード枠へカードを動かしてください。');

  const cd = $('countdown');
  cd.classList.remove('hidden');
  for (const n of ['3', '2', '1']) {
    cd.textContent = n;
    sfx.playCountdown();
    await new Promise(r => setTimeout(r, 650));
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
  if (selectedSong && !selectedSong.gameSeconds && Number.isFinite(bgm.duration) && bgm.duration > 0) {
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
  setLivePhase('normal1');
}

function nextCommand() {
  if (mode !== 'playing' || (livePhase !== 'normal1' && livePhase !== 'normal2')) return;
  if (normalCommandsDone >= CONFIG.commandsPerSection) {
    currentCommand = null;
    commandJudged = true;
    hideTargetGuide();
    return;
  }
  normalCommandsDone += 1;
  let cmd;
  do {
    cmd = COMMANDS[Math.floor(Math.random() * COMMANDS.length)];
  } while (cmd.key === lastCommandKey);
  lastCommandKey = cmd.key;
  currentCommand = cmd;
  commandStartedAt = liveElapsedSec;
  commandJudged = false;
  showTargetGuide(cmd.x, cmd.y, cmd.arrow);
  chooseCharacterSpot(true);
}

function judgeCommand(nowSec) {
  if (mode !== 'playing' || (livePhase !== 'normal1' && livePhase !== 'normal2') || !currentCommand || commandJudged) return;
  const fresh = debugMode || performance.now() - marker.lastSeenAt < CONFIG.markerLostGraceMs;
  if (fresh && currentCommand.test(marker)) {
    commandJudged = true;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    successCount += 1;
    score += CARD_DATA.calcScoreWithPower(100 + Math.min(combo, 20) * 10, selectedCharacter.kirakiraPower);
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
      if (mode === 'playing' && (livePhase === 'normal1' || livePhase === 'normal2')) nextCommand();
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
      if (mode === 'playing' && (livePhase === 'normal1' || livePhase === 'normal2')) nextCommand();
    }, liveTimeline.commandGapMs);
  }
}

function calcStarRating() {
  const total = successCount + missCount;
  if (total === 0 || successCount === 0) return 1;
  const rate = successCount / total;
  const comboBonus = Math.min(1.5, maxCombo * 0.15);
  return Math.max(1, Math.min(10, Math.round(rate * 8.5 + comboBonus)));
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

function runResultPresentation(stars) {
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
    '<div class="rStatCard"><span class="rStatLabel">NICE TRY</span><span class="rStatValue" id="rMissVal">0回</span></div>';

  // Step 1: スコア類のカウントアップ
  resultStarTimers.push(setTimeout(() => {
    if (mode !== 'result') return;
    animateNumber($('rScoreVal'), score, 720);
    animateNumber($('rComboVal'), maxCombo, 650);
    animateNumber($('rSuccessVal'), successCount, 650, '回');
    animateNumber($('rMissVal'), missCount, 650, '回');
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
    resultStarLabelEl.textContent = '★ ' + stars + ' / 10';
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
  hidePhaseBanner();
  comboCardEl.classList.remove('hot');
  timeCardEl.classList.remove('urgent');

  resultPanelEl.classList.remove('hidden');
  const stars = calcStarRating();
  runResultPresentation(stars);
  setStatus('もう1回遊ぶ場合は「もう1回ライブ」を押して、カードをカメラに見せてください。');
}

/* ---------------- 印刷用カード & 開発者用一覧 ---------------- */
function drawMarkerCanvas(canvas, id) {
  const ctx = canvas.getContext('2d');
  const cell = canvas.width / 6;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const code = MARKER_CODES[id];
  ctx.fillStyle = '#fff';
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      if (code[r * 4 + col] === 1) {
        ctx.fillRect((col + 1) * cell, (r + 1) * cell, cell, cell);
      }
    }
  }
}

function createCardElement(c, markerCanvasId = '') {
  const card = document.createElement('div');
  card.className = 'printCard';
  card.style.setProperty('--card-accent', c.cardAccent);
  card.style.setProperty('--card-accent2', c.cardAccent2);
  card.style.setProperty('--card-light', c.cardLight);
  card.style.setProperty('--card-dark', c.cardDark);
  const idAttr = markerCanvasId ? ' id="' + markerCanvasId + '"' : '';
  const cardNo = 'MP-' + String(c.id + 1).padStart(3, '0');
  const starsText = '★'.repeat(Math.max(1, Math.min(5, c.rarity || 1)));
  card.innerHTML =
    '<div class="printCardInner">' +
      '<div class="cardTopMeta">' +
        '<span class="cardNo">' + cardNo + '</span>' +
        '<span class="cardRarity">' + starsText + '</span>' +
      '</div>' +
      '<div class="cardHeader">' +
        '<span class="cardHeaderStar">✦</span>' +
        '<span class="cardCostume">' + (c.costumeName || 'ノーマル') + '</span>' +
        '<span class="cardHeaderStar">✦</span>' +
      '</div>' +
      '<div class="drawArea">' +
        '<span class="areaDecor tl">✦</span>' +
        '<span class="areaDecor tr">◆</span>' +
        '<span class="areaDecor bl">✧</span>' +
        '<span class="areaDecor br">♥</span>' +
      '</div>' +
      '<div class="cardBottom">' +
        '<div class="cardMeta">' +
          '<div class="cardPill cardNamePill">' +
            '<span class="pillTag">なまえ</span>' +
            '<div class="cardName">' + c.name + '</div>' +
          '</div>' +
          '<div class="cardPill cardPowerPill">' +
            '<span class="pillTag">キラキラパワー</span>' +
            '<div class="cardPower">' +
              '<span class="cardPowerNum">' + c.kirakiraPower + '</span>' +
              '<span class="cardPowerUnit">KP</span>' +
            '</div>' +
          '</div>' +
          '<div class="cardLogoBadge">MaiPri</div>' +
        '</div>' +
        '<div class="markerCol">' +
          '<span class="markerLabel">スキャン</span>' +
          '<div class="markerBox"><canvas' + idAttr + ' width="360" height="360"></canvas></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  return card;
}

function buildPrintCards() {
  const sheet = $('printSheet');
  if (sheet.dataset.built) return;
  sheet.dataset.built = '1';
  CHARACTERS.forEach(c => {
    const card = createCardElement(c, 'marker-' + c.id);
    sheet.appendChild(card);
    drawMarkerCanvas(document.getElementById('marker-' + c.id), c.id);
  });
}

function printCards() {
  buildPrintCards();
  setTimeout(() => window.print(), 80);
}

// 開発者用一覧の3Dプレビュー（WebGLコンテキストは共有1つのみ使用）
const DEV_PREVIEW_SIZE = 240;
let devPreviewRenderer = null;
let devPreviewScene = null;
let devPreviewCamera = null;
let devCatalogEntries = [];

function ensureDevPreviewRenderer() {
  if (devPreviewRenderer) return true;
  try {
    devPreviewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    devPreviewRenderer.setPixelRatio(1);
    devPreviewRenderer.setSize(DEV_PREVIEW_SIZE, DEV_PREVIEW_SIZE);
    devPreviewRenderer.outputEncoding = THREE.sRGBEncoding;
    devPreviewRenderer.setClearColor(0x000000, 0);

    devPreviewScene = new THREE.Scene();
    devPreviewScene.add(new THREE.AmbientLight(0xffffff, 0.98));
    const dl = new THREE.DirectionalLight(0xffffff, 0.65);
    dl.position.set(2, 4, 5);
    devPreviewScene.add(dl);

    devPreviewCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    devPreviewCamera.position.set(0, 0.15, 3.3);
    devPreviewCamera.lookAt(0, 0, 0);
    return true;
  } catch (err) {
    console.warn('開発者一覧の3Dプレビュー初期化に失敗', err);
    return false;
  }
}

function buildDevCatalog() {
  if (!devCatalogGridEl || devCatalogGridEl.dataset.built) return;
  devCatalogGridEl.dataset.built = '1';
  devCatalogEntries = [];
  if (devCatalogCountEl) {
    devCatalogCountEl.textContent = CHARACTERS.length + '件';
  }
  const has3d = ensureDevPreviewRenderer();

  CHARACTERS.forEach(c => {
    const item = document.createElement('article');
    item.className = 'devCardRow';

    const modelWrap = document.createElement('div');
    modelWrap.className = 'devModelBox';
    const previewCanvas = document.createElement('canvas');
    previewCanvas.className = 'devModelCanvas';
    previewCanvas.width = DEV_PREVIEW_SIZE;
    previewCanvas.height = DEV_PREVIEW_SIZE;
    modelWrap.appendChild(previewCanvas);
    const modelLabel = document.createElement('span');
    modelLabel.className = 'devModelOutfit';
    modelLabel.textContent = 'outfit: ' + c.outfitKey;
    modelWrap.appendChild(modelLabel);

    const cardWrap = document.createElement('div');
    cardWrap.className = 'devCardPreviewWrap';
    const cardScaler = document.createElement('div');
    cardScaler.className = 'devCardScaler';
    const cardEl = createCardElement(c);
    cardScaler.appendChild(cardEl);
    cardWrap.appendChild(cardScaler);
    const markerCanvas = cardEl.querySelector('canvas');
    if (markerCanvas) drawMarkerCanvas(markerCanvas, c.id);

    const mult = CARD_DATA.getScoreMultiplier(c.kirakiraPower).toFixed(2);
    const infoWrap = document.createElement('div');
    infoWrap.className = 'devCardInfo';
    infoWrap.innerHTML =
      '<div class="devInfoTitle">' +
        '<span class="devIdBadge">ID ' + c.id + '</span>' +
        '<span class="devCharName">' + c.displayName + '</span>' +
      '</div>' +
      '<dl class="devInfoList">' +
        '<div><dt>キャラ素体</dt><dd>' + c.name + ' (charId: ' + c.characterId + ')</dd></div>' +
        '<div><dt>衣装 / キー</dt><dd>' + c.costumeName + ' / <code>' + c.outfitKey + '</code></dd></div>' +
        '<div><dt>レアリティ</dt><dd>' + '★'.repeat(c.rarity) + ' (' + c.rarity + ')</dd></div>' +
        '<div class="devPowerRow"><dt>キラキラパワー</dt><dd><strong>' + c.kirakiraPower + '</strong><span class="devMultBadge">×' + mult + '</span></dd></div>' +
        '<div><dt>カラー</dt><dd class="devSwatches">' +
          '<span title="body: ' + c.body + '" style="background:' + c.body + '"></span>' +
          '<span title="accent: ' + c.cardAccent + '" style="background:' + c.cardAccent + '"></span>' +
          '<span title="accent2: ' + c.cardAccent2 + '" style="background:' + c.cardAccent2 + '"></span>' +
          '<span title="light: ' + c.cardLight + '" style="background:' + c.cardLight + '"></span>' +
          '<span title="dark: ' + c.cardDark + '" style="background:' + c.cardDark + '"></span>' +
        '</dd></div>' +
      '</dl>';

    item.appendChild(modelWrap);
    item.appendChild(cardWrap);
    item.appendChild(infoWrap);
    devCatalogGridEl.appendChild(item);

    if (has3d) {
      const built = buildMaimaiModel(c, 'happy', false);
      built.group.visible = false;
      devPreviewScene.add(built.group);
      devCatalogEntries.push({
        card: c,
        canvas: previewCanvas,
        ctx: previewCanvas.getContext('2d'),
        group: built.group,
        leftWingPivot: built.leftWingPivot,
        rightWingPivot: built.rightWingPivot
      });
    }
  });
}

function renderDevCatalogPreviews(t) {
  if (!devPreviewRenderer || !devCatalogEntries.length) return;
  for (let i = 0; i < devCatalogEntries.length; i++) {
    const entry = devCatalogEntries[i];
    const g = entry.group;
    g.visible = true;
    g.rotation.y = Math.sin(t * 0.9 + i * 0.65) * 0.52 + (t * 0.35);
    g.rotation.z = Math.sin(t * 1.4 + i) * 0.05;
    g.position.y = Math.sin(t * 2.1 + i * 0.8) * 0.08;
    const flap = Math.sin(t * 7.5 + i) * 0.35;
    if (entry.leftWingPivot && entry.rightWingPivot) {
      entry.leftWingPivot.rotation.y = -0.58 + flap * 0.62;
      entry.rightWingPivot.rotation.y = 0.58 - flap * 0.62;
    }
    devPreviewRenderer.render(devPreviewScene, devPreviewCamera);
    entry.ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
    entry.ctx.drawImage(devPreviewRenderer.domElement, 0, 0);
    g.visible = false;
  }
}

function openDevCatalog() {
  if (mode !== 'idle') return;
  buildDevCatalog();
  mode = 'devCatalog';
  document.body.classList.add('mode-dev-catalog');
  $('startPanel').classList.add('hidden');
  if (devCatalogOverlayEl) devCatalogOverlayEl.classList.remove('hidden');
  renderDevCatalogPreviews(performance.now() / 1000);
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

if (songBackToCharBtnEl) {
  songBackToCharBtnEl.addEventListener('click', () => {
    sfx.unlock();
    sfx.playButton();
    stopPreviewFade(false);
    hideSongSelectOverlay();
    hideCharacter();
    marker.candidateId = null;
    mode = 'scanning';
    showTargetGuide(0.5, 0.5, '◇');
    setStatus('カードのマーカーを、中央の枠（' + getMarkerPositionGuideText() + 'の小さい四角）に合わせて見せてください。');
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
  if (mode === 'devCatalog' && !e.repeat && e.key === 'Escape') {
    e.preventDefault();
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
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrameAt) / 1000);
  lastFrameAt = now;

  updatePreviewFade(dt);
  detectMarker(now);
  if (mode === 'scanning' && marker.candidateId !== null &&
      performance.now() - marker.lastSeenAt >= CONFIG.markerLostGraceMs) {
    marker.candidateId = null;
  } else if (mode === 'confirm' &&
      performance.now() - marker.lastSeenAt >= CONFIG.markerLostGraceMs) {
    hideConfirmOverlay();
    hideCharacter();
    marker.candidateId = null;
    mode = 'scanning';
    showTargetGuide(0.5, 0.5, '◇');
    setStatus('カードのマーカーを、中央の枠（' + getMarkerPositionGuideText() + 'の小さい四角）に合わせて見せてください。');
  }
  updateDebugMarker();
  drawCameraOverlay();

  const t = now / 1000;
  if (mode === 'devCatalog') {
    renderDevCatalogPreviews(t);
  }
  updateAndDrawConfetti(dt, t);

  let beatPhase = t * CONFIG.bpm / 60;
  if (mode === 'playing') {
    liveElapsedSec = (now - liveStartedAt) / 1000;
    beatPhase = Math.max(0, liveElapsedSec - CONFIG.firstBeatOffset) * CONFIG.bpm / 60;
    const left = liveTimeline.gameSeconds - liveElapsedSec;
    updateHud(left);

    const nextPhase = getLivePhase(liveElapsedSec);
    if (nextPhase !== livePhase) {
      setLivePhase(nextPhase);
    }

    if (livePhase === 'normal1' || livePhase === 'normal2') {
      if (currentCommand && !commandJudged) {
        const progress = Math.min(1, Math.max(0,
          (liveElapsedSec - commandStartedAt) / CONFIG.instructionSeconds));
        timingRingEl.style.transform = 'scale(' + (1.28 - progress * 0.28) + ')';
      }
      judgeCommand(liveElapsedSec);
    } else if (livePhase === 'interval1' || livePhase === 'interval2') {
      const endSec = livePhase === 'interval1' ? liveTimeline.interval1End : liveTimeline.interval2End;
      const remain = Math.max(1, Math.ceil(endSec - liveElapsedSec));
      if (remain !== lastBannerCount) {
        lastBannerCount = remain;
        if (phaseBannerCountEl) phaseBannerCountEl.textContent = String(remain);
        sfx.playCountdown();
      }
    } else if (livePhase === 'trace') {
      updateTrace();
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

  const stage3dActive = mode === 'confirm' || mode === 'songSelect' || mode === 'countdown' || mode === 'playing';
  document.body.classList.toggle('mode-stage3d', stage3dActive);
  if (window.LiveStage3D) {
    window.LiveStage3D.update({
      active: stage3dActive,
      dt,
      t,
      beatPhase,
      phase: livePhase,
      mode,
      character: selectedCharacter
    });
  }

  if (maimai && characterVisible) {
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      isBlinking = !isBlinking;
      blinkTimer = isBlinking ? 0.11 : 2.2 + Math.random() * 2.5;
      drawFace();
    }

    appearProgress = Math.min(1, appearProgress + dt * 3.2);
    const popEase = appearProgress >= 1
      ? 1
      : 1 + Math.pow(appearProgress - 1, 3) * 2.2 + Math.pow(appearProgress - 1, 2) * 1.2;
    const appearScale = Math.max(0.01, popEase);

    let goalX = 0;
    let goalY = -0.18;
    let goalScale = 1.42;

    if (mode === 'scanning' || mode === 'countdown') {
      const p = normalizedToWorld(0.80, 0.54);
      goalX = p.x;
      goalY = p.y;
      goalScale = 1.15;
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
      } else if (livePhase === 'trace' || livePhase === 'interval1' || livePhase === 'interval2') {
        const p = normalizedToWorld(0.88, 0.68);
        goalX = p.x;
        goalY = p.y;
        goalScale = 0.88;
      } else {
        const spot = chooseCharacterSpot(true);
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

    const moveLerp = 1 - Math.exp(-dt * (mode === 'playing' ? 5.2 : 4.5));
    const prevX = charBaseX;
    charBaseX += (goalX - charBaseX) * moveLerp;
    charBaseY += (goalY - charBaseY) * moveLerp;
    charScale += (goalScale - charScale) * moveLerp;
    charVelX = Math.max(-4, Math.min(4, (charBaseX - prevX) / Math.max(0.001, dt)));

    const bounce = Math.abs(Math.sin(Math.PI * beatPhase));
    jumpBoost = Math.max(0, jumpBoost - dt * (mode === 'result' ? 1.8 : 2.4));
    sparkleBurst = Math.max(0, sparkleBurst - dt * (mode === 'result' ? 1.15 : 1.9));

    const isCelebrate = mode === 'result' && resultRevealed;
    const isPreviewDancing = mode === 'songSelect' && previewTargetVol > 0;
    const danceAmount = isCelebrate ? 1.35 : (mode === 'playing' ? (livePhase === 'outro' ? 1.2 : 1) : (mode === 'confirm' ? 0.72 : (isPreviewDancing ? 0.85 : 0.45)));
    const celebrateHop = isCelebrate ? Math.pow(Math.abs(Math.sin(t * 5.2)), 1.4) * 0.42 : 0;

    const danceOffsetX = Math.sin(beatPhase * Math.PI) * 0.12 * danceAmount;
    const danceOffsetY = bounce * 0.22 * danceAmount + jumpBoost * 0.36 + celebrateHop;
    maimai.position.x = charBaseX + danceOffsetX;
    maimai.position.y = charBaseY + danceOffsetY;
    maimai.rotation.z = Math.sin(beatPhase * Math.PI * 2) * 0.1 * danceAmount - charVelX * 0.055;
    maimai.rotation.y = Math.sin(beatPhase * Math.PI) * 0.24 * danceAmount + charVelX * 0.08;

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
    const squash = 1 - bounce * 0.07 * Math.min(1.1, danceAmount) + jumpBoost * 0.09;
    maimai.scale.set(activeScale / Math.sqrt(squash), activeScale * squash, activeScale / Math.sqrt(squash));

    const wingSpeed = isCelebrate ? 18 : (mode === 'playing' ? 13 : (isPreviewDancing ? 11 : 7));
    const wingAmp = isCelebrate ? 0.68 : (mode === 'playing' ? 0.5 : (isPreviewDancing ? 0.4 : 0.25));
    const flap = Math.sin(t * wingSpeed) * wingAmp;
    if (leftWingPivot && rightWingPivot) {
      leftWingPivot.rotation.y = -0.58 + flap * 0.62;
      rightWingPivot.rotation.y = 0.58 - flap * 0.62;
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
      const ang = m.angle + t * m.speed * (isCelebrate ? 1.85 : (mode === 'playing' ? 1.25 : 0.65));
      const rad = m.radius + Math.sin(t * 1.8 + m.phase) * 0.16 + sparkleBurst * 0.55 + (isCelebrate ? 0.2 : 0);
      const py = m.height + Math.sin(t * 2.1 + m.phase) * 0.22 + sparkleBurst * 0.35;
      posAttr.setXYZ(i, Math.cos(ang) * rad, py, Math.sin(ang) * rad * 0.65);
    }
    posAttr.needsUpdate = true;
    sparkleMat.size = (isCelebrate ? 0.44 : 0.30) + Math.sin(t * 5) * 0.03 + sparkleBurst * 0.22;
    sparkleMat.opacity = isCelebrate ? 1 : (mode === 'playing' ? 0.94 : 0.75);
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