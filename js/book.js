/* Livros — o livro por dentro: texto, diagramação das páginas, desenho do papel e correspondência entre página e posição.
   Uma "página" da cena 3D é uma folha dupla de 1600×1200: a dupla 0 tem só a página 1, à direita; a dupla i tem as páginas 2i e 2i+1.
   A posição de leitura é um número de caracteres desde o começo do livro (em PDF e quadrinhos, o número da página). */
(function () {
  const F = window.Folha, U = F.u, DB = F.db, B = F.book = {}, HW = 800, HH = 1200, { clamp } = U;
  let fr; F.fonts = () => fr ||= Promise.all(['400 20px Literata', 'italic 400 20px Literata', '700 20px Literata', '500 20px Inter', '600 20px Caveat', '400 20px Lora', '400 20px Atkinson'].map(f => document.fonts.load(f, 'aãé').catch(() => { }))).then(() => { });
  const LETRA = { Literata: 'Literata', Lora: 'Lora', Inter: 'Inter', Atkinson: 'Atkinson' };
  B.sizes = [['Menor', 24], ['Normal', 28], ['Maior', 34], ['Bem grande', 40]];
  /* a mesma letra em todos os aparelhos: o número de páginas de um livro não depende de onde ele foi adicionado */
  B.newLay = () => ({ al: 'just', ab: 1, f: 'Literata', s: 28 });

  /* ---------- texto em memória (os dois últimos livros) ---------- */
  const docs = new Map(); B.doc = async id => { if (docs.has(id)) return docs.get(id); const p = DB.get('docs', id).then(d => { if (d?.blocks) index(d); return d || { id, blocks: [], toc: [], len: 0 }; }); docs.set(id, p); while (docs.size > 2) docs.delete(docs.keys().next().value); const d = await p; docs.set(id, d); return d; };
  B.docNow = id => { const d = docs.get(id); return d && !d.then ? d : null; }; B.forget = id => { docs.delete(id); for (const k of [...lays.keys()]) if (k.startsWith(id + '|')) lays.delete(k); };
  const index = B.index = d => { let o = 0; for (const b of d.blocks) { b.o = o; o += b.s.length + 1; } d.len = o; return d; };
  const at = B.blockAt = (d, pos) => { let a = 0, b = d.blocks.length - 1; while (a < b) { const m = (a + b + 1) >> 1; d.blocks[m].o <= pos ? a = m : b = m - 1; } return a; };
  B.text = (d, a, b) => { let s = ''; for (let i = at(d, a); i < d.blocks.length && d.blocks[i].o < b; i++) { const q = d.blocks[i]; s += (s ? ' ' : '') + q.s.slice(Math.max(0, a - q.o), b - q.o); } return s.trim(); };

  /* ---------- medidas ---------- */
  const mc = F.cv(1, 1).getContext('2d'), wc = new Map(); const width = (f, w) => { let m = wc.get(f); if (!m) wc.set(f, m = new Map()); let v = m.get(w); if (v === undefined) { if (mc.font !== f) mc.font = f; v = mc.measureText(w).width; m.set(w, v); } return v; };
  const font = (l, st, k = 1) => `${st & 1 ? 'italic ' : ''}${st & 2 ? 700 : 400} ${Math.round(l.s * k * (st & 12 ? 68 : 100)) / 100}px ${LETRA[l.f] || 'Literata'}, Georgia, serif`;
  /* divisão silábica simples do português e do espanhol, para o texto justificado não abrir buracos */
  const vog = c => /[aeiouáéíóúâêôãõàü]/i.test(c || ''), let_ = c => /[a-zà-ÿ]/i.test(c || '');
  const hyph = w => { const o = []; if (w.length < 6 || /[-\d@/]/.test(w)) return o; for (let i = 2; i < w.length - 2; i++) { if (vog(w[i]) || !let_(w[i]) || !vog(w[i + 1]) || !let_(w[i - 1])) continue; const par = !vog(w[i - 1]) && (/^[lnc]h$/i.test(w[i - 1] + w[i]) || /^[bcdfgptv][rl]$/i.test(w[i - 1] + w[i])), k = par ? i - 1 : i; if (k < 2 || par && !vog(w[k - 1]) && !let_(w[k - 1])) continue; if (/[a-zà-ÿ]{3}/i.test(w.slice(k, k + 3)) && vog(w.slice(0, k).match(/[aeiouáéíóúâêôãõàü]/i)?.[0])) o.push(k); } return o; };

  /* alinhamento de cada parágrafo. "Original" segue o arquivo (sem nada definido, vale o padrão: esquerda);
     "Esquerda" e "Justificado" valem para todo o texto corrido, e só versos, dedicatórias e títulos curtos ficam como no livro */
  B.align = (b, al) => { if (b.t === 'tr') return 'l'; const hd = b.t[0] === 'h', cr = b.al === 'c' || b.al === 'r'; if (hd) return cr ? b.al : al === 'orig' && b.al === 'l' ? 'l' : 'c'; if (al === 'orig') return b.al || 'l'; return cr && b.s.length < 140 ? b.al : al === 'left' ? 'l' : 'j'; };
  /* parágrafo que abre cada capítulo: no texto justificado, recebe na primeira linha o mesmo recuo dos demais.
     É deduzido da estrutura do livro a cada diagramação, nunca gravado no texto: se os capítulos mudarem, a regra acompanha.
     Capítulo começa em um título principal, em um subtítulo que abre um arquivo ou se chama "Capítulo…", ou em um arquivo aberto por imagem.
     Títulos, subtítulos, epígrafes, versos e dedicatórias, listas, imagens e separadores são pulados */
  B.RECUO = 1.35; const CAPT = /^(cap[ií]tulo|chapter|parte|part|livro|book|canto|pr[óo]logo|ep[ií]logo|pref[áa]cio|introdu[çc][ãa]o|posf[áa]cio)\b|^([IVXLCDM]{1,7}|\d{1,3})[.:]?($|\s*[-–—:.]\s)/i, abre = (x, i) => x.t === 'h1' || x.t === 'h2' && (x.nb || CAPT.test(x.s)) || x.t === 'img' && x.nb || !i && x.t === 'p';
  const corrido = (x, y) => { if (x.t !== 'p' || B.align(x, 'just') !== 'j' || /^\s*[•▪◦*]\s/.test(x.s) || !/\p{L}/u.test(x.s)) return false; if (x.s.length < 320 && (x.r || []).some(r => r[2] & 1 && r[0] <= 1 && r[1] >= x.s.length - 1)) return false; return !(x.s.length < 60 && y?.t === 'p' && !/[.!?…:;,"”»’)]$/.test(x.s.trim())); };
  const aber = new WeakMap(); B.aberturas = (d, novo) => { let s = novo ? null : aber.get(d); if (!s) { s = new Set(); let esp = false; d.blocks.forEach((x, i) => { if (abre(x, i)) esp = true; if (esp && corrido(x, d.blocks[i + 1])) { s.add(i); esp = false; } }); aber.set(d, s); } return s; };
  B.mostly = b => { const d = B.docNow(b.id), n = {}; if (!d) return ''; for (const x of d.blocks) if (x.t === 'p') n[x.al || 'l'] = (n[x.al || 'l'] || 0) + 1; return Object.entries(n).sort((p, q) => q[1] - p[1])[0]?.[0] || ''; };
  /* ---------- diagramação: devolve uma página a partir da posição `pos` ---------- */
  function one(d, l, pos, rich) {
    const small = l.s >= 34, MX = small ? 72 : 96, TOP = small ? 118 : 146, BOT = small ? 1094 : 1080, LH = Math.round(l.s * 1.46), it = []; let y = TOP, i = at(d, pos), c = Math.max(0, pos - d.blocks[i].o), end = null; const pt = /^(pt|es|gl)/i.test(d.lang || 'pt');
    if (c >= d.blocks[i].s.length && d.blocks[i].t !== 'img' && d.blocks[i].t !== 'hr') { i++; c = 0; }
    for (; i < d.blocks.length; i++, c = 0) {
      const b = d.blocks[i], first = !it.length; if (!first && !c && (b.nb || b.t === 'h1' && it.some(q => !q.hd))) { end = b.o; break; }
      if (b.t === 'hr') { if (!first) { y += LH * .6; if (y < BOT - LH) it.push({ hr: 1, y }); y += LH * 1.4; } continue; }
      if (b.t === 'img') { const z = d.dim?.[b.src] || [600, 400], mw = HW - 2 * MX, mh = BOT - TOP + l.s, k = Math.min(mw / z[0], mh / z[1], Math.max(1.4, 260 / Math.max(z[0], z[1]))), w = z[0] * k, h = z[1] * k; if (!first && y + h > BOT + 10) { end = b.o; break; } const ty = first && h > mh * .8 ? TOP - l.s + (mh - h) / 2 : y - l.s * .5; it.push({ img: b.src, x: (HW - w) / 2, y: ty, w, h }); y = ty + h + LH * 1.3; continue; }
      const hd = b.t[0] === 'h', h1 = b.t === 'h1', k = h1 ? 1.5 : b.t === 'h2' ? 1.12 : b.t === 'q' ? .94 : 1, lh = hd ? Math.round(l.s * k * 1.26) : LH, base = h1 ? 1 : b.t === 'h2' ? 2 : 0, x0 = MX + (b.t === 'q' ? 40 : 0), full = HW - 2 * x0;
      if (hd && !c) { if (h1) y = first ? y + LH * 2.4 : y + LH * .4; else if (!first) y += LH * .8; if (!first && y > BOT - lh - LH * 3) { end = b.o; break; } }
      const A = B.align(b, l.al), prev = d.blocks[i - 1], ind = hd || b.t === 'tr' || A === 'c' || A === 'r' || c || (!prev || prev.t !== 'p' && prev.t !== 'q') && !(l.ab && l.al === 'just' && B.aberturas(d).has(i)) ? 0 : l.s * B.RECUO, runs = b.r || [], stAt = p => { let s = base; for (const r of runs) if (p >= r[0] && p < r[1]) s ^= r[2]; return s; };
      /* palavras: trechos com o mesmo estilo dentro de cada palavra */
      const s = b.s; let p = c, line = [], lw = 0, lead = !c, stop = false; const sp = width(font(l, base & 2, k), ' '), put = last => {
        const av = full - (lead ? ind : 0), tw = line.reduce((a, q) => a + q.w, 0), n = line.length - 1; let g = sp, x = x0 + (lead ? ind : 0); if (A === 'c') x = (HW - tw - n * sp) / 2; else if (A === 'r') x = HW - x0 - tw - n * sp; else if (A === 'j' && !hd && !last && n > 0) { g = (av - tw) / n; if (g > sp * 5.5) g = sp; } if (rich) { const o = { y, hd, ws: [] }; for (const q of line) { let X = x; for (const e of q.e) { o.ws.push({ s: e.s, x: X, w: e.w, f: e.f, a: b.o + e.a, n: e.n, dy: e.dy }); X += e.w; } x += q.w + g; } it.push(o); } else it.push({ hd }); y += lh; line = []; lw = 0; lead = false;
      };
      const word = (a, z, hy) => { const e = []; let q = a, w = 0; while (q < z) { const t = stAt(q); let j = q + 1; while (j < z && stAt(j) === t) j++; const f = font(l, t, k), v = s.slice(q, j) + (hy && j === z ? '-' : ''), W = width(f, v); e.push({ s: v, w: W, f, a: q, n: j - q, dy: t & 4 ? -l.s * k * .34 : t & 8 ? l.s * k * .14 : 0 }); w += W; q = j; } return { e, w }; };
      while (p < s.length) {
        while (s[p] === ' ') p++; if (p >= s.length) break; if (!line.length && y > BOT) { end = b.o + p; stop = true; break; } let z = s.indexOf(' ', p); if (z < 0) z = s.length; const av = full - (lead ? ind : 0); let w = word(p, z);
        if (lw + w.w + line.length * sp <= av + .5) { line.push(w); lw += w.w; p = z; continue; }
        const room = av - lw - line.length * sp; let cut = 0; if (!hd && pt && A === 'j' && room > l.s * 1.6) { const wd = s.slice(p, z); for (const q of hyph(wd)) if (width(font(l, base, k), wd.slice(0, q) + '-') < room) cut = q; }
        if (!cut && !line.length) { cut = z - p; while (cut > 1 && word(p, p + cut).w > av) cut--; const t = word(p, p + cut); line.push(t); lw += t.w; p += cut; put(true); continue; }
        if (cut) { line.push(word(p, p + cut, true)); lw += line[line.length - 1].w; p += cut; } put(false);
      }
      if (stop) break; if (line.length) put(true); y += hd ? (h1 ? LH * 1.5 : LH * .35) : b.t === 'q' ? LH * .15 : 0;
    }
    return { it, end: end ?? d.len, a: pos };
  }
  B.paginate = async (d, l, step) => { await F.fonts(); B.aberturas(d, true); const st = [0]; let p = 0, t = performance.now(); for (;;) { const r = one(d, l, p, false); if (r.end >= d.len) break; if (r.end <= p) { p++; continue; } p = r.end; st.push(p); if (performance.now() - t > 24) { step && step(p / d.len); await F.wait(0); t = performance.now(); } } return st; };

  /* ---------- páginas ↔ posição ---------- */
  B.fisico = b => b.kind === 'fisico'; B.count = b => b.kind === 'texto' ? b.st.length + 1 : b.n;           // em livros de texto, a página 1 é a folha de rosto
  B.spreads = b => Math.floor(B.count(b) / 2) + 1; B.setPages = b => { b.pages = Array.from({ length: B.spreads(b) }, (_, i) => b.id + ':' + i); return b; };
  B.pageOf = (b, pos) => { if (b.kind !== 'texto') return clamp(pos + 1, 1, b.n); let a = 0, z = b.st.length - 1; while (a < z) { const m = (a + z + 1) >> 1; b.st[m] <= pos ? a = m : z = m - 1; } return a + 2; };
  B.posOf = (b, n) => b.kind !== 'texto' ? clamp(n - 1, 0, b.n - 1) : n < 2 ? 0 : b.st[Math.min(n - 2, b.st.length - 1)];
  B.endOf = (b, n) => b.kind !== 'texto' ? n : n < 2 ? 0 : b.st[n - 1] ?? b.len; B.spreadOf = n => n >> 1; B.first = i => Math.max(1, i * 2);
  B.pct = b => { if (B.fisico(b)) return b.started && b.n ? clamp(Math.round((b.pos + 1) / b.n * 100), 1, 100) : b.started ? 1 : 0; const n = B.count(b); return b.pos ? clamp(Math.round((b.kind === 'texto' ? b.pos / b.len : b.pos / Math.max(1, b.n - 1)) * 100), 1, 100) : b.started ? 1 : 0; };
  B.chapter = (b, pos) => { let r = null; for (const t of b.toc || []) { if (t.p > pos) break; r = t; } return r; };

  /* ---------- páginas de PDF e quadrinhos em imagem ---------- */
  let pdf = null; const shots = new Map();
  const pdfOf = async id => { if (pdf?.id === id) return pdf.d; pdf?.d.then(d => d.destroy()).catch(() => { }); const d = (async () => { const f = await DB.get('files', id + ':0'), P = await F.formats.pdfjs(); return P.getDocument({ data: new Uint8Array(await f.blob.arrayBuffer()), isEvalSupported: false }).promise; })(); pdf = { id, d }; return d; };
  B.shot = async (b, n, H = 1700) => { const k = b.id + '|' + n + '|' + H; if (shots.has(k)) return shots.get(k); const p = (async () => { if (b.kind === 'imagens') return F.loadImg((await DB.get('blobs', b.id + ':p' + (n - 1))).blob); const pg = await (await pdfOf(b.id)).getPage(n), v = pg.getViewport({ scale: 1 }), s = Math.min(H / v.height, 2600 / v.width), vp = pg.getViewport({ scale: s }), c = F.cv(vp.width, vp.height); await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c; })(); shots.set(k, p); const max = F.light ? 8 : 14; for (const q of shots.keys()) { if (shots.size <= max) break; if (q !== k) shots.delete(q); } try { const c = await p; if (shots.get(k) === p) shots.set(k, c); return c; } catch (e) { shots.delete(k); throw e; } };
  const shotNow = (b, n) => { const s = shots.get(b.id + '|' + n + '|1700'); return s && !s.then ? s : null; };

  /* ---------- desenho do papel ---------- */
  const lays = new Map(); const layout = (b, d, n) => { const k = b.id + '|' + n; let r = lays.get(k); if (!r) { r = one(d, b.lay, b.st[n - 2], true); lays.set(k, r); while (lays.size > 60) lays.delete(lays.keys().next().value); } return r; };
  B.byId = new Map(); B.relayout = id => { for (const k of [...lays.keys()]) if (k.startsWith(id + '|')) lays.delete(k); };
  let fib; const fibre = () => { if (fib) return fib; const c = F.cv(512, 512), x = c.getContext('2d'), d = x.createImageData(512, 512); for (let i = 0; i < 262144; i++) { const v = (F.tooth[i] - .5) * 10 + (F.cloud[i] - .5) * 3; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v > 0 ? 255 : 60; d.data[i * 4 + 3] = Math.abs(v); } x.putImageData(d, 0, 0); return fib = c; };
  B.tone = () => F.theme?.dark ? { bg: '#d9d0bd', ink: '#241f19', dim: .8 } : { bg: '#faf6ec', ink: '#26221d', dim: 1 };
  B.marks = { amarelo: '#ffe56b', verde: '#a6ecc0', rosa: '#ffc0cf', azul: '#b5dcff', laranja: '#ffd09a', roxo: '#d8c8ff', vermelho: '#ffb1a6' };
  /* cada cor tem um significado, que a pessoa pode trocar */
  B.corPadrao = { ...B.marks }; B.sentidos = { amarelo: 'Ideias importantes', azul: 'Filosofia e reflexões', rosa: 'Emoções', verde: 'Aprendizados', roxo: 'Mistérios e teorias', vermelho: 'Conflitos', laranja: 'Outros' }; B.sentidoPadrao = { ...B.sentidos };
  B.cores = async n => { const v = n || await DB.kv('cores') || {}; for (const k in B.marks) { const c = v[k]?.c || B.corPadrao[k]; if (B.old && B.marks[k] !== c) B.old[B.marks[k]] = k; B.marks[k] = c; B.sentidos[k] = v[k]?.n || B.sentidoPadrao[k]; } if (n) await DB.kv('cores', v); };
  B.ready = async paper => { const b = paper && B.byId.get(paper.b); if (!b) return; await F.fonts(); const L = paper.i * 2, ns = [L, L + 1].filter(n => n >= 1 && n <= B.count(b)); if (b.kind === 'texto') { const d = await B.doc(b.id); if (L === 0) await F.bitmap(b.cover.img); await Promise.all(ns.filter(n => n > 1).flatMap(n => layout(b, d, n).it.filter(q => q.img).map(q => F.bitmap(b.id + ':' + q.img)))); } else await Promise.all(ns.map(n => B.shot(b, n).catch(() => null))); };
  F.paperColor = () => B.tone().bg;
  F.drawPaper = (g, paper, s = 1, ox = 0, oy = 0) => {
    const T = B.tone(), b = B.byId.get(paper.b); g.save(); g.setTransform(s, 0, 0, s, -ox * s, -oy * s); g.fillStyle = T.bg; g.fillRect(0, 0, 1600, 1200); if (b) { half(g, b, paper.i * 2, 0, T); half(g, b, paper.i * 2 + 1, HW, T); } g.fillStyle = g.createPattern(fibre(), 'repeat'); g.fillRect(0, 0, 1600, 1200); g.restore();
  };
  const ribbon = (g, X) => { const x = X + 706; g.fillStyle = '#00000022'; g.fillRect(x + 3, 0, 34, 96); g.fillStyle = '#c8323a'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 34, 0); g.lineTo(x + 34, 98); g.lineTo(x + 17, 82); g.lineTo(x, 98); g.fill(); };
  function half(g, b, n, X, T) {
    if (n < 1 || n > B.count(b)) { if (n < 1) { g.fillStyle = F.col.a(b.cover.s, .16); g.fillRect(X, 0, HW, HH); } return; }
    if (b.kind !== 'texto') { const c = shotNow(b, n); g.fillStyle = b.kind === 'pdf' ? (T.dim < 1 ? '#e4e0d8' : '#fff') : '#15151a'; g.fillRect(X, 0, HW, HH); if (c) { const k = Math.min(HW / c.width, HH / c.height), w = c.width * k, h = c.height * k, x = X + (X ? 0 : HW - w); g.imageSmoothingQuality = 'high'; g.globalAlpha = 1; if (T.dim < 1 && b.kind === 'pdf') g.globalCompositeOperation = 'multiply'; g.drawImage(c, x, (HH - h) / 2, w, h); g.globalCompositeOperation = 'multiply'; B.pageMarks(g, b, n, x, (HH - h) / 2, w, h, B.marks); g.globalCompositeOperation = 'source-over'; } }
    else if (n === 1) { g.fillStyle = T.ink; g.textAlign = 'center'; let z = 72, L; const wrap = () => { g.font = `700 ${z}px Literata`; const o = []; let l = ''; for (const q of b.title.split(/\s+/)) { const t = l ? l + ' ' + q : q; if (g.measureText(t).width > 600 && l) { o.push(l); l = q; } else l = t; } o.push(l); return o; }; do L = wrap(); while ((L.length > 5 || L.some(l => g.measureText(l).width > 620)) && --z > 28); L.forEach((l, i) => g.fillText(l, X + 400, 420 + i * z * 1.16)); g.font = 'italic 400 32px Literata'; if (b.author) g.fillText(b.author, X + 400, 420 + L.length * z * 1.16 + 34, 620); if (b.year) { g.font = '400 24px Literata'; g.fillText(String(b.year), X + 400, 1070); } g.textAlign = 'left'; }
    else {
      const d = B.docNow(b.id); if (!d) return; const p = layout(b, d, n), z = p.end; for (const m of B.under1(b.marks)) if (m.a < z && m.b > p.a) { const s = b.lay.s; g.fillStyle = B.marks[m.c] || m.c; for (const l of p.it) if (l.ws) { let x0 = null, x1; for (const w of l.ws) { if (w.a >= m.b || w.a + w.n <= m.a) continue; const f = Math.max(0, m.a - w.a) / w.n, t = Math.min(w.n, m.b - w.a) / w.n; x0 ??= w.x + w.w * f; x1 = w.x + w.w * t; } if (x0 == null) continue; if (m.f != null) F.render.strip(g, X + x0 - 8, l.y - s * .92, x1 - x0 + 16, s * 1.28, m.c, m.f); else g.fillRect(X + x0 - 3, l.y - s * .86, x1 - x0 + 6, s * 1.16); } }
      g.fillStyle = T.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; for (const q of p.it) { if (q.ws) for (const w of q.ws) { if (g.font !== w.f) g.font = w.f; g.fillText(w.s, X + w.x, q.y + (w.dy || 0)); } else if (q.img) { const im = F.bitmapNow(b.id + ':' + q.img); if (im) { g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'multiply'; g.drawImage(im, X + q.x, q.y, q.w, q.h); g.globalCompositeOperation = 'source-over'; } } else if (q.hr) { g.font = '400 26px Literata'; g.textAlign = 'center'; g.fillText('* * *', X + 400, q.y); g.textAlign = 'left'; } }
      g.font = 'italic 400 21px Literata'; g.globalAlpha = .62; g.textAlign = 'center'; g.fillText(String(n), X + 400, 1152); g.textAlign = 'left'; g.globalAlpha = 1;
    }
    const a = B.posOf(b, n), e = B.endOf(b, n); if (n > 1 || b.kind !== 'texto') if ((b.fitas || []).some(f => b.kind === 'texto' ? f >= a && f < e : f === n - 1)) ribbon(g, X);
  }

  /* ---------- linhas de texto da folha dupla, para o marca-texto seguir as palavras ---------- */
  const pl = new Map(); const pdfLines = async (b, n) => {
    const k = b.id + '|' + n; if (pl.has(k)) return pl.get(k); const out = [];
    try {
      const pg = await (await pdfOf(b.id)).getPage(n), v = pg.getViewport({ scale: 1 }), t = await pg.getTextContent(), z = Math.min(HW / v.width, HH / v.height), w = v.width * z, h = v.height * z, X = n % 2 ? HW : HW - w, Y = (HH - h) / 2; let L = null;
      for (const q of t.items) { if (!q.str?.trim() || Math.abs(q.transform[1]) > .01 * Math.abs(q.transform[0])) continue; const [x, y] = v.convertToViewportPoint(q.transform[4], q.transform[5]), fs = Math.abs(q.transform[3]) || q.height || 10, wd = q.width; if (!L || Math.abs(L.b - y) > fs * .4 || x < L.e - fs || x > L.e + fs * 2.6) out.push(L = { b: y, f: fs, e: x, ws: [], pg: n }); L.f = Math.max(L.f, fs); const c = wd / q.str.length; for (const m of q.str.matchAll(/\S+/g)) { const px = x + m.index * c, pw = m[0].length * c, l = L.ws[L.ws.length - 1]; if (l && px - (l.px + l.pw) < fs * .08) { l.s += m[0]; l.pw = px + pw - l.px; } else L.ws.push({ s: m[0], px, pw }); } L.e = x + wd; }
      for (const l of out) { l.y0 = Y + (l.b - l.f * .86) * z; l.y1 = Y + (l.b + l.f * .26) * z; l.fr = [(l.b - l.f * .86) / v.height, l.f * 1.12 / v.height]; for (const q of l.ws) { q.x = X + q.px * z; q.w = q.pw * z; q.fx = q.px / v.width; q.fw = q.pw / v.width; } }
    } catch (e) { } const r = out.filter(l => l.ws.length); pl.set(k, r); while (pl.size > 12) pl.delete(pl.keys().next().value); return r;
  };
  B.lines = async (b, i) => {
    const ns = [i * 2, i * 2 + 1].filter(n => n >= 1 && n <= B.count(b)); if (b.kind === 'imagens') return []; if (b.kind === 'pdf') return (await Promise.all(ns.map(n => pdfLines(b, n)))).flat();
    const d = await B.doc(b.id), o = []; for (const n of ns) if (n > 1) for (const l of layout(b, d, n).it) if (l.ws?.length) { const X = n % 2 ? HW : 0, ws = []; for (const w of l.ws) { const q = ws[ws.length - 1]; if (q && q.z === w.a) { q.w += w.w; q.z = w.a + w.n; q.s += w.s; } else ws.push({ s: w.s, x: X + w.x, w: w.w, a: w.a, z: w.a + w.n }); } o.push({ pg: n, y0: l.y - b.lay.s * .86, y1: l.y + b.lay.s * .3, ws }); } return o;
  };
  /* do ponto p ao ponto q: palavras entre os dois, em ordem de leitura. Um traço quase reto fica na linha em que começou */
  B.pick = (L, p, q) => {
    const near = ([x, y]) => { let k = -1, bd = 1e9; L.forEach((l, i) => { const a = l.ws[0].x, z = l.ws[l.ws.length - 1], dx = Math.max(0, a - x, x - z.x - z.w), dy = Math.max(0, l.y0 - y, y - l.y1), s = dy * 2 + dx + ((x < HW) === (a < HW) ? 0 : 500); if (s < bd) { bd = s; k = i; } }); return [k, bd]; };
    const [i, d1] = near(p); if (i < 0 || d1 > 90) return null; const h = L[i].y1 - L[i].y0; let j = Math.abs(q[1] - p[1]) < h * .95 && (q[0] < HW) === (p[0] < HW) ? i : near(q)[0], a = p, z = q; if (j < i || j === i && q[0] < p[0]) { const t = i; a = q; z = p; const ii = j; j = t; return span(L, ii, j, a[0], z[0]); } return span(L, i, j, a[0], z[0]);
  };
  const span = (L, i, j, xa, xz) => { const o = []; for (let k = i; k <= j; k++) { const ws = L[k].ws; let f = 0, t = ws.length - 1; if (k === i) { f = ws.findIndex(w => w.x + w.w * .8 > xa); if (f < 0) { if (i !== j) continue; f = ws.length - 1; } } if (k === j) { t = ws.findLastIndex ? ws.findLastIndex(w => w.x + w.w * .2 < xz) : (() => { for (let m = ws.length - 1; m >= 0; m--) if (ws[m].x + ws[m].w * .2 < xz) return m; return -1; })(); if (t < 0) { if (i !== j) continue; t = 0; } } if (t < f) { if (i !== j) continue; t = f; } o.push({ l: L[k], ws: ws.slice(f, t + 1) }); } return o.length ? o : null; };
  /* guarda a marcação; por cima de outra cor, a nova substitui só o pedaço coberto */
  /* marcação de cor: c = nome da cor. Fita: c = cor em hexadecimal e f = estampa. As duas podem ficar no mesmo trecho; a fita vai por cima */
  B.under1 = l => [...(l || [])].sort((p, q) => (p.f != null) - (q.f != null)); const kind = m => m.f != null;
  B.pageMarks = (g, b, n, x, y, w, h, pal) => { for (const m of B.under1(b.marks)) if (m.pg === n) { g.fillStyle = pal[m.c] || m.c; for (const r of m.r) if (kind(m)) F.render.strip(g, x + r[0] * w - w * .006, y + (r[1] - r[3] * .05) * h, r[2] * w + w * .012, r[3] * h * 1.1, m.c, m.f); else g.fillRect(x + r[0] * w, y + r[1] * h, r[2] * w, r[3] * h); if (m.nt && !kind(m)) { const r = m.r[m.r.length - 1], q = Math.max(3, h * .0042); g.fillStyle = '#5b4a2f'; g.beginPath(); g.arc(x + (r[0] + r[2]) * w + q * 1.3, y + r[1] * h + q, q, 0, 7); g.fill(); } } };
  /* nota, favorita e etiquetas acompanham a marcação quando ela é coberta ou juntada por outra */
  const herda = (l, m) => { if (m.fv) l.fv = 1; if (m.tg) l.tg = [...new Set([...(l.tg || []), ...m.tg])]; if (m.nt && !(l.nt || '').includes(m.nt)) l.nt = l.nt ? l.nt + '\n' + m.nt : m.nt; };
  B.addMark = (b, a, z, c, d, f) => { const now = Date.now(), out = [], leva = {}; let A = a, Z = z; for (const m of b.marks) { if (m.pg || m.b <= a || m.a >= z || kind(m) !== (f != null)) { out.push(m); continue; } if (m.c === c && m.f == f) { herda(leva, m); A = Math.min(A, m.a); Z = Math.max(Z, m.b); continue; } let nt = 0; for (const [x, y] of [[m.a, a], [z, m.b]]) if (y - x > 1) { const s = B.text(d, x, y); if (s) { const q = { ...m, id: U.uid(), a: x, b: y, s }; if (nt++) delete q.nt; out.push(q); } } if (!nt && f == null) herda(leva, m); } out.push({ id: U.uid(), a: A, b: Z, c, ...leva, ...(f != null ? { f } : {}), s: B.text(d, A, Z).slice(0, 600), t: now }); b.marks = out; };
  B.addPick = (b, sel, c, f) => { if (b.kind === 'texto') { const d = B.docNow(b.id), l = sel[sel.length - 1].ws, ok = (i, j) => { const t = i >= 0 && j <= d.len ? B.text(d, i, j) : ''; return t.length === 1 && /\S/.test(t); }; let A = sel[0].ws[0].a, Z = l[l.length - 1].z; for (let k = 0; k < 40 && ok(A - 1, A); k++) A--; for (let k = 0; k < 40 && ok(Z, Z + 1); k++) Z++; return B.addMark(b, A, Z, c, d, f); } const by = new Map(); for (const s of sel) { const n = s.l.pg, f = s.ws[0], e = s.ws[s.ws.length - 1], m = by.get(n) || { r: [], s: [] }; m.r.push([f.fx, s.l.fr[0], e.fx + e.fw - f.fx, s.l.fr[1]].map(v => Math.round(v * 1e5) / 1e5)); m.s.push(s.ws.map(w => w.s).join(' ')); by.set(n, m); } for (const [n, m] of by) { const inn = r => m.r.some(q => r[0] >= q[0] - .004 && r[0] + r[2] <= q[0] + q[2] + .004 && Math.abs(r[1] - q[1]) < .004); const leva = {}, sai = x => x.pg === n && kind(x) === (f != null) && x.r.every(inn); if (f == null) b.marks.filter(sai).forEach(x => herda(leva, x)); b.marks = [...b.marks.filter(x => !sai(x)), { id: U.uid(), pg: n, a: n - 1, b: n - 1, r: m.r, s: m.s.join(' ').slice(0, 600), c, ...leva, ...(f != null ? { f } : {}), t: Date.now() }]; } };
  B.markAt = (b, L, [x, y]) => { for (const l of L) if (y >= l.y0 && y <= l.y1) for (const w of l.ws) if (x >= w.x - 6 && x <= w.x + w.w + 6) for (let i = b.marks.length - 1; i >= 0; i--) { const m = b.marks[i]; if (m.pg ? m.pg === l.pg && m.r.some(r => w.fx + w.fw / 2 >= r[0] && w.fx + w.fw / 2 <= r[0] + r[2] && Math.abs(r[1] - l.fr[0]) < .003) : m.a < w.z && m.b > w.a) return m; } return null; };
  B.old = { '#ffe14d': 'amarelo', '#8fe3b0': 'verde', '#ffb3c7': 'rosa', '#a5d5ff': 'azul', '#ffc27a': 'laranja', '#f6e73c': 'amarelo' }; B.colorKey = c => Object.keys(B.marks).find(k => B.marks[k] === c) || B.old[c] || c;
  B.onSpread = (b, m, i) => m.pg ? m.pg >> 1 === i : B.pageOf(b, m.a) >> 1 <= i && B.pageOf(b, Math.max(m.a, m.b - 1)) >> 1 >= i;
  /* texto que está embaixo de uma caixa (fita ou risco livre) */
  B.under = (L, q) => L.filter(l => (l.y0 + l.y1) / 2 > q.y && (l.y0 + l.y1) / 2 < q.y + q.h).map(l => l.ws.filter(w => w.x + w.w / 2 > q.x && w.x + w.w / 2 < q.x + q.w).map(w => w.s).join(' ')).filter(Boolean).join(' ');

  /* ---------- adicionar um livro à biblioteca ---------- */
  const posicoes = (l, acha) => { for (const x of l) if (x.k) { x.k = x.k.map(([a, z, v, n]) => { if (typeof v !== 'object') return [a, z, v, n]; const q = acha(v.b); return q && [a, z, q.o + Math.min(v.o, q.s.length), n]; }).filter(Boolean); } };
  /* impressão digital do conteúdo: igual só quando o livro é exatamente o mesmo, no mesmo formato. Título, capa e dados que a pessoa muda não entram */
  const sha = async u => [...new Uint8Array(await crypto.subtle.digest('SHA-256', u))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 32), utf = s => new TextEncoder().encode(s), txtDe = l => l.filter(x => x.t !== 'img').map(x => x.s).join('\n');
  const marca = async (kind, fmt, tam, o) => { try { if (!window.crypto?.subtle) return ''; if (kind === 'texto') { const t = txtDe(o.blocks); return await sha(utf(`${fmt}|${t.length < 400 ? tam : ''}|${t}`)); } if (kind === 'pdf') return await sha(await o.arq.arrayBuffer()); if (kind === 'imagens') { const h = []; for (const x of o.imgs) h.push(await sha(await x.arrayBuffer())); return h.length ? await sha(utf(fmt + h.join())) : ''; } } catch (e) { } return ''; };
  const ordem = l => l.filter(([k]) => /^p\d+$/.test(k)).sort((a, z) => a[0].slice(1) - z[0].slice(1)).map(x => x[1]);
  B.digitalP = (P, file) => marca(P.kind, P.fmt, P.size, { blocks: P.blocks, arq: file, imgs: P.kind === 'imagens' ? ordem([...P.res]) : [] });
  B.digital = async b => { if (b.dig != null) return b.dig; const o = {}; if (b.kind === 'texto') o.blocks = (await DB.get('docs', b.id))?.blocks || []; else if (b.kind === 'pdf') o.arq = (await DB.get('files', b.id + ':0'))?.blob; else if (b.kind === 'imagens') o.imgs = ordem((await DB.allOf('blobs', b.id)).map(r => [r.id.slice(b.id.length + 1), r.blob])); return b.dig = await marca(b.kind, b.fmt, b.size, o); };
  /* o livro da estante que é igual a este arquivo */
  B.igualA = async (P, file) => { const g = await B.digitalP(P, file); if (!g) return null; for (const b of F.lib.books) if (b.kind === P.kind && b.fmt === P.fmt && b.fmt !== 'Guia') { const novo = b.dig == null; if (await B.digital(b) === g) return b; if (novo) await B.save(b); } return null; };
  B.create = async (P, file, step) => {
    const id = U.uid(), now = Date.now(), dig = await B.digitalP(P, file); let cov = P.cover, own = !!cov; if (cov) try { const im = await F.loadImg(cov); if (im.width < 40) throw 0; } catch (e) { cov = null; own = false; } if (!cov) cov = await F.makeCover(P.title, P.author, [...P.title].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7));
    const im = await F.loadImg(cov), q = Math.min(1, 1400 / im.height); if (q < 1) { const c = F.cv(im.width * q, im.height * q), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); cov = await F.toBlob(c, 'image/jpeg', .9); } await DB.put('blobs', { id: id + ':capa', blob: cov });
    const b = { id, kind: P.kind, fmt: P.fmt, size: P.size, title: P.title, author: P.author, desc: P.desc, year: P.year, genres: P.genres, lang: (P.lang || 'pt').toLowerCase(), isbn: P.isbn || '', dig, cover: { img: id + ':capa', r: im.height / im.width, own, ...F.coverColors(im) }, nota: 0, pub: null, added: now, opened: 0, pos: 0, started: false, reads: [], pastas: [], marks: [], fitas: [], toc: [], lay: B.newLay() };
    if (P.kind === 'texto') { const d = index({ id, lang: b.lang, blocks: P.blocks, dim: {} }), used = new Set(P.blocks.filter(x => x.t === 'img').map(x => x.src)); for (const k of used) { let bl = P.res.get(k), ok = false; try { const m = await F.loadImg(bl); d.dim[k] = [m.width, m.height]; ok = true; if (m.width * m.height > 4e6) { const s = Math.sqrt(4e6 / (m.width * m.height)), c = F.cv(m.width * s, m.height * s); c.getContext('2d').drawImage(m, 0, 0, c.width, c.height); bl = await F.toBlob(c, 'image/jpeg', .88); } } catch (e) { } if (ok) await DB.put('blobs', { id: id + ':' + k, blob: bl }); } d.blocks = d.blocks.filter(x => x.t !== 'img' || d.dim[x.src]); let map = 0; if (d.blocks.length !== P.blocks.length) { const keep = new Set(d.blocks), nm = []; for (const x of P.blocks) { nm.push(map); if (keep.has(x)) map++; } for (const t of P.toc) t.b = Math.min(nm[t.b] ?? 0, d.blocks.length - 1); for (const x of d.blocks) for (const k of x.k || []) if (k[2].b != null) k[2].b = Math.min(nm[k[2].b] ?? 0, d.blocks.length - 1); index(d); } posicoes(d.blocks, i => d.blocks[i]); if (!d.blocks.length) d.blocks.push({ t: 'p', s: '(Este livro não tem texto.)' }), index(d); b.lv = 3; b.rico = 1; b.orig = d.blocks.some(x => x.al); b.len = d.len; b.st = await B.paginate(d, b.lay, step); b.toc = (P.toc.length ? P.toc : d.blocks.map((x, i) => x.t === 'h1' && { t: x.s.slice(0, 140), b: i }).filter(Boolean)).map(t => ({ t: t.t, p: d.blocks[Math.min(t.b, d.blocks.length - 1)].o })).sort((a, z) => a.p - z.p); await DB.put('docs', d); }
    else { b.n = P.n; b.toc = P.toc.map(t => ({ t: t.t, p: t.b })); if (P.kind === 'pdf') { await DB.put('files', { id: id + ':0', blob: new Blob([await file.arrayBuffer()], { type: 'application/pdf' }) }); await DB.put('docs', { id, txt: P.txt }); } else for (const [k, v] of P.res) await DB.put('blobs', { id: id + ':' + k, blob: v }); }
    B.setPages(b); B.byId.set(id, b); return b;
  };
  B.load = b => { B.setPages(b); B.byId.set(b.id, b); return b; };
  B.save = b => { const { pages, ...r } = b; return DB.put('books', r); };
  B.remove = async b => { B.byId.delete(b.id); B.forget(b.id); if (pdf?.id === b.id) pdf = null; for (const s of ['blobs', 'files', 'pages']) await DB.delOf(s, b.id); await DB.del('docs', b.id); await DB.del('books', b.id); };
  /* mudar a letra do livro de papel refaz as páginas; as anotações à mão ficam na página em que foram feitas */
  B.setLay = async (b, l, step) => { const d = await B.doc(b.id), pos = b.pos; b.st = await B.paginate(d, l, step); b.lay = l; b.lv = 3; B.relayout(b.id); B.setPages(b); b.pos = pos; await B.save(b); };
  /* lê de novo o arquivo de um livro antigo para aproveitar o alinhamento original, os links, as notas e as tabelas; o texto precisa ser o mesmo */
  B.reread = async (b, P, soTexto) => { const d = await B.doc(b.id), a = d.blocks.filter(x => x.t !== 'img'), n = (P.blocks || []).filter(x => x.t !== 'img'); if (a.length !== n.length || a.some((x, i) => x.s !== n[i].s)) return false; const prox = i => { while (i < P.blocks.length && P.blocks[i].t === 'img') i++; return a[n.indexOf(P.blocks[i])]; }; a.forEach((x, i) => { for (const k of ['al', 'r', 'k', 'c', 'hd']) if (n[i][k]) x[k] = n[i][k]; else delete x[k]; if ((x.t === 'tr') !== (n[i].t === 'tr')) x.t = n[i].t; }); posicoes(a, prox); b.orig = a.some(x => x.al); b.rico = 1; await DB.put('docs', d); await B.setLay(b, soTexto ? b.lay : { ...b.lay, al: 'orig' }); return true; };
  /* livros paginados por uma versão anterior: refaz as páginas uma vez, com as regras novas de alinhamento */
  /* 38 era a letra que só o celular usava: o livro passa para a de todos, menos quando há desenho à mão, que ficaria fora do lugar */
  B.renew = async b => { await renew3(b); if (b.kind === 'texto' && b.lay.s === 38 && !await B.hasInk(b)) await B.setLay(b, { ...b.lay, s: 28 }); };
  const renew3 = async b => {
    if (b.kind !== 'texto' || b.lv === 3) return; await renew2(b); if (b.lv === 3) return;
    /* recuo de abertura nos livros que já estavam na estante; com desenhos à mão, só quando a pessoa escolher Justificado de novo, porque o texto anda e o desenho não */
    if (b.lay.al === 'just' && !b.lay.ab && !await B.hasInk(b)) return B.setLay(b, { ...b.lay, ab: 1 }); b.lv = 3; await B.save(b);
  };
  const renew2 = async b => { if (b.lv === 2) return; const al = b.lay.al === 'left' ? 'left' : b.lay.al === 'orig' && b.orig ? 'orig' : 'just'; if (al === 'just') { b.lay = { ...b.lay, al }; b.lv = 2; B.relayout(b.id); return B.save(b); } await B.setLay(b, { ...b.lay, al }); };
  B.hasInk = async b => (await DB.keys('pages', b.id)).length > 0;
})();
