/* Livros — papéis e modelos de página. Cada papel é desenhado por função, em unidades da página, nítido em qualquer zoom.
   paper = { t: modelo, c?: cor do papel, l?: cor da linha, g?: espaçamento, img?: id de imagem (modelo capturado) } */
(function () {
  const F = window.Folha, W = F.PW, H = F.PH, U = F.u;
  const P = F.papers = {}; const def = (id, name, group, c, l, g, draw) => P[id] = { id, name, group, c, l, g, draw };
  const ln = (x, a, b, c, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
  const box = (x, a, b, w, h, r = 6) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.stroke(); };
  const txt = (x, s, a, b, z = 17, al = 'left') => { x.font = `600 ${z}px Grotesk, system-ui, sans-serif`; x.textAlign = al; x.fillText(s, a, b); };

  def('branco', 'Branco', 'Papel', '#f7f5f1', '#9db2c4', 0, () => { });
  def('desenho', 'Desenho', 'Papel', '#f3eee3', '#b9a98c', 0, () => { });
  def('envelhecido', 'Envelhecido', 'Papel', '#ecdcb9', '#a98b5a', 0, (x) => {
    const g = x.createRadialGradient(W / 2, H / 2, 380, W / 2, H / 2, 1080); g.addColorStop(0, 'rgba(120,78,24,0)'); g.addColorStop(1, 'rgba(120,78,24,.3)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const r = U.rng(5); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(116,74,26,${.03 + r() * .1})`; x.beginPath(); x.arc(r() * W, r() * H, .8 + r() * r() * 9, 0, 7); x.fill(); }
  });
  def('noite', 'Escuro', 'Papel', '#2a2a33', '#565766', 0, () => { });
  def('pautado', 'Pautado', 'Linhas', '#f8f6f1', '#a9c0d6', 44, (x, l, g) => { for (let y = 120; y < H - 40; y += g) ln(x, 0, y, W, y); x.strokeStyle = '#e39a96'; x.globalAlpha *= .8; ln(x, 130, 0, 130, H); ln(x, W / 2 + 90, 0, W / 2 + 90, H); });
  def('escrita', 'Escrita', 'Linhas', '#faf7f0', '#c9bda6', 54, (x, l, g) => { for (let y = 170; y < H - 110; y += g) { ln(x, 110, y, W / 2 - 70, y); ln(x, W / 2 + 70, y, W - 110, y); } });
  def('quadriculado', 'Quadriculado', 'Linhas', '#f8f7f3', '#bccbd8', 40, (x, l, g) => { for (let y = g; y < H; y += g) ln(x, 0, y, W, y); for (let a = g; a < W; a += g) ln(x, a, 0, a, H); });
  def('pontilhado', 'Pontilhado', 'Linhas', '#f8f6f1', '#a7abb5', 40, (x, l, g) => { x.fillStyle = l; for (let y = g; y < H; y += g) for (let a = g; a < W; a += g) { x.beginPath(); x.arc(a, y, 2, 0, 7); x.fill(); } });
  def('milimetrado', 'Milimetrado', 'Linhas', '#fbf8f1', '#e2a07e', 10, (x, l, g) => { for (const [k, w] of [[1, .5], [5, 1], [10, 1.8]]) { x.lineWidth = w; for (let y = g * k; y < H; y += g * k) ln(x, 0, y, W, y); for (let a = g * k; a < W; a += g * k) ln(x, a, 0, a, H); } });
  def('isometrico', 'Isométrico', 'Linhas', '#f8f7f3', '#bccbd8', 46, (x, l, g) => { const t = Math.tan(Math.PI / 6); for (let a = 0; a < W; a += g) ln(x, a, 0, a, H); for (let y = -W * t; y < H + W * t; y += g * t * 2) { ln(x, 0, y, W, y + W * t); ln(x, 0, y, W, y - W * t); } });
  def('planejamento', 'Semana', 'Modelos', '#f8f6f1', '#b8bcc6', 0, (x, l) => {
    const D = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo', 'Notas']; x.fillStyle = l;
    D.forEach((d, i) => { const w = (W - 160 - 3 * 28) / 4, a = 80 + (i % 4) * (w + 28), b = 90 + (i >> 2) * 530; txt(x, d, a + 2, b + 24, 24); ln(x, a, b + 42, a + w, b + 42); for (let k = 1; k < 9; k++) { x.save(); x.globalAlpha *= .45; ln(x, a, b + 42 + k * 50, a + w, b + 42 + k * 50); x.restore(); } });
  });
  def('tarefas', 'Tarefas', 'Modelos', '#faf7f0', '#bdb7ab', 0, (x) => { for (const a of [100, W / 2 + 60]) for (let i = 0; i < 16; i++) { const y = 130 + i * 62; box(x, a, y, 26, 26, 7); ln(x, a + 46, y + 28, a + 620, y + 28); } });
  def('storyboard', 'Storyboard', 'Modelos', '#f8f6f1', '#a7abb5', 0, (x) => { for (let i = 0; i < 6; i++) { const w = 440, a = 90 + (i % 3) * 490, b = 90 + (i >> 1 > 2 ? 1 : i / 3 | 0) * 530; box(x, a, b, w, 290, 10); for (let k = 0; k < 3; k++) { x.save(); x.globalAlpha *= .6; ln(x, a, b + 340 + k * 42, a + w, b + 340 + k * 42); x.restore(); } } });
  def('telas', 'Telas de celular', 'Modelos', '#f8f7f4', '#a7abb5', 0, (x) => { for (let i = 0; i < 4; i++) { const a = 90 + i * 370; box(x, a, 200, 310, 660, 38); x.save(); x.globalAlpha *= .6; box(x, a + 105, 216, 100, 18, 9); for (let k = 0; k < 3; k++) ln(x, a, 920 + k * 42, a + 310, 920 + k * 42); x.restore(); } });
  def('diagrama', 'Diagrama', 'Modelos', '#f8f7f4', '#b4bcc9', 0, (x) => {
    box(x, 640, 110, 320, 130, 18); for (const a of [130, 640, 1150]) { box(x, a, 500, 320, 130, 18); box(x, a, 890, 320, 130, 18); ln(x, a + 160, 630, a + 160, 890); }
    ln(x, 800, 240, 800, 500); x.beginPath(); x.moveTo(290, 500); x.lineTo(290, 370); x.lineTo(1310, 370); x.lineTo(1310, 500); x.stroke();
  });
  def('ideias', 'Mapa de ideias', 'Modelos', '#faf6ee', '#c3b49b', 0, (x) => {
    x.beginPath(); x.ellipse(800, 600, 190, 118, 0, 0, 7); x.stroke();
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI + .52, c = Math.cos(a), s = Math.sin(a), X = 800 + c * 560, Y = 600 + s * 400; x.beginPath(); x.ellipse(X, Y, 142, 82, 0, 0, 7); x.stroke(); x.beginPath(); x.moveTo(800 + c * 196, 600 + s * 124); x.quadraticCurveTo(800 + c * 330 - s * 40, 600 + s * 240 + c * 40, X - c * 146, Y - s * 86); x.stroke(); }
  });
  def('cornell', 'Notas e resumo', 'Modelos', '#faf7f0', '#bcc3cd', 0, (x) => { x.lineWidth = 2.4; for (const o of [0, W / 2]) { ln(x, o + 60, 130, o + 740, 130); ln(x, o + 270, 130, o + 270, 950); ln(x, o + 60, 950, o + 740, 950); } x.lineWidth = 1; for (const o of [0, W / 2]) for (let y = 180; y < 940; y += 46) ln(x, o + 290, y, o + 740, y); });

  let fib; const fibre = () => {                                    // trama discreta do papel, multiplicada sobre a cor
    if (fib) return fib; const c = F.cv(512, 512), x = c.getContext('2d'), d = x.createImageData(512, 512);
    for (let i = 0; i < 262144; i++) { const v = (F.tooth[i] - .5) * 10 + (F.cloud[i] - .5) * 3; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v > 0 ? 255 : 60; d.data[i * 4 + 3] = Math.abs(v); }
    x.putImageData(d, 0, 0); return fib = c;
  };
  /* desenha o papel na janela (x,y) com escala s — ctx em pixels */
  F.drawPaper = (ctx, paper, s = 1, ox = 0, oy = 0, lw = 1) => {
    const d = P[paper.t] || P.branco, col = paper.c || d.c, line = paper.l || d.l, gap = paper.g || d.g;
    ctx.save(); ctx.setTransform(s, 0, 0, s, -ox * s, -oy * s); ctx.fillStyle = col; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ctx.createPattern(fibre(), 'repeat'); ctx.fillRect(0, 0, W, H);
    if (paper.img) { const b = F.bitmapNow(paper.img); if (b) ctx.drawImage(b, 0, 0, W, H); }
    else { ctx.strokeStyle = ctx.fillStyle = line; ctx.lineWidth = 1.6 * lw; d.draw(ctx, line, gap); }
    ctx.restore();
  };
  F.paperColor = p => p.c || (P[p.t] || P.branco).c;
  F.paperName = p => p.img ? (p.name || 'Modelo próprio') : (P[p.t] || P.branco).name;
})();
