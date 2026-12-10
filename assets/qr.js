/* Lumetra QR : encodeur de QR Code (mode octet, correction d'erreur M, versions 1 à 10), sans dépendance. */
const QR = (() => {
  const EXP = new Array(512), LOG = new Array(256);
  (() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  const rsGen = n => { let p = [1]; for (let i = 0; i < n; i++) { const q = new Array(p.length + 1).fill(0); for (let j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= mul(p[j], EXP[i]); } p = q; } return p; };
  const rsEnc = (data, n) => { const g = rsGen(n), res = new Array(n).fill(0); for (const d of data) { const f = d ^ res[0]; res.shift(); res.push(0); if (f) for (let i = 0; i < n; i++) res[i] ^= mul(g[i + 1], f); } return res; };
  // version : [octets EC par bloc, blocs groupe 1, données groupe 1, blocs groupe 2, données groupe 2]  (niveau M)
  const EC = { 1: [10, 1, 16, 0, 0], 2: [16, 1, 28, 0, 0], 3: [26, 1, 44, 0, 0], 4: [18, 2, 32, 0, 0], 5: [24, 2, 43, 0, 0], 6: [16, 4, 27, 0, 0], 7: [18, 4, 31, 0, 0], 8: [22, 2, 38, 2, 39], 9: [22, 3, 36, 2, 37], 10: [26, 4, 43, 1, 44] };
  const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };
  const MASKS = [(x, y) => (x + y) % 2 == 0, (x, y) => y % 2 == 0, (x, y) => x % 3 == 0, (x, y) => (x + y) % 3 == 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 == 0,
    (x, y) => x * y % 2 + x * y % 3 == 0, (x, y) => (x * y % 2 + x * y % 3) % 2 == 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 == 0];

  function matrix(text) {
    const bytes = [...new TextEncoder().encode(text)]; let v = 1;
    for (; v <= 10; v++) { const e = EC[v]; if (4 + (v < 10 ? 8 : 16) + 8 * bytes.length <= (e[1] * e[2] + e[3] * e[4]) * 8) break; }
    if (v > 10) throw new Error('QR: texte trop long');
    const e = EC[v], cap = e[1] * e[2] + e[3] * e[4], bits = [], put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0xEC; data.length < cap; p ^= 0xEC ^ 0x11) data.push(p);
    const blocks = [], ecs = []; let pos = 0;
    for (let g = 0; g < 2; g++) for (let i = 0; i < e[1 + 2 * g]; i++) { const d = data.slice(pos, pos + e[2 + 2 * g]); pos += e[2 + 2 * g]; blocks.push(d); ecs.push(rsEnc(d, e[0])); }
    const out = [], maxD = Math.max(...blocks.map(b => b.length));
    for (let i = 0; i < maxD; i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
    for (let i = 0; i < e[0]; i++) ecs.forEach(b => out.push(b[i]));
    const n = 17 + 4 * v, M = Array.from({ length: n }, () => new Array(n).fill(0)), fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, val) => { M[r][c] = val ? 1 : 0; fn[r][c] = true; };
    const finder = (r0, c0) => { for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) { const r = r0 + dr, c = c0 + dc; if (r < 0 || c < 0 || r >= n || c >= n) continue; const ins = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6; set(r, c, ins && (dr == 0 || dr == 6 || dc == 0 || dc == 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))); } };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 == 0); set(i, 6, i % 2 == 0); }
    const ap = ALIGN[v], last = ap[ap.length - 1];
    for (const r of ap) for (const c of ap) { if ((r == 6 && c == 6) || (r == 6 && c == last) || (r == last && c == 6)) continue; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) != 1); }
    for (let i = 0; i < 9; i++) if (i != 6) { set(8, i, 0); set(i, 8, 0); }
    for (let i = 0; i < 8; i++) { set(8, n - 1 - i, 0); set(n - 1 - i, 8, 0); }
    set(n - 8, 8, 1);
    if (v >= 7) { let rem = v; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1F25); const info = (v << 12) | rem; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3), bit = (info >> i) & 1; set(b, a, bit); set(a, b, bit); } }
    let k = 0; const total = out.length * 8;
    for (let right = n - 1; right >= 1; right -= 2) { if (right == 6) right = 5; for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) { const c = right - j, up = ((right + 1) & 2) == 0, r = up ? n - 1 - vert : vert; if (!fn[r][c] && k < total) { M[r][c] = (out[k >> 3] >> (7 - (k & 7))) & 1; k++; } } }
    const withMask = mk => {
      const m = M.map(r => r.slice()); for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fn[r][c] && MASKS[mk](c, r)) m[r][c] ^= 1;
      let rem = mk; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537); const f = ((mk << 10) | rem) ^ 0x5412, B = i => (f >> i) & 1;   // niveau M = 00
      for (let i = 0; i <= 5; i++) m[i][8] = B(i); m[7][8] = B(6); m[8][8] = B(7); m[8][7] = B(8); for (let i = 9; i < 15; i++) m[8][14 - i] = B(i);
      for (let i = 0; i < 8; i++) m[8][n - 1 - i] = B(i); for (let i = 8; i < 15; i++) m[n - 15 + i][8] = B(i); m[n - 8][8] = 1; return m;
    };
    const penalty = m => {
      let s = 0; const lines = [...m.map(r => r.join('')), ...m[0].map((_, c) => m.map(r => r[c]).join(''))];
      for (const L of lines) { for (const run of L.match(/0+|1+/g)) if (run.length >= 5) s += 3 + run.length - 5; s += 40 * (L.match(/(?=10111010000|00001011101)/g) || []).length; }
      for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) if (m[r][c] == m[r][c + 1] && m[r][c] == m[r + 1][c] && m[r][c] == m[r + 1][c + 1]) s += 3;
      const dark = m.flat().filter(x => x).length; return s + 10 * (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1);
    };
    let best = null, bp = 1e9; for (let mk = 0; mk < 8; mk++) { const m = withMask(mk), p = penalty(m); if (p < bp) { bp = p; best = m; } }
    return best;
  }
  /** Retourne un <svg> (modules sombres fusionnés en un seul tracé) avec zone de silence de 4 modules. */
  function svg(text, color = '#2b1b1f') {
    const m = matrix(text), n = m.length, q = 4; let d = '';
    for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (m[r][c]) { let w = 1; while (c + w < n && m[r][c + w]) w++; d += `M${c + q} ${r + q}h${w}v1h-${w}z`; c += w; } else c++; } }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="${color}"/></svg>`;
  }
  return { matrix, svg };
})();
if (typeof module !== 'undefined') module.exports = QR;
