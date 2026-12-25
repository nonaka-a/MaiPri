'use strict';

/*
  MaiPri 3Dまいまいモデル生成モジュール
  - 本編と開発者一覧の両方で同じ見た目・衣装パーツ生成を共有する。
  - 新しい衣装の3Dパーツは attachOutfitParts 内に outfitKey ごとに追加する。
*/
window.MaimaiModel = (() => {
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
        ctx.arc(cx + side * eyeOffsetX, eyeY - 6, 17, Math.PI * 0.1, Math.PI * 0.9);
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

  function attachOutfitParts(group, card) {
    const outfitKey = card && card.outfitKey ? card.outfitKey : 'default';
    if (outfitKey === 'default') return null;
    if (window.MaimaiOutfits) {
      return window.MaimaiOutfits.attach(group, card, {
        bodyRadius: 0.6,
        outlineColor: card.outline
      }) || null;
    }
    return null;
  }

  function build(card, expr = 'normal', blinking = false) {
    const group = new THREE.Group();
    const bodyRadius = 0.6;

    const fCanvas = document.createElement('canvas');
    fCanvas.width = 1024;
    fCanvas.height = 512;
    const fCtx = fCanvas.getContext('2d');
    const fTexture = new THREE.CanvasTexture(fCanvas);
    fTexture.encoding = THREE.sRGBEncoding;
    drawFaceOnCanvas(fCtx, fTexture, card, expr, blinking);

    const body = new THREE.Mesh(
      new THREE.SphereGeometry(bodyRadius, 36, 36),
      new THREE.MeshBasicMaterial({ map: fTexture })
    );
    body.rotation.y = -Math.PI / 2;
    group.add(body);

    const outline = new THREE.Mesh(
      new THREE.SphereGeometry(bodyRadius * 1.075, 32, 32),
      new THREE.MeshBasicMaterial({ color: card.outline, side: THREE.BackSide })
    );
    group.add(outline);

    const wingStyle = window.MaimaiOutfits ? window.MaimaiOutfits.getWingStyle(card) : null;
    const wingGeo = (wingStyle && typeof wingStyle.createGeometry === 'function')
      ? wingStyle.createGeometry(card)
      : createWingGeometry();
    const wingColor = (wingStyle && wingStyle.color !== undefined) ? wingStyle.color : 0xf4f9ff;
    const wingOutlineColor = (wingStyle && wingStyle.outlineColor !== undefined) ? wingStyle.outlineColor : 0x465275;
    const wingMat = new THREE.MeshToonMaterial({ color: wingColor });
    const wingOutlineMat = new THREE.MeshBasicMaterial({ color: wingOutlineColor, side: THREE.BackSide });

    let wsx = 1;
    let wsy = 1;
    let wsz = 1;
    if (wingStyle && wingStyle.scale !== undefined) {
      if (typeof wingStyle.scale === 'number') {
        wsx = wingStyle.scale;
        wsy = wingStyle.scale;
        wsz = wingStyle.scale;
      } else if (typeof wingStyle.scale === 'object') {
        wsx = wingStyle.scale.x !== undefined ? wingStyle.scale.x : 1;
        wsy = wingStyle.scale.y !== undefined ? wingStyle.scale.y : 1;
        wsz = wingStyle.scale.z !== undefined ? wingStyle.scale.z : 1;
      }
    }

    const lWing = new THREE.Group();
    lWing.position.set(-0.14, 0.12, -0.52);
    lWing.scale.set(wsx, wsy, wsz);
    lWing.add(new THREE.Mesh(wingGeo, wingMat));
    const leftOut = new THREE.Mesh(wingGeo, wingOutlineMat);
    leftOut.scale.set(1.08, 1.08, 1.28);
    lWing.add(leftOut);
    group.add(lWing);

    const rWing = new THREE.Group();
    rWing.position.set(0.14, 0.12, -0.52);
    rWing.scale.set(-wsx, wsy, wsz);
    rWing.add(new THREE.Mesh(wingGeo, wingMat));
    const rightOut = new THREE.Mesh(wingGeo, wingOutlineMat);
    rightOut.scale.set(1.08, 1.08, 1.28);
    rWing.add(rightOut);
    group.add(rWing);

    const updateOutfit = attachOutfitParts(group, card);

    return {
      group,
      faceCanvas: fCanvas,
      faceCtx: fCtx,
      faceTexture: fTexture,
      leftWingPivot: lWing,
      rightWingPivot: rWing,
      updateOutfit
    };
  }

  return {
    drawFaceOnCanvas,
    createWingGeometry,
    attachOutfitParts,
    build
  };
})();