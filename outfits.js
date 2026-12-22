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

  return {
    register,
    has,
    getWingStyle,
    attach
  };
})();