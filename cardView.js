'use strict';

/*
  MaiPri 印刷用カード・開発者用一覧ビュー
  - キャラカード（type: 'character'）と衣装カード（type: 'costume'）の両方を描画する。
  - マーカー描画は CardData.getMarkerCodeById を使い、IDが飛び番でも安全に動作する。
  - 開発者一覧の3Dプレビューは WebGLRenderer を1つだけ共有して各2D canvasへ転送する。
*/
window.CardView = (() => {
  const DEV_PREVIEW_SIZE = 240;
  let devPreviewRenderer = null;
  let devPreviewScene = null;
  let devPreviewCamera = null;
  let devCatalogEntries = [];

  function drawMarkerCanvas(canvas, cardId) {
    if (!canvas) return;
    const code = window.CardData.getMarkerCodeById(cardId);
    if (!code) return;
    const ctx = canvas.getContext('2d');
    const cell = canvas.width / 6;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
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
    const isCostume = c.type === 'costume';
    const card = document.createElement('div');
    card.className = 'printCard' + (isCostume ? ' isCostumeCard' : '');
    card.style.setProperty('--card-accent', c.cardAccent);
    card.style.setProperty('--card-accent2', c.cardAccent2);
    card.style.setProperty('--card-light', c.cardLight);
    card.style.setProperty('--card-dark', c.cardDark);
    const idAttr = markerCanvasId ? ' id="' + markerCanvasId + '"' : '';
    const cardNo = isCostume
      ? 'CS-' + String(c.id).padStart(3, '0')
      : 'MP-' + String(c.id + 1).padStart(3, '0');
    const starsText = '★'.repeat(Math.max(1, Math.min(5, c.rarity || 1)));
    const pillLabel = isCostume ? 'タイプ' : 'なまえ';
    const pillValue = isCostume ? 'いしょうカード' : c.name;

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
              '<span class="pillTag">' + pillLabel + '</span>' +
              '<div class="cardName">' + pillValue + '</div>' +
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
    const sheet = document.getElementById('printSheet');
    if (!sheet || sheet.dataset.built) return;
    sheet.dataset.built = '1';
    window.CardData.CATALOG.forEach(c => {
      const markerId = 'marker-' + c.id;
      const card = createCardElement(c, markerId);
      sheet.appendChild(card);
      drawMarkerCanvas(document.getElementById(markerId), c.id);
    });
  }

  function printCards() {
    buildPrintCards();
    setTimeout(() => window.print(), 80);
  }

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

  function createDevCardRow(c, has3d) {
    const isCostume = c.type === 'costume';
    const previewTarget = isCostume
      ? window.CardData.buildEquipped(window.CardData.getDefaultCharacterCard(), c)
      : c;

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

    const mult = window.CardData.getScoreMultiplier(c.kirakiraPower).toFixed(2);
    const typeLabel = isCostume ? '衣装カード' : 'キャラカード';
    const subRowHtml = isCostume
      ? '<div><dt>プレビュー素体</dt><dd>' + previewTarget.name + ' で試着</dd></div>'
      : '<div><dt>キャラ素体</dt><dd>' + c.name + ' (charId: ' + c.characterId + ')</dd></div>';
    const bodySwatchHtml = isCostume
      ? ''
      : '<span title="body: ' + c.body + '" style="background:' + c.body + '"></span>';

    const infoWrap = document.createElement('div');
    infoWrap.className = 'devCardInfo';
    infoWrap.innerHTML =
      '<div class="devInfoTitle">' +
        '<span class="devIdBadge">ID ' + c.id + '</span>' +
        '<span class="devTypeBadge' + (isCostume ? ' isCostume' : '') + '">' + typeLabel + '</span>' +
        '<span class="devCharName">' + c.displayName + '</span>' +
      '</div>' +
      '<dl class="devInfoList">' +
        subRowHtml +
        '<div><dt>衣装 / キー</dt><dd>' + c.costumeName + ' / <code>' + c.outfitKey + '</code></dd></div>' +
        '<div><dt>レアリティ</dt><dd>' + '★'.repeat(c.rarity) + ' (' + c.rarity + ')</dd></div>' +
        '<div class="devPowerRow"><dt>キラキラパワー</dt><dd><strong>' + c.kirakiraPower + ' KP</strong><span class="devMultBadge">×' + mult + '</span></dd></div>' +
        '<div><dt>カラー</dt><dd class="devSwatches">' +
          bodySwatchHtml +
          '<span title="accent: ' + c.cardAccent + '" style="background:' + c.cardAccent + '"></span>' +
          '<span title="accent2: ' + c.cardAccent2 + '" style="background:' + c.cardAccent2 + '"></span>' +
          '<span title="light: ' + c.cardLight + '" style="background:' + c.cardLight + '"></span>' +
          '<span title="dark: ' + c.cardDark + '" style="background:' + c.cardDark + '"></span>' +
        '</dd></div>' +
      '</dl>';

    item.appendChild(modelWrap);
    item.appendChild(cardWrap);
    item.appendChild(infoWrap);

    if (has3d && window.MaimaiModel) {
      const built = window.MaimaiModel.build(previewTarget, 'happy', false);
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

    return item;
  }

  function buildDevCatalog() {
    const grid = document.getElementById('devCatalogGrid');
    const countEl = document.getElementById('devCatalogCount');
    if (!grid || grid.dataset.built) return;
    grid.dataset.built = '1';
    devCatalogEntries = [];

    const charCards = window.CardData.getCharacterCards();
    const costumeCards = window.CardData.getCostumeCards();
    if (countEl) {
      countEl.textContent = 'キャラ ' + charCards.length + '件 / 衣装 ' + costumeCards.length + '件';
    }

    const has3d = ensureDevPreviewRenderer();

    const charHeading = document.createElement('h3');
    charHeading.className = 'devSectionHeading';
    charHeading.textContent = 'キャラカード（基本パワー ' + window.CardData.POWER_BASE + ' KP）';
    grid.appendChild(charHeading);
    charCards.forEach(c => grid.appendChild(createDevCardRow(c, has3d)));

    const costumeHeading = document.createElement('h3');
    costumeHeading.className = 'devSectionHeading';
    costumeHeading.textContent = '衣装カード（装着時は衣装のKPへ塗り替え）';
    grid.appendChild(costumeHeading);

    if (!costumeCards.length) {
      const empty = document.createElement('p');
      empty.className = 'devEmptyNote';
      empty.textContent = '衣装カードはまだ登録されていません（cards.js の COSTUME_CARDS に追加するとここに表示されます）。';
      grid.appendChild(empty);
    } else {
      costumeCards.forEach(c => grid.appendChild(createDevCardRow(c, has3d)));
    }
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

  return {
    drawMarkerCanvas,
    createCardElement,
    buildPrintCards,
    printCards,
    buildDevCatalog,
    renderDevCatalogPreviews
  };
})();