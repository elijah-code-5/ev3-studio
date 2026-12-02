/* LDraw / BrickLink Studio model reader (.ldr, .mpd, and the text inside .io).
   Pure JS, no DOM and no Three.js. Output is plain typed arrays so it can be tested headless.
   Units in = LDU (1 LDU = 0.4 mm, LDraw "up" is -Y).  Units out = centimetres, Y up. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LDraw = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CM = 0.04; // 1 LDU in centimetres

  /* A reasonable subset of the official LDraw colour table. */
  const COLORS = {
    0: 0x1b2a34, 1: 0x1e5aa8, 2: 0x00852b, 3: 0x069d9f, 4: 0xb40000, 5: 0xd3359d, 6: 0x543324, 7: 0x8a928d, 8: 0x545955,
    9: 0x97cbd9, 10: 0x58ab41, 11: 0x00aaa4, 12: 0xf06d61, 13: 0xf4a1c5, 14: 0xfac80a, 15: 0xf4f4f4, 17: 0xbbe5b4, 18: 0xfdea8c,
    19: 0xe4cd9e, 20: 0xe1d5ed, 22: 0x81007b, 25: 0xd67923, 26: 0x901f76, 27: 0xa5ca18, 28: 0x897d62, 29: 0xff879c, 30: 0x9b7cc4,
    70: 0x5f3118, 71: 0xa3a2a4, 72: 0x6c6e68, 73: 0x5c9dd1, 74: 0x73dca1, 85: 0x441a91, 86: 0x7b5d41, 89: 0x1c58a7, 92: 0xbb805a,
    112: 0x6874ca, 115: 0xb7d425, 151: 0xc8d9d3, 191: 0xf8bb3d, 212: 0x9dc3f7, 216: 0x8d2a04, 226: 0xfff03a, 232: 0x77c9d8,
    256: 0x212121, 272: 0x0d325b, 288: 0x184632, 308: 0x352100, 320: 0x720012, 321: 0x469bc3, 322: 0x68c3e2, 323: 0xd3f2ea,
    326: 0xe2f99a, 330: 0x77774e, 335: 0xcc7080, 366: 0xd86d2c, 373: 0x75657d, 378: 0xa0bcac, 379: 0x6074a1, 484: 0x9b3d00,
    272.5: 0x0d325b,
  };
  const DEFAULT_COLOR = 0xb0b0b0;
  function colorHex(code) {
    if (code >= 0x2000000) return code & 0xFFFFFF;
    return COLORS[code] != null ? COLORS[code] : DEFAULT_COLOR;
  }

  const DIMS = (() => {
    const d = {};
    const brick = (n, w, l) => { d[n] = [l * 20, 24, w * 20]; };
    const plate = (n, w, l) => { d[n] = [l * 20, 8, w * 20]; };
    [['3005', 1, 1], ['3004', 1, 2], ['3622', 1, 3], ['3010', 1, 4], ['3009', 1, 6], ['3008', 1, 8], ['3003', 2, 2], ['3002', 2, 3],
      ['3001', 2, 4], ['2456', 2, 6], ['3007', 2, 8], ['3006', 2, 10], ['3700', 1, 2], ['3701', 1, 4], ['3702', 1, 8], ['3703', 1, 16]].forEach((a) => brick(...a));
    [['3024', 1, 1], ['3023', 1, 2], ['3623', 1, 3], ['3710', 1, 4], ['3666', 1, 6], ['3460', 1, 8], ['3022', 2, 2], ['3021', 2, 3], ['3020', 2, 4],
      ['3795', 2, 6], ['3034', 2, 8], ['3832', 2, 10], ['3031', 4, 4], ['3032', 4, 6], ['3035', 4, 8], ['3030', 4, 10], ['3958', 6, 6], ['3036', 6, 8],
      ['3070b', 1, 1], ['3069b', 1, 2], ['63864', 1, 3], ['2431', 1, 4]].forEach((a) => plate(...a));
    [['32523', 3], ['32316', 5], ['32524', 7], ['40490', 9], ['32525', 11], ['41239', 13], ['32278', 15]].forEach(([n, k]) => { d[n] = [k * 20, 19, 20]; });
    d['56145'] = [108, 55, 108]; d['55976'] = [108, 55, 108];
    return d;
  })();
  const partNumber = (file) => file.toLowerCase().replace(/\\/g, '/').split('/').pop().replace(/\.dat$/, '').replace(/p[0-9a-z]+$/, (m) => m).replace(/c\d+$/, '');
  function fallbackDims(file) {
    const n = file.toLowerCase().replace(/\\/g, '/').split('/').pop().replace(/\.dat$/, '');
    return DIMS[n] || DIMS[n.replace(/[a-z]$/, '')] || DIMS[partNumber(file)] || null;
  }

  const normName = (s) => s.trim().replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
  function parseDocument(text) {
    const files = {};
    let cur = null, first = null;
    // Strip a UTF-8 BOM: some Studio exports include one before the first FILE/geometry record.
    text = String(text).replace(/^\uFEFF/, '');
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const tok = line.split(/\s+/);
      if (tok[0] === '0') {
        if (tok[1] && tok[1].toUpperCase() === 'FILE') {
          const name = normName(tok.slice(2).join(' '));
          cur = files[name] = []; if (!first) first = name;
        }
        continue;
      }
      if (!cur) { cur = files['(main)'] = []; first = first || '(main)'; }
      const t = tok[0];
      if (t === '1' && tok.length >= 15) {
        const n = tok.slice(2, 14).map(Number);
        if (n.every(Number.isFinite)) cur.push({ t: 1, color: Number(tok[1]), m: n, file: normName(tok.slice(14).join(' ')) });
      } else if ((t === '3' && tok.length >= 11) || (t === '4' && tok.length >= 14)) {
        const cnt = t === '3' ? 3 : 4;
        const p = tok.slice(2, 2 + cnt * 3).map(Number);
        if (p.every(Number.isFinite)) cur.push({ t: Number(t), color: Number(tok[1]), p });
      }
    }
    const doc = { files, main: first };
    // Some Studio MPDs begin with an empty placeholder FILE and put the assembled model
    // in a later FILE section. Preserve the normal first-file rule unless it is empty.
    if (first && !flatten(doc).length) {
      let best = first, bestCount = 0;
      for (const name of Object.keys(files)) {
        const count = flatten({ files, main: name }).length;
        if (count > bestCount) { best = name; bestCount = count; }
      }
      if (bestCount) doc.main = best;
    }
    return doc;
  }

  const ident = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  function lineMatrix(n) {
    const [x, y, z, a, b, c, d, e, f, g, h, i] = n;
    return [a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1];
  }
  function mul(A, B) {
    const o = new Array(16).fill(0);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { let s = 0; for (let k = 0; k < 4; k++) s += A[r * 4 + k] * B[k * 4 + c]; o[r * 4 + c] = s; }
    return o;
  }
  const xf = (M, x, y, z) => [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]];

  function flatten(doc, { maxParts = 20000 } = {}) {
    const out = [];
    const walk = (name, M, color, depth, stack) => {
      const lines = doc.files[name];
      if (!lines || depth > 40 || stack.includes(name)) return;
      for (const l of lines) {
        if (l.t === 1) {
          const W = mul(M, lineMatrix(l.m));
          const col = l.color === 16 ? color : l.color;
          if (doc.files[l.file]) walk(l.file, W, col, depth + 1, stack.concat(name));
          else if (out.length < maxParts) out.push({ file: l.file, color: col, m: W });
        } else if ((l.t === 3 || l.t === 4) && out.length < maxParts) {
          out.push({ geometry: l, color: l.color === 16 ? color : l.color, m: M });
        }
      }
    };
    walk(doc.main, ident(), 16, 0, []);
    return out;
  }

  function boxTris(w, h, d) {
    const x = w / 2, z = d / 2, y0 = 0, y1 = h;
    const v = [[-x, y0, -z], [x, y0, -z], [x, y1, -z], [-x, y1, -z], [-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]];
    const f = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [3, 2, 6], [3, 6, 7], [0, 3, 7], [0, 7, 4], [1, 5, 6], [1, 6, 2]];
    return f.flatMap((t) => t.flatMap((i) => v[i]));
  }

  function makePartLoader(readPart) {
    const cache = new Map();
    async function load(name) {
      if (cache.has(name)) return cache.get(name);
      const text = await readPart(name);
      if (text == null) { cache.set(name, null); return null; }
      const lines = [];
      for (const raw of text.split(/\r?\n/)) {
        const tok = raw.trim().split(/\s+/);
        if (tok[0] === '1' && tok.length >= 15) lines.push({ t: 1, color: Number(tok[1]), m: tok.slice(2, 14).map(Number), file: normName(tok.slice(14).join(' ')) });
        else if (tok[0] === '3' && tok.length >= 11) lines.push({ t: 3, color: Number(tok[1]), p: tok.slice(2, 11).map(Number) });
        else if (tok[0] === '4' && tok.length >= 14) lines.push({ t: 4, color: Number(tok[1]), p: tok.slice(2, 14).map(Number) });
      }
      cache.set(name, lines); return lines;
    }
    async function tris(name, depth = 0) {
      const key = 'T:' + name;
      if (cache.has(key)) return cache.get(key);
      const lines = await load(name);
      if (!lines) { cache.set(key, null); return null; }
      const out = {};
      const add = (col, pts) => { (out[col] = out[col] || []).push(...pts); };
      for (const l of lines) {
        if (l.t === 3) add(l.color, l.p);
        else if (l.t === 4) { const p = l.p; add(l.color, [...p.slice(0, 9), ...p.slice(0, 3), ...p.slice(6, 12)]); }
        else if (l.t === 1 && depth < 12) {
          const sub = await tris(l.file, depth + 1); if (!sub) continue;
          const M = lineMatrix(l.m);
          for (const [c, arr] of Object.entries(sub)) {
            const col = Number(c) === 16 ? l.color : Number(c), pts = [];
            for (let i = 0; i < arr.length; i += 3) pts.push(...xf(M, arr[i], arr[i + 1], arr[i + 2]));
            add(col, pts);
          }
        }
      }
      cache.set(key, out); return out;
    }
    return { tris };
  }

  async function buildModel(text, { readPart = null } = {}) {
    const doc = parseDocument(text);
    if (!doc.main) throw new Error('This file does not contain an LDraw model');
    const instances = flatten(doc);
    if (!instances.length) throw new Error('The model contains no supported LDraw parts or geometry. Export as LDraw (.ldr/.mpd) from BrickLink Studio and try again.');
    const loader = readPart ? makePartLoader(readPart) : null;
    const byColor = {}, missing = new Map();
    let exact = 0, approx = 0, skipped = 0;
    const push = (hex, arr) => { const a = byColor[hex] || (byColor[hex] = []); for (let i = 0; i < arr.length; i++) a.push(arr[i]); };
    for (const inst of instances) {
      if (inst.geometry) {
        const p = inst.geometry.p;
        const triPoints = inst.geometry.t === 3 ? p : [...p.slice(0, 9), ...p.slice(0, 3), ...p.slice(6, 12)];
        const out = [];
        for (let i = 0; i < triPoints.length; i += 3) { const q = xf(inst.m, triPoints[i], triPoints[i + 1], triPoints[i + 2]); out.push(q[0] * CM, -q[1] * CM, q[2] * CM); }
        push(colorHex(inst.color), out); exact++; continue;
      }
      let done = false;
      if (loader) {
        const t = await loader.tris(inst.file);
        if (t) {
          for (const [c, arr] of Object.entries(t)) {
            const col = Number(c) === 16 ? inst.color : Number(c), out = [];
            for (let i = 0; i < arr.length; i += 3) { const p = xf(inst.m, arr[i], arr[i + 1], arr[i + 2]); out.push(p[0] * CM, -p[1] * CM, p[2] * CM); }
            push(colorHex(col), out);
          }
          exact++; done = true;
        }
      }
      if (!done) {
        const dm = fallbackDims(inst.file), dims = dm || [20, 24, 20];
        const t = boxTris(...dims), out = [];
        for (let i = 0; i < t.length; i += 3) { const p = xf(inst.m, t[i], t[i + 1], t[i + 2]); out.push(p[0] * CM, -p[1] * CM, p[2] * CM); }
        push(colorHex(inst.color), out);
        if (dm) approx++; else { skipped++; missing.set(inst.file, (missing.get(inst.file) || 0) + 1); }
      }
    }
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const arr of Object.values(byColor)) for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], arr[i + k]); max[k] = Math.max(max[k], arr[i + k]); }
    return { byColor, bbox: { min, max, size: max.map((v, k) => v - min[k]) }, stats: { parts: instances.length, exact, approx, unknown: skipped, unknownNames: [...missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12) } };
  }

  return { parseDocument, flatten, buildModel, colorHex, fallbackDims, boxTris, makePartLoader, lineMatrix, mul, xf, CM, DIMS };
});
