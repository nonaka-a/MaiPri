'use strict';

/*
  MaiPri キャラクター・衣装カードデータ
  - BASE_CHARACTERS: キャラ素体（顔・体色・アウトラインなど）
  - CARDS: 印刷するカード1枚ごとの定義（マーカーコード・衣装・キラキラパワー・カード色）
  - 新しい衣装カードを増やす場合は CARDS に要素を追加する。
*/
window.CardData = (() => {
  const POWER_BASE = 1000;

  const BASE_CHARACTERS = [
    {
      id: 0,
      name: 'あかまいまい',
      body: '#f23b3b',
      cheek: 'rgba(255,130,150,.45)',
      mouth: '#4a0b0b',
      tongue: '#8f1d1d',
      outline: 0x3b0d0c,
      ringColor: 0xff6b8b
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

  const CARDS = [
    {
      id: 0,
      characterId: 0,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 1000,
      outfitKey: 'default',
      markerCode: ['0001', '0010', '0110', '1110'],
      cardAccent: '#ff4d6d',
      cardAccent2: '#ffb703',
      cardLight: '#fff0f3',
      cardDark: '#8a1228',
      ringColor: 0xff6b8b
    },
    {
      id: 1,
      characterId: 1,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 1000,
      outfitKey: 'default',
      markerCode: ['1010', '1011', '1001', '0010'],
      cardAccent: '#f5a600',
      cardAccent2: '#ff6ba3',
      cardLight: '#fffbe6',
      cardDark: '#7a4400',
      ringColor: 0xffd452
    },
    {
      id: 2,
      characterId: 2,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 1000,
      outfitKey: 'default',
      markerCode: ['0101', '0100', '1100', '0111'],
      cardAccent: '#8e5cff',
      cardAccent2: '#48cae4',
      cardLight: '#f5efff',
      cardDark: '#3f1675',
      ringColor: 0xb185ff
    },
    {
      id: 3,
      characterId: 3,
      costumeName: 'ノーマル',
      rarity: 1,
      kirakiraPower: 1000,
      outfitKey: 'default',
      markerCode: ['1011', '0101', '1101', '1100'],
      cardAccent: '#ff4fa3',
      cardAccent2: '#c77dff',
      cardLight: '#fff0f8',
      cardDark: '#7f1249',
      ringColor: 0xff80c2
    }
  ];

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

  const CATALOG = CARDS.map(card => {
    const base = getBaseCharacterById(card.characterId);
    const costumeName = card.costumeName || 'ノーマル';
    const power = normalizePower(card.kirakiraPower);
    return {
      id: card.id,
      cardId: card.id,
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
  });

  const MARKER_CODES = CATALOG.map(c => c.markerCode);

  function getCardById(id) {
    return CATALOG.find(c => c.id === id) || CATALOG[0];
  }

  return {
    POWER_BASE,
    BASE_CHARACTERS,
    CARDS,
    CATALOG,
    MARKER_CODES,
    getBaseCharacterById,
    getCardById,
    getScoreMultiplier,
    calcScoreWithPower
  };
})();