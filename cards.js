'use strict';

/*
  MaiPri キャラクター・衣装カードデータ
  - BASE_CHARACTERS: キャラ素体（顔・体色・アウトラインなど）
  - CHARACTER_CARDS: ベースとなるキャラカード（type: 'character', 基本パワー 500）
  - COSTUME_CARDS: 着せ替え用の衣装カード（type: 'costume', 装着時は衣装パワーに塗り替え）
  - 衣装カードを追加する際は COSTUME_CARDS に id: 10 以降で要素を追加する。
*/
window.CardData = (() => {
  const POWER_BASE = 500;

  const BASE_CHARACTERS = [
    {
      id: 0,
      name: 'あかまいまい',
      body: '#f23b3b',
      cheek: 'rgba(255,130,150,.45)',
      mouth: '#4a0b0b',
      tongue: '#8f1d1d',
      outline: 0x3b0d0c,
      ringColor: 0xff5a68
    },
    {
      id: 1,
      name: 'きいろまいまい',
      body: '#ffd32c',
      cheek: 'rgba(255,128,96,.52)',
      mouth: '#8f251b',
      tongue: '#d9483b',
      outline: 0x4a2b08,
      ringColor: 0xffd452
    },
    {
      id: 2,
      name: 'むらさきまいまい',
      body: '#9b5de5',
      cheek: 'rgba(255,170,220,.5)',
      mouth: '#35104f',
      tongue: '#d96bb5',
      outline: 0x2c1245,
      ringColor: 0xb185ff
    },
    {
      id: 3,
      name: 'ぴんくまいまい',
      body: '#ff7eb6',
      cheek: 'rgba(255,105,150,.5)',
      mouth: '#641231',
      tongue: '#e94f8a',
      outline: 0x57122d,
      ringColor: 0xff80c2
    }
  ];

  const CHARACTER_CARDS = [
    {
      id: 0,
      type: 'character',
      characterId: 0,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 500,
      outfitKey: 'default',
      markerCode: ['0001', '0010', '0110', '1110'],
      cardAccent: '#e62e3d',
      cardAccent2: '#ff7a85',
      cardLight: '#fff0f2',
      cardDark: '#8a101d',
      ringColor: 0xff5a68
    },
    {
      id: 1,
      type: 'character',
      characterId: 1,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 500,
      outfitKey: 'default',
      markerCode: ['1010', '1011', '1001', '0010'],
      cardAccent: '#f2c200',
      cardAccent2: '#ffe566',
      cardLight: '#fffbe6',
      cardDark: '#7a5200',
      ringColor: 0xffd452
    },
    {
      id: 2,
      type: 'character',
      characterId: 2,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 500,
      outfitKey: 'default',
      markerCode: ['0101', '0100', '1100', '0111'],
      cardAccent: '#8b46e8',
      cardAccent2: '#c299ff',
      cardLight: '#f6f0ff',
      cardDark: '#3f1675',
      ringColor: 0xb185ff
    },
    {
      id: 3,
      type: 'character',
      characterId: 3,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 500,
      outfitKey: 'default',
      markerCode: ['1011', '0101', '1101', '1100'],
      cardAccent: '#ff52a0',
      cardAccent2: '#ffa3cc',
      cardLight: '#fff0f7',
      cardDark: '#8a1450',
      ringColor: 0xff80c2
    }
  ];

  // 衣装カード追加用テンプレート:
  // {
  //   id: 10,
  //   type: 'costume',
  //   costumeName: 'スターリーリボン',
  //   rarity: 3,
  //   kirakiraPower: 900,
  //   outfitKey: 'starryRibbon',
  //   markerCode: ['...', '...', '...', '...'],
  //   cardAccent: '#ff52a0',
  //   cardAccent2: '#ffa3cc',
  //   cardLight: '#fff0f7',
  //   cardDark: '#8a1450',
  //   ringColor: 0xff80c2
  // }
  const COSTUME_CARDS = [];

  function toMarkerBits(rows) {
    if (Array.isArray(rows) && rows.length === 16 && typeof rows[0] === 'number') {
      return rows.slice();
    }
    return rows.join('').split('').map(Number);
  }

  function getBaseCharacterById(characterId) {
    return BASE_CHARACTERS.find(c => c.id === characterId) || BASE_CHARACTERS[0];
  }

  function normalizePower(power) {
    const n = Number(power);
    return Number.isFinite(n) && n > 0 ? n : POWER_BASE;
  }

  function getScoreMultiplier(power) {
    return Math.max(0.5, normalizePower(power) / POWER_BASE);
  }

  function calcScoreWithPower(baseScore, power) {
    return Math.round(baseScore * getScoreMultiplier(power));
  }

  function normalizeCharacterCard(card) {
    const base = getBaseCharacterById(card.characterId);
    const costumeName = card.costumeName || 'ノーマル';
    const power = normalizePower(card.kirakiraPower);
    return {
      id: card.id,
      cardId: card.id,
      type: 'character',
      characterId: base.id,
      name: base.name,
      displayName: costumeName !== 'ノーマル' ? base.name + '（' + costumeName + '）' : base.name,
      costumeName,
      rarity: Math.max(1, Number(card.rarity) || 1),
      kirakiraPower: power,
      outfitKey: card.outfitKey || 'default',
      body: card.body || base.body,
      cheek: card.cheek || base.cheek,
      mouth: card.mouth || base.mouth,
      tongue: card.tongue || base.tongue,
      outline: card.outline !== undefined ? card.outline : base.outline,
      ringColor: card.ringColor !== undefined ? card.ringColor : base.ringColor,
      cardAccent: card.cardAccent,
      cardAccent2: card.cardAccent2,
      cardLight: card.cardLight,
      cardDark: card.cardDark,
      markerCode: toMarkerBits(card.markerCode)
    };
  }

  function normalizeCostumeCard(card) {
    const costumeName = card.costumeName || 'いしょう';
    const power = normalizePower(card.kirakiraPower);
    return {
      id: card.id,
      cardId: card.id,
      type: 'costume',
      characterId: null,
      name: costumeName,
      displayName: costumeName,
      costumeName,
      rarity: Math.max(1, Number(card.rarity) || 1),
      kirakiraPower: power,
      outfitKey: card.outfitKey || 'default',
      body: null,
      cheek: null,
      mouth: null,
      tongue: null,
      outline: null,
      ringColor: card.ringColor !== undefined ? card.ringColor : null,
      cardAccent: card.cardAccent || '#ff52a0',
      cardAccent2: card.cardAccent2 || '#ffa3cc',
      cardLight: card.cardLight || '#fff0f7',
      cardDark: card.cardDark || '#8a1450',
      markerCode: toMarkerBits(card.markerCode)
    };
  }

  const CHARACTER_CATALOG = CHARACTER_CARDS.map(normalizeCharacterCard);
  const COSTUME_CATALOG = COSTUME_CARDS.map(normalizeCostumeCard);
  const CATALOG = CHARACTER_CATALOG.concat(COSTUME_CATALOG);

  const MARKER_ENTRIES = CATALOG.map(c => ({ id: c.id, code: c.markerCode }));
  const MARKER_CODE_MAP = new Map(CATALOG.map(c => [c.id, c.markerCode]));

  function getCardById(id) {
    return CATALOG.find(c => c.id === id) || null;
  }

  function getDefaultCharacterCard() {
    return CHARACTER_CATALOG[0];
  }

  function getCharacterCards() {
    return CHARACTER_CATALOG;
  }

  function getCostumeCards() {
    return COSTUME_CATALOG;
  }

  function getMarkerCodeById(id) {
    return MARKER_CODE_MAP.get(id) || null;
  }

  // キャラカードに衣装カードを重ねた実行用プロフィールを返す。
  // 衣装がある場合は kirakiraPower は足し算せず、衣装のパワーへ塗り替える。
  function buildEquipped(charCard, costumeCard = null) {
    const base = charCard && charCard.type === 'character' ? charCard : getDefaultCharacterCard();
    if (!costumeCard || costumeCard.type !== 'costume') {
      return {
        ...base,
        costumeId: null
      };
    }
    return {
      ...base,
      costumeId: costumeCard.id,
      costumeName: costumeCard.costumeName,
      displayName: base.name + '（' + costumeCard.costumeName + '）',
      rarity: costumeCard.rarity,
      kirakiraPower: costumeCard.kirakiraPower,
      outfitKey: costumeCard.outfitKey,
      ringColor: costumeCard.ringColor !== null ? costumeCard.ringColor : base.ringColor,
      cardAccent: costumeCard.cardAccent || base.cardAccent,
      cardAccent2: costumeCard.cardAccent2 || base.cardAccent2,
      cardLight: costumeCard.cardLight || base.cardLight,
      cardDark: costumeCard.cardDark || base.cardDark
    };
  }

  return {
    POWER_BASE,
    BASE_CHARACTERS,
    CHARACTER_CARDS,
    COSTUME_CARDS,
    CATALOG,
    MARKER_ENTRIES,
    getBaseCharacterById,
    getCardById,
    getDefaultCharacterCard,
    getCharacterCards,
    getCostumeCards,
    getMarkerCodeById,
    getScoreMultiplier,
    calcScoreWithPower,
    buildEquipped
  };
})();