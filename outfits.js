'use strict';

/*
  MaiPri 衣装3Dビルダーレジストリ
  - 衣装ごとの3Dパーツ生成と羽カスタマイズをここに集約する。
  - 新しい衣装を追加する際は MaimaiOutfits.register('outfitKey', { ... }) を呼ぶ。
  - wing オプション（任意）:
      {
        color: 0xf4f9ff,            // 羽の塗り色
        outlineColor: 0x465275,     // 羽のアウトライン色
        scale: 1.0,                 // 数値 または { x, y, z }
        createGeometry: () => geo   // カスタム羽ジオメトリを返す関数
      }
*/
window.MaimaiOutfits = (() => {
  const REGISTRY = Object.create(null);

  function register(key, definition) {
    if (!key || !definition) return;
    REGISTRY[key] = definition;
  }

  function has(key) {
    return Boolean(key && REGISTRY[key]);
  }

  function getWingStyle(card) {
    const key = card && card.outfitKey ? card.outfitKey : 'default';
    const def = REGISTRY[key];
    if (!def || !def.wing) return null;
    return typeof def.wing === 'function' ? def.wing(card) : def.wing;
  }

  function attach(group, card, ctx = {}) {
    if (!group || !card) return;
    const key = card.outfitKey || 'default';
    if (key === 'default') return;
    const def = REGISTRY[key];
    if (def && typeof def.build === 'function') {
      def.build(group, card, ctx);
    }
  }

  function createBlueJewelTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#0055ff');
    grad.addColorStop(0.55, '#1e8cff');
    grad.addColorStop(1, '#5cd6ff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 20, cy - 26, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 12, cy - 4, 10, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // no01: マイマイスマイル
  register('maimaiSmile', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const bandR = 0.625;
      const tubeRadius = 0.044;
      const outRadius = 0.064;
      const tilt = 0.59; // 正面(口の下)を下げ、背面(羽の上)を上げる傾き

      const bandGeo = new THREE.TorusGeometry(bandR, tubeRadius, 16, 64);
      const bandMat = new THREE.MeshBasicMaterial({ color: 0xffe843 });
      const bandMesh = new THREE.Mesh(bandGeo, bandMat);
      bandMesh.rotation.x = Math.PI * 0.5 + tilt;
      outfitGroup.add(bandMesh);

      const bandOutGeo = new THREE.TorusGeometry(bandR, outRadius, 16, 64);
      const bandOutMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });
      const bandOutMesh = new THREE.Mesh(bandOutGeo, bandOutMat);
      bandOutMesh.rotation.x = Math.PI * 0.5 + tilt;
      outfitGroup.add(bandOutMesh);

      // 中央最下部の青い丸いジュエル（scaleとrotation.yの干渉を避けるため親グループで扁平化）
      const jewelGroup = new THREE.Group();
      jewelGroup.position.set(0, -0.352, 0.572);
      jewelGroup.rotation.x = 0.12;
      jewelGroup.scale.set(1, 1, 0.55);

      const jewelTex = createBlueJewelTexture();
      const jewelGeo = new THREE.SphereGeometry(0.118, 24, 24);
      const jewelMat = new THREE.MeshBasicMaterial({ map: jewelTex });
      const jewel = new THREE.Mesh(jewelGeo, jewelMat);
      jewel.rotation.y = -Math.PI * 0.5;
      jewelGroup.add(jewel);

      const jewelOutGeo = new THREE.SphereGeometry(0.138, 24, 24);
      const jewelOutMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });
      const jewelOut = new THREE.Mesh(jewelOutGeo, jewelOutMat);
      jewelGroup.add(jewelOut);

      outfitGroup.add(jewelGroup);

      group.add(outfitGroup);
    }
  });

  function createFuwafuwaSkyTexture() {
    const w = 1024;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const skyColor = '#4cb8ff';
    const whiteColor = '#ffffff';
    const outlineColor = '#240b09';
    const scallopCount = 12;

    // 上側のもこもこ波線パス（目の上端 y ≈ h * 0.400 より上）
    const topBaseY = h * 0.340;
    const topAmp = h * 0.032;
    const drawTopWave = () => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, topBaseY);
      const segW = w / scallopCount;
      for (let i = scallopCount - 1; i >= 0; i--) {
        const x0 = i * segW;
        const x1 = x0 + segW;
        const xm = (x0 + x1) * 0.5;
        ctx.quadraticCurveTo(xm, topBaseY + topAmp * 2, x0, topBaseY);
      }
      ctx.closePath();
    };

    // 上側：白ベース＋水色キャップ（白と水色の境目は線なし）
    ctx.save();
    drawTopWave();
    ctx.fillStyle = whiteColor;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = skyColor;
    ctx.fillRect(0, 0, w, h * 0.250);
    ctx.restore();

    // 上側の波線のみ黒茶アウトライン
    ctx.beginPath();
    const segW = w / scallopCount;
    ctx.moveTo(0, topBaseY);
    for (let i = 0; i < scallopCount; i++) {
      const x0 = i * segW;
      const x1 = x0 + segW;
      const xm = (x0 + x1) * 0.5;
      ctx.quadraticCurveTo(xm, topBaseY + topAmp * 2, x1, topBaseY);
    }
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // 下側のもこもこ波線パス（口の下端 y ≈ h * 0.633 より下）
    const botBaseY = h * 0.688;
    const botAmp = h * 0.032;
    const drawBottomWave = () => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w, h);
      ctx.lineTo(w, botBaseY);
      for (let i = scallopCount - 1; i >= 0; i--) {
        const x0 = i * segW;
        const x1 = x0 + segW;
        const xm = (x0 + x1) * 0.5;
        ctx.quadraticCurveTo(xm, botBaseY - botAmp * 2, x0, botBaseY);
      }
      ctx.closePath();
    };

    // 下側：白ベース＋水色ボトム（白と水色の境目は線なし）
    ctx.save();
    drawBottomWave();
    ctx.fillStyle = whiteColor;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = skyColor;
    ctx.fillRect(0, h * 0.765, w, h * 0.235);
    ctx.restore();

    // 下側の波線のみ黒茶アウトライン
    ctx.beginPath();
    ctx.moveTo(0, botBaseY);
    for (let i = 0; i < scallopCount; i++) {
      const x0 = i * segW;
      const x1 = x0 + segW;
      const xm = (x0 + x1) * 0.5;
      ctx.quadraticCurveTo(xm, botBaseY - botAmp * 2, x1, botBaseY);
    }
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // no02: ふわふわスカイ
  register('fuwafuwaSky', {
    build(group, card, ctx = {}) {
      const bodyRadius = ctx.bodyRadius !== undefined ? ctx.bodyRadius : 0.6;
      const shellTex = createFuwafuwaSkyTexture();
      const shellGeo = new THREE.SphereGeometry(bodyRadius * 1.028, 40, 40);
      const shellMat = new THREE.MeshBasicMaterial({
        map: shellTex,
        alphaTest: 0.5
      });
      const shellMesh = new THREE.Mesh(shellGeo, shellMat);
      shellMesh.rotation.y = -Math.PI * 0.5;
      group.add(shellMesh);
    }
  });

  return {
    register,
    has,
    getWingStyle,
    attach
  };
})();