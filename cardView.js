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
  let devPreviewCharId = null;

  function disposeGroupResources(group) {
    if (!group) return;
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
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

  function getPreviewBaseCharacter() {
    if (devPreviewCharId !== null) {
      const found = window.CardData.getCardById(devPreviewCharId);
      if (found && found.type === 'character') return found;
    }
    return window.CardData.getDefaultCharacterCard();
  }

  function renderMarkerCheckStatus() {
    const el = document.getElementById('devMarkerCheck');
    if (!el || typeof window.CardData.checkMarkerConflicts !== 'function') return;
    const res = window.CardData.checkMarkerConflicts();
    el.classList.remove('ok', 'warn', 'error');

    const lines = [];
    if (!res.ok) {
      el.classList.add('error');
      lines.push('マーカー衝突あり（誤認識の恐れ）：' + res.conflicts.length + '件');
      res.conflicts.forEach(c => {
        if (c.type === 'invalid') {
          lines.push('・ID ' + c.idA + '（' + c.nameA + '）: 16bitコード不正');
        } else {
          lines.push('・ID ' + c.idA + '（' + c.nameA + '） ↔ ID ' + c.idB + '（' + c.nameB + '）: 距離 ' + c.distance + '（回転 ' + c.rotation + '°）');
        }
      });
    } else if (res.warnings.length > 0) {
      el.classList.add('warn');
      lines.push('マーカー注意（距離が近い組み合わせあり / 最小ペア距離: ' + res.minPairDistance + '）：');
      res.warnings.forEach(w => {
        if (w.type === 'selfRotation') {
          lines.push('・ID ' + w.idA + '（' + w.nameA + '）: 自己回転 ' + w.rotation + '° で距離 ' + w.distance);
        } else {
          lines.push('・ID ' + w.idA + '（' + w.nameA + '） ↔ ID ' + w.idB + '（' + w.nameB + '）: 距離 ' + w.distance + '（回転 ' + w.rotation + '°）');
        }
      });
    } else {
      el.classList.add('ok');
      const minText = res.minPairDistance !== null ? res.minPairDistance : '-';
      lines.push('マーカー検査 OK（衝突・警告なし / 最小ハミング距離: ' + minText + '）');
    }
    el.innerHTML = lines.map(text => '<div>' + text + '</div>').join('');
  }

  function rebuildCostumePreviews(charId) {
    devPreviewCharId = charId;
    const baseChar = getPreviewBaseCharacter();
    for (let i = 0; i < devCatalogEntries.length; i++) {
      const entry = devCatalogEntries[i];
      if (entry.card.type !== 'costume') continue;
      if (entry.previewBaseEl) {
        entry.previewBaseEl.textContent = baseChar.name + ' で試着';
      }
      if (!devPreviewScene || !window.MaimaiModel) continue;
      if (entry.group) {
        devPreviewScene.remove(entry.group);
        disposeGroupResources(entry.group);
      }
      const equipped = window.CardData.buildEquipped(baseChar, entry.card);
      const built = window.MaimaiModel.build(equipped, 'happy', false);
      built.group.visible = false;
      devPreviewScene.add(built.group);
      entry.group = built.group;
      entry.leftWingPivot = built.leftWingPivot;
      entry.rightWingPivot = built.rightWingPivot;
      entry.updateOutfit = typeof built.updateOutfit === 'function' ? built.updateOutfit : null;
    }
  }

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
    card.dataset.outfit = c.outfitKey || 'default';
    card.style.setProperty('--card-accent', c.cardAccent);
    card.style.setProperty('--card-accent2', c.cardAccent2);
    card.style.setProperty('--card-light', c.cardLight);
    card.style.setProperty('--card-dark', c.cardDark);
    const idAttr = markerCanvasId ? ' id="' + markerCanvasId + '"' : '';
    const cardNo = c.cardNo || (isCostume
      ? 'CS-' + String(c.id).padStart(3, '0')
      : 'MP-' + String(c.id + 1).padStart(3, '0'));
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

  let printSelectEventsBound = false;

  function buildPrintCards(selectedIds = null) {
    const sheet = document.getElementById('printSheet');
    if (!sheet) return 0;
    const allowSet = selectedIds ? new Set(selectedIds) : null;
    const targets = allowSet
      ? window.CardData.CATALOG.filter(c => allowSet.has(c.id))
      : window.CardData.CATALOG;

    sheet.innerHTML = '';
    targets.forEach(c => {
      const markerId = 'marker-' + c.id;
      const card = createCardElement(c, markerId);
      sheet.appendChild(card);
      drawMarkerCanvas(document.getElementById(markerId), c.id);
    });
    return targets.length;
  }

  function printCards(selectedIds = null) {
    const count = buildPrintCards(selectedIds);
    if (count <= 0) return;
    setTimeout(() => window.print(), 80);
  }

  function isPrintSelectorOpen() {
    const modal = document.getElementById('printSelectModal');
    return Boolean(modal && !modal.classList.contains('hidden'));
  }

  function closePrintSelector() {
    const modal = document.getElementById('printSelectModal');
    if (modal) modal.classList.add('hidden');
  }

  function getSelectedPrintCardIds() {
    const listEl = document.getElementById('printSelectList');
    if (!listEl) return [];
    const checked = listEl.querySelectorAll('input.printCardCheckbox:checked');
    const ids = [];
    checked.forEach(input => {
      const id = Number(input.value);
      if (Number.isFinite(id)) ids.push(id);
    });
    return ids;
  }

  function updatePrintSelectStatus() {
    const listEl = document.getElementById('printSelectList');
    const countEl = document.getElementById('printSelectCount');
    const runBtn = document.getElementById('printSelectedRunBtn');
    if (!listEl) return;
    const total = listEl.querySelectorAll('input.printCardCheckbox').length;
    const selected = getSelectedPrintCardIds().length;
    if (countEl) {
      countEl.textContent = selected + ' / ' + total + '枚 選択中';
    }
    if (runBtn) {
      runBtn.disabled = selected === 0;
    }
  }

  function createPrintSelectGroup(title, cards) {
    const groupEl = document.createElement('div');
    groupEl.className = 'printSelectGroup';
    const heading = document.createElement('div');
    heading.className = 'printSelectGroupTitle';
    heading.textContent = title;
    groupEl.appendChild(heading);

    cards.forEach(c => {
      const label = document.createElement('label');
      label.className = 'printSelectItem';
      const stars = '★'.repeat(Math.max(1, Math.min(5, c.rarity || 1)));
      const displayName = c.type === 'costume'
        ? c.costumeName
        : (c.name + '（' + (c.costumeName || 'ノーマル') + '）');

      label.innerHTML =
        '<input type="checkbox" class="printCardCheckbox" value="' + c.id + '" checked>' +
        '<span class="printSelectSwatch" style="background:' + c.cardAccent + '"></span>' +
        '<span class="printSelectNo">' + (c.cardNo || '') + '</span>' +
        '<span class="printSelectName">' + displayName + '</span>' +
        '<span class="printSelectMeta">' + stars + ' / ' + c.kirakiraPower + ' KP</span>';

      const checkbox = label.querySelector('input.printCardCheckbox');
      if (checkbox) {
        checkbox.addEventListener('change', updatePrintSelectStatus);
      }
      groupEl.appendChild(label);
    });
    return groupEl;
  }

  function bindPrintSelectEvents() {
    if (printSelectEventsBound) return;
    const modal = document.getElementById('printSelectModal');
    if (!modal) return;
    printSelectEventsBound = true;

    const allBtn = document.getElementById('printSelectAllBtn');
    const noneBtn = document.getElementById('printSelectNoneBtn');
    const runBtn = document.getElementById('printSelectedRunBtn');
    const closeBtn = document.getElementById('printSelectCloseBtn');

    modal.addEventListener('click', e => {
      if (e.target === modal) {
        if (window.Sound) window.Sound.playButton();
        closePrintSelector();
      }
    });

    if (allBtn) {
      allBtn.addEventListener('click', () => {
        if (window.Sound) window.Sound.playButton();
        const boxes = modal.querySelectorAll('input.printCardCheckbox');
        boxes.forEach(b => { b.checked = true; });
        updatePrintSelectStatus();
      });
    }

    if (noneBtn) {
      noneBtn.addEventListener('click', () => {
        if (window.Sound) window.Sound.playButton();
        const boxes = modal.querySelectorAll('input.printCardCheckbox');
        boxes.forEach(b => { b.checked = false; });
        updatePrintSelectStatus();
      });
    }

    if (runBtn) {
      runBtn.addEventListener('click', () => {
        const ids = getSelectedPrintCardIds();
        if (!ids.length) return;
        if (window.Sound) window.Sound.playButton();
        closePrintSelector();
        printCards(ids);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        if (window.Sound) window.Sound.playButton();
        closePrintSelector();
      });
    }
  }

  function openPrintSelector() {
    bindPrintSelectEvents();
    const modal = document.getElementById('printSelectModal');
    const listEl = document.getElementById('printSelectList');
    if (!modal || !listEl) {
      printCards();
      return;
    }
    if (!listEl.dataset.built) {
      listEl.dataset.built = '1';
      const charCards = window.CardData.getCharacterCards();
      const costumeCards = window.CardData.getCostumeCards();
      if (charCards.length) {
        listEl.appendChild(createPrintSelectGroup('キャラカード', charCards));
      }
      if (costumeCards.length) {
        listEl.appendChild(createPrintSelectGroup('いしょうカード', costumeCards));
      }
    }
    updatePrintSelectStatus();
    modal.classList.remove('hidden');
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

  let devCardZoomEventsBound = false;

  function isDevCardZoomOpen() {
    const modal = document.getElementById('devCardZoomModal');
    return Boolean(modal && !modal.classList.contains('hidden'));
  }

  function closeDevCardZoom() {
    const modal = document.getElementById('devCardZoomModal');
    if (modal) modal.classList.add('hidden');
  }

  function bindDevCardZoomEvents() {
    if (devCardZoomEventsBound) return;
    const modal = document.getElementById('devCardZoomModal');
    const closeBtn = document.getElementById('devCardZoomCloseBtn');
    if (!modal) return;
    devCardZoomEventsBound = true;
    modal.addEventListener('click', e => {
      if (e.target === modal) closeDevCardZoom();
    });
    if (closeBtn) {
      closeBtn.addEventListener('click', () => closeDevCardZoom());
    }
  }

  function openDevCardZoom(c) {
    if (!c) return;
    bindDevCardZoomEvents();
    const modal = document.getElementById('devCardZoomModal');
    const slot = document.getElementById('devCardZoomSlot');
    const meta = document.getElementById('devCardZoomMeta');
    if (!modal || !slot) return;
    slot.innerHTML = '';
    const cardEl = createCardElement(c);
    slot.appendChild(cardEl);
    const markerCanvas = cardEl.querySelector('canvas');
    if (markerCanvas) drawMarkerCanvas(markerCanvas, c.id);
    if (meta) {
      const noText = c.cardNo ? c.cardNo + ' / ' : '';
      const stars = '★'.repeat(Math.max(1, Math.min(5, c.rarity || 1)));
      meta.textContent = noText + c.displayName + '  ' + stars + '  ' + c.kirakiraPower + ' KP';
    }
    modal.classList.remove('hidden');
  }

  function attachModelDragControls(canvas, entry) {
    if (!canvas || !entry) return;
    let activePointerId = null;

    function endDrag(e) {
      if (activePointerId !== null && e && e.pointerId !== activePointerId) return;
      activePointerId = null;
      entry.isDragging = false;
      canvas.classList.remove('dragging');
    }

    canvas.addEventListener('pointerdown', e => {
      activePointerId = e.pointerId;
      entry.isDragging = true;
      entry.autoSpin = false;
      entry.dragStartX = e.clientX;
      entry.dragStartY = e.clientY;
      entry.startYaw = entry.userYaw;
      entry.startPitch = entry.userPitch;
      canvas.classList.add('dragging');
      if (typeof canvas.setPointerCapture === 'function') {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
      e.preventDefault();
    });

    canvas.addEventListener('pointermove', e => {
      if (!entry.isDragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - entry.dragStartX;
      const dy = e.clientY - entry.dragStartY;
      entry.userYaw = entry.startYaw + dx * 0.014;
      entry.userPitch = Math.max(-0.9, Math.min(0.9, entry.startPitch + dy * 0.012));
    });

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('dblclick', () => {
      entry.userYaw = 0;
      entry.userPitch = 0;
      entry.autoSpin = true;
    });
  }

  function createDevCardRow(c, has3d) {
    const isCostume = c.type === 'costume';
    const previewTarget = isCostume
      ? window.CardData.buildEquipped(getPreviewBaseCharacter(), c)
      : c;

    const item = document.createElement('article');
    item.className = 'devCardRow';

    const modelWrap = document.createElement('div');
    modelWrap.className = 'devModelBox';
    const previewCanvas = document.createElement('canvas');
    previewCanvas.className = 'devModelCanvas';
    previewCanvas.width = DEV_PREVIEW_SIZE;
    previewCanvas.height = DEV_PREVIEW_SIZE;
    previewCanvas.title = 'ドラッグで回転 / ダブルクリックで自動回転';
    modelWrap.appendChild(previewCanvas);
    const modelLabel = document.createElement('span');
    modelLabel.className = 'devModelOutfit';
    modelLabel.textContent = 'outfit: ' + c.outfitKey;
    modelWrap.appendChild(modelLabel);

    const cardWrap = document.createElement('div');
    cardWrap.className = 'devCardPreviewWrap';
    cardWrap.title = 'クリックでカードを拡大表示';
    cardWrap.addEventListener('click', () => openDevCardZoom(c));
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
      ? '<div><dt>プレビュー素体</dt><dd class="devPreviewBaseName">' + previewTarget.name + ' で試着</dd></div>'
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

    const previewBaseEl = isCostume ? infoWrap.querySelector('.devPreviewBaseName') : null;

    item.appendChild(modelWrap);
    item.appendChild(cardWrap);
    item.appendChild(infoWrap);

    if (has3d && window.MaimaiModel) {
      const built = window.MaimaiModel.build(previewTarget, 'happy', false);
      built.group.visible = false;
      devPreviewScene.add(built.group);
      const entry = {
        card: c,
        canvas: previewCanvas,
        ctx: previewCanvas.getContext('2d'),
        previewBaseEl,
        group: built.group,
        leftWingPivot: built.leftWingPivot,
        rightWingPivot: built.rightWingPivot,
        updateOutfit: typeof built.updateOutfit === 'function' ? built.updateOutfit : null,
        autoSpin: true,
        isDragging: false,
        userYaw: 0,
        userPitch: 0,
        dragStartX: 0,
        dragStartY: 0,
        startYaw: 0,
        startPitch: 0
      };
      attachModelDragControls(previewCanvas, entry);
      devCatalogEntries.push(entry);
    }

    return item;
  }

  function buildDevCatalog() {
    const grid = document.getElementById('devCatalogGrid');
    const countEl = document.getElementById('devCatalogCount');
    const selectEl = document.getElementById('devPreviewCharSelect');
    bindDevCardZoomEvents();
    if (!grid || grid.dataset.built) {
      renderMarkerCheckStatus();
      return;
    }
    grid.dataset.built = '1';
    devCatalogEntries = [];

    const charCards = window.CardData.getCharacterCards();
    const costumeCards = window.CardData.getCostumeCards();
    if (devPreviewCharId === null && charCards.length > 0) {
      devPreviewCharId = charCards[0].id;
    }
    if (selectEl && !selectEl.dataset.built) {
      selectEl.dataset.built = '1';
      selectEl.innerHTML = '';
      charCards.forEach(c => {
        const opt = document.createElement('option');
        opt.value = String(c.id);
        opt.textContent = c.name;
        selectEl.appendChild(opt);
      });
      if (devPreviewCharId !== null) {
        selectEl.value = String(devPreviewCharId);
      }
      selectEl.addEventListener('change', () => {
        rebuildCostumePreviews(Number(selectEl.value));
      });
    }

    if (countEl) {
      countEl.textContent = 'キャラ ' + charCards.length + '件 / 衣装 ' + costumeCards.length + '件';
    }
    renderMarkerCheckStatus();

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
      if (entry.autoSpin && !entry.isDragging) {
        g.rotation.x = 0;
        g.rotation.y = Math.sin(t * 0.9 + i * 0.65) * 0.52 + (t * 0.35);
        g.rotation.z = Math.sin(t * 1.4 + i) * 0.05;
        g.position.y = Math.sin(t * 2.1 + i * 0.8) * 0.08;
      } else {
        g.rotation.x = entry.userPitch;
        g.rotation.y = entry.userYaw;
        g.rotation.z = 0;
        g.position.y = 0;
      }
      const flap = Math.sin(t * 7.5 + i) * 0.35;
      if (entry.leftWingPivot && entry.rightWingPivot) {
        entry.leftWingPivot.rotation.y = -0.58 + flap * 0.62;
        entry.rightWingPivot.rotation.y = 0.58 - flap * 0.62;
      }
      if (entry.updateOutfit) {
        entry.updateOutfit(t + i * 0.4, 0.016);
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
    openPrintSelector,
    closePrintSelector,
    isPrintSelectorOpen,
    buildDevCatalog,
    renderDevCatalogPreviews,
    openDevCardZoom,
    closeDevCardZoom,
    isDevCardZoomOpen
  };
})();