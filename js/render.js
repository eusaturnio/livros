/* Livros — composição da página. A página é uma lista de itens vivos (traço, preenchimento, forma, imagem, mistura);
   nada é achatado. Borracha e recorte ficam guardados em cada item, em coordenadas do próprio item, e acompanham seus movimentos. */
(function () {
  const F = window.Folha, U = F.u, M = F.m, X = F.box, B = F.brush, { clamp } = U, TAU = Math.PI * 2;
  const R = F.render = {}, boxes = new WeakMap();
  const I = [1, 0, 0, 1, 0, 0], mat = it => it.m || I;

  /* ---------- caixas ---------- */
  const shapePts = it => it.k === 'ellipse' ? (() => { const a = [], c = Math.cos(it.rot || 0), s = Math.sin(it.rot || 0); for (let i = 0; i < 64; i++) { const t = i / 64 * TAU, x = Math.cos(t) * it.rx, y = Math.sin(t) * it.ry; a.push(it.cx + x * c - y * s, it.cy + x * s + y * c); } return a; })() : it.pts;
  R.shapePts = shapePts;
  R.local = it => {                                                  // caixa em coordenadas do item
    let b = boxes.get(it); if (b) return b;
    if (it.t === 'stroke' || it.t === 'blend') { const pad = (it.t === 'blend' ? it.size * .5 : B.all[it.tool].raio(it.size, it.tip || 0)) + 3; for (const u of it.subs) if (u.p.length) b = X.uni(b, X.of(u.p, 3, pad)); }
    else if (it.t === 'erase') b = X.of(it.e.p, 2, it.e.r); else if (it.t === 'fill') for (const l of it.loops) b = X.uni(b, X.of(l, 2, 1 + (it.rim || 0) * 2.6));
    else if (it.t === 'shape') b = X.of(shapePts(it), 2, it.w * (it.heads ? 3.4 : .6) + 2);
    else { const c = it.crop || { x: 0, y: 0, w: it.w, h: it.h }; b = { ...c }; }
    b ||= { x: 0, y: 0, w: 1, h: 1 }; for (const c of it.clip || []) if (!c.out) { const k = X.cut(b, X.of(c.p, 2)); if (k.w > 0 && k.h > 0) b = k; else b = { x: b.x, y: b.y, w: .1, h: .1 }; }
    boxes.set(it, b); return b;
  };
  R.box = it => X.of(M.poly(mat(it), X.pts(R.local(it))), 2);

  /* ---------- desenho de cada tipo no espaço local ---------- */
  const smoothLoop = (g, l) => { const n = l.length; g.moveTo((l[n - 2] + l[0]) / 2, (l[n - 1] + l[1]) / 2); for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; g.quadraticCurveTo(l[i], l[i + 1], (l[i] + l[j]) / 2, (l[i + 1] + l[j + 1]) / 2); } g.closePath(); };
  const headAt = (g, x, y, a, w) => { const L = w * 3.2 + 7; g.beginPath(); g.moveTo(x - Math.cos(a - .5) * L, y - Math.sin(a - .5) * L); g.lineTo(x, y); g.lineTo(x - Math.cos(a + .5) * L, y - Math.sin(a + .5) * L); g.stroke(); };
  /* fita adesiva: bordas picotadas, bem transparente, com cinco estampas; as letras embaixo continuam legíveis */
  const C2 = c => F.col.mix(c, '#ffffff', .1);
  function tape(g, { w, h, c, p }) {
    g.save(); g.beginPath(); g.moveTo(0, 0); for (let i = 1; i <= 8; i++) g.lineTo(i % 2 ? h * .1 : 0, i * h / 8); for (let i = 8; i >= 0; i--) g.lineTo(w - (i % 2 ? h * .1 : 0), i * h / 8); g.closePath(); g.clip(); g.globalAlpha = .5; g.fillStyle = c; g.fillRect(0, 0, w, h); g.globalAlpha = .62; g.fillStyle = C2(c);
    if (p === 0) for (let i = -h; i < w; i += h * .42) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.lineTo(i + h * 1.18, 0); g.lineTo(i + h * .18, h); g.fill(); }
    if (p === 1) for (let i = 0, k = h * .34; i < w; i += k) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(i + (j % 2) * k / 2 + k / 4, (j + .5) * h / 3, h * .055, 0, TAU); g.fill(); }
    if (p === 2) for (let i = 0; i < w; i += h * .26) g.fillRect(i, 0, h * .1, h); if (p === 3) for (let j = 0; j < 3; j++) g.fillRect(0, h * (.16 + j * .29), w, h * .1);
    g.globalAlpha = .1; g.fillStyle = '#000'; g.fillRect(0, 0, w, h * .035); g.fillRect(0, h * .965, w, h * .035); g.restore();
  }
  /* uma faixa de fita sobre uma linha de texto (o mesmo desenho da fita solta) */
  R.strip = (g, x, y, w, h, c, p) => { g.save(); g.translate(x, y); tape(g, { w, h, c, p }); g.restore(); };
  /* bilhete adesivo com letra de mão; o tamanho da letra se ajusta ao texto */
  R.noteLines = (g, s, w, h) => { let z = 46, L; const wrap = () => { g.font = `600 ${z}px Caveat, cursive`; L = []; for (const p of s.split('\n')) { let l = ''; for (const q of p.split(' ')) { const t = l ? l + ' ' + q : q; if (g.measureText(t).width > w && l) { L.push(l); l = q; } else l = t; } L.push(l); } return L.length * z * .98 > h || L.some(l => g.measureText(l).width > w); }; while (wrap() && z > 17) z -= 2; return [L, z]; };
  /* texto colado: sem papel (ou com um fundo claro), letra do livro; a altura acompanha o texto */
  const tf = z => `400 ${z}px Literata, serif`; R.textLines = (g, s, w, z) => { g.font = tf(z); const L = []; for (const p of s.split('\n')) { let l = ''; for (let q of p.split(/[ \t]+/)) { let t = l ? l + ' ' + q : q; if (g.measureText(t).width > w && l) { L.push(l); t = q; } while (g.measureText(t).width > w && t.length > 1) { let k = t.length - 1; while (k > 1 && g.measureText(t.slice(0, k)).width > w) k--; L.push(t.slice(0, k)); t = t.slice(k); } l = t; } L.push(l); } return L; };
  R.fitText = (s, w) => { const g = F.cv(1, 1).getContext('2d'); let z = 28, n; const P = 14; do n = R.textLines(g, s, w - 2 * P, z).length; while (n * z * 1.38 + 2 * P > 1080 && --z > 11); if (n === 1) { g.font = tf(z); w = Math.min(w, Math.ceil(g.measureText(s).width) + 2 * P + 2); } return { z, w, h: Math.ceil(n * z * 1.38 + 2 * P) }; };
  function plain(g, { w, h, c, s, z, fd }) { g.save(); if (fd) { g.fillStyle = '#fffdf7'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 10) : g.rect(0, 0, w, h); g.fill(); g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 1.5; g.stroke(); } const L = R.textLines(g, s, w - 28, z); g.fillStyle = c; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; L.forEach((l, i) => g.fillText(l, 14, 14 + z * (1.02 + i * 1.38))); g.restore(); }
  function note(g, { w, h, c, s }) { const m = 12; g.save(); g.shadowColor = 'rgba(30,20,10,.32)'; g.shadowBlur = 11 * Math.hypot(g.getTransform().a, g.getTransform().b); g.shadowOffsetY = 4 * Math.hypot(g.getTransform().a, g.getTransform().b); g.fillStyle = c; g.fillRect(m, m, w - 2 * m, h - 2 * m); g.shadowColor = 'transparent'; g.fillStyle = 'rgba(0,0,0,.045)'; g.fillRect(m, m, w - 2 * m, 30); if (s) { const [L, z] = R.noteLines(g, s, w - 2 * m - 36, h - 2 * m - 50); g.fillStyle = '#2f2a22'; g.textBaseline = 'alphabetic'; L.forEach((l, i) => g.fillText(l, m + 18, m + 34 + z * (.72 + i * .98))); } g.restore(); }
  function paint(it, g, win) {
    if (it.t === 'stroke') return B.render(it, g, win);
    g.setTransform(win.s, 0, 0, win.s, -win.x * win.s, -win.y * win.s);
    if (it.t === 'fill') { g.fillStyle = it.c; g.beginPath(); for (const l of it.loops) smoothLoop(g, l);
      if (it.rim) { g.strokeStyle = it.c; g.lineJoin = 'round'; g.lineWidth = it.rim * 2; g.shadowColor = 'rgba(20,16,34,.34)'; g.shadowBlur = it.rim * 1.1 * win.s; g.shadowOffsetY = it.rim * .22 * win.s; g.stroke(); g.shadowColor = 'transparent'; g.fill(); }
      else g.fill('evenodd'); }
    else if (it.t === 'shape') {
      g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = it.w; g.strokeStyle = it.c; g.beginPath(); const p = it.pts;
      if (it.k === 'ellipse') g.ellipse(it.cx, it.cy, it.rx, it.ry, it.rot || 0, 0, TAU); else if (it.k === 'curve') { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); g.lineTo(p[p.length - 2], p[p.length - 1]); }
      else { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (it.k !== 'line') g.closePath(); }
      if (it.fill) { g.fillStyle = it.fill; g.fill(); } if (it.w > 0) g.stroke();
      if (it.heads && p) { const n = p.length; headAt(g, p[n - 2], p[n - 1], Math.atan2(p[n - 1] - p[n - 3], p[n - 2] - p[n - 4]), it.w); if (it.heads > 1) headAt(g, p[0], p[1], Math.atan2(p[1] - p[3], p[0] - p[2]), it.w); }
    } else if (it.t === 'fita') tape(g, it); else if (it.t === 'nota') (it.n ? plain : note)(g, it);
    else if (it.t === 'img') { const b = F.bitmapNow(it.blob); if (!b) return; g.imageSmoothingQuality = 'high'; const c = it.crop; if (c) { const k = b.width / it.w, q = b.height / it.h; g.drawImage(b, c.x * k, c.y * q, c.w * k, c.h * q, c.x, c.y, c.w, c.h); } else g.drawImage(b, 0, 0, it.w, it.h); }
  }

  /* borracha: disco macio reaproveitado */
  let soft; const softDisc = () => { if (soft) return soft; soft = F.cv(128, 128); const g = soft.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#000'); q.addColorStop(.35, 'rgba(0,0,0,.85)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return soft; };
  R.eraseSeg = (g, e, i0 = 0) => {                                   // g já transformado; e = { r, k, soft, p:[x,y,...] }
    g.globalCompositeOperation = 'destination-out'; const p = e.p;
    if (!e.soft) { g.globalAlpha = 1; g.lineCap = g.lineJoin = 'round'; g.lineWidth = e.r * 2; g.strokeStyle = '#000'; g.beginPath(); const s = Math.max(0, i0 - 2); g.moveTo(p[s], p[s + 1]); for (let i = s + 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (p.length - s <= 2) g.lineTo(p[s] + .01, p[s + 1]); g.stroke(); }
    else { const d = softDisc(), st = e.r * .3; g.globalAlpha = e.k * .5; const put = (x, y) => g.drawImage(d, x - e.r, y - e.r, e.r * 2, e.r * 2); if (i0 === 0) put(p[0], p[1]); for (let i = Math.max(2, i0); i < p.length; i += 2) { const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], n = Math.max(1, Math.round(Math.hypot(dx, dy) / st)); for (let j = 1; j <= n; j++) put(p[i - 2] + dx * j / n, p[i - 1] + dy * j / n); } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };
  const polyPath = (g, p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };

  /* ---------- raster de um item, com cache ---------- */
  const cache = new Map(); let used = 0; const BUDGET = F.light ? 14e6 : 42e6;
  const trim = () => { for (const [k, v] of cache) { if (used <= BUDGET) break; used -= v.px; cache.delete(k); } };
  R.forget = () => { cache.clear(); used = 0; };
  const cap = it => { let m = 1e9; if (it.t === 'stroke') { const d = B.all[it.tool]; if (d.motor === 'campo') m = d.escala || clamp(110 / Math.max(4, it.size), 2, 7); } return m; };
  R.scaleFor = (it, S) => Math.min(S * M.sc(mat(it)), cap(it));
  R.raster = (it, S, view) => {                                      // view = janela visível (unidades da página) para renderização parcial
    let s = R.scaleFor(it, S), b = R.local(it), part = false;
    if (view) { const v = X.of(M.poly(M.inv(mat(it)), X.pts(view)), 2, 3 / s), c = X.cut(b, v); if (c.w <= 0 || c.h <= 0) return null; if (c.w * c.h < b.w * b.h * .8) { b = c; part = true; } }
    if (!part) { const h = cache.get(it); if (h && Math.abs(h.s - s) < 1e-3) { cache.delete(it); cache.set(it, h); return h; } }
    s = Math.min(s, Math.sqrt(16e6 / Math.max(1, b.w * b.h))); const x = Math.floor(b.x * s) / s, y = Math.floor(b.y * s) / s, w = Math.ceil((b.x + b.w - x) * s) + 1, h = Math.ceil((b.y + b.h - y) * s) + 1, c = F.cv(w, h), g = c.getContext('2d'), win = { x, y, s, w: c.width, h: c.height };
    paint(it, g, win); g.setTransform(s, 0, 0, s, -x * s, -y * s);
    for (const q of it.clip || []) { g.globalCompositeOperation = q.out ? 'destination-out' : 'destination-in'; g.fillStyle = '#000'; polyPath(g, q.p); g.fill(); g.globalCompositeOperation = 'source-over'; }
    for (const e of it.er || []) R.eraseSeg(g, e);
    const o = { c, x, y, w: c.width / s, h: c.height / s, s, px: c.width * c.height }; if (!part) { const old = cache.get(it); if (old) used -= old.px; cache.delete(it); cache.set(it, o); used += o.px; trim(); } return o;
  };
  R.mixOf = it => it.t === 'fita' ? 'multiply' : it.t === 'stroke' ? B.all[it.tool].mix : it.mix || 'source-over';
  R.alphaOf = it => (it.op ?? 1) * (it.t === 'stroke' ? B.all[it.tool].alfa : 1);

  /* ---------- mistura: arrasta ou esfuma o que já está na camada de tinta ---------- */
  R.blendRun = (g, it, S, ox, oy) => {                               // devolve um passo incremental (x,y) em unidades da página
    const m = mat(it), d = it.size * M.sc(m) * S, D = Math.max(4, Math.min(420, Math.ceil(d))), t = F.cv(D, D), q = t.getContext('2d'), mask = F.cv(D, D), w = mask.getContext('2d'); w.globalAlpha = clamp(.25 + it.int * .75, 0, 1); w.drawImage(softDisc(), 0, 0, D, D);
    const small = F.cv(Math.max(3, D / 7), Math.max(3, D / 7)), sg = small.getContext('2d'); let px, py, left = 0, first = true; const cv = g.canvas, st = Math.max(1, d * (it.tip === 1 ? .16 : .085));
    const dabAt = (x, y, lx, ly) => {
      q.globalCompositeOperation = 'copy'; if (it.tip === 1) { sg.globalCompositeOperation = 'copy'; sg.imageSmoothingEnabled = true; sg.drawImage(cv, x - d / 2, y - d / 2, d, d, 0, 0, small.width, small.height); q.imageSmoothingQuality = 'high'; q.drawImage(small, 0, 0, D, D); } else q.drawImage(cv, lx - d / 2, ly - d / 2, d, d, 0, 0, D, D);
      q.globalCompositeOperation = 'destination-in'; q.drawImage(mask, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.drawImage(mask, x - d / 2, y - d / 2, d, d); g.globalCompositeOperation = 'lighter'; g.drawImage(t, x - d / 2, y - d / 2, d, d); g.globalCompositeOperation = 'source-over';
    };
    return (X0, Y0) => { const a = M.ap(m, X0, Y0), x = (a[0] - ox) * S, y = (a[1] - oy) * S; if (first) { px = x; py = y; first = false; if (it.tip === 1) dabAt(x, y, x, y); return; } const L = Math.hypot(x - px, y - py); if (L < .01) return; let k = st - left; const dx = (x - px) / L, dy = (y - py) / L; while (k <= L) { const nx = px + dx * k, ny = py + dy * k; dabAt(nx, ny, nx - dx * st, ny - dy * st); k += st; } left = L - (k - st); px = x; py = y; };
  };

  /* ---------- compor item em um canvas com escala S e origem (ox,oy) ---------- */
  R.item = (g, it, S, ox = 0, oy = 0, view) => {
    if (it.t === 'erase') { const m = mat(it); g.save(); g.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * (m[4] - ox), S * (m[5] - oy)); R.eraseSeg(g, it.e); g.restore(); return; }
    if (it.t === 'blend') { g.save(); for (const u of it.subs) { const f = R.blendRun(g, it, S, ox, oy); for (let i = 0; i < u.p.length; i += 3) f(u.p[i], u.p[i + 1]); } g.restore(); return; }
    const r = R.raster(it, S, view); if (!r) return; const m = mat(it);
    /* marca-texto e fita: o que está embaixo entra multiplicado na própria cor, e as letras continuam nítidas */
    if (g.paper && (it.tool === 'marcatexto' || it.t === 'fita')) { const b = R.box(it), W = g.canvas.width, H = g.canvas.height, x0 = clamp(Math.floor((b.x - ox) * S), 0, W), y0 = clamp(Math.floor((b.y - oy) * S), 0, H), w = Math.ceil(Math.min(W, (b.x + b.w - ox) * S + 1)) - x0, h = Math.ceil(Math.min(H, (b.y + b.h - oy) * S + 1)) - y0; if (w < 1 || h < 1) return; const c = F.cv(w, h), q = c.getContext('2d'), put = () => { q.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * (m[4] - ox) - x0, S * (m[5] - oy) - y0); q.drawImage(r.c, r.x, r.y, r.w, r.h); }; F.drawPaper(q, g.paper, S, ox + x0 / S, oy + y0 / S); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(g.canvas, x0, y0, w, h, 0, 0, w, h); q.globalCompositeOperation = 'multiply'; q.globalAlpha = R.alphaOf(it); put(); q.globalCompositeOperation = 'destination-in'; q.globalAlpha = 1; if (it.t === 'fita') { const k = F.cv(w, h), kg = k.getContext('2d'), q0 = q; const mk = () => { kg.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * (m[4] - ox) - x0, S * (m[5] - oy) - y0); kg.drawImage(r.c, r.x, r.y, r.w, r.h); }; for (let i = 0; i < 9; i++) mk(); q0.setTransform(1, 0, 0, 1, 0, 0); q0.drawImage(k, 0, 0); } else put(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(c, x0, y0); g.restore(); return; }
    g.save(); g.globalAlpha = R.alphaOf(it); g.globalCompositeOperation = R.mixOf(it); g.imageSmoothingQuality = 'high';
    const pure = m[0] === 1 && m[1] === 0 && m[2] === 0 && m[3] === 1 && Math.abs(r.s - S) < 1e-3;
    if (pure) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(r.c, Math.round((r.x + m[4] - ox) * S), Math.round((r.y + m[5] - oy) * S)); }
    else { g.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * (m[4] - ox), S * (m[5] - oy)); g.drawImage(r.c, r.x, r.y, r.w, r.h); } g.restore();
  };

  /* bloqueio: esfuminho e borracha levam em `ex` os objetos que estavam bloqueados. Quando existem, a página é composta em
     camadas (grupos seguidos com a mesma proteção) e cada operação só alcança as que não a excluem. */
  const op = it => it.t === 'blend' || it.t === 'erase';
  R.layered = list => list.some(i => op(i) && i.ex);
  R.layers = async (list, S, w, h, ox, oy, view, live, tick) => {
    const ops = list.filter(i => op(i) && i.ex).map(i => [i, new Set(i.ex)]), L = [];
    for (const it of list) {
      if (op(it)) { for (const l of L) if (!l.not.has(it)) R.item(l.g, it, S, ox, oy, view); }
      else if (!view || X.hit(R.box(it), view)) {
        const not = ops.filter(o => it.k && o[1].has(it.k)).map(o => o[0]), lock = !!(live && it.lock); let l = L[L.length - 1];
        if (!l || l.lock !== lock || l.not.size !== not.length || not.some(o => !l.not.has(o))) { const c = F.cv(w, h); L.push(l = { c, g: c.getContext('2d'), not: new Set(not), lock, mul: true }); }
        l.mul &&= R.mixOf(it) === 'multiply'; R.item(l.g, it, S, ox, oy, view);
      } if (tick && await tick() === false) return null;
    } return L;
  };
  R.merge = (g, L, x = 0, y = 0, w = g.canvas.width, h = g.canvas.height) => { x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y)); w = Math.min(g.canvas.width - x, Math.ceil(w)); h = Math.min(g.canvas.height - y, Math.ceil(h)); if (w <= 0 || h <= 0) return; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(x, y, w, h); for (const l of L) { g.globalCompositeOperation = l.mul ? 'multiply' : 'source-over'; g.drawImage(l.c, x, y, w, h, x, y, w, h); } g.restore(); };

  /* imagem final de uma página (papel + tinta) */
  R.page = async (page, w, bare) => { await F.readyPage(page); const s = w / F.PW, ink = F.cv(w, F.PH * s), g = ink.getContext('2d'); g.paper = page.paper; let t = performance.now(); const tick = async () => { if (performance.now() - t > 24) { await F.wait(0); t = performance.now(); } }; if (R.layered(page.items)) R.merge(g, await R.layers(page.items, s, ink.width, ink.height, 0, 0, null, false, tick)); else for (const it of page.items) { R.item(g, it, s); await tick(); } const c = F.cv(w, F.PH * s), x = c.getContext('2d'); if (!bare) F.drawPaper(x, page.paper, s); x.drawImage(ink, 0, 0); return c; };

  /* ---------- teste de toque ---------- */
  let hitC; R.hit = (it, x, y, tol = 6) => {                         // o ponto encosta no conteúdo visível?
    if (it.t === 'blend' || it.t === 'erase') return false; const m = mat(it), b = R.box(it); if (!X.has({ x: b.x - tol, y: b.y - tol, w: b.w + 2 * tol, h: b.h + 2 * tol }, x, y)) return false;
    hitC ||= F.cv(17, 17); const g = hitC.getContext('2d', { willReadFrequently: true }), S = 8 / Math.max(tol, 1); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 17, 17); const k = { ...it, op: 1 }, r = R.raster(it, 1); if (!r) return false; g.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * (m[4] - x + tol), S * (m[5] - y + tol)); g.drawImage(r.c, r.x, r.y, r.w, r.h);
    const d = g.getImageData(0, 0, 17, 17).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) return true; return false;
  };
  R.empty = it => { const b = R.local(it), s = Math.min(.5, 200 / Math.max(b.w, b.h)); const r = R.raster(it, 1), c = F.cv(b.w * s + 2, b.h * s + 2), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(r.c, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 10) return false; return true; };
  /* menor distância entre um caminho (página) e o item, para saber se a borracha encostou */
  R.touches = (it, path, r) => { if (it.t === 'erase') return false; const b = R.box(it), q = X.of(path, 2, r); if (!X.hit(b, q)) return false; if (it.t !== 'stroke') return true; const m = mat(it), k = r + B.all[it.tool].raio(it.size, it.tip || 0) * M.sc(m) + 2; for (const u of it.subs) for (let i = 0; i < u.p.length; i += 3) { const a = M.ap(m, u.p[i], u.p[i + 1]), n = i + 3 < u.p.length ? M.ap(m, u.p[i + 3], u.p[i + 4]) : a; for (let j = 0; j < path.length; j += 2) if (U.segDist(path[j], path[j + 1], a[0], a[1], n[0], n[1]) < k) return true; } return false; };

  /* ---------- preenchimento inteligente: inunda, expande sob o contorno e vetoriza ---------- */
  R.flood = (img, w, h, sx, sy, tol) => {
    const d = new Uint32Array(img.data.buffer), px = img.data, m = new Uint8Array(w * h), s0 = (sy * w + sx) * 4, r = px[s0], g = px[s0 + 1], b = px[s0 + 2], T = tol * tol * 3, ok = i => { if (m[i]) return false; const o = i * 4, x = px[o] - r, y = px[o + 1] - g, z = px[o + 2] - b; return x * x + y * y + z * z <= T; };
    const st = [sx, sy]; let n = 0; while (st.length) { const y = st.pop(); let x = st.pop(), i = y * w + x; if (!ok(i)) continue; while (x > 0 && ok(i - 1)) { x--; i--; } let up = false, dn = false; while (x < w && ok(i)) { m[i] = 1; n++; if (y > 0) { const k = ok(i - w); if (k && !up) st.push(x, y - 1); up = k; } if (y < h - 1) { const k = ok(i + w); if (k && !dn) st.push(x, y + 1); dn = k; } x++; i++; } } return { m, n };
  };
  R.grow = (m, w, h, n) => { let a = m; for (let k = 0; k < n; k++) { const b = a.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!a[i] && ((x && a[i - 1]) || (x < w - 1 && a[i + 1]) || (y && a[i - w]) || (y < h - 1 && a[i + w]))) b[i] = 1; } a = b; } return a; };
  R.trace = (m, w, h, k) => {                                        // contornos fechados da máscara, simplificados
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x], next = new Map(), W = w + 1, add = (a, b) => { const l = next.get(a); l ? l.push(b) : next.set(a, [b]); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { const p = y * W + x; if (!at(x, y - 1)) add(p, p + 1); if (!at(x + 1, y)) add(p + 1, p + 1 + W); if (!at(x, y + 1)) add(p + 1 + W, p + W); if (!at(x - 1, y)) add(p + W, p); }
    const out = []; for (const [s] of next) { while (next.get(s)?.length) { const l = []; let c = s; do { l.push((c % W) * k, (c / W | 0) * k); const q = next.get(c); if (!q?.length) break; c = q.pop(); } while (c !== s); if (l.length >= 24) { const z = R.simplify(l, .75 * k, true); if (z.length >= 6) out.push(z.map(v => Math.round(v * 10) / 10)); } } } return out;
  };
  R.simplify = (p, eps, closed) => { const n = p.length / 2; if (n < 4) return p; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]]; if (closed) { let far = 0, fd = 0; for (let i = 1; i < n; i++) { const d = Math.hypot(p[i * 2] - p[0], p[i * 2 + 1] - p[1]); if (d > fd) { fd = d; far = i; } } keep[far] = 1; st.length = 0; st.push([0, far], [far, n - 1]); } while (st.length) { const [a, b] = st.pop(); let d = 0, k = -1; for (let i = a + 1; i < b; i++) { const e = U.segDist(p[i * 2], p[i * 2 + 1], p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1]); if (e > d) { d = e; k = i; } } if (d > eps) { keep[k] = 1; st.push([a, k], [k, b]); } } const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]); return o; };

  /* ---------- silhueta arredondada do que foi recortado ---------- */
  R.soften = (p, sig, step = 3) => {                                 // reamostra um contorno fechado e o suaviza ao longo do próprio comprimento
    const n = p.length / 2, D = [0]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; D.push(D[i] + Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1])); } const L = D[n], N = clamp(Math.round(L / step), 24, 1400), d = L / N, q = []; for (let i = 0, k = 0; i < N; i++) { const t = i * d; while (D[k + 1] < t && k < n - 1) k++; const j = (k + 1) % n, f = (t - D[k]) / (D[k + 1] - D[k] || 1); q.push(p[k * 2] + (p[j * 2] - p[k * 2]) * f, p[k * 2 + 1] + (p[j * 2 + 1] - p[k * 2 + 1]) * f); }
    const s = sig / d, r = Math.min(N >> 1, Math.ceil(s * 2.6)), w = [], o = []; let W = 0; for (let i = -r; i <= r; i++) W += w[i + r] = Math.exp(-i * i / (2 * s * s)); for (let i = 0; i < N; i++) { let x = 0, y = 0; for (let j = -r; j <= r; j++) { const c = (i + j + N) % N * 2; x += q[c] * w[j + r]; y += q[c + 1] * w[j + r]; } o.push(x / W, y / W); } return o;
  };
  const far = (m, w, h, v) => {                                      // distância (px) de cada ponto até a máscara de valor v
    const d = new Float32Array(w * h).fill(1e6), D = Math.SQRT2; for (let i = 0; i < d.length; i++) if (m[i] === v) d[i] = 0;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { let a = d[i]; if (!a) continue; if (x) a = Math.min(a, d[i - 1] + 1); if (y) { a = Math.min(a, d[i - w] + 1); if (x) a = Math.min(a, d[i - w - 1] + D); if (x < w - 1) a = Math.min(a, d[i - w + 1] + D); } d[i] = a; }
    for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) { let a = d[i]; if (!a) continue; if (x < w - 1) a = Math.min(a, d[i + 1] + 1); if (y < h - 1) { a = Math.min(a, d[i + w] + 1); if (x < w - 1) a = Math.min(a, d[i + w + 1] + D); if (x) a = Math.min(a, d[i + w - 1] + D); } d[i] = a; } return d;
  };
  const round = (m, w, h, r) => { r = Math.max(1, Math.round(r)); let a = Float32Array.from(m), b = new Float32Array(w * h); const k = 1 / (2 * r + 1); for (let t = 0; t < 3; t++) { for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = 0; x < r && x < w; x++) s += a[o + x]; for (let x = 0; x < w; x++) { if (x + r < w) s += a[o + x + r]; if (x - r > 0) s -= a[o + x - r - 1]; b[o + x] = s * k; } } for (let x = 0; x < w; x++) { let s = 0; for (let y = 0; y < r && y < h; y++) s += b[y * w + x]; for (let y = 0; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r > 0) s -= b[(y - r - 1) * w + x]; a[y * w + x] = s * k; } } } return m.map((_, i) => a[i] > .5 ? 1 : 0); };
  R.outline = list => {                                              // contornos externos (página) do conjunto; fotos e traços recebem folgas diferentes
    let b = null; for (const it of list) b = X.uni(b, R.box(it)); const size = Math.max(b.w, b.h), pad = clamp(size * .06, 16, 60) + 8, k = Math.min(1, 620 / (size + 2 * pad)), ox = b.x - pad, oy = b.y - pad, w = Math.ceil((b.w + 2 * pad) * k), h = Math.ceil((b.h + 2 * pad) * k);
    const mask = f => { const c = F.cv(w, h), g = c.getContext('2d', { willReadFrequently: true }); let any = false; for (const it of list) if (f(it)) { any = true; R.item(g, { ...it, op: 1 }, k, ox, oy); } const m = new Uint8Array(w * h); if (any) { const d = g.getImageData(0, 0, w, h).data; for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 46 ? 1 : 0; } return m; };
    const pic = mask(i => i.t === 'img'), ink = far(mask(i => i.t !== 'img'), w, h, 1), g0 = 5 * k; let m = pic.map((v, i) => v || ink[i] <= g0 ? 1 : 0); const join = clamp(size * .035, 8, 34) * k, o = far(m, w, h, 1), c = far(o.map(v => v <= join ? 1 : 0), w, h, 0); m = m.map((v, i) => v || c[i] > join ? 1 : 0);
    const out = R.flood({ data: new Uint8ClampedArray(new Uint8Array(new Uint32Array(m).buffer)) }, w, h, 0, 0, 0).m; m = round(out.map(v => v ? 0 : 1), w, h, clamp(size * .014, 3, 13) * k); m = m.map((v, i) => v || ink[i] <= g0 ? 1 : 0);
    return R.trace(m, w, h, 1).map(l => { let a = 0; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) a += l[j] * l[i + 1] - l[i] * l[j + 1]; return Math.abs(a) < 60 ? null : R.simplify(R.soften(l, 3.2, 1.5).map((v, i) => v / k + (i % 2 ? oy : ox)), .12, true).map(U.r2); }).filter(Boolean);
  };

  /* ---------- correção automática de formas ---------- */
  R.recognize = raw => {                                             // raw = [x,y,...]; devolve campos de uma forma ou null
    let L = 0; const n = raw.length / 2; if (n < 3) return null; for (let i = 1; i < n; i++) L += Math.hypot(raw[i * 2] - raw[i * 2 - 2], raw[i * 2 + 1] - raw[i * 2 - 1]); if (L < 24) return null;
    const p = [], N = 72; let acc = 0, k = 0; for (let i = 0; i < N; i++) { const t = L * i / (N - 1); while (k < n - 2) { const s = Math.hypot(raw[k * 2 + 2] - raw[k * 2], raw[k * 2 + 3] - raw[k * 2 + 1]); if (acc + s >= t) break; acc += s; k++; } const s = Math.hypot(raw[k * 2 + 2] - raw[k * 2], raw[k * 2 + 3] - raw[k * 2 + 1]) || 1, q = clamp((t - acc) / s, 0, 1); p.push(raw[k * 2] + (raw[k * 2 + 2] - raw[k * 2]) * q, raw[k * 2 + 1] + (raw[k * 2 + 3] - raw[k * 2 + 1]) * q); }
    const ax = p[0], ay = p[1], ex = p[N * 2 - 2], ey = p[N * 2 - 1], bb = X.of(p, 2), dia = Math.hypot(bb.w, bb.h), chord = Math.hypot(ex - ax, ey - ay);
    const line = (x0, y0, x1, y1, h) => { const a = Math.atan2(y1 - y0, x1 - x0), q = Math.round(a / (Math.PI / 12)) * Math.PI / 12, d = Math.hypot(x1 - x0, y1 - y0), s = Math.abs(a - q) < .07 ? q : a; return { k: 'line', pts: [x0, y0, x0 + Math.cos(s) * d, y0 + Math.sin(s) * d], heads: h || 0 }; };
    const dev = (a, b, x0, y0, x1, y1) => { let m = 0; for (let i = a; i <= b; i++) m = Math.max(m, U.segDist(p[i * 2], p[i * 2 + 1], x0, y0, x1, y1)); return m; };
    if (chord > dia * .82 && dev(0, N - 1, ax, ay, ex, ey) < chord * .075) return line(ax, ay, ex, ey);
    let tip = 0, td = 0; for (let i = 0; i < N; i++) { const d = Math.hypot(p[i * 2] - ax, p[i * 2 + 1] - ay); if (d > td + .5) { td = d; tip = i; } }                    // seta: haste reta e retorno curto na ponta
    const tx = p[tip * 2], ty = p[tip * 2 + 1], rest = (N - 1 - tip) / (N - 1) * L; let fi = 0; for (let i = 0; i < N; i++) if (Math.hypot(p[i * 2] - tx, p[i * 2 + 1] - ty) < dia * .05) { fi = i; break; }
    if (dev(0, fi, ax, ay, tx, ty) < td * .08 && rest > td * .1 && rest < td * 1.25 && Math.hypot(ex - ax, ey - ay) > td * .45) return line(ax, ay, tx, ty, 1);
    const closed = chord < Math.max(L * .16, 18); if (!closed) { const s = R.simplify(p, dia * .012, false); return { k: 'curve', pts: s }; }
    let cx = 0, cy = 0; for (let i = 0; i < N; i++) { cx += p[i * 2]; cy += p[i * 2 + 1]; } cx /= N; cy /= N; let xx = 0, yy = 0, xy = 0; for (let i = 0; i < N; i++) { const x = p[i * 2] - cx, y = p[i * 2 + 1] - cy; xx += x * x; yy += y * y; xy += x * y; } let rot = .5 * Math.atan2(2 * xy, xx - yy); const pr = r => { const c = Math.cos(r), s = Math.sin(r); let a = 1e9, b = -1e9, e = 1e9, f = -1e9; for (let i = 0; i < N; i++) { const x = p[i * 2] * c + p[i * 2 + 1] * s, y = -p[i * 2] * s + p[i * 2 + 1] * c; a = Math.min(a, x); b = Math.max(b, x); e = Math.min(e, y); f = Math.max(f, y); } return { rx: (b - a) / 2, ry: (f - e) / 2, cx: (a + b) / 2 * c - (e + f) / 2 * s, cy: (a + b) / 2 * s + (e + f) / 2 * c }; };
    let c0 = pr(0), use = c0, rr = 0; const err = (o, r) => { const c = Math.cos(r), s = Math.sin(r); let e = 0; for (let i = 0; i < N; i++) { const x = p[i * 2] - o.cx, y = p[i * 2 + 1] - o.cy, u = (x * c + y * s) / o.rx, v = (-x * s + y * c) / o.ry; e += Math.abs(Math.hypot(u, v) - 1); } return e / N; }; let eE = err(c0, 0); const cr = pr(rot), e2 = err(cr, rot); if (e2 < eE * .7) { eE = e2; use = cr; rr = rot; }
    let poly = R.simplify([...p], dia * .09, true); if (poly.length > 6 && Math.hypot(poly[0] - poly[poly.length - 2], poly[1] - poly[poly.length - 1]) < dia * .2) poly = poly.slice(0, -2);                         // remove o início se cair no meio de um lado
    for (let again = true; again && poly.length > 6;) { again = false; const q = poly.length; for (let i = 0; i < q; i += 2) { const a = (i - 2 + q) % q, b = (i + 2) % q; if (U.segDist(poly[i], poly[i + 1], poly[a], poly[a + 1], poly[b], poly[b + 1]) < dia * .06) { poly.splice(i, 2); again = true; break; } } }
    const nv = poly.length / 2; let eP = 0; for (let i = 0; i < N; i++) { let d = 1e9; for (let j = 0; j < nv; j++) { const b = (j + 1) % nv; d = Math.min(d, U.segDist(p[i * 2], p[i * 2 + 1], poly[j * 2], poly[j * 2 + 1], poly[b * 2], poly[b * 2 + 1])); } eP += d; } eP /= N * dia / 3;
    if (nv > 4 && eE < .13 || nv >= 4 && eE < .055 || eE < eP * .6 && eE < .13) { if (Math.min(use.rx, use.ry) / Math.max(use.rx, use.ry) > .85) { const r = (use.rx + use.ry) / 2; return { k: 'ellipse', cx: use.cx, cy: use.cy, rx: r, ry: r, rot: 0 }; } return { k: 'ellipse', ...use, rot: rr }; }
    if (nv === 4) {                                                  // retângulo se os ângulos são quase retos
      let sq = true, best = 0, an = 0; for (let j = 0; j < 4; j++) { const a = (j + 3) % 4, b = (j + 1) % 4, ux = poly[a * 2] - poly[j * 2], uy = poly[a * 2 + 1] - poly[j * 2 + 1], vx = poly[b * 2] - poly[j * 2], vy = poly[b * 2 + 1] - poly[j * 2 + 1]; if (Math.abs((ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy))) > .34) sq = false; const l = Math.hypot(vx, vy); if (l > best) { best = l; an = Math.atan2(vy, vx); } }
      if (sq) { an -= Math.round(an / (Math.PI / 2)) * Math.PI / 2; if (Math.abs(an) < .14) an = 0; const o = pr(an), c = Math.cos(an), s = Math.sin(an); let { rx, ry } = o; if (Math.min(rx, ry) / Math.max(rx, ry) > .9) rx = ry = (rx + ry) / 2; return { k: 'poly', pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [o.cx + a * rx * c - b * ry * s, o.cy + a * rx * s + b * ry * c]) }; }
    }
    if (nv >= 3 && nv <= 6) return { k: 'poly', pts: poly }; return { k: 'curve', pts: R.simplify(p, dia * .012, false) };
  };
  /* pontos com que um instrumento qualquer percorre uma forma corrigida */
  R.walkShape = (s, p) => { const a = s.k === 'ellipse' ? shapePts(s) : [...s.pts], o = []; if (s.k === 'ellipse' || s.k === 'poly') a.push(a[0], a[1]); const dense = s.k === 'ellipse' || s.k === 'curve'; for (let i = 0; i < a.length; i += 2) { if (dense || !i) { o.push(a[i], a[i + 1], p); continue; } const x0 = a[i - 2], y0 = a[i - 1], n = 14; for (let j = 1; j <= n; j++) { o.push(x0 + (a[i] - x0) * j / n, y0 + (a[i + 1] - y0) * j / n, p); } o.push(a[i], a[i + 1], p); } if (s.heads) { const n = a.length, x = a[n - 2], y = a[n - 1], g = Math.atan2(y - a[n - 3], x - a[n - 4]), L = Math.min(60, Math.hypot(x - a[0], y - a[1]) * .25); return [o, [x - Math.cos(g - .5) * L, y - Math.sin(g - .5) * L, p, x, y, p, x, y, p, x - Math.cos(g + .5) * L, y - Math.sin(g + .5) * L, p]]; } return [o]; };
})();
