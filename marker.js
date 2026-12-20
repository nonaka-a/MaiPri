'use strict';

/*
  MaiPri 四角マーカー（黒枠＋内側4×4コード）検出モジュール
  IDが飛び番でも扱えるよう { id, code } の配列を受け取って判定する。
*/
window.MarkerDetector = (() => {
  function rotateCode(bits) {
    const out = new Array(16);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        out[r * 4 + c] = bits[(3 - c) * 4 + r];
      }
    }
    return out;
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

    const integral = new Int32Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      for (let x = 0; x < width; x++) {
        rowSum += gray[y * width + x];
        integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1] + rowSum;
      }
    }

    const black = new Uint8Array(width * height);
    const R = Math.max(14, Math.round(width / 32));
    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - R);
      const y1 = Math.min(height, y + R + 1);
      for (let x = 0; x < width; x++) {
        const x0 = Math.max(0, x - R);
        const x1 = Math.min(width, x + R + 1);
        const sum = integral[y1 * (width + 1) + x1] - integral[y0 * (width + 1) + x1]
                  - integral[y1 * (width + 1) + x0] + integral[y0 * (width + 1) + x0];
        const mean = sum / ((x1 - x0) * (y1 - y0));
        black[y * width + x] = gray[y * width + x] < mean - 11 ? 1 : 0;
      }
    }

    const labels = new Int32Array(width * height);
    const parent = [0];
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

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!black[i]) continue;
        const left = x > 0 ? labels[i - 1] : 0;
        const top = y > 0 ? labels[i - width] : 0;
        if (!left && !top) {
          parent.push(parent.length);
          labels[i] = parent.length - 1;
        } else if (left && top) {
          labels[i] = Math.min(left, top);
          union(left, top);
        } else {
          labels[i] = left || top;
        }
      }
    }

    const comps = new Map();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!labels[i]) continue;
        const root = find(labels[i]);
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
    const minArea = width * height * 0.00035;
    const maxArea = width * height * 0.22;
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

      const samples = [];
      let lo = 255;
      let hi = 0;
      for (let r = 0; r < 6; r++) {
        for (let col = 0; col < 6; col++) {
          const p = applyHomography(H, (col + 0.5) / 6, (r + 0.5) / 6);
          let sum = 0;
          let n = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const px = Math.round(p.x) + dx;
              const py = Math.round(p.y) + dy;
              if (px >= 0 && px < width && py >= 0 && py < height) {
                sum += gray[py * width + px];
                n++;
              }
            }
          }
          const v = n ? sum / n : 255;
          samples.push(v);
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
      if (hi - lo < 45) continue;
      const threshold = (lo + hi) / 2;
      const cells = samples.map(v => v > threshold ? 1 : 0);

      let borderErrors = 0;
      for (let i = 0; i < 6; i++) {
        borderErrors += cells[i] + cells[30 + i] + cells[i * 6] + cells[i * 6 + 5];
      }
      if (borderErrors > 3) continue;

      const inner = [];
      for (let r = 1; r < 5; r++) {
        for (let col = 1; col < 5; col++) {
          inner.push(cells[r * 6 + col]);
        }
      }

      let best = null;
      for (let idx = 0; idx < markerEntries.length; idx++) {
        const entry = markerEntries[idx];
        let code = entry.code;
        for (let rot = 0; rot < 4; rot++) {
          let dist = 0;
          for (let i = 0; i < 16; i++) {
            if (inner[i] !== code[i]) dist++;
          }
          if (!best || dist < best.dist) {
            best = { id: entry.id, rot, dist };
          }
          code = rotateCode(code);
        }
      }
      if (!best || best.dist > 2) continue;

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