'use strict';

/*
  MaiPri 楽曲データ・タイムライン・サビノーツ・達成率評価ヘルパー
  - 6曲の尺 / BPM / サビ区間 / なぞり2箇所を一元管理する。
  - サビ1は縦流れ（左右3レーン）、サビ2は横流れ（上下3レーン）。
  - 採点は倍率前のベーススコアによる達成率方式で公平に★1〜10を算出する。
*/
window.SongData = (() => {
  const INTRO_SECONDS = 3.0;
  const OUTRO_SECONDS = 3.5;

  const SCORE_WEIGHTS = {
    normalCommand: 100,
    traceCheckpoint: 5,
    traceClearBonus: 185, // 23 * 5 + 185 = 300pt 満点
    traceMaxPerSection: 300,
    chorusNote: 180
  };

  const CHORUS_NOTE_WINDOW_SEC = 0.34;
  const CHORUS_APPROACH_BEATS = 4;
  const CHORUS_MIN_TRAVEL_SEC = 1.45;

  const VERTICAL_LANES = [
    { key: 'left',   pos: 0.22, arrow: '←', label: '左', test: p => p.x < 0.39 },
    { key: 'center', pos: 0.50, arrow: '●', label: '中', test: p => p.x >= 0.34 && p.x <= 0.66 },
    { key: 'right',  pos: 0.78, arrow: '→', label: '右', test: p => p.x > 0.61 }
  ];

  const HORIZONTAL_LANES = [
    { key: 'up',     pos: 0.24, arrow: '↑', label: '上', test: p => p.y < 0.40 },
    { key: 'center', pos: 0.50, arrow: '●', label: '中', test: p => p.y >= 0.34 && p.y <= 0.66 },
    { key: 'down',   pos: 0.76, arrow: '↓', label: '下', test: p => p.y > 0.60 }
  ];

  const SONGS = [
    {
      id: 'you-cant-be-an-idol',
      title: 'アイドルになれない',
      src: 'sounds/bgm_you-canx27t-be-an-idol.mp3',
      previewStart: 35,
      gameSeconds: 178,
      duration: 178,
      bpm: 189,
      choruses: [
        { id: 'c1', start: 47.12, end: 67.43, direction: 'vertical',   label: 'サビ 1' },
        { id: 'c2', start: 108.07, end: 118.23, direction: 'horizontal', label: 'サビ 2' }
      ],
      traces: [
        { id: 't1', start: 18.0, end: 36.0 },
        { id: 't2', start: 79.0, end: 97.0 }
      ]
    },
    {
      id: 'you-and-the-future',
      title: 'キミと未来へ',
      src: 'sounds/bgm_you-and-the-future.mp3',
      previewStart: 35,
      gameSeconds: 239,
      duration: 239,
      bpm: 170,
      choruses: [
        { id: 'c1', start: 38.96, end: 61.55, direction: 'vertical',   label: 'サビ 1' },
        { id: 'c2', start: 108.14, end: 130.73, direction: 'horizontal', label: 'サビ 2' }
      ],
      traces: [
        { id: 't1', start: 14.0, end: 30.0 },
        { id: 't2', start: 76.0, end: 94.0 }
      ]
    },
    {
      id: 'give-you-my-heart',
      title: '私の心をあげる',
      src: 'sounds/bgm_give-you-my-heart.mp3',
      previewStart: 35,
      gameSeconds: 210,
      duration: 210,
      bpm: 177,
      choruses: [
        { id: 'c1', start: 55.93, end: 77.63, direction: 'vertical',   label: 'サビ 1' },
        { id: 'c2', start: 107.46, end: 129.15, direction: 'horizontal', label: 'サビ 2' }
      ],
      traces: [
        { id: 't1', start: 22.0, end: 40.0 },
        { id: 't2', start: 84.0, end: 100.0 }
      ]
    },
    {
      id: 'memories-of-that-summer-day',
      title: 'あの夏の日の記憶',
      src: 'sounds/bgm_memories-of-that-summer-day.mp3',
      previewStart: 35,
      gameSeconds: 294,
      duration: 294,
      bpm: 199,
      choruses: [
        { id: 'c1', start: 68.98, end: 107.58, direction: 'vertical',   label: 'サビ 1' },
        { id: 'c2', start: 165.47, end: 204.06, direction: 'horizontal', label: 'サビ 2' }
      ],
      traces: [
        { id: 't1', start: 24.0, end: 42.0 },
        { id: 't2', start: 128.0, end: 146.0 }
      ]
    },
    {
      id: 'i-want-to-tell-you',
      title: '言いたいんだけど',
      src: 'sounds/bgm_i-want-to-tell-you.mp3',
      previewStart: 35,
      gameSeconds: 125,
      duration: 125,
      bpm: 165,
      choruses: [
        { id: 'c1', start: 79.01, end: 102.28, direction: 'vertical', label: 'サビ' }
      ],
      traces: [
        { id: 't1', start: 18.0, end: 36.0 },
        { id: 't2', start: 52.0, end: 70.0 }
      ]
    },
    {
      id: 'i-wish-summer-would-come-soon',
      title: '早く夏になればいいのに',
      src: 'sounds/bgm_i-wish-summer-would-come-soon-.mp3',
      previewStart: 35,
      gameSeconds: 187,
      duration: 187,
      bpm: 175,
      choruses: [
        { id: 'c1', start: 47.95, end: 69.90, direction: 'vertical',   label: 'サビ 1' },
        { id: 'c2', start: 95.95, end: 117.90, direction: 'horizontal', label: 'サビ 2' }
      ],
      traces: [
        { id: 't1', start: 18.0, end: 36.0 },
        { id: 't2', start: 75.0, end: 90.0 }
      ]
    }
  ];

  function getLanesForDirection(direction) {
    return direction === 'horizontal' ? HORIZONTAL_LANES : VERTICAL_LANES;
  }

  function getSongDuration(song, fallbackSec = 180) {
    if (!song) return fallbackSec;
    if (Number.isFinite(song.duration) && song.duration > 0) return song.duration;
    if (Number.isFinite(song.gameSeconds) && song.gameSeconds > 0) return song.gameSeconds;
    return fallbackSec;
  }

  function buildSegments(song, totalSeconds) {
    const duration = Math.max(20, Number.isFinite(totalSeconds) && totalSeconds > 0 ? totalSeconds : getSongDuration(song));
    const events = [];

    const choruses = (song && Array.isArray(song.choruses)) ? song.choruses : [];
    choruses.forEach((ch, idx) => {
      if (!Number.isFinite(ch.start) || !Number.isFinite(ch.end) || ch.end <= ch.start) return;
      if (ch.start >= duration - OUTRO_SECONDS) return;
      const start = Math.max(0, ch.start);
      const end = Math.min(duration - 0.5, ch.end);
      events.push({
        type: 'chorus',
        id: ch.id || 'c' + (idx + 1),
        index: idx,
        direction: ch.direction === 'horizontal' ? 'horizontal' : 'vertical',
        label: ch.label || ('サビ ' + (idx + 1)),
        introStart: Math.max(0, start - INTRO_SECONDS),
        start,
        end
      });
    });

    const traces = (song && Array.isArray(song.traces)) ? song.traces : [];
    traces.forEach((tr, idx) => {
      if (!Number.isFinite(tr.start) || !Number.isFinite(tr.end) || tr.end <= tr.start) return;
      if (tr.start >= duration - OUTRO_SECONDS) return;
      const start = Math.max(0, tr.start);
      const end = Math.min(duration - 0.5, tr.end);
      events.push({
        type: 'trace',
        id: tr.id || 't' + (idx + 1),
        index: idx,
        label: 'なぞり ' + (idx + 1),
        introStart: Math.max(0, start - INTRO_SECONDS),
        start,
        end
      });
    });

    events.sort((a, b) => a.start - b.start);

    // 予告開始時刻が直前区間の終端より前に重なる場合は調整
    for (let i = 1; i < events.length; i++) {
      const prev = events[i - 1];
      const cur = events[i];
      if (cur.introStart < prev.end) {
        cur.introStart = prev.end;
      }
    }

    const segments = [];
    let cursor = 0;
    const playEnd = Math.max(0, duration - OUTRO_SECONDS);

    events.forEach(ev => {
      if (ev.introStart > cursor + 0.05) {
        segments.push({
          phase: 'normal',
          key: 'normal-' + cursor.toFixed(1),
          start: cursor,
          end: Math.min(playEnd, ev.introStart)
        });
      }
      if (ev.start > ev.introStart + 0.05) {
        segments.push({
          phase: ev.type === 'chorus' ? 'chorusIntro' : 'traceIntro',
          key: ev.id + '-intro',
          eventId: ev.id,
          eventIndex: ev.index,
          direction: ev.direction || null,
          label: ev.label,
          start: ev.introStart,
          end: ev.start
        });
      }
      segments.push({
        phase: ev.type,
        key: ev.id,
        eventId: ev.id,
        eventIndex: ev.index,
        direction: ev.direction || null,
        label: ev.label,
        start: ev.start,
        end: ev.end
      });
      cursor = ev.end;
    });

    if (cursor < playEnd - 0.05) {
      segments.push({
        phase: 'normal',
        key: 'normal-' + cursor.toFixed(1),
        start: cursor,
        end: playEnd
      });
    }

    segments.push({
      phase: 'outro',
      key: 'outro',
      start: playEnd,
      end: duration
    });

    return { duration, events, segments };
  }

  function findSegmentAt(timeline, elapsedSec) {
    if (!timeline || !Array.isArray(timeline.segments) || !timeline.segments.length) {
      return { phase: 'normal', key: 'default', start: 0, end: 60 };
    }
    for (let i = 0; i < timeline.segments.length; i++) {
      const seg = timeline.segments[i];
      if (elapsedSec >= seg.start && elapsedSec < seg.end) {
        return seg;
      }
    }
    return timeline.segments[timeline.segments.length - 1];
  }

  // サビ区間ごとにBPM基準（基本4拍ごと）の流れるノーツ配列を生成
  function buildChorusNotes(song, chorusEvent) {
    const bpm = (song && Number.isFinite(song.bpm) && song.bpm > 0) ? song.bpm : 120;
    const beatSec = 60 / bpm;
    const intervalSec = beatSec * 4;
    const travelSec = Math.max(CHORUS_MIN_TRAVEL_SEC, beatSec * CHORUS_APPROACH_BEATS);
    const direction = chorusEvent.direction === 'horizontal' ? 'horizontal' : 'vertical';
    const lanes = getLanesForDirection(direction);

    const notes = [];
    const firstHitTime = chorusEvent.start + Math.min(intervalSec * 0.75, 1.0);
    const lastHitTime = chorusEvent.end - Math.min(0.6, beatSec * 1.5);
    let idx = 0;
    let prevLane = -1;

    for (let t = firstHitTime; t <= lastHitTime; t += intervalSec) {
      // 単調にならないよう擬似パターン＋直前と異なるレーンを優先
      let laneIdx;
      const pattern = (chorusEvent.index * 5 + idx * 3 + Math.floor(idx / 4)) % 3;
      if (pattern === prevLane) {
        laneIdx = (pattern + 1 + (idx % 2)) % 3;
      } else {
        laneIdx = pattern;
      }
      prevLane = laneIdx;
      const lane = lanes[laneIdx];
      notes.push({
        id: chorusEvent.id + '-n' + idx,
        index: idx,
        direction,
        laneKey: lane.key,
        laneIndex: laneIdx,
        lanePos: lane.pos,
        arrow: lane.arrow,
        label: lane.label,
        test: lane.test,
        hitTime: t,
        spawnTime: Math.max(chorusEvent.start - 0.1, t - travelSec),
        travelSec,
        judged: false,
        result: null // 'hit' | 'miss'
      });
      idx += 1;
    }

    return {
      eventId: chorusEvent.id,
      direction,
      label: chorusEvent.label,
      start: chorusEvent.start,
      end: chorusEvent.end,
      travelSec,
      notes
    };
  }

  function calcTotalNormalSeconds(timeline) {
    if (!timeline || !Array.isArray(timeline.segments)) return 0;
    let total = 0;
    for (let i = 0; i < timeline.segments.length; i++) {
      if (timeline.segments[i].phase === 'normal') {
        total += Math.max(0, timeline.segments[i].end - timeline.segments[i].start);
      }
    }
    return total;
  }

  function calcAchievementPercent(baseScore, maxBaseScore, maxCombo, totalNotes) {
    const safeMaxScore = Math.max(1, Number(maxBaseScore) || 0);
    const scoreRate = Math.max(0, Math.min(1, (Number(baseScore) || 0) / safeMaxScore));
    const safeTotalNotes = Math.max(1, Number(totalNotes) || 0);
    const comboRate = Math.max(0, Math.min(1, (Number(maxCombo) || 0) / safeTotalNotes));
    const combined = (scoreRate * 0.9 + comboRate * 0.1) * 100;
    return Math.max(0, Math.min(100, Math.round(combined)));
  }

  function calcStarsFromAchievement(pct) {
    if (pct >= 95) return 10;
    if (pct >= 88) return 9;
    if (pct >= 80) return 8;
    if (pct >= 72) return 7;
    if (pct >= 64) return 6;
    if (pct >= 55) return 5;
    if (pct >= 45) return 4;
    if (pct >= 35) return 3;
    if (pct >= 20) return 2;
    return 1;
  }

  return {
    INTRO_SECONDS,
    OUTRO_SECONDS,
    SCORE_WEIGHTS,
    CHORUS_NOTE_WINDOW_SEC,
    VERTICAL_LANES,
    HORIZONTAL_LANES,
    SONGS,
    getLanesForDirection,
    getSongDuration,
    buildSegments,
    findSegmentAt,
    buildChorusNotes,
    calcTotalNormalSeconds,
    calcAchievementPercent,
    calcStarsFromAchievement
  };
})();