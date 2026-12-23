'use strict';

/*
  MaiPri 3D Live Stage Background (Three.js)
  カメラ背面 (#liveStageBg, z-index: 0) に描画するキラキラ3Dアイドルステージ。
  confirm / countdown / playing 中のみ描画し、非表示時はレンダリングを停止する。
*/
window.LiveStage3D = (() => {
  let container = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let initialized = false;
  let failed = false;
  let wasActive = false;

  let skyUniforms = null;
  let stageGroup = null;
  let centerRingMat = null;
  let outerRingMat = null;
  let innerRingMat = null;
  let innerRingMesh = null;
  let archTubeMat = null;
  let archGlowMat = null;
  let magicRingA = null;
  let magicRingB = null;
  let magicRingAMat = null;
  let magicRingBMat = null;
  let floatingProps = [];
  let marqueeBulbs = [];
  let archBulbs = [];
  let spotlights = [];
  let ribbonGroup = null;
  let sparklePoints = null;
  let sparkleMat = null;
  let sparkleMeta = [];
  let notePoints = null;
  let noteMat = null;
  let noteMeta = [];
  let burstEnergy = 0;

  // フェーズ・キャラ連動の現在カラーと目標カラー
  const curColorA = new THREE.Color('#ff7ec8');
  const curColorB = new THREE.Color('#7be2ff');
  const curColorC = new THREE.Color('#ffd86b');
  const tgtColorA = new THREE.Color('#ff7ec8');
  const tgtColorB = new THREE.Color('#7be2ff');
  const tgtColorC = new THREE.Color('#ffd86b');
  const tmpColor = new THREE.Color();

  function createStageFloorTexture() {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    // パステル放射ベース
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
    bg.addColorStop(0, '#fff9fe');
    bg.addColorStop(0.45, '#ffd9f2');
    bg.addColorStop(0.75, '#f0d8ff');
    bg.addColorStop(1, '#d6eeff');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // 放射状のサンバースト模様
    const rays = 24;
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = ((i + 0.5) / rays) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, size * 0.52, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 166, 224, 0.16)';
      ctx.fill();
    }

    // ダイヤ柄グリッド
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 4;
    const step = 88;
    for (let p = -size; p <= size; p += step) {
      ctx.beginPath();
      ctx.moveTo(p, -size);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-size, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.restore();

    // 同心円のきらめきリング
    const ringDefs = [
      { r: 165, w: 14, col: 'rgba(255, 130, 200, 0.45)' },
      { r: 280, w: 10, col: 'rgba(255, 218, 108, 0.72)' },
      { r: 385, w: 18, col: 'rgba(255, 255, 255, 0.88)' },
      { r: 448, w: 20, col: 'rgba(255, 118, 192, 0.65)' },
      { r: 492, w: 16, col: 'rgba(130, 226, 255, 0.75)' }
    ];
    ringDefs.forEach(d => {
      ctx.beginPath();
      ctx.arc(cx, cy, d.r, 0, Math.PI * 2);
      ctx.strokeStyle = d.col;
      ctx.lineWidth = d.w;
      ctx.stroke();
    });

    // 床の小さな星スタンプ
    const drawMiniStar = (sx, sy, r, col) => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.34;
        const a = (i * Math.PI) / 4;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      drawMiniStar(cx + Math.cos(a) * 332, cy + Math.sin(a) * 332, 18, i % 2 === 0 ? '#ffffff' : '#ffe88a');
    }

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSparkleTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.32, 'rgba(255,244,210,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(32, 2);
    ctx.quadraticCurveTo(36, 28, 62, 32);
    ctx.quadraticCurveTo(36, 36, 32, 62);
    ctx.quadraticCurveTo(28, 36, 2, 32);
    ctx.quadraticCurveTo(28, 28, 32, 2);
    ctx.closePath();
    ctx.fill();
    return new THREE.CanvasTexture(c);
  }

  function createNoteTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    ctx.font = 'bold 46px "Hiragino Maru Gothic ProN", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeText('♪', 32, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('♪', 32, 34);
    return new THREE.CanvasTexture(c);
  }

  function createStarGeometry(outerR = 0.55, innerR = 0.24, depth = 0.14) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2
    });
    geo.center();
    return geo;
  }

  function createHeartGeometry(scale = 0.1, depth = 0.18) {
    const shape = new THREE.Shape();
    const pts = 40;
    for (let i = 0; i < pts; i++) {
      const t = (i / pts) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3) * scale;
      const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2
    });
    geo.center();
    return geo;
  }

  function buildSkyDome() {
    skyUniforms = {
      uTime: { value: 0 },
      uBeat: { value: 0 },
      uBurst: { value: 0 },
      uColorA: { value: curColorA.clone() },
      uColorB: { value: curColorB.clone() },
      uColorC: { value: curColorC.clone() }
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: [
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uBeat;',
        'uniform float uBurst;',
        'uniform vec3 uColorA;',
        'uniform vec3 uColorB;',
        'uniform vec3 uColorC;',
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vec3 d = normalize(vWorldPos);',
        '  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);',
        '  vec3 base = mix(vec3(1.0, 0.90, 0.96), mix(uColorA, uColorB, smoothstep(0.32, 0.92, h)), 0.56);',
        '  base = mix(base, vec3(1.0, 0.96, 0.88), smoothstep(0.18, 0.52, h) * 0.22);',
        '  float ang = atan(d.y - 0.14, d.x);',
        '  float rays = pow(max(0.0, sin(ang * 14.0 + uTime * 0.22)), 5.0);',
        '  float centerGlow = exp(-length(d.xy - vec2(0.0, 0.14)) * 2.1);',
        '  vec3 col = base + rays * (0.11 + uBeat * 0.05 + uBurst * 0.16) * mix(vec3(1.0), uColorC, 0.55);',
        '  col += centerGlow * (0.20 + uBurst * 0.22) * vec3(1.0, 0.97, 0.92);',
        '  col = clamp(col, 0.0, 1.0);',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(38, 32, 24), skyMat);
    scene.add(dome);
  }

  function buildStageFloor() {
    const floorTex = createStageFloorTexture();

    // 広いバックグラウンドフロア
    const wideFloor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshBasicMaterial({
        color: 0xfbe4ff,
        transparent: true,
        opacity: 0.72
      })
    );
    wideFloor.rotation.x = -Math.PI / 2;
    wideFloor.position.set(0, -1.96, -1.2);
    stageGroup.add(wideFloor);

    // メインの円形アイドルステージ
    const mainStage = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.95, 0.36, 64),
      new THREE.MeshBasicMaterial({ map: floorTex })
    );
    mainStage.position.set(0, -1.78, -0.4);
    stageGroup.add(mainStage);

    // ステージ側面の光る縁取り
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(5.62, 0.11, 14, 72),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, -1.61, -0.4);
    stageGroup.add(rim);

    outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xff62b6,
      transparent: true,
      opacity: 0.88
    });
    const neonOuter = new THREE.Mesh(new THREE.TorusGeometry(5.82, 0.085, 12, 72), outerRingMat);
    neonOuter.rotation.x = Math.PI / 2;
    neonOuter.position.set(0, -1.67, -0.4);
    stageGroup.add(neonOuter);

    // 中央の魔法陣・星リング（回転）
    innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffdf72,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    innerRingMesh = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.74, 8), innerRingMat);
    innerRingMesh.rotation.x = -Math.PI / 2;
    innerRingMesh.position.set(0, -1.585, -0.4);
    stageGroup.add(innerRingMesh);

    centerRingMat = new THREE.MeshBasicMaterial({
      color: 0x7ae7ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const cRing = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.56, 48), centerRingMat);
    cRing.rotation.x = -Math.PI / 2;
    cRing.position.set(0, -1.58, -0.4);
    stageGroup.add(cRing);

    // ステージ外周のマーキー電球
    const bulbGeo = new THREE.SphereGeometry(0.115, 12, 12);
    const bulbCount = 32;
    for (let i = 0; i < bulbCount; i++) {
      const a = (i / bulbCount) * Math.PI * 2;
      const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffffff : 0xffe992 });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(Math.cos(a) * 5.66, -1.56, -0.4 + Math.sin(a) * 5.66);
      stageGroup.add(bulb);
      marqueeBulbs.push({ mesh: bulb, mat, index: i });
    }
  }

  function buildHeartArch() {
    // ステージ奥にそびえる立体オープンハートゲート
    const pts = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const t = (f * 1.48 - 0.74) * Math.PI; // 下部を開いたハート弧
      const x = Math.sin(t) * 4.75;
      const y = 1.95 + Math.cos(t) * 2.45 + Math.abs(Math.sin(t)) * 0.95 - (1 - Math.abs(Math.sin(t * 0.5))) * 0.2;
      const z = -3.75 - Math.abs(Math.sin(t)) * 0.35;
      pts.push(new THREE.Vector3(x, Math.max(-1.62, y), z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);

    archTubeMat = new THREE.MeshStandardMaterial({
      color: 0xff8ed0,
      emissive: 0xff4fa3,
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.25
    });
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.26, 16, false), archTubeMat);
    stageGroup.add(archMesh);

    archGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9
    });
    const archTrim = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.085, 10, false), archGlowMat);
    archTrim.position.z = 0.24;
    stageGroup.add(archTrim);

    // アーチに沿う電球
    const archBulbGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const bulbTotal = 22;
    for (let i = 0; i < bulbTotal; i++) {
      const p = curve.getPoint(i / (bulbTotal - 1));
      const mat = new THREE.MeshBasicMaterial({ color: 0xfff4bd });
      const b = new THREE.Mesh(archBulbGeo, mat);
      b.position.set(p.x, p.y, p.z + 0.29);
      stageGroup.add(b);
      archBulbs.push({ mesh: b, mat, index: i });
    }

    // アーチ中央てっぺんの大きなハートジュエルとリボン
    ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0, 4.35, -3.35);

    const centerHeart = new THREE.Mesh(
      createHeartGeometry(0.052, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0xff4fa3,
        emissive: 0xff70b8,
        emissiveIntensity: 0.52,
        roughness: 0.18,
        metalness: 0.35
      })
    );
    ribbonGroup.add(centerHeart);

    const wingGeo = new THREE.ConeGeometry(0.62, 1.42, 4);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xffd966,
      emissive: 0xffa826,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.45
    });
    const leftLoop = new THREE.Mesh(wingGeo, ribbonMat);
    leftLoop.rotation.z = Math.PI * 0.54;
    leftLoop.position.set(-0.98, 0.04, -0.05);
    leftLoop.scale.set(0.62, 1.0, 0.45);
    ribbonGroup.add(leftLoop);

    const rightLoop = new THREE.Mesh(wingGeo, ribbonMat);
    rightLoop.rotation.z = -Math.PI * 0.54;
    rightLoop.position.set(0.98, 0.04, -0.05);
    rightLoop.scale.set(0.62, 1.0, 0.45);
    ribbonGroup.add(rightLoop);

    stageGroup.add(ribbonGroup);

    // ステージ背後の回転する魔法のリング（アイプリ風）
    magicRingAMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0.62
    });
    magicRingA = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.06, 10, 64), magicRingAMat);
    magicRingA.position.set(0, 1.55, -4.4);
    magicRingA.rotation.x = 0.25;
    stageGroup.add(magicRingA);

    magicRingBMat = new THREE.MeshBasicMaterial({
      color: 0x7ce6ff,
      transparent: true,
      opacity: 0.58
    });
    magicRingB = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.05, 10, 64), magicRingBMat);
    magicRingB.position.set(0, 1.55, -4.65);
    magicRingB.rotation.x = -0.32;
    stageGroup.add(magicRingB);

    // 左右サイドのステージ柱＋星トッパー
    const pillarGeo = new THREE.CylinderGeometry(0.28, 0.38, 3.6, 16);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xd9a8ff,
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.2
    });
    const topperGeo = createStarGeometry(0.64, 0.28, 0.16);
    const topperMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0xffb703,
      emissiveIntensity: 0.46,
      roughness: 0.2,
      metalness: 0.45
    });

    [-5.35, 5.35].forEach((px, idx) => {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 0.18, -2.55);
      stageGroup.add(pillar);

      const cap = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.08, 10, 24),
        new THREE.MeshBasicMaterial({ color: idx === 0 ? 0xff7ec8 : 0x7be2ff })
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.set(px, 1.98, -2.55);
      stageGroup.add(cap);

      const topper = new THREE.Mesh(topperGeo, topperMat);
      topper.position.set(px, 2.75, -2.55);
      stageGroup.add(topper);
      floatingProps.push({
        mesh: topper,
        baseX: px,
        baseY: 2.75,
        baseZ: -2.55,
        bobAmp: 0.14,
        bobSpeed: 1.6,
        spinSpeed: idx === 0 ? 0.9 : -0.9,
        phase: idx * Math.PI
      });
    });
  }

  function buildSpotlights() {
    const configs = [
      { x: -6.4, y: 6.4, z: -2.2, color: 0xff78c8, baseRot: -0.46, swing: 0.22, speed: 0.72, phase: 0.0 },
      { x: 6.4,  y: 6.4, z: -2.2, color: 0x72e4ff, baseRot: 0.46,  swing: 0.22, speed: 0.78, phase: 1.4 },
      { x: -3.2, y: 6.8, z: -3.6, color: 0xffe47a, baseRot: -0.22, swing: 0.18, speed: 0.64, phase: 2.5 },
      { x: 3.2,  y: 6.8, z: -3.6, color: 0xc89cff, baseRot: 0.22,  swing: 0.18, speed: 0.69, phase: 3.8 }
    ];

    configs.forEach(cfg => {
      const geo = new THREE.ConeGeometry(2.35, 11.2, 24, 1, true);
      geo.translate(0, -5.6, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const cone = new THREE.Mesh(geo, mat);
      cone.position.set(cfg.x, cfg.y, cfg.z);
      cone.rotation.z = cfg.baseRot;
      scene.add(cone);
      spotlights.push({ mesh: cone, mat, ...cfg });
    });
  }

  function buildFloatingDecor() {
    const starGeo = createStarGeometry(0.42, 0.18, 0.12);
    const heartGeo = createHeartGeometry(0.025, 0.11);
    const gemGeo = new THREE.OctahedronGeometry(0.32, 0);

    const palette = [0xff72bd, 0xffe066, 0x72e4ff, 0xc39bff, 0xffffff];
    const placements = [
      { x: -6.8, y: 1.4,  z: -4.2, kind: 'star',  s: 1.15 },
      { x: -5.2, y: 3.8,  z: -5.0, kind: 'heart', s: 1.1 },
      { x: -4.4, y: 0.4,  z: -4.8, kind: 'gem',   s: 0.9 },
      { x: -6.2, y: 4.4,  z: -3.4, kind: 'star',  s: 0.85 },
      { x: -3.6, y: 4.8,  z: -4.5, kind: 'gem',   s: 0.78 },
      { x: 6.8,  y: 1.6,  z: -4.2, kind: 'star',  s: 1.1 },
      { x: 5.3,  y: 3.9,  z: -4.9, kind: 'heart', s: 1.12 },
      { x: 4.5,  y: 0.5,  z: -4.7, kind: 'gem',   s: 0.92 },
      { x: 6.1,  y: 4.5,  z: -3.3, kind: 'star',  s: 0.82 },
      { x: 3.7,  y: 4.9,  z: -4.6, kind: 'gem',   s: 0.8 },
      { x: -7.1, y: -0.6, z: -2.4, kind: 'heart', s: 0.95 },
      { x: 7.1,  y: -0.5, z: -2.4, kind: 'heart', s: 0.95 },
      { x: -2.2, y: 5.3,  z: -5.2, kind: 'star',  s: 0.72 },
      { x: 2.2,  y: 5.3,  z: -5.2, kind: 'star',  s: 0.72 }
    ];

    placements.forEach((p, idx) => {
      const col = palette[idx % palette.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.36,
        roughness: 0.2,
        metalness: 0.35
      });
      const geo = p.kind === 'star' ? starGeo : (p.kind === 'heart' ? heartGeo : gemGeo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.setScalar(p.s);
      scene.add(mesh);
      floatingProps.push({
        mesh,
        baseX: p.x,
        baseY: p.y,
        baseZ: p.z,
        bobAmp: 0.18 + (idx % 3) * 0.06,
        bobSpeed: 1.1 + (idx % 4) * 0.22,
        spinSpeed: (idx % 2 === 0 ? 1 : -1) * (0.55 + (idx % 3) * 0.22),
        phase: idx * 0.7
      });
    });
  }

  function buildParticles() {
    // 昇るキラキラ星粒
    const sCount = 96;
    const sPos = new Float32Array(sCount * 3);
    const sCol = new Float32Array(sCount * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#ffe87c'),
      new THREE.Color('#ff8ad4'),
      new THREE.Color('#86eaff')
    ];

    for (let i = 0; i < sCount; i++) {
      const x = (Math.random() - 0.5) * 16;
      const y = -1.8 + Math.random() * 8.2;
      const z = -6.5 + Math.random() * 6.5;
      sPos[i * 3] = x;
      sPos[i * 3 + 1] = y;
      sPos[i * 3 + 2] = z;
      const col = palette[i % palette.length];
      sCol[i * 3] = col.r;
      sCol[i * 3 + 1] = col.g;
      sCol[i * 3 + 2] = col.b;
      sparkleMeta.push({
        baseX: x,
        y,
        z,
        speed: 0.35 + Math.random() * 0.55,
        sway: 0.2 + Math.random() * 0.38,
        phase: Math.random() * Math.PI * 2
      });
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    sparkleMat = new THREE.PointsMaterial({
      size: 0.52,
      map: createSparkleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    sparklePoints = new THREE.Points(sGeo, sparkleMat);
    scene.add(sparklePoints);

    // ふわっと漂う音符
    const nCount = 18;
    const nPos = new Float32Array(nCount * 3);
    const nCol = new Float32Array(nCount * 3);
    for (let i = 0; i < nCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (2.6 + Math.random() * 4.8);
      const y = -1.4 + Math.random() * 6.8;
      const z = -4.2 + Math.random() * 3.0;
      nPos[i * 3] = x;
      nPos[i * 3 + 1] = y;
      nPos[i * 3 + 2] = z;
      const col = palette[(i + 1) % palette.length];
      nCol[i * 3] = col.r;
      nCol[i * 3 + 1] = col.g;
      nCol[i * 3 + 2] = col.b;
      noteMeta.push({
        baseX: x,
        y,
        z,
        speed: 0.42 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2
      });
    }

    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
    nGeo.setAttribute('color', new THREE.BufferAttribute(nCol, 3));
    noteMat = new THREE.PointsMaterial({
      size: 0.68,
      map: createNoteTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    notePoints = new THREE.Points(nGeo, noteMat);
    scene.add(notePoints);
  }

  function init(containerId = 'liveStageBg') {
    if (initialized || failed) return initialized;
    if (typeof THREE === 'undefined') {
      failed = true;
      return false;
    }
    container = document.getElementById(containerId);
    if (!container) {
      failed = true;
      return false;
    }

    try {
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(46, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.1, 100);
      camera.position.set(0, 1.35, 9.2);
      camera.lookAt(0, 0.85, -1.6);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
      renderer.setSize(innerWidth, innerHeight);
      renderer.outputEncoding = THREE.sRGBEncoding;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      scene.add(new THREE.AmbientLight(0xffffff, 0.92));
      const keyLight = new THREE.DirectionalLight(0xfff5fb, 0.72);
      keyLight.position.set(3, 6, 5);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0xaeeeff, 0.48);
      rimLight.position.set(-4, 3, -3);
      scene.add(rimLight);

      stageGroup = new THREE.Group();
      scene.add(stageGroup);

      buildSkyDome();
      buildStageFloor();
      buildHeartArch();
      buildSpotlights();
      buildFloatingDecor();
      buildParticles();

      initialized = true;
      return true;
    } catch (err) {
      console.warn('LiveStage3D の初期化に失敗しました', err);
      failed = true;
      return false;
    }
  }

  function resize() {
    if (!initialized || !renderer || !camera) return;
    camera.aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  function triggerBurst(strength = 1) {
    burstEnergy = Math.max(burstEnergy, Math.min(1.6, strength));
  }

  function resolveTargetColors(phase, character) {
    const accent = character && character.cardAccent ? character.cardAccent : '#ff5ca8';
    const accent2 = character && character.cardAccent2 ? character.cardAccent2 : '#72e4ff';

    if (phase === 'trace' || phase === 'interval1') {
      tgtColorA.set('#ff6cb8');
      tgtColorB.set('#c48dff');
      tgtColorC.set('#ffe26a');
    } else if (phase === 'interval2' || phase === 'normal2') {
      tgtColorA.set('#ff55a8');
      tgtColorB.set('#58e8ff');
      tgtColorC.set('#ffd95a');
    } else {
      tgtColorA.set(accent).lerp(new THREE.Color('#ff94d4'), 0.42);
      tgtColorB.set(accent2).lerp(new THREE.Color('#80e8ff'), 0.45);
      tgtColorC.set('#ffe072');
    }
  }

  const CAMERA_CUTS = [
    { px: 0,    py: 1.45, pz: 9.4, lx: 0,    ly: 0.85, lz: -1.6, fov: 46, dx: 0.42, dy: 0.12, dz: -0.25 },
    { px: -4.2, py: 0.35, pz: 7.6, lx: 0.4,  ly: 1.25, lz: -2.2, fov: 48, dx: 0.65, dy: 0.18, dz: 0.0 },
    { px: 4.2,  py: 0.35, pz: 7.6, lx: -0.4, ly: 1.25, lz: -2.2, fov: 48, dx: -0.65, dy: 0.18, dz: 0.0 },
    { px: 0,    py: 4.6,  pz: 8.2, lx: 0,    ly: 0.1,  lz: -1.4, fov: 50, dx: 0.55, dy: -0.35, dz: -0.4 },
    { px: 0,    py: 1.15, pz: 6.2, lx: 0,    ly: 1.55, lz: -3.2, fov: 44, dx: 0.28, dy: 0.22, dz: -0.35 },
    { px: -3.6, py: 3.6,  pz: 7.8, lx: 0.2,  ly: 0.5,  lz: -1.8, fov: 48, dx: 0.48, dy: -0.28, dz: 0.0 },
    { px: 3.6,  py: 3.6,  pz: 7.8, lx: -0.2, ly: 0.5,  lz: -1.8, fov: 48, dx: -0.48, dy: -0.28, dz: 0.0 }
  ];

  const COUNTDOWN_STAGE_CUTS = [
    // 3: 左斜め下からのローアングル
    {
      from: { x: -5.2, y: -0.1, z: 6.2 },
      to:   { x: -4.2, y:  0.2, z: 5.7 },
      look: { x: 0.0,  y:  1.1, z: -1.6 },
      fov: 48,
      roll: -0.04
    },
    // 2: 右斜め上からのハイアングル（アーチに干渉しない前方寄り）
    {
      from: { x: 5.0, y: 3.8, z: 3.4 },
      to:   { x: 4.1, y: 3.3, z: 2.8 },
      look: { x: 0.0, y: 0.7, z: -1.6 },
      fov: 50,
      roll: 0.04
    },
    // 1: 正面からのドリーイン
    {
      from: { x: 0.35, y: 0.85, z: 6.8 },
      to:   { x: 0.0,  y: 1.15, z: 5.3 },
      look: { x: 0.0,  y: 1.25, z: -2.2 },
      fov: 44,
      roll: 0
    }
  ];

  function applyStageCamera({ t, beatPulse, mode, rawPhase, rawBeatPhase, introProgress = 0, countdownStep = 0, countdownStepProgress = 0 }) {
    let px = Math.sin(t * 0.28) * (mode === 'confirm' ? 0.35 : 0.55);
    let py = 1.35 + Math.sin(t * 0.42) * 0.14;
    let pz = 9.2;
    let lx = 0;
    let ly = 0.85;
    let lz = -1.6;
    let fov = 46;
    let roll = 0;

    if (mode === 'intro') {
      const p = Math.max(0, Math.min(1, introProgress));
      const ease = 0.5 - 0.5 * Math.cos(p * Math.PI);
      px = 0;
      py = 1.35 + (1.15 - 1.35) * ease;
      pz = 10.6 + (6.2 - 10.6) * ease;
      lx = 0;
      ly = 0.95 + (1.1 - 0.95) * ease;
      lz = -2.0;
      fov = 46 + (42 - 46) * ease;
    } else if (mode === 'countdown') {
      const cut = COUNTDOWN_STAGE_CUTS[countdownStep % COUNTDOWN_STAGE_CUTS.length];
      const p = Math.max(0, Math.min(1, countdownStepProgress));
      const ease = 0.5 - 0.5 * Math.cos(p * Math.PI);
      px = cut.from.x + (cut.to.x - cut.from.x) * ease;
      py = cut.from.y + (cut.to.y - cut.from.y) * ease;
      pz = cut.from.z + (cut.to.z - cut.from.z) * ease;
      lx = cut.look.x;
      ly = cut.look.y;
      lz = cut.look.z;
      fov = cut.fov;
      roll = cut.roll;
    } else if (mode === 'playing') {
      const barBeat = Math.max(0, Number.isFinite(rawBeatPhase) ? rawBeatPhase : 0);
      const measureIdx = Math.floor(barBeat / 8); // 2小節（8拍）ごとに切り替え
      const measureProg = (barBeat % 8) / 8; // 0 -> 1

      if (rawPhase === 'chorusIntro') {
        // サビ直前のドリーイン＋期待感の揺れ
        px = Math.sin(t * 2.2) * 1.1;
        py = 1.2 + Math.sin(t * 1.8) * 0.25;
        pz = 8.4 - Math.min(1.6, measureProg * 1.6);
        ly = 1.35;
        lz = -2.6;
        fov = 44;
        roll = Math.sin(t * 3.0) * 0.035;
      } else if (rawPhase === 'chorus') {
        // サビ中：2小節ごとのカット切り替え＋ダイナミックなカメラワーク
        const modeIdx = measureIdx % 6;
        const ease = 0.5 - 0.5 * Math.cos(measureProg * Math.PI);
        if (modeIdx === 0) {
          // ステージ左→右へのローアングル・スイープ
          const ang = -0.68 + measureProg * 1.36;
          px = Math.sin(ang) * 7.8;
          pz = Math.cos(ang) * 7.4;
          py = 0.45 + Math.sin(measureProg * Math.PI) * 0.85;
          ly = 1.3;
          lz = -2.2;
          fov = 50 - beatPulse * 2.2;
          roll = Math.sin(ang) * -0.06;
        } else if (modeIdx === 1) {
          // 正面からハートアーチへ急ズームイン
          px = Math.sin(measureProg * Math.PI * 2) * 0.65;
          py = 1.15 + ease * 0.55;
          pz = 9.8 - ease * 3.8;
          ly = 1.45;
          lz = -3.0;
          fov = 50 - ease * 8;
          roll = Math.sin(measureProg * Math.PI) * 0.04;
        } else if (modeIdx === 2) {
          // クレーンアップ（下から見上げつつ引き）
          px = -3.4 + ease * 2.2;
          py = -0.15 + ease * 4.4;
          pz = 6.2 + ease * 2.8;
          lx = 0.3;
          ly = 1.0 - ease * 0.6;
          lz = -1.8;
          fov = 48;
          roll = -0.045 * (1 - ease);
        } else if (modeIdx === 3) {
          // 右→左へのオービット・ハイアングル
          const ang = 0.72 - measureProg * 1.44;
          px = Math.sin(ang) * 8.2;
          pz = Math.cos(ang) * 7.2;
          py = 3.2 - Math.sin(measureProg * Math.PI) * 1.4;
          ly = 0.8;
          lz = -1.8;
          fov = 50 - beatPulse * 2.5;
          roll = Math.sin(ang) * 0.055;
        } else if (modeIdx === 4) {
          // 右寄りクローズアップから斜め引き
          px = 2.8 - ease * 5.6;
          py = 1.35 + Math.sin(measureProg * Math.PI * 2) * 0.4;
          pz = 5.6 + ease * 3.2;
          lx = (0.5 - ease) * 0.8;
          ly = 1.35;
          lz = -2.4;
          fov = 46 - beatPulse * 1.8;
          roll = (0.5 - ease) * 0.08;
        } else {
          // 旋回トップダウンから正面へ着地
          px = Math.sin(measureProg * Math.PI) * 4.5;
          py = 4.9 - ease * 3.3;
          pz = 6.6 + ease * 2.4;
          ly = 0.3 + ease * 0.8;
          lz = -1.6;
          fov = 52 - ease * 6;
          roll = Math.sin(measureProg * Math.PI) * -0.05;
        }
      } else {
        // 通常時：2小節ごとのカット切り替え＋穏やかなドリフト
        const cut = CAMERA_CUTS[measureIdx % CAMERA_CUTS.length];
        px = cut.px + cut.dx * measureProg;
        py = cut.py + cut.dy * measureProg;
        pz = cut.pz + cut.dz * measureProg;
        lx = cut.lx;
        ly = cut.ly;
        lz = cut.lz;
        fov = cut.fov;
      }
    }

    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
    if (roll !== 0) {
      camera.rotation.z += roll;
    }
  }

  function update({ active = false, dt = 0.016, t = 0, beatPhase = 0, rawBeatPhase = null, phase = '', rawPhase = '', mode = '', character = null, introProgress = 0, countdownStep = 0, countdownStepProgress = 0 } = {}) {
    if (failed) return;
    if (active && !initialized) {
      if (!init()) return;
    }
    if (!initialized) return;

    if (!active) {
      if (wasActive && container) {
        container.classList.remove('active');
      }
      wasActive = false;
      return;
    }

    if (!wasActive && container) {
      container.classList.add('active');
      wasActive = true;
    }

    resolveTargetColors(phase, character);
    const colLerp = 1 - Math.exp(-dt * 2.6);
    curColorA.lerp(tgtColorA, colLerp);
    curColorB.lerp(tgtColorB, colLerp);
    curColorC.lerp(tgtColorC, colLerp);

    const beatPulse = Math.pow(Math.abs(Math.sin(Math.PI * beatPhase)), 2.2);
    burstEnergy = Math.max(0, burstEnergy - dt * 1.65);

    const speedMul = (phase === 'normal2' || phase === 'interval2') ? 1.38 : (mode === 'intro' ? 0.55 : (mode === 'confirm' ? 0.78 : 1.0));

    applyStageCamera({ t, beatPulse, mode, rawPhase, rawBeatPhase, introProgress, countdownStep, countdownStepProgress });

    // 空シェーダー更新
    if (skyUniforms) {
      skyUniforms.uTime.value = t * speedMul;
      skyUniforms.uBeat.value = beatPulse;
      skyUniforms.uBurst.value = burstEnergy;
      skyUniforms.uColorA.value.copy(curColorA);
      skyUniforms.uColorB.value.copy(curColorB);
      skyUniforms.uColorC.value.copy(curColorC);
    }

    // ステージリング・アーチ発光
    if (outerRingMat) {
      outerRingMat.color.copy(curColorA);
      outerRingMat.opacity = 0.75 + beatPulse * 0.18 + burstEnergy * 0.15;
    }
    if (centerRingMat) {
      centerRingMat.color.copy(curColorB);
      centerRingMat.opacity = 0.62 + beatPulse * 0.22;
    }
    if (innerRingMat && innerRingMesh) {
      innerRingMat.color.copy(curColorC);
      innerRingMesh.rotation.z = t * 0.24 * speedMul;
      innerRingMesh.scale.setScalar(1 + beatPulse * 0.04 + burstEnergy * 0.08);
    }
    if (archTubeMat) {
      archTubeMat.color.copy(curColorA).lerp(new THREE.Color('#ffffff'), 0.22);
      archTubeMat.emissive.copy(curColorA);
      archTubeMat.emissiveIntensity = 0.35 + beatPulse * 0.25 + burstEnergy * 0.5;
    }
    if (magicRingA && magicRingB) {
      magicRingA.rotation.z = t * 0.32 * speedMul;
      magicRingA.rotation.y = Math.sin(t * 0.36) * 0.35;
      magicRingB.rotation.z = -t * 0.25 * speedMul;
      magicRingB.rotation.y = Math.cos(t * 0.31) * 0.38;
      const rScale = 1 + beatPulse * 0.035 + burstEnergy * 0.1;
      magicRingA.scale.setScalar(rScale);
      magicRingB.scale.setScalar(rScale);
      magicRingAMat.color.copy(curColorC);
      magicRingBMat.color.copy(curColorB);
    }
    if (ribbonGroup) {
      ribbonGroup.scale.setScalar(1 + beatPulse * 0.06 + burstEnergy * 0.14);
      ribbonGroup.rotation.z = Math.sin(t * 1.4) * 0.06;
    }

    // マーキー電球ウェーブ
    for (let i = 0; i < marqueeBulbs.length; i++) {
      const b = marqueeBulbs[i];
      const wave = Math.sin(t * 6.5 * speedMul - b.index * 0.55) * 0.5 + 0.5;
      b.mesh.scale.setScalar(0.86 + wave * 0.32 + burstEnergy * 0.25);
      tmpColor.set('#ffffff').lerp(curColorC, wave * 0.65);
      b.mat.color.copy(tmpColor);
    }
    for (let i = 0; i < archBulbs.length; i++) {
      const b = archBulbs[i];
      const wave = Math.sin(t * 7.2 * speedMul - b.index * 0.6) * 0.5 + 0.5;
      b.mesh.scale.setScalar(0.82 + wave * 0.4 + burstEnergy * 0.25);
      tmpColor.set('#fff9d6').lerp(curColorA, (1 - wave) * 0.45);
      b.mat.color.copy(tmpColor);
    }

    // スポットライトのスイープ
    for (let i = 0; i < spotlights.length; i++) {
      const s = spotlights[i];
      s.mesh.rotation.z = s.baseRot + Math.sin(t * s.speed * speedMul + s.phase) * s.swing;
      s.mesh.rotation.x = Math.cos(t * s.speed * 0.6 + s.phase) * 0.1;
      s.mat.opacity = 0.13 + beatPulse * 0.06 + burstEnergy * 0.12;
      if (i === 0) s.mat.color.copy(curColorA);
      else if (i === 1) s.mat.color.copy(curColorB);
      else if (i === 2) s.mat.color.copy(curColorC);
    }

    // 浮遊する星・ハート・宝石
    for (let i = 0; i < floatingProps.length; i++) {
      const fp = floatingProps[i];
      fp.mesh.position.y = fp.baseY + Math.sin(t * fp.bobSpeed + fp.phase) * fp.bobAmp;
      fp.mesh.rotation.y = t * fp.spinSpeed;
      fp.mesh.rotation.z = Math.sin(t * 0.9 + fp.phase) * 0.12;
    }

    // キラキラ上昇粒子
    if (sparklePoints) {
      const posAttr = sparklePoints.geometry.attributes.position;
      for (let i = 0; i < sparkleMeta.length; i++) {
        const m = sparkleMeta[i];
        m.y += m.speed * (1 + burstEnergy * 1.4) * dt * speedMul;
        if (m.y > 6.6) m.y = -1.8;
        posAttr.setXYZ(i, m.baseX + Math.sin(t * 1.2 + m.phase) * m.sway, m.y, m.z);
      }
      posAttr.needsUpdate = true;
      sparkleMat.size = 0.48 + beatPulse * 0.12 + burstEnergy * 0.28;
    }

    // 音符上昇粒子
    if (notePoints) {
      const posAttr = notePoints.geometry.attributes.position;
      for (let i = 0; i < noteMeta.length; i++) {
        const m = noteMeta[i];
        m.y += m.speed * dt * speedMul;
        if (m.y > 6.2) m.y = -1.6;
        posAttr.setXYZ(i, m.baseX + Math.sin(t * 1.5 + m.phase) * 0.35, m.y, m.z);
      }
      posAttr.needsUpdate = true;
      noteMat.opacity = 0.72 + beatPulse * 0.22;
    }

    renderer.render(scene, camera);
  }

  return {
    init,
    resize,
    triggerBurst,
    update
  };
})();