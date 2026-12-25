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
  const COSTUME_CARDS = [
    {
      id: 10,
      cardNo: 'CS-001',
      type: 'costume',
      costumeName: 'マイマイスマイル',
      rarity: 1,
      kirakiraPower: 600,
      outfitKey: 'maimaiSmile',
      markerCode: ['1110', '1001', '0110', '0000'],
      cardAccent: '#f2c200',
      cardAccent2: '#42a5ff',
      cardLight: '#fffbe6',
      cardDark: '#1b538a',
      ringColor: 0xffe04a
    },
    {
      id: 11,
      cardNo: 'CS-002',
      type: 'costume',
      costumeName: 'ふわふわスカイ',
      rarity: 1,
      kirakiraPower: 600,
      outfitKey: 'fuwafuwaSky',
      markerCode: ['0011', '0111', '1000', '1011'],
      cardAccent: '#45b8ff',
      cardAccent2: '#ffffff',
      cardLight: '#eef9ff',
      cardDark: '#12508a',
      ringColor: 0x6cd2ff
    },
    {
      id: 12,
      cardNo: 'CS-003',
      type: 'costume',
      costumeName: 'スタークール',
      rarity: 2,
      kirakiraPower: 800,
      outfitKey: 'starCool',
      markerCode: ['0110', '0111', '1001', '0000'],
      cardAccent: '#2cb8ff',
      cardAccent2: '#ff5cb0',
      cardLight: '#eefaff',
      cardDark: '#164b9a',
      ringColor: 0x52c8ff
    },
    {
      id: 13,
      cardNo: 'CS-004',
      type: 'costume',
      costumeName: 'まほうつかいパープル',
      rarity: 2,
      kirakiraPower: 850,
      outfitKey: 'mahoutsukaiPurple',
      markerCode: ['1110', '1110', '1010', '1111'],
      cardAccent: '#7c3aed',
      cardAccent2: '#ff8a1f',
      cardLight: '#f6f0ff',
      cardDark: '#36136b',
      ringColor: 0x9b5cff
    },
    {
      id: 14,
      cardNo: 'CS-005',
      type: 'costume',
      costumeName: 'おかしスペシャル',
      rarity: 3,
      kirakiraPower: 1000,
      outfitKey: 'okashiSpecial',
      markerCode: ['1000', '0010', '0000', '1111'],
      cardAccent: '#ff52a0',
      cardAccent2: '#6b3a1e',
      cardLight: '#fff5ee',
      cardDark: '#3a1808',
      ringColor: 0xff85c0
    },
    {
      id: 15,
      cardNo: 'CS-006',
      type: 'costume',
      costumeName: 'キラキラジュエリー',
      rarity: 3,
      kirakiraPower: 1200,
      outfitKey: 'kirakiraJewelry',
      markerCode: ['1100', '1110', '0101', '1001'],
      cardAccent: '#82d926',
      cardAccent2: '#2cb8ff',
      cardLight: '#f4ffeb',
      cardDark: '#1d4f16',
      ringColor: 0x9fe62e
    },
    {
      id: 16,
      cardNo: 'CS-007',
      type: 'costume',
      costumeName: 'おきにいりチェック',
      rarity: 3,
      kirakiraPower: 1220,
      outfitKey: 'okiniiriCheck',
      markerCode: ['1010', '1011', '0110', '0111'],
      cardAccent: '#e63950',
      cardAccent2: '#2575fc',
      cardLight: '#fff5f7',
      cardDark: '#6e1026',
      ringColor: 0xff5c8a
    },
    {
      id: 17,
      cardNo: 'CS-008',
      type: 'costume',
      costumeName: 'キラキラメロディ',
      rarity: 3,
      kirakiraPower: 1240,
      outfitKey: 'kirakiraMelody',
      markerCode: ['0000', '0000', '0010', '1001'],
      cardAccent: '#ff5cb0',
      cardAccent2: '#38c8ff',
      cardLight: '#fff5fb',
      cardDark: '#124e8a',
      ringColor: 0xff70c2
    },
    {
      id: 18,
      cardNo: 'CS-009',
      type: 'costume',
      costumeName: 'ハートキュート',
      rarity: 3,
      kirakiraPower: 1243,
      outfitKey: 'heartCute',
      markerCode: ['1111', '1111', '1011', '0101'],
      cardAccent: '#f4538a',
      cardAccent2: '#ff9ec4',
      cardLight: '#fff0f6',
      cardDark: '#7a123c',
      ringColor: 0xff6ea8
    },
    {
      id: 19,
      cardNo: 'CS-010',
      type: 'costume',
      costumeName: 'マイプリ天使',
      rarity: 3,
      kirakiraPower: 1300,
      outfitKey: 'maipriTenshi',
      markerCode: ['1100', '1011', '1110', '1011'],
      cardAccent: '#ffd452',
      cardAccent2: '#ff85c0',
      cardLight: '#fffbe8',
      cardDark: '#2a5a96',
      ringColor: 0xffe46b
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

  function normalizeCharacterCard(card) {
    const base = getBaseCharacterById(card.characterId);
    const costumeName = card.costumeName || 'ノーマル';
    const power = normalizePower(card.kirakiraPower);
    return {
      id: card.id,
      cardId: card.id,
      cardNo: card.cardNo || 'MP-' + String(card.id + 1).padStart(3, '0'),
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
      cardNo: card.cardNo || 'CS-' + String(card.id).padStart(3, '0'),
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

  const MARKER_ROT_INDICES = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    [12, 8, 4, 0, 13, 9, 5, 1, 14, 10, 6, 2, 15, 11, 7, 3],
    [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    [3, 7, 11, 15, 2, 6, 10, 14, 1, 5, 9, 13, 0, 4, 8, 12]
  ];

  function calcHammingDistanceRotated(codeA, codeB, rotIndex) {
    const map = MARKER_ROT_INDICES[rotIndex];
    let dist = 0;
    for (let i = 0; i < 16; i++) {
      if (codeA[i] !== codeB[map[i]]) dist++;
    }
    return dist;
  }

  function checkMarkerConflicts() {
    const conflicts = [];
    const warnings = [];
    let minPairDistance = Infinity;

    for (let i = 0; i < CATALOG.length; i++) {
      const a = CATALOG[i];
      if (!a.markerCode || a.markerCode.length !== 16) {
        conflicts.push({
          type: 'invalid',
          idA: a.id,
          nameA: a.displayName,
          distance: 0
        });
        continue;
      }

      // 同一カードの非0回転チェック
      for (let r = 1; r < 4; r++) {
        const dSelf = calcHammingDistanceRotated(a.markerCode, a.markerCode, r);
        if (dSelf <= 2) {
          warnings.push({
            type: 'selfRotation',
            idA: a.id,
            nameA: a.displayName,
            rotation: r * 90,
            distance: dSelf
          });
        }
      }

      for (let j = i + 1; j < CATALOG.length; j++) {
        const b = CATALOG[j];
        if (!b.markerCode || b.markerCode.length !== 16) continue;
        let bestDist = 16;
        let bestRot = 0;
        for (let r = 0; r < 4; r++) {
          const d = calcHammingDistanceRotated(a.markerCode, b.markerCode, r);
          if (d < bestDist) {
            bestDist = d;
            bestRot = r * 90;
          }
        }
        if (bestDist < minPairDistance) {
          minPairDistance = bestDist;
        }
        if (bestDist <= 2) {
          conflicts.push({
            type: 'pair',
            idA: a.id,
            nameA: a.displayName,
            idB: b.id,
            nameB: b.displayName,
            rotation: bestRot,
            distance: bestDist
          });
        } else if (bestDist <= 4) {
          warnings.push({
            type: 'pairClose',
            idA: a.id,
            nameA: a.displayName,
            idB: b.id,
            nameB: b.displayName,
            rotation: bestRot,
            distance: bestDist
          });
        }
      }
    }

    return {
      ok: conflicts.length === 0,
      minPairDistance: Number.isFinite(minPairDistance) ? minPairDistance : null,
      conflicts,
      warnings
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
    buildEquipped,
    checkMarkerConflicts
  };
})();