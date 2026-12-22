/* Livros — capas. cover = { img, r: altura/largura, s: cor da lombada, c: cores principais }. Livros sem capa ganham uma arte gerada por código. */
(function () {
  const F = window.Folha, U = F.u, C = F.col, W = 640, H = 960, TAU = Math.PI * 2;
  F.schemes = [
    ['#26435c', '#f2b46d', '#e8705a', '#f7e6cf', '#5f93a8'], ['#e9e2d4', '#2f4b45', '#d9694a', '#e9b44c', '#8fa998'], ['#c8472f', '#f6d7bd', '#3a2436', '#f0a24b', '#7f2636'],
    ['#2c5b4e', '#f0dfb8', '#e58a6c', '#92b38a', '#17352f'], ['#e8a93a', '#3b3355', '#f7efdd', '#cf5a3c', '#7a8f6a'], ['#5b4b8a', '#f3c9c1', '#f1e6d8', '#e0785f', '#2e2853'],
    ['#efb6ad', '#a5333f', '#fbeee2', '#3f5f73', '#e2795c'], ['#1f2230', '#e7d9c0', '#d85c4a', '#5e88a6', '#e0ab54'], ['#7fb0b0', '#fbf1e0', '#28475a', '#e98a66', '#d8c37a'], ['#8a3b52', '#f2c6a0', '#f7ead9', '#d97a6c', '#3d1f33']
  ];
  const blob = (x, cx, cy, r, rnd, n = 7, wob = .35) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, q = r * (1 - wob / 2 + rnd() * wob); p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } x.beginPath(); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? x.quadraticCurveTo(a[0], a[1], m[0], m[1]) : (x.moveTo((p[n - 1][0] + a[0]) / 2, (p[n - 1][1] + a[1]) / 2), x.quadraticCurveTo(a[0], a[1], m[0], m[1])); } x.closePath(); };
  const leaf = (x, len, w) => { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w, -len * .3, w * .8, -len * .75, 0, -len); x.bezierCurveTo(-w * .8, -len * .75, -w, -len * .3, 0, 0); x.fill(); };

  const M = F.motifs = {
    liso: ['Tecido liso', (x, c) => { }],
    dunas: ['Dunas', (x, c) => {
      x.fillStyle = c[1]; x.beginPath(); x.arc(430, 300, 128, 0, TAU); x.fill();
      [[c[4], 430, 60, 1.1], [C.mix(c[4], c[2], .5), 540, 74, 1.7], [c[2], 650, 66, .9], [C.mix(c[2], c[3], .5), 760, 50, 1.5], [c[3], 860, 34, 1.2]].forEach(([k, y, a, f], i) => { x.fillStyle = k; x.beginPath(); x.moveTo(0, H); for (let u = 0; u <= W; u += 8) x.lineTo(u, y + Math.sin(u / W * TAU * f + i * 1.7) * a + Math.sin(u / 90 + i) * 7); x.lineTo(W, H); x.fill(); });
    }],
    seixos: ['Seixos', (x, c, r) => { for (let i = 0; i < 135; i++) { const col = i % 12, row = i / 12 | 0; x.fillStyle = c[1 + (r() * 4 | 0)]; x.save(); x.translate(col * 58 + (row % 2) * 29 + r() * 24 - 10, row * 86 + r() * 34 + 14); x.rotate(r() * 3); x.scale(1, .62); blob(x, 0, 0, 14 + r() * 24, r, 6, .5); x.fill(); x.restore(); } }],
    folhagem: ['Folhagem', (x, c, r) => {
      for (let i = 0; i < 9; i++) { x.save(); x.translate(80 + (i % 3) * 230 + (i / 3 | 0) % 2 * 60, 330 + (i / 3 | 0) * 330); x.rotate((r() - .5) * .9); x.strokeStyle = c[1 + i % 4]; x.fillStyle = c[1 + i % 4]; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 60); x.quadraticCurveTo(12, -110, 0, -265); x.stroke();
        for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { x.save(); x.translate(5, 20 - k * 40); x.rotate(s * (1.05 - k * .06)); leaf(x, 100 - k * 8, 17); x.restore(); } x.translate(0, -258); leaf(x, 60, 12); x.restore(); }
    }],
    arcos: ['Arcos', (x, c) => { const q = 160; for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) { x.save(); x.translate(i * q + q / 2, j * q + q / 2); x.rotate(((i * 3 + j * 5 + i * j) % 4) * Math.PI / 2); for (let k = 0; k < 4; k++) { x.fillStyle = [c[1 + (i + j) % 4], c[0], c[1 + (i + j + 1) % 4], c[0]][k]; x.beginPath(); x.arc(-q / 2, q / 2, q - 6 - k * 36, -Math.PI / 2, 0); x.lineTo(-q / 2, q / 2); x.fill(); } x.restore(); } }],
    marmore: ['Papel marmorizado', (x, c) => {
      const w = 320, h = 480, t = F.cv(w, h), g = t.getContext('2d'), d = g.createImageData(w, h), K = c.map(C.rgb);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = F.samp(F.cloud, i * .42, j * .3), b = F.samp(F.cloud, i * .3 + a * 90, j * .5 + 200), v = (F.samp(F.cloud, i * .25 + b * 110, j * .22 + a * 80) * 9 + b * 2) % 5, k = Math.floor(v), f = U.smooth(.72, 1, v - k), p = K[k], q = K[(k + 1) % 5], o = (j * w + i) * 4, e = 1 - .22 * Math.exp(-Math.pow((v - k - .86) * 14, 2)); for (let z = 0; z < 3; z++) d.data[o + z] = (p[z] + (q[z] - p[z]) * f) * e; d.data[o + 3] = 255; }
      g.putImageData(d, 0, 0); x.drawImage(t, 0, 0, W, H);
    }],
    noite: ['Constelações', (x, c, r) => {
      const S = []; for (let i = 0; i < 150; i++) S.push([r() * W, r() * H, r()]); x.fillStyle = c[1]; for (const [a, b, z] of S) { x.beginPath(); x.arc(a, b, 1 + z * z * 5, 0, TAU); x.fill(); }
      x.strokeStyle = c[1]; x.lineWidth = 2.2; const big = S.filter(s => s[2] > .72); for (const a of big) { const n = big.filter(b => b !== a).sort((p, q) => Math.hypot(p[0] - a[0], p[1] - a[1]) - Math.hypot(q[0] - a[0], q[1] - a[1]))[0]; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(n[0], n[1]); x.stroke(); }
      x.fillStyle = c[2]; x.beginPath(); x.arc(430, 250, 82, 0, TAU); x.fill(); x.fillStyle = c[0]; x.beginPath(); x.arc(462, 226, 74, 0, TAU); x.fill();
    }],
    listras: ['Listras à mão', (x, c, r) => { for (let i = 0; i < 17; i++) { x.fillStyle = c[1 + i % 3]; x.beginPath(); const y = i * 60 + 8; x.moveTo(0, y); for (let u = 0; u <= W; u += 32) x.lineTo(u, y + (r() - .5) * 7); for (let u = W; u >= 0; u -= 32) x.lineTo(u, y + 30 + (r() - .5) * 7); x.fill(); } }],
    recortes: ['Recortes', (x, c, r) => {
      x.fillStyle = c[3]; x.fillRect(320, 0, 320, 500); x.fillStyle = c[1]; x.fillRect(0, 500, 320, 460); x.fillStyle = c[4]; x.fillRect(320, 500, 320, 460);
      const alga = (cx, cy, s, k, rot) => { x.save(); x.translate(cx, cy); x.rotate(rot); x.scale(s, s); x.fillStyle = k; x.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, q = 78 + 46 * Math.cos(a * 7) + 12 * Math.sin(a * 3); x.lineTo(Math.cos(a) * q * .8, Math.sin(a) * q * 1.35); } x.fill(); x.restore(); };
      alga(185, 250, 1.12, c[2], .2); alga(480, 250, .95, c[0], -.3); alga(160, 730, .95, c[0], -.2); alga(480, 730, 1.12, c[2], .35); x.fillStyle = c[1]; blob(x, 480, 250, 36, r); x.fill(); x.fillStyle = c[3]; blob(x, 160, 730, 34, r); x.fill();
    }],
    relevo: ['Curvas de nível', (x, c) => {
      const w = 320, h = 480, t = F.cv(W, H), g = t.getContext('2d'), d = g.createImageData(W, H), a = C.rgb(c[1]); const f = (i, j) => F.samp(F.cloud, i * .1 + 40, j * .1 + 90) * .8 + F.samp(F.cloud, i * .22, j * .22) * .2;
      const V = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) V[j * W + i] = f(i, j) * 15;
      for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const v = V[j * W + i], gx = V[j * W + i + 1] - v, gy = V[(j + 1) * W + i] - v, gr = Math.hypot(gx, gy) + 1e-4, q = Math.abs(v - Math.round(v)) / gr, o = (j * W + i) * 4, wd = Math.round(v) % 5 ? 1.5 : 3; d.data[o] = a[0]; d.data[o + 1] = a[1]; d.data[o + 2] = a[2]; d.data[o + 3] = 255 * U.clamp(wd - q, 0, 1); }
      g.putImageData(d, 0, 0); x.drawImage(t, 0, 0);
    }],
    trama: ['Trama', (x, c) => { const q = 80; for (let j = 0; j < 13; j++) for (let i = 0; i < 9; i++) { x.save(); x.translate(i * q - 20, j * q - 20); x.fillStyle = (i + j) % 2 ? c[1 + (j % 2)] : c[3 + (i % 2)]; (i + j) % 2 ? x.fillRect(-2, 12, q + 4, q - 24) : x.fillRect(12, -2, q - 24, q + 4); x.restore(); } }],
    peixes: ['Cardume', (x, c, r) => { for (let j = 0; j < 9; j++) for (let i = 0; i < 4; i++) { x.save(); x.translate(i * 180 + (j % 2) * 90, 60 + j * 108); if (j % 2) x.scale(-1, 1); x.rotate((r() - .5) * .22); x.fillStyle = c[1 + (i + j * 2) % 4]; x.beginPath(); x.moveTo(-58, 0); x.quadraticCurveTo(0, -46, 54, 0); x.quadraticCurveTo(0, 46, -58, 0); x.fill(); x.beginPath(); x.moveTo(-46, 0); x.lineTo(-84, -26); x.lineTo(-74, 0); x.lineTo(-84, 26); x.fill(); x.fillStyle = c[0]; x.beginPath(); x.arc(30, -6, 5.500, 0, TAU); x.fill(); x.strokeStyle = c[0]; x.lineWidth = 3; x.beginPath(); x.arc(-4, 0, 22, -.9, .9); x.stroke(); x.restore(); } }]
  };

  /* ---------- acabamento medido em livros reais: a capa ocupa a frente inteira, com um vinco discreto junto à lombada ---------- */
  F.CW = W;
  const crease = (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w * .07, 0), k = (p, v) => g.addColorStop(p / 7, v < 0 ? `rgba(0,0,0,${-v})` : `rgba(255,255,255,${v})`);
    k(0, -.26); k(.7, -.16); k(1.15, 0); k(1.16, 0); k(1.7, .2); k(2.3, .12); k(2.8, 0); k(2.81, 0); k(3.8, -.2); k(4.5, -.1); k(4.8, 0); k(4.81, 0); k(5.3, .16); k(6, .05); k(7, 0); x.fillStyle = g; x.fillRect(0, 0, w * .07, h); const e = w / 640;
    x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(0, 0, w, 3 * e); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(w - 2 * e, 0, 2 * e, h);
  };
  F.coverH = c => Math.round(W * U.clamp(c.r || 1.5, 1.05, 1.65));
  F.drawCover = (cover, w = W) => { const h = Math.round(w * F.coverH(cover) / W), c = F.cv(w, h), x = c.getContext('2d'), im = F.bitmapNow(cover.img); x.fillStyle = cover.c[0]; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; if (im) { const s = Math.max(w / im.width, h / im.height); x.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); } crease(x, w, h); return c; };
  F.drawSpine = (cover, title, author) => {
    const c = F.cv(128, 960), x = c.getContext('2d'); x.fillStyle = cover.s; x.fillRect(0, 0, 128, 960); x.save(); x.translate(64, 60); x.rotate(Math.PI / 2); x.textBaseline = 'middle'; x.fillStyle = C.lum(cover.s) > .55 ? '#2b2530' : '#fbf5ea'; let z = 50; do x.font = `700 ${z}px Inter, system-ui, sans-serif`; while (x.measureText(title).width > 560 && --z > 20); x.fillText(title, 0, 2, 600); x.font = '500 30px Inter, system-ui, sans-serif'; x.textAlign = 'right'; x.globalAlpha = .85; const a = (author || '').split(',')[0]; if (a) x.fillText(a, 845, 2, 230); x.restore(); return c;
  };
  /* cores da capa: a da borda esquerda vira a lombada; as mais presentes e vivas dão o destaque da interface */
  F.coverColors = im => {
    const w = 24, h = 36, c = F.cv(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, e = [0, 0, 0], M = new Map(); for (let j = 0; j < h; j++) for (let i = 0; i < 2; i++) { const o = (j * w + i) * 4; for (let k = 0; k < 3; k++) e[k] += d[o + k] / (h * 2); }
    for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 5) << 10 | (d[i + 1] >> 5) << 5 | d[i + 2] >> 5, m = M.get(k) || [0, 0, 0, 0]; m[0] += d[i]; m[1] += d[i + 1]; m[2] += d[i + 2]; m[3]++; M.set(k, m); }
    const l = [...M.values()].map(m => ({ c: C.hex(m[0] / m[3], m[1] / m[3], m[2] / m[3]), n: m[3] })).map(q => ({ ...q, v: q.n * (.25 + C.hsv(q.c)[1]) })).sort((a, b) => b.v - a.v).slice(0, 5).map(q => q.c), s = C.hex(...e); while (l.length < 5) l.push(s); return { s, c: [s, ...l.slice(0, 4)] };
  };
  /* capa criada para arquivos que não trazem uma */
  F.makeCover = async (title, author, seed = 0) => {
    const ks = Object.keys(M).slice(1), k = ks[seed % ks.length], sc = F.schemes[(seed >>> 4) % F.schemes.length], c = F.cv(W * 1.5, H * 1.5), x = c.getContext('2d'); await F.fonts(); x.scale(1.5, 1.5); x.fillStyle = sc[0]; x.fillRect(0, 0, W, H); x.save(); (M[k] || M.liso)[1](x, sc, U.rng(seed + 7)); x.restore();
    const wrap = (t, f, mw) => { x.font = f; const o = []; let l = ''; for (const q of t.split(/\s+/)) { const n = l ? l + ' ' + q : q; if (x.measureText(n).width > mw && l) { o.push(l); l = q; } else l = n; } if (l) o.push(l); return o; }; let z = 62, L; do L = wrap(title, `700 ${z}px Literata`, 440); while ((L.length > 4 || L.some(l => x.measureText(l).width > 450)) && --z > 26); const bh = L.length * z * 1.14 + (author ? 92 : 54), y0 = 560 - bh / 2;
    x.fillStyle = '#f7f1e4'; x.fillRect(66, y0, W - 132, bh); x.strokeStyle = C.mix(sc[0], '#2b2530', .35); x.lineWidth = 2; x.strokeRect(78, y0 + 12, W - 156, bh - 24); x.fillStyle = '#2b2530'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; L.forEach((l, i) => x.fillText(l, W / 2, y0 + 27 + z * (.86 + i * 1.14))); if (author) { x.font = '500 25px Inter, sans-serif'; x.fillStyle = '#5d5560'; x.fillText(author, W / 2, y0 + bh - 34, 440); }
    return F.toBlob(c, 'image/jpeg', .92);
  };
  /* capa pronta para as telas em HTML */
  const urls = new Map(); F.coverURL = b => { const k = b.cover.img; if (urls.has(k)) return urls.get(k); const p = (async () => { await F.bitmap(k); return URL.createObjectURL(await F.toBlob(F.drawCover(b.cover, 480), 'image/jpeg', .88)); })(); urls.set(k, p); p.then(u => urls.set(k, u)); return p; };
  F.coverEl = (b, w, alt) => { const e = F.el('img', { class: 'capa', alt: alt ? 'Capa de ' + b.title : '', width: String(w), height: String(Math.round(w * F.coverH(b.cover) / W)), style: `aspect-ratio:${W}/${F.coverH(b.cover)};background:${b.cover.c[0]}`, draggable: 'false' }), u = F.coverURL(b); typeof u === 'string' ? e.src = u : u.then(v => { e.src = v; }).catch(() => { }); return e; };
})();
