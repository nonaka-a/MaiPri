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
      const tilt = 0.70; // 正面(口の下)を下げ、背面(羽の上)を上げる傾き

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
      jewelGroup.position.set(0, -0.405, 0.512);
      jewelGroup.rotation.x = 0.24;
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

  function createFivePointStarGeometry(outerR, innerR, depth) {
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
      bevelThickness: depth * 0.35,
      bevelSize: outerR * 0.06,
      bevelSegments: 2,
      curveSegments: 6
    });
    geo.center();
    return geo;
  }

  function createFourPointSparkleShape(r) {
    const s = new THREE.Shape();
    s.moveTo(0, r);
    s.quadraticCurveTo(r * 0.16, r * 0.16, r, 0);
    s.quadraticCurveTo(r * 0.16, -r * 0.16, 0, -r);
    s.quadraticCurveTo(-r * 0.16, -r * 0.16, -r, 0);
    s.quadraticCurveTo(-r * 0.16, r * 0.16, 0, r);
    s.closePath();
    return s;
  }

  function createFacetedHeartJewel(outColor) {
    const jewel = new THREE.Group();
    const scale = 0.146;
    const innerScale = 0.56;
    const centerY = 0.02 * scale;
    const tableZ = 0.082;
    const girdleZ = 0.016;
    const backZ = -0.042;

    // 8頂点（反時計回り）のシャープなハートカット輪郭
    const basePts = [
      [0.00,  0.40], // 0: 上のくぼみ
      [-0.50, 0.88], // 1: 左上の山
      [-0.98, 0.28], // 2: 左張り出し
      [-0.58, -0.34], // 3: 左下折れ
      [0.00, -0.96], // 4: 下のとがり
      [0.58, -0.34], // 5: 右下折れ
      [0.98,  0.28], // 6: 右張り出し
      [0.50,  0.88]  // 7: 右上の山
    ];

    const outer = basePts.map(([x, y]) => new THREE.Vector3(x * scale, y * scale, girdleZ));
    const back = basePts.map(([x, y]) => new THREE.Vector3(x * scale, y * scale, backZ));
    const inner = basePts.map(([x, y]) => new THREE.Vector3(
      x * scale * innerScale,
      centerY + (y * scale - centerY) * innerScale,
      tableZ
    ));
    const tableCenter = new THREE.Vector3(0, centerY, tableZ);
    const backCenter = new THREE.Vector3(0, centerY, backZ);

    const positions = [];
    const colors = [];
    const tmpCol = new THREE.Color();

    const pushTri = (a, b, c, hex) => {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      tmpCol.setHex(hex);
      for (let k = 0; k < 3; k++) {
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    };

    const pushQuad = (a, b, c, d, hex) => {
      pushTri(a, b, c, hex);
      pushTri(a, c, d, hex);
    };

    // 斜めファセット面の色（左上は明るく、右下は深くして角を際立たせる）
    const facetColors = [
      0xffb8e2, // 0->1: 左上のくぼみ斜面（ハイライト）
      0xffd6ee, // 1->2: 左上の側面（一番明るい）
      0xff75bc, // 2->3: 左下の斜面
      0xe62c86, // 3->4: 左底の斜面
      0xc9146c, // 4->5: 右底の斜面（一番濃い）
      0xe02882, // 5->6: 右下の斜面
      0xff58ab, // 6->7: 右上の斜面
      0xff9ad0  // 7->0: 右上のくぼみ斜面
    ];
    const tableColors = [
      0xff78be, 0xff89c7, 0xff6bb7, 0xff59ae,
      0xff4ba5, 0xff55ac, 0xff66b4, 0xff75bc
    ];

    const n = basePts.length;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      // 中央テーブル面（ハート型平面）
      pushTri(tableCenter, inner[i], inner[next], tableColors[i]);
      // テーブル面〜外周ガードル間の斜めファセット
      pushQuad(outer[i], outer[next], inner[next], inner[i], facetColors[i]);
      // 外周ガードル側面
      pushQuad(back[i], back[next], outer[next], outer[i], 0xb81060);
      // 裏面
      pushTri(backCenter, back[next], back[i], 0x990c50);
    }

    const gemGeo = new THREE.BufferGeometry();
    gemGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gemGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    gemGeo.computeVertexNormals();

    const gemMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    jewel.add(new THREE.Mesh(gemGeo, gemMat));

    // 外周アウトライン（BackSide）
    const gemOutMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });
    const gemOut = new THREE.Mesh(gemGeo, gemOutMat);
    gemOut.scale.set(1.09, 1.09, 1.24);
    jewel.add(gemOut);

    // 宝石カットの角ライン（極細バーで環境依存なくクッキリ描画）
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x520b2d });
    const upAxis = new THREE.Vector3(0, 1, 0);
    const barGeoCache = new Map();
    const addEdgeBar = (p1, p2, radius = 0.0042) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      if (len < 1e-5) return;
      const key = radius.toFixed(4) + '_' + len.toFixed(4);
      let geo = barGeoCache.get(key);
      if (!geo) {
        geo = new THREE.CylinderGeometry(radius, radius, len, 6);
        barGeoCache.set(key, geo);
      }
      const mesh = new THREE.Mesh(geo, lineMat);
      mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
      mesh.position.z += 0.0022;
      mesh.quaternion.setFromUnitVectors(upAxis, dir.normalize());
      jewel.add(mesh);
    };

    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      // 内側ハート（テーブル面）の縁
      addEdgeBar(inner[i], inner[next], 0.0044);
      // 内側〜外周を結ぶ放射エッジ
      addEdgeBar(inner[i], outer[i], 0.0040);
      // 外周コーナーのシャープな縁
      addEdgeBar(outer[i], outer[next], 0.0036);
    }

    // テーブル面上の小さなキラキラツヤ（4芒星＋小ドット）
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sparkleBig = new THREE.Mesh(new THREE.ShapeGeometry(createFourPointSparkleShape(0.026)), shineMat);
    sparkleBig.position.set(-0.032, 0.024, tableZ + 0.003);
    jewel.add(sparkleBig);

    const sparkleSmall = new THREE.Mesh(new THREE.ShapeGeometry(createFourPointSparkleShape(0.014)), shineMat);
    sparkleSmall.position.set(0.026, -0.022, tableZ + 0.003);
    jewel.add(sparkleSmall);

    return jewel;
  }

  // no03: スタークール
  register('starCool', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const hatColor = 0x1f62e8;
      const yellowColor = 0xffe033;

      // 青いハット（頭部右斜め上に少し傾けて密着）
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0.30, 0.50, 0.08);
      hatGroup.rotation.set(0.06, 0.14, -0.44);

      const brimGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.045, 32);
      const brimMat = new THREE.MeshBasicMaterial({ color: hatColor });
      hatGroup.add(new THREE.Mesh(brimGeo, brimMat));

      const brimOutMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });
      const brimOut = new THREE.Mesh(brimGeo, brimOutMat);
      brimOut.scale.set(1.06, 1.38, 1.06);
      hatGroup.add(brimOut);

      const crownGeo = new THREE.CylinderGeometry(0.20, 0.23, 0.38, 32);
      const crownMat = new THREE.MeshBasicMaterial({ color: hatColor });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.y = 0.20;
      hatGroup.add(crown);

      const crownOut = new THREE.Mesh(crownGeo, brimOutMat);
      crownOut.position.y = 0.20;
      crownOut.scale.set(1.08, 1.05, 1.08);
      hatGroup.add(crownOut);

      // 黄色い細い帯状のリボン
      const ribbonGeo = new THREE.CylinderGeometry(0.233, 0.238, 0.056, 32);
      const ribbonMat = new THREE.MeshBasicMaterial({ color: yellowColor });
      const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbon.position.y = 0.058;
      hatGroup.add(ribbon);

      // ハット前面の黄色い星
      const starGroup = new THREE.Group();
      starGroup.position.set(0, 0.22, 0.215);
      starGroup.rotation.x = -0.08;
      const starGeo = createFivePointStarGeometry(0.115, 0.052, 0.036);
      const starMat = new THREE.MeshBasicMaterial({ color: yellowColor });
      starGroup.add(new THREE.Mesh(starGeo, starMat));
      const starOut = new THREE.Mesh(starGeo, brimOutMat);
      starOut.scale.set(1.18, 1.18, 1.45);
      starGroup.add(starOut);
      hatGroup.add(starGroup);

      outfitGroup.add(hatGroup);

      // 胸元のハート型ピンク宝石（カット面と角エッジ付き・マイマイスマイルより約1.2倍）
      const jewelGroup = new THREE.Group();
      jewelGroup.position.set(0, -0.375, 0.545);
      jewelGroup.rotation.x = 0.42;
      jewelGroup.scale.set(1, 1, 0.85);
      jewelGroup.add(createFacetedHeartJewel(outColor));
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