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
    if (!group || !card) return null;
    const key = card.outfitKey || 'default';
    if (key === 'default') return null;
    const def = REGISTRY[key];
    if (def && typeof def.build === 'function') {
      const updater = def.build(group, card, ctx);
      return typeof updater === 'function' ? updater : null;
    }
    return null;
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

  function createWitchCrownGeometry(curve, radii, radiusOffset = 0, radialSegs = 24, tubularSegs = 28) {
    const positions = [];
    const indices = [];
    const binormal = new THREE.Vector3(0, 0, 1);
    const tangent = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const pt = new THREE.Vector3();

    const sampleRadius = t => {
      const scaled = t * (radii.length - 1);
      const i0 = Math.floor(scaled);
      const i1 = Math.min(radii.length - 1, i0 + 1);
      const f = scaled - i0;
      return radii[i0] + (radii[i1] - radii[i0]) * f;
    };

    const ringStride = radialSegs + 1;
    for (let i = 0; i <= tubularSegs; i++) {
      const t = i / tubularSegs;
      curve.getPoint(t, pt);
      curve.getTangent(t, tangent).normalize();
      normal.crossVectors(tangent, binormal).normalize();
      const r = Math.max(0.004, sampleRadius(t) + radiusOffset);

      for (let j = 0; j <= radialSegs; j++) {
        const a = (j / radialSegs) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        positions.push(
          pt.x + normal.x * cosA * r + binormal.x * sinA * r,
          pt.y + normal.y * cosA * r + binormal.y * sinA * r,
          pt.z + normal.z * cosA * r + binormal.z * sinA * r
        );
      }
    }

    for (let i = 0; i < tubularSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * ringStride + j;
        const b = (i + 1) * ringStride + j;
        const c = (i + 1) * ringStride + (j + 1);
        const d = i * ringStride + (j + 1);
        indices.push(a, b, c, a, c, d);
      }
    }

    // 底キャップ
    curve.getPoint(0, pt);
    curve.getTangent(0, tangent).normalize();
    const botCenterIdx = positions.length / 3;
    positions.push(
      pt.x - tangent.x * radiusOffset * 0.5,
      pt.y - tangent.y * radiusOffset * 0.5,
      pt.z - tangent.z * radiusOffset * 0.5
    );
    for (let j = 0; j < radialSegs; j++) {
      indices.push(botCenterIdx, j, j + 1);
    }

    // 先端キャップ
    curve.getPoint(1, pt);
    curve.getTangent(1, tangent).normalize();
    const topCenterIdx = positions.length / 3;
    positions.push(
      pt.x + tangent.x * (radiusOffset * 0.9 + 0.015),
      pt.y + tangent.y * (radiusOffset * 0.9 + 0.015),
      pt.z + tangent.z * (radiusOffset * 0.9 + 0.015)
    );
    const lastRingStart = tubularSegs * ringStride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(topCenterIdx, lastRingStart + j + 1, lastRingStart + j);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createOrangeWandTexture() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#ffa336');
    grad.addColorStop(0.55, '#ff7817');
    grad.addColorStop(1, '#d94d04');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255, 240, 200, 0.32)';
    ctx.fillRect(size * 0.18, 0, size * 0.14, size);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createFancyWandShaftGeometry(radiusOffset = 0) {
    const r = v => Math.max(0.002, v + radiusOffset);
    const pts = [
      new THREE.Vector2(0.002, 0.088 - radiusOffset * 0.6),
      new THREE.Vector2(r(0.044), 0.095),
      new THREE.Vector2(r(0.056), 0.108),
      new THREE.Vector2(r(0.058), 0.128),
      new THREE.Vector2(r(0.048), 0.150),
      new THREE.Vector2(r(0.054), 0.240),
      new THREE.Vector2(r(0.060), 0.305),
      new THREE.Vector2(r(0.069), 0.338),
      new THREE.Vector2(r(0.073), 0.362),
      new THREE.Vector2(r(0.092), 0.392),
      new THREE.Vector2(r(0.095), 0.412),
      new THREE.Vector2(r(0.070), 0.424),
      new THREE.Vector2(0.002, 0.428 + radiusOffset * 0.6)
    ];
    return new THREE.LatheGeometry(pts, 28);
  }

  function createSimpleHeartGeometry(scale = 0.0030, depth = 0.022) {
    const shape = new THREE.Shape();
    const pts = 32;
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
      bevelThickness: 0.009,
      bevelSize: 0.007,
      bevelSegments: 2,
      curveSegments: 10
    });
    geo.center();
    return geo;
  }

  function createMiniWingGeometry() {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.018);
    shape.bezierCurveTo(0.032, -0.026, 0.064, -0.030, 0.088, -0.012);
    shape.bezierCurveTo(0.104, 0.002, 0.112, 0.018, 0.098, 0.030);
    shape.bezierCurveTo(0.114, 0.044, 0.108, 0.068, 0.082, 0.072);
    shape.bezierCurveTo(0.056, 0.074, 0.024, 0.052, 0, 0.028);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 10
    });
    geo.translate(0, 0, -0.009);
    return geo;
  }

  function createFacetedStarJewel(outColor, outerR = 0.155) {
    const jewel = new THREE.Group();
    const innerR = outerR * 0.50;
    const tableScale = 0.52;
    const frontTableZ = 0.054;
    const frontGirdleZ = 0.011;
    const backGirdleZ = -0.011;
    const backTableZ = -0.054;

    const outerF = [];
    const outerB = [];
    const innerF = [];
    const innerB = [];

    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      outerF.push(new THREE.Vector3(x, y, frontGirdleZ));
      outerB.push(new THREE.Vector3(x, y, backGirdleZ));
      innerF.push(new THREE.Vector3(x * tableScale, y * tableScale, frontTableZ));
      innerB.push(new THREE.Vector3(x * tableScale, y * tableScale, backTableZ));
    }

    const frontTableCenter = new THREE.Vector3(0, 0, frontTableZ);
    const backTableCenter = new THREE.Vector3(0, 0, backTableZ);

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

    const tableColors = [
      0xfff08a, 0xffe859, 0xffe03d, 0xffd21f, 0xffc614,
      0xffbe0f, 0xffc81a, 0xffd633, 0xffe666, 0xfff399
    ];
    const facetColors = [
      0xfff6b8, 0xffe45e, 0xfffa99, 0xffcb1c, 0xf2a400,
      0xd98200, 0xe69100, 0xffbe14, 0xffdc4d, 0xffef85
    ];

    for (let i = 0; i < 10; i++) {
      const next = (i + 1) % 10;
      pushTri(frontTableCenter, innerF[i], innerF[next], tableColors[i]);
      pushQuad(outerF[i], outerF[next], innerF[next], innerF[i], facetColors[i]);
      pushQuad(outerB[i], outerB[next], outerF[next], outerF[i], 0xc97400);
      pushQuad(innerB[i], innerB[next], outerB[next], outerB[i], facetColors[(i + 5) % 10]);
      pushTri(backTableCenter, innerB[next], innerB[i], tableColors[(i + 5) % 10]);
    }

    const gemGeo = new THREE.BufferGeometry();
    gemGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gemGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    gemGeo.computeVertexNormals();

    jewel.add(new THREE.Mesh(gemGeo, new THREE.MeshBasicMaterial({ vertexColors: true })));

    const gemOut = new THREE.Mesh(gemGeo, new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide }));
    gemOut.scale.set(1.10, 1.10, 1.24);
    jewel.add(gemOut);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0x6b3a00 });
    const upAxis = new THREE.Vector3(0, 1, 0);
    const barGeoCache = new Map();
    const addEdgeBar = (p1, p2, radius = 0.0034, zBias = 0.0018) => {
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
      mesh.position.z += zBias;
      mesh.quaternion.setFromUnitVectors(upAxis, dir.normalize());
      jewel.add(mesh);
    };

    for (let i = 0; i < 10; i++) {
      const next = (i + 1) % 10;
      addEdgeBar(innerF[i], innerF[next], 0.0036, 0.0018);
      addEdgeBar(innerF[i], outerF[i], 0.0032, 0.0018);
      addEdgeBar(outerF[i], outerF[next], 0.0030, 0);
      addEdgeBar(innerB[i], innerB[next], 0.0036, -0.0018);
      addEdgeBar(innerB[i], outerB[i], 0.0032, -0.0018);
    }

    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sparkleGeo = new THREE.ShapeGeometry(createFourPointSparkleShape(0.024));
    const sparkleFront = new THREE.Mesh(sparkleGeo, shineMat);
    sparkleFront.position.set(-0.026, 0.022, frontTableZ + 0.003);
    jewel.add(sparkleFront);

    const sparkleBack = new THREE.Mesh(sparkleGeo, shineMat);
    sparkleBack.position.set(0.024, 0.020, backTableZ - 0.003);
    sparkleBack.rotation.y = Math.PI;
    jewel.add(sparkleBack);

    return jewel;
  }

  // no04: まほうつかいパープル
  register('mahoutsukaiPurple', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const purpleColor = 0x6b32c8;
      const yellowColor = 0xffe442;
      const outlineMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });

      // 紫の魔法使い帽
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0, 0.45, -0.01);
      hatGroup.rotation.x = -0.05;

      const brimGeo = new THREE.CylinderGeometry(0.66, 0.72, 0.056, 36);
      const hatMat = new THREE.MeshBasicMaterial({ color: purpleColor });
      const brim = new THREE.Mesh(brimGeo, hatMat);
      brim.position.y = 0.01;
      hatGroup.add(brim);

      const brimOut = new THREE.Mesh(brimGeo, outlineMat);
      brimOut.position.y = 0.01;
      brimOut.scale.set(1.045, 1.56, 1.045);
      hatGroup.add(brimOut);

      // 右側へ折れ曲がる三角クラウン
      const crownCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00, 0),
        new THREE.Vector3(0.00, 0.20, 0),
        new THREE.Vector3(0.02, 0.42, 0),
        new THREE.Vector3(0.12, 0.56, 0),
        new THREE.Vector3(0.28, 0.54, 0),
        new THREE.Vector3(0.43, 0.42, 0)
      ]);
      const crownRadii = [0.39, 0.31, 0.20, 0.125, 0.082, 0.032];

      const crownGeo = createWitchCrownGeometry(crownCurve, crownRadii, 0, 24, 28);
      hatGroup.add(new THREE.Mesh(crownGeo, hatMat));

      const crownOutGeo = createWitchCrownGeometry(crownCurve, crownRadii, 0.024, 24, 28);
      hatGroup.add(new THREE.Mesh(crownOutGeo, outlineMat));

      // 帽子の黄色い帯
      const bandGeo = new THREE.CylinderGeometry(0.365, 0.402, 0.092, 32);
      const bandMat = new THREE.MeshBasicMaterial({ color: yellowColor });
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = 0.078;
      hatGroup.add(band);

      const bandOut = new THREE.Mesh(bandGeo, outlineMat);
      bandOut.position.y = 0.078;
      bandOut.scale.set(1.055, 1.24, 1.055);
      hatGroup.add(bandOut);

      // 帽子先端にぶら下がる小さな黄色い星
      const cordGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8);
      const cord = new THREE.Mesh(cordGeo, bandMat);
      cord.position.set(0.43, 0.375, 0);
      hatGroup.add(cord);

      const cordOut = new THREE.Mesh(cordGeo, outlineMat);
      cordOut.position.set(0.43, 0.375, 0);
      cordOut.scale.set(1.7, 1.0, 1.7);
      hatGroup.add(cordOut);

      const tipStarGroup = new THREE.Group();
      tipStarGroup.position.set(0.43, 0.30, 0);
      tipStarGroup.rotation.z = -0.18;
      const tipStarGeo = createFivePointStarGeometry(0.105, 0.048, 0.032);
      tipStarGroup.add(new THREE.Mesh(tipStarGeo, bandMat));
      const tipStarOut = new THREE.Mesh(tipStarGeo, outlineMat);
      tipStarOut.scale.set(1.18, 1.18, 1.48);
      tipStarGroup.add(tipStarOut);
      hatGroup.add(tipStarGroup);

      outfitGroup.add(hatGroup);

      // オレンジのステッキ＋先端の浮いている宝石風の黄色い星
      const wandGroup = new THREE.Group();
      wandGroup.position.set(0.60, -0.38, 0.16);
      wandGroup.rotation.z = -0.40;

      const wandTex = createOrangeWandTexture();
      const shaftMat = new THREE.MeshBasicMaterial({ map: wandTex });
      const capMat = new THREE.MeshBasicMaterial({ color: 0xff9f38 });
      const endStarMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const heartMat = new THREE.MeshBasicMaterial({ color: 0xffa62b });
      const miniWingMat = new THREE.MeshBasicMaterial({ color: 0xffcf70 });
      const rimMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });

      // 持ち手シャフト〜受け皿カップ本体
      const shaftGeo = createFancyWandShaftGeometry(0);
      wandGroup.add(new THREE.Mesh(shaftGeo, shaftMat));
      const shaftOutGeo = createFancyWandShaftGeometry(0.015);
      wandGroup.add(new THREE.Mesh(shaftOutGeo, outlineMat));

      // 上端カップの縁取りリング
      const rimGroup = new THREE.Group();
      rimGroup.position.y = 0.408;
      const rimGeo = new THREE.TorusGeometry(0.088, 0.013, 12, 24);
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      rimMesh.rotation.x = Math.PI * 0.5;
      rimGroup.add(rimMesh);
      const rimOutGeo = new THREE.TorusGeometry(0.088, 0.023, 12, 24);
      const rimOut = new THREE.Mesh(rimOutGeo, outlineMat);
      rimOut.rotation.x = Math.PI * 0.5;
      rimGroup.add(rimOut);
      wandGroup.add(rimGroup);

      // 下端の縦リブ付きキャップ（石突き）
      const capGroup = new THREE.Group();
      capGroup.position.y = 0.072;
      const capCoreGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.050, 16);
      capGroup.add(new THREE.Mesh(capCoreGeo, capMat));
      const capCoreOut = new THREE.Mesh(capCoreGeo, outlineMat);
      capCoreOut.scale.set(1.18, 1.16, 1.18);
      capGroup.add(capCoreOut);

      const ribGeo = new THREE.SphereGeometry(0.018, 10, 10);
      const ribCount = 8;
      for (let i = 0; i < ribCount; i++) {
        const ang = (i / ribCount) * Math.PI * 2;
        const ribHolder = new THREE.Group();
        ribHolder.position.set(Math.cos(ang) * 0.048, -0.002, Math.sin(ang) * 0.048);
        ribHolder.scale.set(0.85, 1.48, 0.85);
        ribHolder.add(new THREE.Mesh(ribGeo, capMat));
        const ribOut = new THREE.Mesh(ribGeo, outlineMat);
        ribOut.scale.set(1.32, 1.24, 1.32);
        ribHolder.add(ribOut);
        capGroup.add(ribHolder);
      }
      wandGroup.add(capGroup);

      // 下端のぷっくり星飾り
      const endStarGroup = new THREE.Group();
      endStarGroup.position.y = 0.016;
      endStarGroup.rotation.z = Math.PI;
      const endStarGeo = createFivePointStarGeometry(0.056, 0.029, 0.024);
      endStarGroup.add(new THREE.Mesh(endStarGeo, endStarMat));
      const endStarOut = new THREE.Mesh(endStarGeo, outlineMat);
      endStarOut.scale.set(1.22, 1.22, 1.48);
      endStarGroup.add(endStarOut);
      wandGroup.add(endStarGroup);

      // 上部（受け皿下）の小さな羽飾り（左右貫通配置で背面からも自然に見える）
      const miniWingGeo = createMiniWingGeometry();
      const wingRight = new THREE.Group();
      wingRight.position.set(0.024, 0.340, 0);
      wingRight.rotation.z = -0.10;
      wingRight.add(new THREE.Mesh(miniWingGeo, miniWingMat));
      const wingRightOut = new THREE.Mesh(miniWingGeo, outlineMat);
      wingRightOut.scale.set(1.16, 1.18, 1.45);
      wingRight.add(wingRightOut);
      wandGroup.add(wingRight);

      const wingLeft = new THREE.Group();
      wingLeft.position.set(-0.024, 0.340, 0);
      wingLeft.rotation.z = 0.10;
      wingLeft.scale.set(-1, 1, 1);
      wingLeft.add(new THREE.Mesh(miniWingGeo, miniWingMat));
      const wingLeftOut = new THREE.Mesh(miniWingGeo, outlineMat);
      wingLeftOut.scale.set(1.16, 1.18, 1.45);
      wingLeft.add(wingLeftOut);
      wandGroup.add(wingLeft);

      // 上部ハート飾り（前後両面に配置）
      const badgeHeartGeo = createSimpleHeartGeometry(0.0029, 0.022);
      const heartFront = new THREE.Group();
      heartFront.position.set(0, 0.345, 0.068);
      heartFront.add(new THREE.Mesh(badgeHeartGeo, heartMat));
      const heartFrontOut = new THREE.Mesh(badgeHeartGeo, outlineMat);
      heartFrontOut.scale.set(1.20, 1.20, 1.40);
      heartFront.add(heartFrontOut);
      wandGroup.add(heartFront);

      const heartBack = new THREE.Group();
      heartBack.position.set(0, 0.345, -0.068);
      heartBack.rotation.y = Math.PI;
      heartBack.add(new THREE.Mesh(badgeHeartGeo, heartMat));
      const heartBackOut = new THREE.Mesh(badgeHeartGeo, outlineMat);
      heartBackOut.scale.set(1.20, 1.20, 1.40);
      heartBack.add(heartBackOut);
      wandGroup.add(heartBack);

      // 受け皿と星をつなぐ台座パーツ
      const starMountGeo = new THREE.CylinderGeometry(0.032, 0.044, 0.055, 16);
      const starMount = new THREE.Mesh(starMountGeo, rimMat);
      starMount.position.y = 0.432;
      wandGroup.add(starMount);
      const starMountOut = new THREE.Mesh(starMountGeo, outlineMat);
      starMountOut.position.y = 0.432;
      starMountOut.scale.set(1.22, 1.08, 1.22);
      wandGroup.add(starMountOut);

      // 受け皿に固定するスター宝石
      const wandStarGroup = new THREE.Group();
      wandStarGroup.position.set(0, 0.505, 0);
      wandStarGroup.rotation.z = 0;
      wandStarGroup.add(createFacetedStarJewel(outColor, 0.145));
      wandGroup.add(wandStarGroup);

      outfitGroup.add(wandGroup);

      group.add(outfitGroup);
    }
  });

  function createChocolatePipGeometry(w = 0.126, h = 0.088, d = 0.022) {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const s = new THREE.Shape();
    s.moveTo(-hw, -hh);
    s.lineTo(hw, -hh);
    s.lineTo(hw, hh);
    s.lineTo(-hw, hh);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2
    });
    geo.translate(0, 0, -d * 0.5);
    return geo;
  }

  function createCandyWrapperSideGeometry() {
    const s = new THREE.Shape();
    s.moveTo(0.032, -0.032);
    s.lineTo(0.242, -0.108);
    const teeth = 5;
    const yMin = -0.108;
    const yMax = 0.108;
    const step = (yMax - yMin) / teeth;
    for (let i = 0; i < teeth; i++) {
      const yMid = yMin + step * (i + 0.5);
      const yEnd = yMin + step * (i + 1);
      s.lineTo(0.278, yMid);
      s.lineTo(0.242, yEnd);
    }
    s.lineTo(0.032, 0.032);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.020,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.005,
      bevelSegments: 2
    });
    geo.translate(0, 0, -0.010);
    return geo;
  }

  function createPinkCandyBallTexture() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#ff9ed0');
    grad.addColorStop(0.55, '#ff4fa3');
    grad.addColorStop(1, '#cf2074');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(size * 0.40, size * 0.36, 15, 11, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(size * 0.56, size * 0.48, 6, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createCandyStickTexture() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#ffda59');
    grad.addColorStop(0.55, '#ffa61c');
    grad.addColorStop(1, '#d97300');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255, 250, 210, 0.38)';
    ctx.fillRect(size * 0.16, 0, size * 0.15, size);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSwirlCandyTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#ff4fa3';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const turns = 3.1;
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const ang = f * turns * Math.PI * 2;
      const rad = f * 124;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // ふちの淡いピンクリング
    ctx.strokeStyle = '#ff72b8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.stroke();

    // ツヤハイライト
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx - 38, cy - 42, 34, 15, -0.58, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createKonpeitoGeometry(coreR = 0.036, bumpR = 0.017) {
    const positions = [];
    const normals = [];
    const pushSphere = (radius, ox, oy, oz, widthSegs = 7, heightSegs = 5) => {
      const s = new THREE.SphereGeometry(radius, widthSegs, heightSegs);
      const nonIdx = s.toNonIndexed();
      const posAttr = nonIdx.attributes.position;
      const normAttr = nonIdx.attributes.normal;
      for (let i = 0; i < posAttr.count; i++) {
        positions.push(
          posAttr.getX(i) + ox,
          posAttr.getY(i) + oy,
          posAttr.getZ(i) + oz
        );
        normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      }
      s.dispose();
      nonIdx.dispose();
    };

    pushSphere(coreR, 0, 0, 0, 8, 6);

    const phi = (1 + Math.sqrt(5)) * 0.5;
    const inv = 1 / Math.hypot(1, phi);
    const dirs = [
      [0, 1, phi], [0, -1, phi], [0, 1, -phi], [0, -1, -phi],
      [1, phi, 0], [-1, phi, 0], [1, -phi, 0], [-1, -phi, 0],
      [phi, 0, 1], [-phi, 0, 1], [phi, 0, -1], [-phi, 0, -1]
    ];
    const dist = coreR * 0.88;
    for (let i = 0; i < dirs.length; i++) {
      const [dx, dy, dz] = dirs[i];
      pushSphere(bumpR, dx * inv * dist, dy * inv * dist, dz * inv * dist, 6, 4);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geo;
  }

  // no05: おかしスペシャル
  register('okashiSpecial', {
    build(group, card, ctx = {}) {
      const outfitGroup = new THREE.Group();
      const bodyRadius = ctx.bodyRadius !== undefined ? ctx.bodyRadius : 0.6;
      const outColor = 0x240b09;
      const outlineMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });

      // 1. 板チョコのハット（右斜め上）
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0.30, 0.50, 0.08);
      hatGroup.rotation.set(0.06, 0.14, -0.44);

      const chocoBrimMat = new THREE.MeshBasicMaterial({ color: 0x3f1e0e });
      const chocoDarkMat = new THREE.MeshBasicMaterial({ color: 0x261108 });
      const chocoPipMat = new THREE.MeshBasicMaterial({ color: 0x4d2714 });

      const brimGeo = new THREE.CylinderGeometry(0.34, 0.35, 0.044, 32);
      hatGroup.add(new THREE.Mesh(brimGeo, chocoBrimMat));
      const brimOut = new THREE.Mesh(brimGeo, outlineMat);
      brimOut.scale.set(1.07, 1.42, 1.07);
      hatGroup.add(brimOut);

      // クラウン本体（溝部分になる濃いチョコ色）
      const crownGeo = new THREE.CylinderGeometry(0.20, 0.235, 0.38, 32);
      const crown = new THREE.Mesh(crownGeo, chocoDarkMat);
      crown.position.y = 0.20;
      hatGroup.add(crown);

      const crownOut = new THREE.Mesh(crownGeo, outlineMat);
      crownOut.position.y = 0.20;
      crownOut.scale.set(1.13, 1.08, 1.13);
      hatGroup.add(crownOut);

      // 立体的な板チョコの格子ブロック（3段×8列）
      const pipGeo = createChocolatePipGeometry(0.118, 0.082, 0.022);
      const rows = [0.082, 0.200, 0.318];
      const cols = 8;
      const crownSlope = -0.092;
      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const py = rows[rIdx];
        const frac = (py - 0.01) / 0.38;
        const rad = 0.235 - frac * 0.035 + 0.008;
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const ang = (cIdx / cols) * Math.PI * 2;
          const pipHolder = new THREE.Group();
          pipHolder.position.set(Math.sin(ang) * rad, py, Math.cos(ang) * rad);
          pipHolder.rotation.y = ang;
          const pipMesh = new THREE.Mesh(pipGeo, chocoPipMat);
          pipMesh.rotation.x = crownSlope;
          pipHolder.add(pipMesh);
          hatGroup.add(pipHolder);
        }
      }

      // ハット天面の2×2板チョコブロック
      const topPipGeo = createChocolatePipGeometry(0.125, 0.125, 0.020);
      const topOffsets = [[-0.072, -0.072], [0.072, -0.072], [-0.072, 0.072], [0.072, 0.072]];
      for (let i = 0; i < topOffsets.length; i++) {
        const [ox, oz] = topOffsets[i];
        const topPip = new THREE.Mesh(topPipGeo, chocoPipMat);
        topPip.position.set(ox, 0.394, oz);
        topPip.rotation.x = -Math.PI * 0.5;
        hatGroup.add(topPip);
      }

      outfitGroup.add(hatGroup);

      // 2. 胸元のリボン風キャンディ（包み紙＋中央ピンク飴玉）
      const candyBowGroup = new THREE.Group();
      candyBowGroup.position.set(0, -0.365, 0.538);
      candyBowGroup.rotation.x = 0.58;

      const wrapMat = new THREE.MeshBasicMaterial({ color: 0xff6eb4 });
      const creaseMat = new THREE.MeshBasicMaterial({ color: 0xd63682 });
      const wrapGeo = createCandyWrapperSideGeometry();
      const creaseGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.19, 8);

      const buildWrapperSide = () => {
        const sideGroup = new THREE.Group();
        sideGroup.add(new THREE.Mesh(wrapGeo, wrapMat));
        const wrapOut = new THREE.Mesh(wrapGeo, outlineMat);
        wrapOut.scale.set(1.06, 1.12, 1.48);
        sideGroup.add(wrapOut);

        const creaseAngles = [-0.20, 0, 0.20];
        for (let i = 0; i < creaseAngles.length; i++) {
          const ang = creaseAngles[i];
          const crease = new THREE.Mesh(creaseGeo, creaseMat);
          crease.position.set(0.155, Math.sin(ang) * 0.055, 0.018);
          crease.rotation.z = -Math.PI * 0.5 + ang;
          sideGroup.add(crease);
        }
        return sideGroup;
      };

      const rightWrapPivot = new THREE.Group();
      rightWrapPivot.rotation.y = 0.30;
      rightWrapPivot.add(buildWrapperSide());
      candyBowGroup.add(rightWrapPivot);

      const leftWrapPivot = new THREE.Group();
      leftWrapPivot.rotation.y = -0.30;
      const leftWrapMirror = new THREE.Group();
      leftWrapMirror.scale.set(-1, 1, 1);
      leftWrapMirror.add(buildWrapperSide());
      leftWrapPivot.add(leftWrapMirror);
      candyBowGroup.add(leftWrapPivot);

      const ballHolder = new THREE.Group();
      ballHolder.position.set(0, 0, 0.026);
      ballHolder.scale.set(1, 1, 0.62);
      const ballTex = createPinkCandyBallTexture();
      const ballGeo = new THREE.SphereGeometry(0.102, 24, 24);
      const ballMesh = new THREE.Mesh(ballGeo, new THREE.MeshBasicMaterial({ map: ballTex }));
      ballMesh.rotation.y = -Math.PI * 0.5;
      ballHolder.add(ballMesh);
      const ballOut = new THREE.Mesh(ballGeo, outlineMat);
      ballOut.scale.setScalar(1.15);
      ballHolder.add(ballOut);
      candyBowGroup.add(ballHolder);

      outfitGroup.add(candyBowGroup);

      // 3. ペロペロキャンディ（右側・斜め上向き）
      const lollipopGroup = new THREE.Group();
      lollipopGroup.position.set(0.60, -0.36, 0.16);
      lollipopGroup.rotation.z = -0.42;

      const stickTex = createCandyStickTexture();
      const stickMat = new THREE.MeshBasicMaterial({ map: stickTex });
      const stickGeo = new THREE.CylinderGeometry(0.044, 0.038, 0.43, 20);
      const stickMesh = new THREE.Mesh(stickGeo, stickMat);
      stickMesh.position.y = 0.215;
      lollipopGroup.add(stickMesh);

      const stickOutGeo = new THREE.CylinderGeometry(0.056, 0.050, 0.455, 20);
      const stickOut = new THREE.Mesh(stickOutGeo, outlineMat);
      stickOut.position.y = 0.215;
      lollipopGroup.add(stickOut);

      const stickCapGeo = new THREE.SphereGeometry(0.038, 16, 12);
      const stickCap = new THREE.Mesh(stickCapGeo, new THREE.MeshBasicMaterial({ color: 0xe88608 }));
      stickCap.position.y = 0.0;
      lollipopGroup.add(stickCap);
      const stickCapOut = new THREE.Mesh(stickCapGeo, outlineMat);
      stickCapOut.position.y = 0.0;
      stickCapOut.scale.setScalar(1.32);
      lollipopGroup.add(stickCapOut);

      // 持ち手とキャンディのつなぎリング
      const collarGeo = new THREE.TorusGeometry(0.048, 0.015, 10, 20);
      const collarMat = new THREE.MeshBasicMaterial({ color: 0xff80c0 });
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.y = 0.368;
      collar.rotation.x = Math.PI * 0.5;
      lollipopGroup.add(collar);
      const collarOut = new THREE.Mesh(collarGeo, outlineMat);
      collarOut.position.y = 0.368;
      collarOut.rotation.x = Math.PI * 0.5;
      collarOut.scale.set(1.16, 1.16, 1.38);
      lollipopGroup.add(collarOut);

      // うずまきロリポップ本体（表裏両面に渦巻き＋厚み）
      const swirlTex = createSwirlCandyTexture();
      const swirlSideMat = new THREE.MeshBasicMaterial({ color: 0xff62b0 });
      const swirlFaceMat = new THREE.MeshBasicMaterial({ map: swirlTex });
      const candyDiscGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.072, 36);
      const candyDisc = new THREE.Mesh(candyDiscGeo, [swirlSideMat, swirlFaceMat, swirlFaceMat]);
      candyDisc.position.y = 0.515;
      candyDisc.rotation.x = Math.PI * 0.5;
      lollipopGroup.add(candyDisc);

      const candyDiscOutGeo = new THREE.CylinderGeometry(0.171, 0.171, 0.092, 36);
      const candyDiscOut = new THREE.Mesh(candyDiscOutGeo, outlineMat);
      candyDiscOut.position.y = 0.515;
      candyDiscOut.rotation.x = Math.PI * 0.5;
      lollipopGroup.add(candyDiscOut);

      outfitGroup.add(lollipopGroup);

      // 4. パステルカラフルの金平糖（顔まわり＋背中・側面）
      const konpeitoGeo = createKonpeitoGeometry(0.036, 0.017);
      const konpeitoPalette = [
        0xff94cc, // パステルピンク
        0x7be3ff, // パステル水色
        0xfff07a, // レモンイエロー
        0xd0a6ff, // ラベンダー
        0x9effd2, // ミント
        0xffb88c  // ピーチ
      ];
      const konpeitoMats = konpeitoPalette.map(hex => new THREE.MeshBasicMaterial({ color: hex }));
      const konpeitoPlacements = [
        // 顔まわり（目・口を避けた頬・こめかみ）
        { lon: -38, lat: 22, colorIdx: 2, scale: 1.04 },
        { lon: 38, lat: 12, colorIdx: 0, scale: 1.04 },
        { lon: -50, lat: -10, colorIdx: 1, scale: 0.90 },
        // 背中（羽の位置 ±165° / lat +12° を避ける）
        { lon: -138, lat: 30, colorIdx: 3, scale: 1.06 },
        { lon: 132, lat: 26, colorIdx: 4, scale: 1.00 },
        { lon: 118, lat: -20, colorIdx: 5, scale: 0.98 }
      ];

      const kDist = bodyRadius * 1.016;
      for (let i = 0; i < konpeitoPlacements.length; i++) {
        const kp = konpeitoPlacements[i];
        const lon = (kp.lon * Math.PI) / 180;
        const lat = (kp.lat * Math.PI) / 180;
        const holder = new THREE.Group();
        holder.position.set(
          kDist * Math.cos(lat) * Math.sin(lon),
          kDist * Math.sin(lat),
          kDist * Math.cos(lat) * Math.cos(lon)
        );
        holder.rotation.set(i * 0.7, lon, i * 0.5);
        holder.scale.setScalar(kp.scale);
        holder.add(new THREE.Mesh(konpeitoGeo, konpeitoMats[kp.colorIdx]));
        const kOut = new THREE.Mesh(konpeitoGeo, outlineMat);
        kOut.scale.setScalar(1.16);
        holder.add(kOut);
        outfitGroup.add(holder);
      }

      group.add(outfitGroup);
    }
  });

  function createFacetedPolygonJewel({
    basePts,
    tableScale = 0.54,
    tableZ = 0.038,
    girdleZ = 0.008,
    backZ = -0.016,
    baseColor = 0xff4fa3,
    edgeRadius = 0.0028,
    outColor = 0x240b09,
    sparkleSize = 0.015,
    extraEdges = null
  }) {
    const jewel = new THREE.Group();
    const n = basePts.length;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      cx += basePts[i][0];
      cy += basePts[i][1];
    }
    cx /= n;
    cy /= n;

    const outer = basePts.map(([x, y]) => new THREE.Vector3(x, y, girdleZ));
    const back = basePts.map(([x, y]) => new THREE.Vector3(x, y, backZ));
    const inner = basePts.map(([x, y]) => new THREE.Vector3(
      cx + (x - cx) * tableScale,
      cy + (y - cy) * tableScale,
      tableZ
    ));
    const tableCenter = new THREE.Vector3(cx, cy, tableZ);
    const backCenter = new THREE.Vector3(cx, cy, backZ);

    const midCol = new THREE.Color(baseColor);
    const lightCol = midCol.clone().lerp(new THREE.Color(0xffffff), 0.56);
    const darkCol = midCol.clone().lerp(new THREE.Color(0x000000), 0.36);
    const sideCol = midCol.clone().lerp(new THREE.Color(0x000000), 0.44);
    const backCol = midCol.clone().lerp(new THREE.Color(0x000000), 0.54);
    const edgeCol = midCol.clone().lerp(new THREE.Color(0x000000), 0.58);

    const positions = [];
    const colors = [];
    const workCol = new THREE.Color();

    const pushTri = (a, b, c, col) => {
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      for (let k = 0; k < 3; k++) {
        colors.push(col.r, col.g, col.b);
      }
    };

    const pushQuad = (a, b, c, d, col) => {
      pushTri(a, b, c, col);
      pushTri(a, c, d, col);
    };

    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const mx = (basePts[i][0] + basePts[next][0]) * 0.5 - cx;
      const my = (basePts[i][1] + basePts[next][1]) * 0.5 - cy;
      const mLen = Math.max(1e-5, Math.hypot(mx, my));
      const shade = ((mx / mLen) * -0.65 + (my / mLen) * 0.76) * 0.5 + 0.5;

      if (shade >= 0.5) {
        workCol.copy(midCol).lerp(lightCol, (shade - 0.5) * 1.9);
      } else {
        workCol.copy(darkCol).lerp(midCol, shade * 1.9);
      }
      const facetCol = workCol.clone();

      workCol.copy(midCol).lerp(lightCol, shade * 0.42);
      const tableCol = workCol.clone();

      pushTri(tableCenter, inner[i], inner[next], tableCol);
      pushQuad(outer[i], outer[next], inner[next], inner[i], facetCol);
      pushQuad(back[i], back[next], outer[next], outer[i], sideCol);
      pushTri(backCenter, back[next], back[i], backCol);
    }

    const gemGeo = new THREE.BufferGeometry();
    gemGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gemGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    gemGeo.computeVertexNormals();
    jewel.add(new THREE.Mesh(gemGeo, new THREE.MeshBasicMaterial({ vertexColors: true })));

    const gemOut = new THREE.Mesh(gemGeo, new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide }));
    gemOut.scale.set(1.12, 1.12, 1.24);
    jewel.add(gemOut);

    // 角エッジラインを1ジオメトリへ統合
    const barPositions = [];
    const upAxis = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const unitScale = new THREE.Vector3(1, 1, 1);
    const mat4 = new THREE.Matrix4();

    const addBar = (p1, p2, r = edgeRadius, zBias = 0.0018) => {
      dir.subVectors(p2, p1);
      const len = dir.length();
      if (len < 1e-5) return;
      mid.addVectors(p1, p2).multiplyScalar(0.5);
      mid.z += zBias;
      quat.setFromUnitVectors(upAxis, dir.normalize());
      mat4.compose(mid, quat, unitScale);
      const cyl = new THREE.CylinderGeometry(r, r, len, 5);
      const nonIdx = cyl.toNonIndexed();
      nonIdx.applyMatrix4(mat4);
      const pa = nonIdx.attributes.position;
      for (let k = 0; k < pa.count; k++) {
        barPositions.push(pa.getX(k), pa.getY(k), pa.getZ(k));
      }
      cyl.dispose();
      nonIdx.dispose();
    };

    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      addBar(inner[i], inner[next], edgeRadius, 0.0018);
      addBar(inner[i], outer[i], edgeRadius * 0.92, 0.0018);
      addBar(outer[i], outer[next], edgeRadius * 0.88, 0.0012);
    }

    if (Array.isArray(extraEdges)) {
      for (let i = 0; i < extraEdges.length; i++) {
        const [a, b] = extraEdges[i];
        addBar(a, b, edgeRadius * 0.95, 0.0022);
      }
    }

    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(barPositions, 3));
    jewel.add(new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: edgeCol })));

    // 白ツヤ（4芒星）
    if (sparkleSize > 0) {
      const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const sp = new THREE.Mesh(new THREE.ShapeGeometry(createFourPointSparkleShape(sparkleSize)), shineMat);
      sp.position.set(cx - sparkleSize * 0.85, cy + sparkleSize * 0.72, tableZ + 0.003);
      jewel.add(sp);
    }

    return jewel;
  }

  function buildSmallJewelPoints(kind) {
    if (kind === 'heart') {
      const s = 0.082;
      return [
        [0.00 * s,  0.40 * s],
        [-0.50 * s, 0.88 * s],
        [-0.98 * s, 0.28 * s],
        [-0.58 * s, -0.34 * s],
        [0.00 * s, -0.96 * s],
        [0.58 * s, -0.34 * s],
        [0.98 * s,  0.28 * s],
        [0.50 * s,  0.88 * s]
      ];
    }
    if (kind === 'star') {
      const pts = [];
      const outerR = 0.085;
      const innerR = 0.042;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / 5 + Math.PI / 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return pts;
    }
    if (kind === 'emerald') {
      return [
        [-0.042,  0.079],
        [-0.065,  0.051],
        [-0.065, -0.051],
        [-0.042, -0.079],
        [ 0.042, -0.079],
        [ 0.065, -0.051],
        [ 0.065,  0.051],
        [ 0.042,  0.079]
      ];
    }
    // diamond（ひし形）
    return [
      [ 0.000,  0.085],
      [-0.064,  0.000],
      [ 0.000, -0.085],
      [ 0.064,  0.000]
    ];
  }

  function createFlatRingGeometry(innerR, outerR, depth, bevel = 0.014) {
    const s = new THREE.Shape();
    s.absarc(0, 0, outerR, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.85,
      bevelSegments: 2,
      curveSegments: 48
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }

  // no06: キラキラジュエリー
  register('kirakiraJewelry', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const outlineMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });

      // 1. 縦にかかる黄緑のリング
      const ringGroup = new THREE.Group();
      const ringGeo = createFlatRingGeometry(0.67, 0.86, 0.064, 0.014);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x9fe62e });
      ringGroup.add(new THREE.Mesh(ringGeo, ringMat));

      const ringOutGeo = createFlatRingGeometry(0.648, 0.884, 0.096, 0.014);
      ringGroup.add(new THREE.Mesh(ringOutGeo, outlineMat));

      // 2. リングに埋め込むカラフルな角ばった宝石（ハート・星・ひし形・エメラルド・表裏両面）
      const gemLayout = [
        { deg: 0,   kind: 'heart',   color: 0xff4791, upright: true },
        { deg: 36,  kind: 'star',    color: 0xffe033, upright: true },
        { deg: 72,  kind: 'diamond', color: 0x38d9ff, upright: false },
        { deg: 108, kind: 'emerald', color: 0xff8c24, upright: false },
        { deg: 144, kind: 'heart',   color: 0xa855f7, upright: true },
        { deg: 180, kind: 'star',    color: 0x2575fc, upright: true },
        { deg: 216, kind: 'emerald', color: 0xff4d4d, upright: false },
        { deg: 252, kind: 'diamond', color: 0xbff4ff, upright: false },
        { deg: 288, kind: 'heart',   color: 0xffb703, upright: true },
        { deg: 324, kind: 'star',    color: 0xff7ec8, upright: true }
      ];

      const gemOrbitR = 0.765;
      for (let i = 0; i < gemLayout.length; i++) {
        const spec = gemLayout[i];
        const rad = (spec.deg * Math.PI) / 180;
        const gx = Math.sin(rad) * gemOrbitR;
        const gy = Math.cos(rad) * gemOrbitR;
        const rotZ = spec.upright ? -Math.sin(rad) * 0.22 : -rad;
        const pts = buildSmallJewelPoints(spec.kind);
        const jewelOpts = {
          basePts: pts,
          tableScale: 0.56,
          tableZ: 0.034,
          girdleZ: 0.008,
          backZ: -0.012,
          baseColor: spec.color,
          edgeRadius: 0.0024,
          outColor,
          sparkleSize: 0.013
        };

        const frontHolder = new THREE.Group();
        frontHolder.position.set(gx, gy, 0.044);
        frontHolder.rotation.z = rotZ;
        frontHolder.add(createFacetedPolygonJewel(jewelOpts));
        ringGroup.add(frontHolder);

        const backHolder = new THREE.Group();
        backHolder.position.set(gx, gy, -0.044);
        backHolder.rotation.set(0, Math.PI, -rotZ);
        backHolder.add(createFacetedPolygonJewel(jewelOpts));
        ringGroup.add(backHolder);
      }

      outfitGroup.add(ringGroup);

      // 3. 胸元の青いダイヤ（スタークールのハートと同程度のサイズ）
      const chestJewelGroup = new THREE.Group();
      chestJewelGroup.position.set(0, -0.375, 0.545);
      chestJewelGroup.rotation.x = 0.42;
      chestJewelGroup.scale.set(1, 1, 0.85);

      const diamondPts = [
        [-0.088,  0.122],
        [-0.146,  0.042],
        [-0.068, -0.048],
        [ 0.000, -0.136],
        [ 0.068, -0.048],
        [ 0.146,  0.042],
        [ 0.088,  0.122],
        [ 0.000,  0.122]
      ];
      const chestDiamond = createFacetedPolygonJewel({
        basePts: diamondPts,
        tableScale: 0.55,
        tableZ: 0.082,
        girdleZ: 0.016,
        backZ: -0.042,
        baseColor: 0x2299ff,
        edgeRadius: 0.0040,
        outColor,
        sparkleSize: 0.026,
        extraEdges: [
          [new THREE.Vector3(-0.080, 0.036, 0.082), new THREE.Vector3(0.080, 0.036, 0.082)],
          [new THREE.Vector3(-0.048, 0.036, 0.082), new THREE.Vector3(0.000, -0.072, 0.082)],
          [new THREE.Vector3( 0.048, 0.036, 0.082), new THREE.Vector3(0.000, -0.072, 0.082)]
        ]
      });
      chestJewelGroup.add(chestDiamond);
      outfitGroup.add(chestJewelGroup);

      group.add(outfitGroup);
    }
  });

  function createRedPlaidTexture(repeatX = 1) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#d62839';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(Math.PI * 0.25);
    const span = size * 2;
    const step = 48;

    // 淡いピンクの斜め帯
    ctx.fillStyle = 'rgba(255, 132, 184, 0.55)';
    for (let p = -span; p < span; p += step) {
      ctx.fillRect(p, -span, 18, span * 2);
      ctx.fillRect(-span, p, span * 2, 18);
    }

    // 黒茶の引き締めライン
    ctx.fillStyle = 'rgba(43, 15, 24, 0.72)';
    for (let p = -span; p < span; p += step) {
      ctx.fillRect(p + 18, -span, 6, span * 2);
      ctx.fillRect(-span, p + 18, span * 2, 6);
    }

    // 白のアクセント細線
    ctx.fillStyle = 'rgba(255, 242, 246, 0.65)';
    for (let p = -span; p < span; p += step) {
      ctx.fillRect(p + 34, -span, 3, span * 2);
      ctx.fillRect(-span, p + 34, span * 2, 3);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    if (repeatX > 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, 1);
    }
    return tex;
  }

  function createStripeBrimTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    // CylinderGeometry天面・底面UVの向きに合わせ、正面から見て縦ストライプになるよう水平帯で描画
    const stripes = [
      { y: 0.14, h: 0.065, color: '#1b72e8' },
      { y: 0.34, h: 0.060, color: '#e62e3d' },
      { y: 0.56, h: 0.065, color: '#ff74b5' },
      { y: 0.78, h: 0.065, color: '#1b72e8' }
    ];
    for (let i = 0; i < stripes.length; i++) {
      const st = stripes[i];
      ctx.fillStyle = st.color;
      ctx.fillRect(0, st.y * size, size, st.h * size);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createFlatDiamondAccentGeometry(hw = 0.095, hh = 0.115, depth = 0.022) {
    const s = new THREE.Shape();
    s.moveTo(0, hh);
    s.lineTo(-hw, 0);
    s.lineTo(0, -hh);
    s.lineTo(hw, 0);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.007,
      bevelSize: 0.005,
      bevelSegments: 2
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }

  function createHangingDiamondGeometry(hw = 0.064, h = 0.155, depth = 0.012) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(-hw, -h * 0.5);
    s.lineTo(0, -h);
    s.lineTo(hw, -h * 0.5);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 1
    });
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  }

  // no07: おきにいりチェック
  register('okiniiriCheck', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const outlineMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });

      // 1. 赤チェック柄のトップハット（白地ストライプつば＋黄色ひし形アクセント）
      const hatGroup = new THREE.Group();
      hatGroup.position.set(0.05, 0.605, 0.08);
      hatGroup.rotation.set(0.28, 0, -0.05);

      const brimTex = createStripeBrimTexture();
      const brimSideMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const brimCapMat = new THREE.MeshBasicMaterial({ map: brimTex });
      const brimGeo = new THREE.CylinderGeometry(0.54, 0.56, 0.096, 36);
      hatGroup.add(new THREE.Mesh(brimGeo, [brimSideMat, brimCapMat, brimSideMat]));

      const brimOut = new THREE.Mesh(brimGeo, outlineMat);
      brimOut.scale.set(1.05, 1.26, 1.05);
      hatGroup.add(brimOut);

      const crownSideTex = createRedPlaidTexture(3);
      const crownTopTex = createRedPlaidTexture(1);
      const crownSideMat = new THREE.MeshBasicMaterial({ map: crownSideTex });
      const crownTopMat = new THREE.MeshBasicMaterial({ map: crownTopTex });
      const crownGeo = new THREE.CylinderGeometry(0.32, 0.25, 0.36, 32);
      const crown = new THREE.Mesh(crownGeo, [crownSideMat, crownTopMat, crownTopMat]);
      crown.position.y = 0.22;
      hatGroup.add(crown);

      const crownOut = new THREE.Mesh(crownGeo, outlineMat);
      crownOut.position.y = 0.22;
      crownOut.scale.set(1.07, 1.06, 1.07);
      hatGroup.add(crownOut);

      // 前面の黄色いひし形アクセント
      const hatDiamondGeo = createFlatDiamondAccentGeometry(0.086, 0.110, 0.022);
      const hatDiamondMat = new THREE.MeshBasicMaterial({ color: 0xffe033 });
      const hatDiamondGroup = new THREE.Group();
      hatDiamondGroup.position.set(0, 0.225, 0.305);
      hatDiamondGroup.rotation.x = -0.19;
      hatDiamondGroup.add(new THREE.Mesh(hatDiamondGeo, hatDiamondMat));
      const hatDiamondOut = new THREE.Mesh(hatDiamondGeo, outlineMat);
      hatDiamondOut.scale.set(1.16, 1.16, 1.42);
      hatDiamondGroup.add(hatDiamondOut);
      hatGroup.add(hatDiamondGroup);

      outfitGroup.add(hatGroup);

      // 2. 顔の横から垂れる青い薄いひし形チェーン（左右2本・ゆらゆら揺れる）
      const diamondHeight = 0.155;
      const hangGeo = createHangingDiamondGeometry(0.064, diamondHeight, 0.012);
      const blueMats = [
        new THREE.MeshBasicMaterial({ color: 0x1f6fe5 }),
        new THREE.MeshBasicMaterial({ color: 0x45a3ff })
      ];
      const swingLinks = [];

      const buildSwingChain = (side, anchorX, anchorY, anchorZ, phaseOffset) => {
        const root = new THREE.Group();
        root.position.set(anchorX, anchorY, anchorZ);
        let parent = root;
        const count = 5;

        for (let i = 0; i < count; i++) {
          const link = new THREE.Group();
          if (i > 0) {
            link.position.set(0, -(diamondHeight - 0.010), 0);
          }
          link.add(new THREE.Mesh(hangGeo, blueMats[i % 2]));
          const linkOut = new THREE.Mesh(hangGeo, outlineMat);
          linkOut.position.y = 0.008;
          linkOut.scale.set(1.16, 1.10, 1.65);
          link.add(linkOut);
          parent.add(link);
          swingLinks.push({
            link,
            index: i,
            side,
            baseX: i === 0 ? -0.26 : (i === 1 ? 0.22 : 0.0),
            baseZ: i === 0 ? side * 0.22 : (i === 1 ? side * -0.14 : side * -0.02),
            phaseOffset
          });
          parent = link;
        }
        return root;
      };

      outfitGroup.add(buildSwingChain(-1, -0.43, 0.18, 0.44, 0.0));
      outfitGroup.add(buildSwingChain(1, 0.43, 0.18, 0.44, 1.15));

      group.add(outfitGroup);

      return function updateOkiniiriCheck(t) {
        for (let i = 0; i < swingLinks.length; i++) {
          const item = swingLinks[i];
          const k = item.index;
          const lag = k * 0.58;
          const swayZ = Math.sin(t * 2.5 - lag + item.phaseOffset) * (0.055 + k * 0.022)
            + Math.sin(t * 4.3 - lag * 1.2 + item.phaseOffset) * 0.020;
          const swayX = Math.sin(t * 1.9 - lag * 0.9 + item.phaseOffset * 0.8) * (k === 0 ? 0.020 : 0.042 + k * 0.018);
          const twistY = Math.sin(t * 2.2 - lag + item.phaseOffset) * (0.10 + k * 0.045) * item.side;
          item.link.rotation.z = item.baseZ + swayZ * item.side;
          item.link.rotation.x = item.baseX + swayX;
          item.link.rotation.y = twistY;
        }
      };
    }
  });

  function createGoldRoundBuckleTexture() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    const outerGrad = ctx.createLinearGradient(0, 0, 0, size);
    outerGrad.addColorStop(0, '#ffe866');
    outerGrad.addColorStop(0.55, '#ffb703');
    outerGrad.addColorStop(1, '#d97a00');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#fff599';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.30, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#9c5200';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.30, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(cx - 12, cy - 14, 12, 8, -0.5, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createEighthNoteMesh(fillMat, outlineMat, flagScale = 1.0) {
    const note = new THREE.Group();

    // 符頭（傾けたぷっくり楕円）
    const headHolder = new THREE.Group();
    headHolder.position.set(-0.075, -0.105, 0);
    headHolder.rotation.z = 0.38;
    headHolder.scale.set(1.22, 0.90, 0.64);
    const headGeo = new THREE.SphereGeometry(0.088, 20, 16);
    headHolder.add(new THREE.Mesh(headGeo, fillMat));
    const headOut = new THREE.Mesh(headGeo, outlineMat);
    headOut.scale.set(1.16, 1.20, 1.24);
    headHolder.add(headOut);
    note.add(headHolder);

    // 符幹
    const stemGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.31, 14);
    const stem = new THREE.Mesh(stemGeo, fillMat);
    stem.position.set(0.005, 0.055, 0);
    note.add(stem);
    const stemOutGeo = new THREE.CylinderGeometry(0.041, 0.041, 0.33, 14);
    const stemOut = new THREE.Mesh(stemOutGeo, outlineMat);
    stemOut.position.set(0.005, 0.055, 0);
    note.add(stemOut);

    // 符幹上端の丸みキャップ
    const topCapGeo = new THREE.SphereGeometry(0.029, 12, 10);
    const topCap = new THREE.Mesh(topCapGeo, fillMat);
    topCap.position.set(0.005, 0.210, 0);
    note.add(topCap);
    const topCapOut = new THREE.Mesh(topCapGeo, outlineMat);
    topCapOut.position.set(0.005, 0.210, 0);
    topCapOut.scale.setScalar(1.42);
    note.add(topCapOut);

    // 旗（くるっと右下に垂れる立体チューブ）
    const flagCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.005, 0.205, 0.002),
      new THREE.Vector3(0.085 * flagScale, 0.165, 0.004),
      new THREE.Vector3(0.145 * flagScale, 0.065, 0.005),
      new THREE.Vector3(0.130 * flagScale, -0.040, 0.004),
      new THREE.Vector3(0.168 * flagScale, -0.092, 0.002)
    ]);
    const flagGeo = new THREE.TubeGeometry(flagCurve, 22, 0.027, 10, false);
    note.add(new THREE.Mesh(flagGeo, fillMat));
    const flagOutGeo = new THREE.TubeGeometry(flagCurve, 22, 0.040, 10, false);
    note.add(new THREE.Mesh(flagOutGeo, outlineMat));

    const flagTipGeo = new THREE.SphereGeometry(0.027, 10, 10);
    const flagTip = new THREE.Mesh(flagTipGeo, fillMat);
    flagTip.position.set(0.168 * flagScale, -0.092, 0.002);
    note.add(flagTip);
    const flagTipOut = new THREE.Mesh(flagTipGeo, outlineMat);
    flagTipOut.position.set(0.168 * flagScale, -0.092, 0.002);
    flagTipOut.scale.setScalar(1.46);
    note.add(flagTipOut);

    return note;
  }

  function createDoubleEighthNoteMesh(fillMat, outlineMat) {
    const note = new THREE.Group();
    const headGeo = new THREE.SphereGeometry(0.072, 18, 14);
    const stemGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.24, 12);
    const stemOutGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.26, 12);

    const heads = [
      { x: -0.105, y: -0.095, stemH: 0.245 },
      { x:  0.075, y: -0.055, stemH: 0.245 }
    ];
    for (let i = 0; i < heads.length; i++) {
      const h = heads[i];
      const holder = new THREE.Group();
      holder.position.set(h.x, h.y, 0);
      holder.rotation.z = 0.36;
      holder.scale.set(1.18, 0.88, 0.62);
      holder.add(new THREE.Mesh(headGeo, fillMat));
      const hOut = new THREE.Mesh(headGeo, outlineMat);
      hOut.scale.set(1.18, 1.22, 1.26);
      holder.add(hOut);
      note.add(holder);

      const sx = h.x + 0.058;
      const sy = h.y + h.stemH * 0.5 + 0.005;
      const stem = new THREE.Mesh(stemGeo, fillMat);
      stem.position.set(sx, sy, 0);
      note.add(stem);
      const sOut = new THREE.Mesh(stemOutGeo, outlineMat);
      sOut.position.set(sx, sy, 0);
      note.add(sOut);
    }

    // 上端をつなぐ連桁
    const beamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.047, 0.145, 0.003),
      new THREE.Vector3(0.043, 0.165, 0.003),
      new THREE.Vector3(0.133, 0.185, 0.003)
    ]);
    const beamGeo = new THREE.TubeGeometry(beamCurve, 10, 0.032, 10, false);
    note.add(new THREE.Mesh(beamGeo, fillMat));
    const beamOutGeo = new THREE.TubeGeometry(beamCurve, 10, 0.044, 10, false);
    note.add(new THREE.Mesh(beamOutGeo, outlineMat));

    const capGeo = new THREE.SphereGeometry(0.032, 10, 10);
    [[-0.047, 0.145], [0.133, 0.185]].forEach(([cx, cy]) => {
      const cap = new THREE.Mesh(capGeo, fillMat);
      cap.position.set(cx, cy, 0.003);
      note.add(cap);
      const capOut = new THREE.Mesh(capGeo, outlineMat);
      capOut.position.set(cx, cy, 0.003);
      capOut.scale.setScalar(1.38);
      note.add(capOut);
    });

    return note;
  }

  function createTrebleClefMesh(fillMat, outlineMat) {
    const clef = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.055, -0.235, 0.000),
      new THREE.Vector3( 0.015, -0.260, 0.000),
      new THREE.Vector3( 0.036, -0.185, 0.000),
      new THREE.Vector3( 0.006,  0.025, 0.008),
      new THREE.Vector3(-0.012,  0.220, 0.004),
      new THREE.Vector3( 0.030,  0.290, 0.000),
      new THREE.Vector3( 0.092,  0.238, -0.004),
      new THREE.Vector3( 0.058,  0.140, -0.008),
      new THREE.Vector3(-0.045,  0.060, -0.006),
      new THREE.Vector3(-0.135, -0.022, 0.000),
      new THREE.Vector3(-0.118, -0.132, 0.004),
      new THREE.Vector3( 0.002, -0.162, 0.008),
      new THREE.Vector3( 0.116, -0.105, 0.008),
      new THREE.Vector3( 0.118, -0.005, 0.004),
      new THREE.Vector3( 0.045,  0.048, 0.000),
      new THREE.Vector3(-0.034,  0.022, -0.004),
      new THREE.Vector3(-0.030, -0.042, -0.004),
      new THREE.Vector3( 0.028, -0.056, 0.000)
    ]);

    const tubeGeo = new THREE.TubeGeometry(curve, 84, 0.026, 10, false);
    clef.add(new THREE.Mesh(tubeGeo, fillMat));

    const tubeOutGeo = new THREE.TubeGeometry(curve, 84, 0.039, 10, false);
    clef.add(new THREE.Mesh(tubeOutGeo, outlineMat));

    // 下端の丸い玉
    const dotGeo = new THREE.SphereGeometry(0.044, 14, 12);
    const dot = new THREE.Mesh(dotGeo, fillMat);
    dot.position.set(-0.058, -0.230, 0.000);
    clef.add(dot);
    const dotOut = new THREE.Mesh(dotGeo, outlineMat);
    dotOut.position.set(-0.058, -0.230, 0.000);
    dotOut.scale.setScalar(1.28);
    clef.add(dotOut);

    // 内側巻き終わりの丸キャップ
    const endCapGeo = new THREE.SphereGeometry(0.027, 10, 10);
    const endCap = new THREE.Mesh(endCapGeo, fillMat);
    endCap.position.set(0.028, -0.056, 0.000);
    clef.add(endCap);
    const endCapOut = new THREE.Mesh(endCapGeo, outlineMat);
    endCapOut.position.set(0.028, -0.056, 0.000);
    endCapOut.scale.setScalar(1.44);
    clef.add(endCapOut);

    return clef;
  }

  // no08: キラキラメロディ
  register('kirakiraMelody', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const outlineMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });

      // 1. お腹の黄色い水平ベルト（口の下端 y ≈ -0.243 を避けて配置）
      const beltY = -0.335;
      const bandR = 0.528;
      const bandGeo = new THREE.TorusGeometry(bandR, 0.044, 16, 64);
      const bandMat = new THREE.MeshBasicMaterial({ color: 0xffe033 });
      const bandMesh = new THREE.Mesh(bandGeo, bandMat);
      bandMesh.position.y = beltY;
      bandMesh.rotation.x = Math.PI * 0.5;
      outfitGroup.add(bandMesh);

      const bandOutGeo = new THREE.TorusGeometry(bandR, 0.062, 16, 64);
      const bandOut = new THREE.Mesh(bandOutGeo, outlineMat);
      bandOut.position.y = beltY;
      bandOut.rotation.x = Math.PI * 0.5;
      outfitGroup.add(bandOut);

      // ベルト中央の丸いバックル飾り（親Groupで扁平化・位置調整）
      const buckleGroup = new THREE.Group();
      buckleGroup.position.set(0, beltY, 0.562);
      buckleGroup.rotation.x = 0.22;
      buckleGroup.scale.set(1, 1, 0.58);

      const buckleTex = createGoldRoundBuckleTexture();
      const buckleGeo = new THREE.SphereGeometry(0.092, 22, 20);
      const buckleMesh = new THREE.Mesh(buckleGeo, new THREE.MeshBasicMaterial({ map: buckleTex }));
      buckleMesh.rotation.y = -Math.PI * 0.5;
      buckleGroup.add(buckleMesh);

      const buckleOut = new THREE.Mesh(buckleGeo, outlineMat);
      buckleOut.scale.setScalar(1.20);
      buckleGroup.add(buckleOut);
      outfitGroup.add(buckleGroup);

      // 2. 周囲に浮かぶ立体音符・ト音記号
      const pinkNoteMat = new THREE.MeshBasicMaterial({ color: 0xff62b2 });
      const blueNoteMat = new THREE.MeshBasicMaterial({ color: 0x3ec8ff });

      const floaters = [];
      const addFloater = (mesh, pos, rot, scale, bobAmp, bobSpeed, swayAmp, phase) => {
        const holder = new THREE.Group();
        holder.position.set(pos[0], pos[1], pos[2]);
        holder.rotation.set(rot[0], rot[1], rot[2]);
        holder.scale.setScalar(scale);
        holder.add(mesh);
        outfitGroup.add(holder);
        floaters.push({
          holder,
          baseY: pos[1],
          baseRotZ: rot[2],
          baseRotY: rot[1],
          bobAmp,
          bobSpeed,
          swayAmp,
          phase
        });
      };

      // 右上：大きいピンクの八分音符（♪）
      addFloater(
        createEighthNoteMesh(pinkNoteMat, outlineMat, 1.05),
        [0.81, 0.50, 0.16],
        [0.04, -0.14, -0.16],
        0.98,
        0.048,
        2.3,
        0.10,
        0.0
      );

      // 左下：大きい水色のト音記号（𝄞）（床リング y=-0.62 より上に浮かせる）
      addFloater(
        createTrebleClefMesh(blueNoteMat, outlineMat),
        [-0.79, -0.26, 0.18],
        [0.02, 0.14, 0.10],
        1.02,
        0.042,
        1.9,
        0.08,
        1.4
      );

      // 左上（反対側）：小さい水色の八分音符（♪）
      addFloater(
        createEighthNoteMesh(blueNoteMat, outlineMat, 0.96),
        [-0.77, 0.50, 0.14],
        [0.04, 0.16, 0.16],
        0.64,
        0.052,
        2.7,
        0.12,
        2.6
      );

      // 右下（反対側）：小さいピンクの二連八分音符（♫）
      addFloater(
        createDoubleEighthNoteMesh(pinkNoteMat, outlineMat),
        [0.79, -0.29, 0.16],
        [0.02, -0.16, -0.10],
        0.66,
        0.044,
        2.5,
        0.11,
        4.0
      );

      group.add(outfitGroup);

      return function updateKirakiraMelody(t) {
        for (let i = 0; i < floaters.length; i++) {
          const item = floaters[i];
          item.holder.position.y = item.baseY + Math.sin(t * item.bobSpeed + item.phase) * item.bobAmp;
          item.holder.rotation.z = item.baseRotZ + Math.sin(t * (item.bobSpeed * 0.72) + item.phase) * item.swayAmp;
          item.holder.rotation.y = item.baseRotY + Math.cos(t * (item.bobSpeed * 0.54) + item.phase) * (item.swayAmp * 0.9);
        }
      };
    }
  });

  function drawHeartBuddyHalfBase(ctx, offsetX) {
    ctx.fillStyle = '#f4538a';
    ctx.fillRect(offsetX, 0, 512, 512);

    ctx.fillStyle = '#d62c6d';
    ctx.beginPath();
    ctx.moveTo(offsetX, 340);
    ctx.quadraticCurveTo(offsetX + 256, 445, offsetX + 512, 340);
    ctx.lineTo(offsetX + 512, 512);
    ctx.lineTo(offsetX, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 198, 224, 0.58)';
    ctx.beginPath();
    ctx.ellipse(offsetX + 150, 148, 56, 26, -0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHeartBuddyTexture(ctx, texture, expr, blinking) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(ctx.canvas.width / 1024, ctx.canvas.height / 512);

    drawHeartBuddyHalfBase(ctx, 0);
    drawHeartBuddyHalfBase(ctx, 512);

    const cx = 256;
    const cy = 256;
    const eyeY = cy - 18;
    const eyeOffX = 60;

    ctx.fillStyle = 'rgba(255, 180, 206, 0.72)';
    ctx.beginPath();
    ctx.ellipse(cx - 88, cy + 20, 22, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 88, cy + 20, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawOpenEye = (ex, ey, r = 20) => {
      ctx.fillStyle = '#3b0c1b';
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 6, ey - 7, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawHappyArc = (ex, ey) => {
      ctx.strokeStyle = '#3b0c1b';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, ey + 6, 17, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    };

    const drawClosedBlink = (ex, ey) => {
      ctx.strokeStyle = '#3b0c1b';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 16, ey + 2);
      ctx.quadraticCurveTo(ex, ey + 10, ex + 16, ey + 2);
      ctx.stroke();
    };

    if (blinking) {
      drawClosedBlink(cx - eyeOffX, eyeY);
      drawClosedBlink(cx + eyeOffX, eyeY);
    } else if (expr === 'happy') {
      drawHappyArc(cx - eyeOffX, eyeY);
      drawHappyArc(cx + eyeOffX, eyeY);
    } else if (expr === 'wink') {
      drawOpenEye(cx - eyeOffX, eyeY, 20);
      drawHappyArc(cx + eyeOffX, eyeY);
    } else {
      drawOpenEye(cx - eyeOffX, eyeY, 20);
      drawOpenEye(cx + eyeOffX, eyeY, 20);
    }

    const mouthY = cy + 24;
    ctx.strokeStyle = '#3b0c1b';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const mw = expr === 'happy' ? 60 : 52;
    const mh = expr === 'happy' ? 42 : 34;
    ctx.fillStyle = '#d93829';
    ctx.beginPath();
    ctx.moveTo(cx - mw, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 12, cx + mw, mouthY);
    ctx.quadraticCurveTo(cx + mw * 0.72, mouthY + mh * 1.9, cx, mouthY + mh * 1.9);
    ctx.quadraticCurveTo(cx - mw * 0.72, mouthY + mh * 1.9, cx - mw, mouthY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    texture.needsUpdate = true;
  }

  function createHeartBuddyMini() {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.78);
    heartShape.bezierCurveTo(-0.18, -0.64, -0.82, -0.22, -0.82, 0.30);
    heartShape.bezierCurveTo(-0.82, 0.72, -0.34, 0.84, 0, 0.44);
    heartShape.bezierCurveTo(0.34, 0.84, 0.82, 0.72, 0.82, 0.30);
    heartShape.bezierCurveTo(0.82, -0.22, 0.18, -0.64, 0, -0.78);

    const rawGeo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.58,
      bevelSize: 0.24,
      bevelSegments: 10,
      curveSegments: 28
    });
    rawGeo.center();
    rawGeo.computeBoundingBox();

    const size = new THREE.Vector3();
    rawGeo.boundingBox.getSize(size);
    const minY = rawGeo.boundingBox.min.y;
    const maxY = rawGeo.boundingBox.max.y;
    const heightRange = maxY - minY || 1;
    const span = Math.max(size.x, size.y) * 1.04;

    const rawPos = rawGeo.attributes.position;
    for (let i = 0; i < rawPos.count; i++) {
      const y = rawPos.getY(i);
      const z = rawPos.getZ(i);
      const t = Math.max(0, Math.min(1, (y - minY) / heightRange));
      const zScale = 0.08 + 1.06 * Math.sin(t * Math.PI * 0.56);
      rawPos.setZ(i, z * zScale);
    }

    const heartGeo = rawGeo.toNonIndexed();
    rawGeo.dispose();
    heartGeo.computeVertexNormals();
    const posAttr = heartGeo.attributes.position;
    const uvArray = new Float32Array(posAttr.count * 2);

    for (let i = 0; i < posAttr.count; i += 3) {
      const z0 = posAttr.getZ(i);
      const z1 = posAttr.getZ(i + 1);
      const z2 = posAttr.getZ(i + 2);
      const isFront = (z0 + z1 + z2) / 3 >= 0;

      for (let k = 0; k < 3; k++) {
        const idx = i + k;
        const vx = posAttr.getX(idx);
        const vy = posAttr.getY(idx);
        const u = isFront
          ? 0.25 + (vx / span) * 0.46
          : 0.75 + (-vx / span) * 0.46;
        const v = 0.5 + (vy / span) * 0.92;
        uvArray[idx * 2] = u;
        uvArray[idx * 2 + 1] = v;
      }
    }
    heartGeo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;

    drawHeartBuddyTexture(ctx, texture, 'happy', false);

    const heartMat = new THREE.MeshBasicMaterial({ map: texture });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: 0x450b20,
      side: THREE.BackSide
    });

    bodyGroup.add(new THREE.Mesh(heartGeo, heartMat));
    const heartOutline = new THREE.Mesh(heartGeo, outlineMat);
    heartOutline.scale.set(1.075, 1.075, 1.09);
    bodyGroup.add(heartOutline);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.02);
    wingShape.bezierCurveTo(-0.18, 0.08, -0.45, 0.36, -0.78, 0.34);
    wingShape.bezierCurveTo(-0.98, 0.32, -1.04, 0.14, -0.84, 0.04);
    wingShape.bezierCurveTo(-0.96, -0.02, -0.94, -0.18, -0.72, -0.20);
    wingShape.bezierCurveTo(-0.82, -0.28, -0.74, -0.44, -0.46, -0.34);
    wingShape.bezierCurveTo(-0.26, -0.26, -0.10, -0.14, 0, -0.12);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 16
    });
    wingGeo.translate(0, 0, -0.04);

    const wingMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const leftWingPivot = new THREE.Group();
    leftWingPivot.position.set(-0.22, -0.02, -0.35);
    leftWingPivot.add(new THREE.Mesh(wingGeo, wingMat));
    const leftWingOutline = new THREE.Mesh(wingGeo, outlineMat);
    leftWingOutline.scale.set(1.09, 1.09, 1.25);
    leftWingPivot.add(leftWingOutline);
    bodyGroup.add(leftWingPivot);

    const rightWingPivot = new THREE.Group();
    rightWingPivot.position.set(0.22, -0.02, -0.35);
    rightWingPivot.scale.x = -1;
    rightWingPivot.add(new THREE.Mesh(wingGeo, wingMat));
    const rightWingOutline = new THREE.Mesh(wingGeo, outlineMat);
    rightWingOutline.scale.set(1.09, 1.09, 1.25);
    rightWingPivot.add(rightWingOutline);
    bodyGroup.add(rightWingPivot);

    return {
      root,
      bodyGroup,
      leftWingPivot,
      rightWingPivot,
      ctx,
      texture
    };
  }

  function createFloatingCuteHeartMesh(heartGeo, fillMat, outlineMat, shineMat, shineGeo) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(heartGeo, fillMat));
    const out = new THREE.Mesh(heartGeo, outlineMat);
    out.scale.set(1.16, 1.16, 1.38);
    g.add(out);

    // 表裏両面に小さなツヤハイライト
    const frontShine = new THREE.Mesh(shineGeo, shineMat);
    frontShine.position.set(-0.048, 0.048, 0.036);
    frontShine.rotation.z = -0.35;
    g.add(frontShine);

    const backShine = new THREE.Mesh(shineGeo, shineMat);
    backShine.position.set(0.048, 0.048, -0.036);
    backShine.rotation.set(0, Math.PI, -0.35);
    g.add(backShine);

    return g;
  }

  // no09: ハートキュート（ハートちゃんコラボ）
  register('heartCute', {
    build(group) {
      const outfitGroup = new THREE.Group();

      // 1. コラボキャラ「ハートちゃん」（まいまいと同サイズで右横に浮遊）
      const buddy = createHeartBuddyMini();
      const buddyBaseX = 1.36;
      const buddyBaseY = 0.04;
      const buddyBaseZ = 0.06;
      const buddyBaseYaw = -0.24;
      buddy.root.position.set(buddyBaseX, buddyBaseY, buddyBaseZ);
      buddy.root.rotation.y = buddyBaseYaw;
      buddy.root.scale.setScalar(0.56);
      outfitGroup.add(buddy.root);

      let buddyExpr = 'happy';
      let buddyMoodTimer = 2.6;
      let buddyBlinkTimer = 2.1;
      let buddyBlinking = false;

      // 2. まいまい周囲に浮遊するピンクのハート（本体アウトライン半径0.645から離して配置）
      const heartGeo = createSimpleHeartGeometry(0.0095, 0.040);
      const heartOutlineMat = new THREE.MeshBasicMaterial({ color: 0x450b20, side: THREE.BackSide });
      const heartMatDeep = new THREE.MeshBasicMaterial({ color: 0xff5fa8 });
      const heartMatSoft = new THREE.MeshBasicMaterial({ color: 0xff8bc4 });
      const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const shineGeo = new THREE.CircleGeometry(0.022, 12);

      const floatHearts = [];
      const addHeart = (pos, rot, scale, mat, bobAmp, bobSpeed, swayAmp, phase) => {
        const holder = new THREE.Group();
        holder.position.set(pos[0], pos[1], pos[2]);
        holder.rotation.set(rot[0], rot[1], rot[2]);
        holder.scale.setScalar(scale);
        holder.add(createFloatingCuteHeartMesh(heartGeo, mat, heartOutlineMat, shineMat, shineGeo));
        outfitGroup.add(holder);
        floatHearts.push({
          holder,
          baseY: pos[1],
          baseRotZ: rot[2],
          baseRotY: rot[1],
          bobAmp,
          bobSpeed,
          swayAmp,
          phase
        });
      };

      // 右上：大きめピンクハート
      addHeart([0.74, 0.62, 0.14], [0.04, -0.18, -0.22], 1.00, heartMatDeep, 0.046, 2.2, 0.10, 0.0);
      // 左上：中ピンクハート
      addHeart([-0.82, 0.48, 0.16], [0.04, 0.18, 0.24], 0.80, heartMatSoft, 0.050, 2.6, 0.12, 1.3);
      // 左下：中ピンクハート
      addHeart([-0.78, -0.34, 0.16], [0.02, 0.16, 0.16], 0.78, heartMatDeep, 0.042, 2.0, 0.09, 2.6);
      // 手前下：小ピンクハート（口を避けて床より上に浮かせる）
      addHeart([-0.18, -0.50, 0.52], [0.16, 0.08, -0.12], 0.56, heartMatSoft, 0.032, 2.8, 0.11, 3.8);
      // 右下：小ピンクハート（まいまいとハートちゃんの間の下側）
      addHeart([0.68, -0.44, 0.34], [0.06, -0.14, 0.14], 0.54, heartMatSoft, 0.038, 2.4, 0.12, 5.0);

      group.add(outfitGroup);

      return function updateHeartCute(t, dt = 0.016) {
        const safeDt = Math.min(0.05, Math.max(0, dt));

        // ハートちゃんの定位置ふわふわ浮遊・傾き・羽ばたき
        const bob = Math.sin(t * 2.2) * 0.12;
        buddy.root.position.y = buddyBaseY + bob;
        buddy.root.rotation.y = buddyBaseYaw + Math.sin(t * 1.1) * 0.12;
        buddy.bodyGroup.rotation.z = Math.sin(t * 2.1) * 0.09;
        buddy.bodyGroup.rotation.x = Math.cos(t * 1.6) * 0.07;

        const flap = Math.sin(t * 6.8) * 0.42;
        buddy.leftWingPivot.rotation.y = 0.35 + flap;
        buddy.leftWingPivot.rotation.z = Math.sin(t * 6.8) * 0.14;
        buddy.rightWingPivot.rotation.y = -0.35 - flap;
        buddy.rightWingPivot.rotation.z = -Math.sin(t * 6.8) * 0.14;

        // まばたき & 表情切替（happy / wink / normal）
        let needRedraw = false;
        buddyBlinkTimer -= safeDt;
        if (buddyBlinkTimer <= 0) {
          buddyBlinking = !buddyBlinking;
          buddyBlinkTimer = buddyBlinking ? 0.11 : 2.3 + Math.random() * 2.4;
          needRedraw = true;
        }
        buddyMoodTimer -= safeDt;
        if (buddyMoodTimer <= 0) {
          buddyMoodTimer = 2.6 + Math.random() * 2.2;
          const next = buddyExpr === 'happy' ? 'wink' : (buddyExpr === 'wink' ? 'normal' : 'happy');
          if (next !== buddyExpr) {
            buddyExpr = next;
            needRedraw = true;
          }
        }
        if (needRedraw) {
          drawHeartBuddyTexture(buddy.ctx, buddy.texture, buddyExpr, buddyBlinking);
        }

        // 周囲のピンクハート浮遊
        for (let i = 0; i < floatHearts.length; i++) {
          const item = floatHearts[i];
          item.holder.position.y = item.baseY + Math.sin(t * item.bobSpeed + item.phase) * item.bobAmp;
          item.holder.rotation.z = item.baseRotZ + Math.sin(t * (item.bobSpeed * 0.7) + item.phase) * item.swayAmp;
          item.holder.rotation.y = item.baseRotY + Math.cos(t * (item.bobSpeed * 0.5) + item.phase) * (item.swayAmp * 0.9);
        }
      };
    }
  });

  function createCrossStarMesh(starGeo, fillMat, outlineMat, coreGeo, coreMat) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(starGeo, fillMat));

    const out = new THREE.Mesh(starGeo, outlineMat);
    out.scale.set(1.14, 1.14, 1.38);
    g.add(out);

    // 表裏両面の中央に白い丸ハイライト
    const frontCore = new THREE.Mesh(coreGeo, coreMat);
    frontCore.position.set(0, 0, 0.036);
    g.add(frontCore);

    const backCore = new THREE.Mesh(coreGeo, coreMat);
    backCore.position.set(0, 0, -0.036);
    backCore.rotation.y = Math.PI;
    g.add(backCore);

    return g;
  }

  // no10: マイプリ天使
  register('maipriTenshi', {
    build(group) {
      const outfitGroup = new THREE.Group();
      const outColor = 0x240b09;
      const outlineMat = new THREE.MeshBasicMaterial({ color: outColor, side: THREE.BackSide });

      // 1. 頭上の光輪（アウトラインなしの柔らかい発光ゴールド3層トーラス）
      const haloBaseY = 0.78;
      const haloGroup = new THREE.Group();
      haloGroup.position.set(0, haloBaseY, 0);

      const haloCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff39e });
      const haloCore = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 16, 48), haloCoreMat);
      haloCore.rotation.x = Math.PI * 0.5;
      haloGroup.add(haloCore);

      const haloGlowMat = new THREE.MeshBasicMaterial({
        color: 0xffe055,
        transparent: true,
        opacity: 0.36,
        depthWrite: false
      });
      const haloGlow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.062, 16, 48), haloGlowMat);
      haloGlow.rotation.x = Math.PI * 0.5;
      haloGroup.add(haloGlow);

      const haloAuraMat = new THREE.MeshBasicMaterial({
        color: 0xfff8c4,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const haloAura = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.098, 14, 40), haloAuraMat);
      haloAura.rotation.x = Math.PI * 0.5;
      haloGroup.add(haloAura);

      outfitGroup.add(haloGroup);

      // 2. 対角4箇所の浮遊パーツ（左上・右下＝ピンクハート、右上・左下＝黄色い十字星）
      const heartGeo = createSimpleHeartGeometry(0.0095, 0.040);
      const heartMat = new THREE.MeshBasicMaterial({ color: 0xff70b6 });
      const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const shineGeo = new THREE.CircleGeometry(0.022, 12);

      const crossShape = createFourPointSparkleShape(0.205);
      const crossGeo = new THREE.ExtrudeGeometry(crossShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.010,
        bevelSegments: 2,
        curveSegments: 8
      });
      crossGeo.translate(0, 0, -0.018);
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xffe44d });
      const crossCoreGeo = new THREE.CircleGeometry(0.040, 16);

      const floaters = [];
      const addFloater = (mesh, pos, rot, scale, bobAmp, bobSpeed, swayAmp, phase) => {
        const holder = new THREE.Group();
        holder.position.set(pos[0], pos[1], pos[2]);
        holder.rotation.set(rot[0], rot[1], rot[2]);
        holder.scale.setScalar(scale);
        holder.add(mesh);
        outfitGroup.add(holder);
        floaters.push({
          holder,
          baseY: pos[1],
          baseRotZ: rot[2],
          baseRotY: rot[1],
          bobAmp,
          bobSpeed,
          swayAmp,
          phase
        });
      };

      // 左上：ピンクのハート
      addFloater(
        createFloatingCuteHeartMesh(heartGeo, heartMat, outlineMat, shineMat, shineGeo),
        [-0.78, 0.50, 0.15],
        [0.04, 0.16, 0.20],
        0.88,
        0.044,
        2.3,
        0.10,
        0.0
      );

      // 右下：ピンクのハート
      addFloater(
        createFloatingCuteHeartMesh(heartGeo, heartMat, outlineMat, shineMat, shineGeo),
        [0.78, -0.32, 0.15],
        [0.04, -0.16, -0.18],
        0.86,
        0.040,
        2.1,
        0.09,
        1.6
      );

      // 右上：黄色い十字星（4芒星）
      addFloater(
        createCrossStarMesh(crossGeo, crossMat, outlineMat, crossCoreGeo, shineMat),
        [0.80, 0.48, 0.16],
        [0.03, -0.15, -0.16],
        0.94,
        0.046,
        2.5,
        0.12,
        0.8
      );

      // 左下：黄色い十字星（4芒星）
      addFloater(
        createCrossStarMesh(crossGeo, crossMat, outlineMat, crossCoreGeo, shineMat),
        [-0.80, -0.34, 0.16],
        [0.03, 0.15, 0.14],
        0.92,
        0.042,
        2.2,
        0.11,
        2.8
      );

      group.add(outfitGroup);

      return function updateMaipriTenshi(t) {
        // 光輪の穏やかな浮遊・呼吸グロウ
        haloGroup.position.y = haloBaseY + Math.sin(t * 2.1) * 0.032;
        haloGroup.rotation.z = Math.sin(t * 1.4) * 0.045;
        haloGroup.rotation.x = Math.cos(t * 1.1) * 0.035;
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.0);
        haloGlowMat.opacity = 0.28 + pulse * 0.16;
        haloAuraMat.opacity = 0.11 + pulse * 0.10;

        // 4隅のハート・十字星浮遊
        for (let i = 0; i < floaters.length; i++) {
          const item = floaters[i];
          item.holder.position.y = item.baseY + Math.sin(t * item.bobSpeed + item.phase) * item.bobAmp;
          item.holder.rotation.z = item.baseRotZ + Math.sin(t * (item.bobSpeed * 0.72) + item.phase) * item.swayAmp;
          item.holder.rotation.y = item.baseRotY + Math.cos(t * (item.bobSpeed * 0.52) + item.phase) * (item.swayAmp * 0.9);
        }
      };
    }
  });

  return {
    register,
    has,
    getWingStyle,
    attach
  };
})();