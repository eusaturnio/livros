/* Livros — exportar as marcações de um livro, em texto ou em PDF. O PDF é escrito aqui mesmo, com a fonte Helvetica que todo leitor já tem. */
(function () {
  const F = window.Folha, B = F.book, X = F.exporta = {};
  /* largura de cada letra (32 a 255, Windows-1252), normal e negrito, em milésimos do corpo */
  const LG = [[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,556,278,222,556,333,1000,556,556,333,1000,667,333,1000,278,611,278,278,222,222,333,333,350,556,1000,333,1000,500,333,944,278,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,556,278,278,556,500,1000,556,556,333,1000,667,333,1000,278,611,278,278,278,278,500,500,350,556,1000,333,1000,556,333,944,278,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]];
  const junta = async (b, all) => {
    const d = b.kind === 'texto' ? await B.doc(b.id) : null, cheio = q => d && q.m && !q.m.pg ? B.text(d, q.m.a, q.m.b) : q.s, l = [];
    for (const q of all.cor) l.push({ pg: q.pg, p: q.p, c: B.marks[q.c] || q.c, tit: [B.sentidos[q.c] || 'Marcação', q.m?.fv ? 'favorita' : '', ...(q.m?.tg || []).map(t => '#' + t)].filter(Boolean).join(', '), s: `“${cheio(q)}”`, nt: q.m?.nt || '' });
    for (const q of all.fita) l.push({ pg: q.pg, p: q.p, c: q.c, tit: q.n, s: q.s ? `“${cheio(q)}”` : '', nt: '' });
    for (const q of all.nota) l.push({ pg: q.pg, p: q.p, c: q.c, tit: 'Bilhete', s: q.s, nt: '' });
    for (const q of all.dia) l.push({ pg: q.pg, p: q.p, c: '#999999', tit: q.n, s: q.s, nt: '' });
    for (const q of all.pag) l.push({ pg: q.pg, p: q.p, c: '#c8323a', tit: 'Página marcada', s: B.chapter(b, q.p)?.t || '', nt: '' });
    return l.sort((a, z) => a.pg - z.pg || a.p - z.p);
  };
  const nome = b => `Marcações - ${b.title}`.slice(0, 90), cab = (b, l) => `${l.length === 1 ? '1 marcação' : l.length + ' marcações'}, exportadas em ${new Date().toLocaleDateString('pt-BR')}`;
  X.texto = async (b, all) => { const l = await junta(b, all); return F.saveFile(nome(b) + '.txt', new Blob(['\ufeff' + [b.title, b.author, cab(b, l), '', ...l.flatMap(q => [`${q.pg ? 'Página ' + q.pg + ' · ' : ''}${q.tit}`, q.s, q.nt ? 'Nota: ' + q.nt : null, ''])].filter(x => x != null).join('\n')], { type: 'text/plain;charset=utf-8' }), true); };

  /* ---------- PDF ---------- */
  const ESP = {}; '€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ'.split('').forEach((c, i) => { if (c !== ' ') ESP[c] = 128 + i; });
  const cod = c => { const n = c.codePointAt(0); if (n >= 32 && n < 127 || n >= 160 && n < 256) return n; if (ESP[c]) return ESP[c]; if (/\s/.test(c)) return 32; const s = c.normalize('NFD').replace(/\p{M}/gu, ''); return s.length === 1 && s.charCodeAt(0) < 127 ? s.charCodeAt(0) : 0; };
  X.bytes = (b, l) => {
    const W = 595, H = 842, M = 56, pgs = []; let out, y; const nova = () => { pgs.push(out = []); y = H - M; }, larg = (s, n, z) => { let t = 0; for (const c of s) t += LG[n][(cod(c) || 63) - 32]; return t * z / 1000; };
    const esc = s => { let o = ''; for (const c of s) { const k = cod(c) || 63; o += k === 40 || k === 41 || k === 92 ? '\\' + String.fromCharCode(k) : String.fromCharCode(k); } return o; }, rgb = h => F.col.rgb(h).map(v => (v / 255).toFixed(3)).join(' ');
    const linhas = (s, n, z, w) => { const o = []; for (const par of s.split('\n')) { let l = ''; for (let p of par.split(/\s+/)) { while (larg(p, n, z) > w) { let k = p.length - 1; while (k > 1 && larg(p.slice(0, k), n, z) > w) k--; if (l) { o.push(l); l = ''; } o.push(p.slice(0, k)); p = p.slice(k); } const t = l ? l + ' ' + p : p; if (larg(t, n, z) > w) { o.push(l); l = p; } else l = t; } o.push(l); } return o; };
    const poe = (s, n, z, cor, x = M, barra) => { const lh = z * 1.42; for (const t of linhas(s, n, z, W - M - x)) { if (y - lh < M) nova(); y -= lh; if (barra) out.push(`${rgb(barra)} rg ${M} ${(y - z * .32).toFixed(1)} 3 ${lh.toFixed(1)} re f`); out.push(`BT ${rgb(cor)} rg /F${n + 1} ${z} Tf ${x} ${y.toFixed(1)} Td (${esc(t)}) Tj ET`); } };
    nova(); poe(b.title, 1, 22, '#1c1c1e'); if (b.author) poe(b.author, 0, 13, '#55555f'); y -= 4; poe(cab(b, l), 0, 10, '#55555f'); y -= 20;
    for (const q of l) { if (y < M + 70) nova(); poe(`${q.pg ? 'Página ' + q.pg + ' · ' : ''}${q.tit}`, 1, 9.5, '#55555f', M + 14, q.c); if (q.s) poe(q.s, 0, 11.5, '#1c1c1e', M + 14, q.c); if (q.nt) { y -= 3; poe('Nota: ' + q.nt, 0, 11, '#5b3f10', M + 14); } y -= 16; }
    pgs.forEach((o, i) => { const t = `${i + 1} de ${pgs.length}`; o.push(`BT ${rgb('#55555f')} rg /F1 9 Tf ${((W - larg(t, 0, 9)) / 2).toFixed(1)} 30 Td (${t}) Tj ET`); });
    const ob = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pgs.length} /Kids [${pgs.map((_, i) => 5 + i * 2 + ' 0 R').join(' ')}] >>`, ...['Helvetica', 'Helvetica-Bold'].map(f => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
    pgs.forEach((o, i) => { const s = o.join('\n'); ob.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
    let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const at = ob.map((o, i) => { const p = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = s.length; s += `xref\n0 ${ob.length + 1}\n0000000000 65535 f \n${at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${ob.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    return Uint8Array.from(s, c => c.charCodeAt(0));
  };
  X.pdf = async (b, all) => {
    const l = await junta(b, all), t = [...l.map(q => q.s + q.nt).join('')].filter(c => !/\s/.test(c)), fora = t.filter(c => !cod(c)).length;
    if (fora > t.length * .02) { F.toast('Este alfabeto não cabe no PDF. Exportei em texto.'); return X.texto(b, all); } return F.saveFile(nome(b) + '.pdf', new Blob([X.bytes(b, l)], { type: 'application/pdf' }), true);
  };
})();
