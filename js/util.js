/* Livros — utilidades compartilhadas: matemática, cor, ruído, DOM, animação. */
(function () {
  const F = window.Folha = {};
  F.PW = 1600; F.PH = 1200;                       // tamanho lógico de uma folha dupla (duas páginas de 800×1200)

  /* ---------- matemática ---------- */
  const U = F.u = {};
  U.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (a, b, v) => { v = U.clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  U.rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  U.seed = () => Math.random() * 4294967295 >>> 0;
  U.r2 = v => Math.round(v * 100) / 100;

  /* matrizes 2D [a b c d e f], como no Canvas */
  const M = F.m = {
    id: () => [1, 0, 0, 1, 0, 0],
    mul: (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]],
    inv: m => { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; },
    ap: (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]],
    sc: m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1e-3,
    tr: (x, y) => [1, 0, 0, 1, x, y],
    about: (cx, cy, sx, sy, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return M.mul(M.tr(cx, cy), M.mul([c, s, -s, c, 0, 0], M.mul([sx, 0, 0, sy, 0, 0], M.tr(-cx, -cy)))); },
    poly: (m, a) => { const o = new Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = m[0] * a[i] + m[2] * a[i + 1] + m[4]; o[i + 1] = m[1] * a[i] + m[3] * a[i + 1] + m[5]; } return o; }
  };
  /* caixas {x,y,w,h} */
  F.box = {
    of: (a, st = 2, pad = 0) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < a.length; i += st) { const x = a[i], y = a[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad }; },
    uni: (a, b) => { if (!a) return b; if (!b) return a; const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; },
    cut: (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }; },
    hit: (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h,
    has: (a, x, y) => x >= a.x && y >= a.y && x <= a.x + a.w && y <= a.y + a.h,
    pts: b => [b.x, b.y, b.x + b.w, b.y, b.x + b.w, b.y + b.h, b.x, b.y + b.h]
  };
  U.inPoly = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; } return c; };
  U.segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; const t = l ? U.clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0; return Math.hypot(px - ax - t * dx, py - ay - t * dy); };

  /* ---------- cor ---------- */
  const C = F.col = {
    rgb: h => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; },
    hex: (r, g, b) => '#' + [r, g, b].map(v => U.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''),
    mix: (a, b, t) => { a = C.rgb(a); b = C.rgb(b); return C.hex(U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)); },
    // mistura subtrativa aproximada (média geométrica), mais próxima de tinta que a média RGB
    pig: (a, b, t) => { a = C.rgb(a); b = C.rgb(b); return C.hex(...[0, 1, 2].map(i => Math.pow(a[i] + 6, 1 - t) * Math.pow(b[i] + 6, t) - 6)); },
    hsv: h => { let [r, g, b] = C.rgb(h).map(v => v / 255); const x = Math.max(r, g, b), d = x - Math.min(r, g, b); let t = 0; if (d) t = x === r ? (g - b) / d % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(t * 60 + 360) % 360, x ? d / x : 0, x]; },
    fromHsv: (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return C.hex(f(5) * 255, f(3) * 255, f(1) * 255); },
    lum: h => { const [r, g, b] = C.rgb(h); return (r * .3 + g * .59 + b * .11) / 255; },
    a: (h, a) => { const [r, g, b] = C.rgb(h); return `rgba(${r},${g},${b},${a})`; }
  };

  /* ---------- ruído em azulejo 512², equalizado (distribuição uniforme) ---------- */
  const N = 512;
  function tile(octs, seed, white) {
    const rnd = U.rng(seed), out = new Float32Array(N * N);
    for (const [f, amp] of octs) {
      const L = new Float32Array(f * f).map(() => rnd()), st = f / N;
      for (let y = 0; y < N; y++) {
        const fy = y * st, y0 = fy | 0, y1 = (y0 + 1) % f; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < N; x++) {
          const fx = x * st, x0 = fx | 0, x1 = (x0 + 1) % f; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
          const a = L[y0 * f + x0], b = L[y0 * f + x1], c = L[y1 * f + x0], d = L[y1 * f + x1];
          out[y * N + x] += amp * (a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty);
        }
      }
    }
    if (white) for (let i = 0; i < out.length; i++) out[i] += rnd() * white;
    let lo = 1e9, hi = -1e9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const H = new Uint32Array(4096), k = 4095 / (hi - lo); for (const v of out) H[(v - lo) * k | 0]++;
    let acc = 0; const T = new Float32Array(4096); for (let i = 0; i < 4096; i++) { acc += H[i]; T[i] = acc / out.length; }
    for (let i = 0; i < out.length; i++) out[i] = T[(out[i] - lo) * k | 0];
    return out;
  }
  F.tooth = tile([[128, .5], [200, .45], [256, .5]], 11, .28);
  F.cloud = tile([[8, .5], [16, .3], [32, .16], [64, .09]], 29, 0);
  F.samp = (T, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, a = x0 & 511, b = (x0 + 1) & 511, c = (y0 & 511) << 9, d = ((y0 + 1) & 511) << 9; const p = T[c + a], q = T[c + b], r = T[d + a], s = T[d + b]; return p + (q - p) * fx + (r - p + (p - q - r + s) * fx) * fy; };

  /* ---------- canvas ---------- */
  F.cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  F.toBlob = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('toBlob')), type, q));
  F.loadImg = async blob => { if (window.createImageBitmap) try { return await createImageBitmap(blob); } catch (e) { } const u = URL.createObjectURL(blob); try { const im = new Image(); im.src = u; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 4000); } };

  /* ---------- DOM ---------- */
  F.$ = (s, r = document) => r.querySelector(s);
  F.el = (tag, at, ...ch) => {
    const e = document.createElement(tag);
    for (const k in at || {}) { const v = at[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v); }
    for (const c of ch.flat()) if (c != null && c !== false) e.append(c);
    return e;
  };
  const I = {
    coracao: 'M12 19.500C6 15.500 3.500 12.300 3.500 9A4.300 4.300 0 0112 7.600 4.300 4.300 0 0120.500 9c0 3.300-2.500 6.500-8.500 10.500z', lampada: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.600 10.800c.8.7 1.100 1.300 1.100 2.200h5c0-.9.3-1.500 1.100-2.200A6 6 0 0012 3z', raio: 'M13 3L5.500 13.500H11L10 21l8-11h-5.500z', gota: 'M12 3.500c3.500 4.500 5.500 7.300 5.500 10a5.500 5.500 0 01-11 0c0-2.700 2-5.500 5.500-10z',
    pessoas: 'M9 5a3.200 3.200 0 100 6.400A3.200 3.200 0 009 5zM3 19c0-3.600 2.600-5.800 6-5.800s6 2.200 6 5.800M16.500 6a2.600 2.600 0 110 5.200M17.500 13.600c2.200.5 3.500 2.300 3.500 4.900', brilho: 'M11 5c.8 4.600 2.400 6.200 7 7-4.600.8-6.200 2.400-7 7-.8-4.600-2.400-6.200-7-7 4.600-.8 6.200-2.400 7-7zM18.500 3.500a1.700 1.700 0 100 3.400 1.700 1.700 0 000-3.400z', mente: 'M12 5.500a2.700 2.700 0 00-5.200-.6A3 3 0 004.500 9a3.200 3.200 0 000 5 3.200 3.200 0 003 4.800A2.500 2.500 0 0012 18zM12 5.500a2.700 2.700 0 015.200-.6A3 3 0 0119.500 9a3.200 3.200 0 010 5 3.200 3.200 0 01-3 4.800A2.500 2.500 0 0112 18', globo: 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM3.500 12h17M12 3.500c4.500 5 4.500 12 0 17M12 3.500c-4.500 5-4.500 12 0 17', ramo: 'M6 4v10.500M6 14.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM18 4.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM18 9.500c0 5-4 7.500-9.500 7.500', diario: 'M7 5h10a2 2 0 012 2v3.500M5 7v11a2 2 0 002 2h4M5 7a2 2 0 012-2M8.500 3.500v3M12 3.500v3M15.500 3.500v3M8.500 10.500h6M8.500 14h3M14 20l.6-2.600 4.400-4.400 2 2-4.400 4.400z',
    eye: 'M2.500 12s3.500-6.500 9.500-6.500 9.500 6.500 9.500 6.500-3.500 6.500-9.500 6.500S2.500 12 2.500 12zM12 9.300a2.700 2.700 0 100 5.400 2.700 2.700 0 000-5.400z',
    apagar: 'M8.500 20H20M4.200 14.200L13.500 5l6 5.800L11 20H8.500zM9 9.500l6 5.800',
    conforto: 'M6.500 11a3.600 3.600 0 100 7.200 3.600 3.600 0 000-7.200zM17.500 11a3.600 3.600 0 100 7.200 3.600 3.600 0 000-7.200zM10.100 14c1-1 2.800-1 3.800 0M2.900 14.300L4.700 7c.3-1 1-1.400 2-1.200M21.100 14.300L19.300 7c-.3-1-1-1.400-2-1.200', alvo: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 9a3 3 0 100 6 3 3 0 000-6z', vento: 'M3 9h11a2.700 2.700 0 10-2.600-3.500M3 13h15a2.700 2.700 0 11-2.600 3.500M3 17h7', frasco: 'M9 3.500h6M10 3.500v6L4.800 18.300c-.7 1.200 0 2.200 1.200 2.200h12c1.200 0 1.900-1 1.200-2.200L14 9.500v-6M7.500 15h9', tocar: 'M8 5l11 7-11 7z', pausar: 'M8.500 5v14M15.500 5v14',
    home: 'M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z', minus: 'M5 12h14', mark: 'M6.500 3.500h11v17L12 16l-5.500 4.500z', user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4.500 20.500c.6-4 3.600-6 7.500-6s6.900 2 7.500 6', folder: 'M3.500 6.500h6l2 2.500h9v10.500h-17z', type: 'M4 18L9 6l5 12M5.800 14h6.400M15 18l3-7 3 7M16 16h4', up: 'M12 16V4M7 9l5-5 5 5M5 15v5h14v-5', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', gear: 'M10.21 5.54L10.43 2.83L13.57 2.83L13.79 5.54L15.3 6.17L17.37 4.41L19.59 6.63L17.83 8.7L18.46 10.21L21.17 10.43L21.17 13.57L18.46 13.79L17.83 15.3L19.59 17.37L17.37 19.59L15.3 17.83L13.79 18.46L13.57 21.17L10.43 21.17L10.21 18.46L8.7 17.83L6.63 19.59L4.41 17.37L6.17 15.3L5.54 13.79L2.83 13.57L2.83 10.43L5.54 10.21L6.17 8.7L4.41 6.63L6.63 4.41L8.7 6.17zM12 8.9a3.1 3.1 0 100 6.2 3.1 3.1 0 000-6.2z',
    x: 'M5 5l14 14M19 5L5 19', plus: 'M12 4v16M4 12h16', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
    dots: 'M5 12h.01M12 12h.01M19 12h.01', share: 'M12 15V3M7.5 7.5L12 3l4.500 4.500M5 13v7h14v-7', undo: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 010 11h-3', redo: 'M16 5l4 4-4 4M20 9H10a5.500 5.500 0 000 11h3',
    search: 'M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM15.500 15.500L21 21', menu: 'M4 7h16M4 12h16M4 17h16', tune: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.800v4.400M9 13.800v4.400',
    star: 'M12 3.500l2.600 5.600 6 .7-4.500 4.100 1.200 6L12 16.900 6.700 19.900l1.200-6L3.400 9.800l6-.7z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', row: 'M3 7h3v10H3zM8.500 5h7v14h-7zM18 7h3v10h-3z', grid: 'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',
    shelf: 'M4 4v15M8 4v15M12 4v15M15.500 5l4 13.500M3 21h18', book: 'M12 6.500C9.500 4.500 6 4.500 3.500 5.500v13c2.500-1 6-1 8.500 1 2.500-2 6-2 8.500-1v-13c-2.500-1-6-1-8.500 1zM12 6.500v13', pen: 'M4 20l1-5L16 4l4 4L9 19z', pick: 'M4 20l1-4 8-8 3 3-8 8zM12 6l6 6M14.500 7.500l3-3a2 2 0 013 3l-3 3',
    lasso: 'M12 3.500c5 0 8.800 2.600 8.800 6s-3.800 6-8.800 6-8.800-2.600-8.800-6 3.800-6 8.800-6zM7.200 14.600c-2.600.6-2.700 3.800-.2 3.900 2.200.1 2.700-2.200.9-3.600M8.200 18c.3 1.600-.8 2.900-2.700 2.900', rect: 'M3.500 7.500v-3h3.500M17 4.500h3.500v3M20.500 16.500v3H17M7 19.500H3.500v-3M10.500 4.500h3M10.500 19.500h3M3.500 10.700v2.600M20.500 10.700v2.600',
    front: 'M9 9h11v11H9zM4 4h8v2', back: 'M4 4h11v11H4zM18 9h2v11H9v-2', flip: 'M12 3v18M9 7L3 17h6zM15 7l6 10h-6z', crop: 'M7 2v15h15M2 7h15v15', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', arrow: 'M4 12h16M14 6l6 6-6 6', bucket: 'M11 3L3.500 10.500l7 7L18 10zM11 3l2 2M20 14c1.500 2 2 3 2 4a2 2 0 01-4 0c0-1 .5-2 2-4z', lock: 'M7.500 11V8a4.500 4.500 0 019 0v3M5.500 11h13v9.200h-13z', unlock: 'M7.500 11V8a4.500 4.500 0 018.700-1.500M5.500 11h13v9.200h-13z', paper: 'M6.500 3.800h7.800l3.700 3.700v12.700H6.500zM14 4v4h4M9.500 12.500h5M9.500 16h5', paste: 'M8 4H5v16h14V4h-3M8 3h8v4H8z', check: 'M5 12.500l4.500 4.500L19 7', page: 'M6 3h8l4 4v14H6zM14 3v4h4', clock: 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7.500V12l3 2', brush: 'M20 4c-5 2-9 6-10.500 9.500l2 2C15 14 18.500 9.500 20 4zM8.500 14.500c-2.500.3-2.500 3.500-5 4.500 3 1.500 7 .5 7-2.500z', eyeoff: 'M4 4l16 16M9.500 5.800A9.800 9.800 0 0112 5.500c5 0 8 4 9 6.500a13 13 0 01-2.600 3.600M6 7.500A13 13 0 003 12c1 2.500 4 6.500 9 6.500 1.500 0 2.800-.3 4-.9', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', help: 'M9 9a3 3 0 116 .3c0 2-3 2.200-3 4.200M12 17.500h.01'
  };
  F.ico = (n, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${n === 'dots' ? 3 : 1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`;
  F.btn = (icon, label, fn, cls = '') => F.el('button', { class: 'ib ' + cls, type: 'button', 'aria-label': label, title: label, html: F.ico(icon), onclick: fn });

  F.light = matchMedia('(pointer: coarse)').matches;                 // aparelhos de toque: orçamento de memória menor (limite do Safari móvel)

  /* ---------- animação ---------- */
  F.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  F.ease = { io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out: t => 1 - Math.pow(1 - t, 3), in: t => t * t * t, sine: t => .5 - Math.cos(Math.PI * t) / 2, lin: t => t };
  F.tween = (ms, fn, ease = F.ease.io) => new Promise(ok => {
    if (F.calm) ms = Math.min(ms, 1); const t0 = performance.now();
    const f = now => { const t = U.clamp((now - t0) / ms, 0, 1); fn(ease(t), t); t < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f);
  });
  F.wait = ms => new Promise(r => setTimeout(r, ms));
  F.debounce = (fn, ms) => { let t; const g = (...a) => { clearTimeout(t); t = setTimeout(() => { t = 0; fn(...a); }, ms); }; g.flush = (...a) => { if (t) { clearTimeout(t); t = 0; return fn(...a); } }; g.cancel = () => { clearTimeout(t); t = 0; }; return g; };

  /* painel que se fecha ao ser puxado para baixo pela alça */
  F.dragClose = (grab, box, close) => { let y = null; grab.addEventListener('pointerdown', e => { y = e.clientY; grab.setPointerCapture(e.pointerId); box.style.transition = 'none'; }); grab.addEventListener('pointermove', e => { if (y != null) box.style.translate = `0 ${Math.max(0, e.clientY - y)}px`; }); const up = e => { if (y == null) return; const d = e.clientY - y; y = null; box.style.transition = ''; box.style.translate = ''; if (d > 90) close(); }; grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up); };

  let tt; F.toast = (msg, act, fn) => {
    F.$('.toast')?.remove(); clearTimeout(tt);
    const t = F.el('div', { class: 'toast', role: 'status' }, F.el('span', null, msg), act && F.el('button', { type: 'button', onclick: () => { t.remove(); fn(); } }, act));
    document.body.append(t); tt = setTimeout(() => t.remove(), act ? 6500 : 2600);
  };
})();
