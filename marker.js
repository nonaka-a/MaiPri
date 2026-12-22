'use strict';

/*
  MaiPri 四角マーカー（黒枠＋内側4×4コード）検出モジュール
  IDが飛び番でも扱えるよう { id, code } の配列を受け取って判定する。
*/
window.MarkerDetector = (() => {
  const ROT_INDICES = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    [12, 8, 4, 0, 13, 9, 5, 1, 14, 10, 6, 2, 15, 11, 7, 3],
    [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    [3, 7, 11, 15, 2, 6, 10, 14, 1, 5, 9, 13, 0, 4, 8, 12]
  ];

  let bufW = 0;
  let bufH = 0;
  let integral = null;
  let black = null;
  let labels = null;
  const parent = [0];
  const comps = new Map();
  const samples = new Float32Array(36);
  const cells = new Uint8Array(36);
  const inner = new Uint8Array(16);

  function ensureBuffers(width, height) {
    if (bufW === width && bufH === height) return;
    bufW = width;
    bufH = height;
    integral = new Int32Array((width + 1) * (height + 1));
    black = new Uint8Array(width * height);
    labels = new Int32Array(width * height);
  }

  function solveHomography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const { x, y } = src[i];
      const { x: u, y: v } = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let col = 0; col < 8; col++) {
      let pivot = col;
      for (let r = col + 1; r < 8; r++) {
        if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
      }
      if (Math.abs(A[pivot][col]) < 1e-9) return null;
      [A[col], A[pivot]] = [A[pivot], A[col]];
      const d = A[col][col];
      for (let c = col; c < 9; c++) A[col][c] /= d;
      for (let r = 0; r < 8; r++) {
        if (r === col) continue;
        const f = A[r][col];
        for (let c = col; c < 9; c++) A[r][c] -= f * A[col][c];
      }
    }
    const h = A.map(row => row[8]);
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }

  function applyHomography(H, x, y) {
    const w = H[6] * x + H[7] * y + H[8];
    return {
      x: (H[0] * x + H[1] * y + H[2]) / w,
      y: (H[3] * x + H[4] * y + H[5]) / w
    };
  }

  function detect(gray, width, height, markerEntries) {
    if (!Array.isArray(markerEntries) || !markerEntries.length) return [];

    ensureBuffers(width, height);
    const iStride = width + 1;
    const totalPixels = width * height;

    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      const gRow = y * width;
      const prevRow = y * iStride;
      const curRow = prevRow + iStride;
      for (let x = 0; x < width; x++) {
        rowSum += gray[gRow + x];
        integral[curRow + x + 1] = integral[prevRow + x + 1] + rowSum;
      }
    }

    const R = Math.max(14, Math.round(width / 32));
    for (let y = 0; y < height; y++) {
      const y0 = y > R ? y - R : 0;
      const y1 = y + R + 1 < height ? y + R + 1 : height;
      const row0 = y0 * iStride;
      const row1 = y1 * iStride;
      const dy = y1 - y0;
      const gRow = y * width;
      for (let x = 0; x < width; x++) {
        const x0 = x > R ? x - R : 0;
        const x1 = x + R + 1 < width ? x + R + 1 : width;
        const sum = integral[row1 + x1] - integral[row0 + x1]
                  - integral[row1 + x0] + integral[row0 + x0];
        const mean = sum / ((x1 - x0) * dy);
        black[gRow + x] = gray[gRow + x] < mean - 11 ? 1 : 0;
      }
    }

    parent.length = 1;
    parent[0] = 0;
    function find(a) {
      while (parent[a] !== a) {
        parent[a] = parent[parent[a]];
        a = parent[a];
      }
      return a;
    }
    function union(a, b) {
      a = find(a);
      b = find(b);
      if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
    }

    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        if (!black[i]) {
          labels[i] = 0;
          continue;
        }
        const left = x > 0 ? labels[i - 1] : 0;
        const top = y > 0 ? labels[i - width] : 0;
        if (!left && !top) {
          const nextLabel = parent.length;
          parent.push(nextLabel);
          labels[i] = nextLabel;
        } else if (left && top) {
          labels[i] = left < top ? left : top;
          if (left !== top) union(left, top);
        } else {
          labels[i] = left || top;
        }
      }
    }

    comps.clear();
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const lbl = labels[i];
        if (!lbl) continue;
        const root = find(lbl);
        let c = comps.get(root);
        if (!c) {
          c = {
            area: 0,
            minX: x, maxX: x, minY: y, maxY: y,
            tl: null, tr: null, br: null, bl: null,
            tlV: 1e9, trV: -1e9, brV: -1e9, blV: 1e9
          };
          comps.set(root, c);
        }
        c.area++;
        if (x < c.minX) c.minX = x;
        if (x > c.maxX) c.maxX = x;
        if (y < c.minY) c.minY = y;
        if (y > c.maxY) c.maxY = y;
        const s = x + y;
        const d = x - y;
        if (s < c.tlV) { c.tlV = s; c.tl = { x, y }; }
        if (d > c.trV) { c.trV = d; c.tr = { x, y }; }
        if (s > c.brV) { c.brV = s; c.br = { x, y }; }
        if (d < c.blV) { c.blV = d; c.bl = { x, y }; }
      }
    }

    const results = [];
    const minArea = totalPixels * 0.00035;
    const maxArea = totalPixels * 0.22;

    for (const c of comps.values()) {
      const bw = c.maxX - c.minX + 1;
      const bh = c.maxY - c.minY + 1;
      if (c.area < minArea || c.area > maxArea) continue;
      if (bw < 24 || bh < 24) continue;
      const ratio = bw / bh;
      if (ratio < 0.5 || ratio > 2.0) continue;
      const fill = c.area / (bw * bh);
      if (fill < 0.16 || fill > 0.9) continue;

      const corners = [c.tl, c.tr, c.br, c.bl];
      const H = solveHomography(
        [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }],
        corners
      );
      if (!H) continue;

      let lo = 255;
      let hi = 0;
      let si = 0;
      for (let r = 0; r < 6; r++) {
        const vCoord = (r + 0.5) / 6;
        for (let col = 0; col < 6; col++) {
          const p = applyHomography(H, (col + 0.5) / 6, vCoord);
          let sum = 0;
          let n = 0;
          const cx = Math.round(p.x);
          const cy = Math.round(p.y);
          for (let dy = -1; dy <= 1; dy++) {
            const py = cy + dy;
            if (py < 0 || py >= height) continue;
            const gRow = py * width;
            for (let dx = -1; dx <= 1; dx++) {
              const px = cx + dx;
              if (px >= 0 && px < width) {
                sum += gray[gRow + px];
                n++;
              }
            }
          }
          const v = n ? sum / n : 255;
          samples[si++] = v;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
      if (hi - lo < 45) continue;
      const threshold = (lo + hi) * 0.5;
      for (let i = 0; i < 36; i++) {
        cells[i] = samples[i] > threshold ? 1 : 0;
      }

      let borderErrors = 0;
      for (let i = 0; i < 6; i++) {
        borderErrors += cells[i] + cells[30 + i] + cells[i * 6] + cells[i * 6 + 5];
      }
      if (borderErrors > 3) continue;

      for (let r = 0; r < 4; r++) {
        const srcRow = (r + 1) * 6 + 1;
        const dstRow = r * 4;
        inner[dstRow] = cells[srcRow];
        inner[dstRow + 1] = cells[srcRow + 1];
        inner[dstRow + 2] = cells[srcRow + 2];
        inner[dstRow + 3] = cells[srcRow + 3];
      }

      let best = null;
      for (let idx = 0; idx < markerEntries.length; idx++) {
        const entry = markerEntries[idx];
        const code = entry.code;
        for (let rot = 0; rot < 4; rot++) {
          const map = ROT_INDICES[rot];
          let dist = 0;
          for (let i = 0; i < 16; i++) {
            if (inner[i] !== code[map[i]]) {
              dist++;
              if (dist > 2) break;
            }
          }
          if (dist <= 2 && (!best || dist < best.dist)) {
            best = { id: entry.id, rot, dist };
          }
        }
      }
      if (!best) continue;

      results.push({
        id: best.id,
        rotation: best.rot,
        distance: best.dist,
        corners: corners.map(p => ({ x: p.x / width, y: p.y / height }))
      });
    }

    results.sort((a, b) => a.distance - b.distance);
    const seen = new Set();
    return results.filter(r => !seen.has(r.id) && seen.add(r.id));
  }

  return { detect };
})();