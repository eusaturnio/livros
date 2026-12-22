/* Livros — instrumentos de desenho.
   Cada instrumento é um módulo registrado em F.brush.add(id, def) e traz o próprio mecanismo; para criar um novo basta registrar outro.

   Há dois motores:
   · 'tinta'  — geometria vetorial desenhada direto no canvas (canetas, marcadores, cerdas de nanquim);
   · 'campo'  — simulação por pixel: o gesto deposita material em um campo (cobertura, relevo, pigmento)
                e um "sombreador" próprio converte esse material em cor (grafite, cor, cera, aquarela, pintura).

   Traço = { t:'stroke', tool, size, op, int, tex, tip, seed, subs:[{ c, p:[x,y,pressão, ...] }] }  — sempre editável.  */
(function () {
  const F = window.Folha, U = F.u, { clamp, lerp, smooth } = U, TAU = Math.PI * 2;
  const B = F.brush = { all: {}, order: [], add(id, d) { d.id = id; this.all[id] = d; this.order.push(id); return d; } };

  /* percorre os pontos por curvas quadráticas e emite amostras a cada `gap` unidades; só depende do passado,
     por isso o traço ao vivo e o traço reconstruído são idênticos */
  class Walker {
    constructor(gap, emit) { this.gap = gap; this.emit = emit; this.n = 0; this.left = 0; this.dist = 0; }
    push(x, y, p) {
      if (++this.n === 1) { this.a = [x, y, p]; this.m = [x, y, p]; this.emit(x, y, p, 0, 0, true); return; }
      const a = this.a, m = [(a[0] + x) / 2, (a[1] + y) / 2, (a[2] + p) / 2]; this.curve(this.m, a, m); this.a = [x, y, p]; this.m = m;
    }
    end() { if (this.n > 1) this.curve(this.m, this.m, this.a); }
    curve(a, c, b) {
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) + Math.hypot(b[0] - c[0], b[1] - c[1]); if (L < 1e-3) return; const n = Math.max(2, Math.ceil(L / Math.min(3, this.gap))); let px = a[0], py = a[1], pp = a[2];
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t, x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], p = lerp(a[2], b[2], t), d = Math.hypot(x - px, y - py), an = Math.atan2(y - py, x - px); let q = this.gap - this.left;
        while (q <= d) { const k = q / d; this.emit(px + (x - px) * k, py + (y - py) * k, pp + (p - pp) * k, an, this.dist + q, false); q += this.gap; }
        this.left = d - (q - this.gap); this.dist += d; px = x; py = y; pp = p;
      }
    }
  }

  /* campo de material, em pixels da janela */
  class Field {
    constructor(w, h, ch) { this.w = w; this.h = h; this.a = new Float32Array(w * h); if (ch >= 2) this.b = new Float32Array(w * h); if (ch >= 4) this.c = new Uint8ClampedArray(w * h * 3); this.clean(); }
    clean() { this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1; this.y1 = -1; }
    mark(x0, y0, x1, y1) { if (x0 < this.x0) this.x0 = x0; if (y0 < this.y0) this.y0 = y0; if (x1 > this.x1) this.x1 = x1; if (y1 > this.y1) this.y1 = y1; }
    zero(x0, y0, x1, y1) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(this.w - 1, x1); y1 = Math.min(this.h - 1, y1); for (let y = y0; y <= y1; y++) { const i = y * this.w; this.a.fill(0, i + x0, i + x1 + 1); this.b && this.b.fill(0, i + x0, i + x1 + 1); } }
  }
  B.Field = Field;

  /* executor de um traço em uma janela { x, y, s, w, h } (unidades da página → px) */
  class Stroke {
    constructor(it, ctx, win, field) {
      const d = this.d = B.all[it.tool]; this.it = it; this.g = ctx; this.win = win; this.size = it.size; this.tex = it.tex ?? .6; this.int = it.int ?? .7; this.tip = it.tip || 0; this.rnd = U.rng(it.seed); this.s = win.s;
      if (d.motor === 'campo') { this.f = field || new Field(win.w, win.h, d.canais || 1); this.f.clean(); this.all = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 }; }
      else { ctx.setTransform(win.s, 0, 0, win.s, -win.x * win.s, -win.y * win.s); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
    }
    sub(c) { this.color = c; this.rgb = F.col.rgb(c); this.prev = null; this.d.begin && this.d.begin(this); this.w = new Walker(Math.max(.35, this.d.gap(this.size, this)), (x, y, p, a, dist, first) => { this.d.stamp(this, x, y, p, a, dist, first); this.prev = [x, y, p, a]; }); }
    push(x, y, p) { this.w.push(x, y, p); }
    endSub() { this.w.end(); this.d.end && this.d.end(this); }
    flush() {                                                       // converte em cor só a região que mudou
      const f = this.f; if (!f || f.x1 < 0) return; const x0 = Math.max(0, f.x0 - 1), y0 = Math.max(0, f.y0 - 1), x1 = Math.min(f.w - 1, f.x1 + 1), y1 = Math.min(f.h - 1, f.y1 + 1); f.clean(); if (x1 < x0 || y1 < y0) return;
      const im = new ImageData(x1 - x0 + 1, y1 - y0 + 1); this.d.shade(this, f, im.data, x0, y0, x1, y1); this.g.putImageData(im, x0, y0);
      const a = this.all; a.x0 = Math.min(a.x0, x0); a.y0 = Math.min(a.y0, y0); a.x1 = Math.max(a.x1, x1); a.y1 = Math.max(a.y1, y1);
    }
    release() { const a = this.all; if (this.f && a.x1 >= 0) this.f.zero(a.x0, a.y0, a.x1, a.y1); }
  }
  B.Stroke = Stroke;
  B.render = (it, ctx, win) => { const s = new Stroke(it, ctx, win); for (const u of it.subs) { s.sub(u.c); for (let i = 0; i < u.p.length; i += 3) s.push(u.p[i], u.p[i + 1], u.p[i + 2]); s.endSub(); } s.flush(); };

  /* ---------- peças reutilizáveis ---------- */
  // deposita material em disco, com queda suave; `k` = força
  const dab = (st, x, y, r, k, soft) => {
    const f = st.f, s = st.s, px = (x - st.win.x) * s - .5, py = (y - st.win.y) * s - .5; let R = r * s; if (R < .75) { k *= R / .75; R = .75; } const x0 = Math.max(0, Math.ceil(px - R - 1)), x1 = Math.min(f.w - 1, Math.floor(px + R + 1)), y0 = Math.max(0, Math.ceil(py - R - 1)), y1 = Math.min(f.h - 1, Math.floor(py + R + 1)); if (x1 < x0 || y1 < y0) return;
    const a = f.a, q = 1 / (R * R); for (let j = y0; j <= y1; j++) { const dy = j - py, o = j * f.w; for (let i = x0; i <= x1; i++) { const dx = i - px, d2 = dx * dx + dy * dy, e = R + .5 - Math.sqrt(d2); if (e <= 0) continue; const v = k * (e < 1 ? e : 1) * (1 - soft * Math.min(1, d2 * q)); a[o + i] += v * (1 - a[o + i]); } } f.mark(x0, y0, x1, y1);
  };
  const capsule = (g, a, b, r0, r1) => { const an = Math.atan2(b[1] - a[1], b[0] - a[0]), s = Math.sin(an), c = Math.cos(an); g.beginPath(); g.moveTo(a[0] - s * r0, a[1] + c * r0); g.lineTo(b[0] - s * r1, b[1] + c * r1); g.lineTo(b[0] + s * r1, b[1] - c * r1); g.lineTo(a[0] + s * r0, a[1] - c * r0); g.fill(); g.beginPath(); g.arc(b[0], b[1], r1, 0, TAU); g.fill(); };
  const nib = (g, a, b, nx, ny, thin) => { g.beginPath(); g.moveTo(a[0] - nx, a[1] - ny); g.lineTo(b[0] - nx, b[1] - ny); g.lineTo(b[0] + nx, b[1] + ny); g.lineTo(a[0] + nx, a[1] + ny); g.closePath(); g.lineWidth = thin; g.stroke(); g.fill(); };
  // varre a região, chamando o cálculo de alfa/cor de cada instrumento
  const scan = (st, f, x0, y0, x1, y1, fn) => { const k = 1 / st.s, ox = st.win.x, oy = st.win.y; let q = 0; for (let j = y0; j <= y1; j++) { const uy = oy + j * k, o = j * f.w; for (let i = x0; i <= x1; i++, q += 4) { const a = f.a[o + i]; if (a > .004) fn(q, o + i, a, ox + i * k, uy); } } };
  const T = F.tooth, N = F.cloud, S = F.samp;

  /* ============ 1. LÁPIS GRAFITE — grafite preso aos picos da trama do papel ============ */
  B.add('grafite', {
    nome: 'Lápis grafite', motor: 'campo', mix: 'multiply', alfa: 1, tam: [1, 40, 5], def: { op: 1, int: .62, tex: .65 }, pontas: ['HB', '2B', '6B', 'Deitado'], dinamica: 'leve', cor: '#3b3b41',
    gap: (z, st) => Math.max(.5, z * [.16, .16, .16, .1][st.tip]), raio: (z, tip) => z * (tip === 3 ? 2.6 : .8),
    stamp(st, x, y, p) { const t = st.tip, z = st.size, r = t === 3 ? z * (1.2 + 1.3 * p) : z * (.22 + .34 * p), k = st.int * (.24 + p * .95) * [.42, .6, .85, .17][t]; const j = z * .06; dab(st, x + (st.rnd() - .5) * j, y + (st.rnd() - .5) * j, r, k, t === 3 ? .95 : .6); },
    shade(st, f, d, x0, y0, x1, y1) { const [r, g, b] = st.rgb, tx = st.tex * 1.15, mx = [.8, .88, .95, .78][st.tip]; scan(st, f, x0, y0, x1, y1, (q, i, a, u, v) => { const t = S(T, u * 1.05, v * 1.05) * .8 + S(N, u * 5, v * 5) * .2, m = clamp((a * 1.55 + .1 - t * tx) / .55, 0, 1); d[q] = r; d[q + 1] = g; d[q + 2] = b; d[q + 3] = 255 * mx * m * (.55 + .45 * a); }); }
  });

  /* ============ 2. LÁPIS DE COR — camadas translúcidas, estrias e variação de matiz ============ */
  B.add('cor', {
    nome: 'Lápis de cor', motor: 'campo', mix: 'multiply', alfa: 1, tam: [2, 40, 8], def: { op: 1, int: .55, tex: .75 }, pontas: ['Apontado', 'Gasto', 'Lateral'], dinamica: 'leve', cor: '#d9553f',
    gap: z => Math.max(.6, z * .14), raio: (z, tip) => z * (tip === 2 ? 1.9 : .75),
    stamp(st, x, y, p) { const t = st.tip, z = st.size, r = z * [.2 + .24 * p, .34 + .22 * p, .9 + .8 * p][t]; dab(st, x + (st.rnd() - .5) * z * .1, y + (st.rnd() - .5) * z * .1, r, st.int * (.1 + .5 * p) * (t === 2 ? .34 : .9), .35); },
    shade(st, f, d, x0, y0, x1, y1) { const [r, g, b] = st.rgb, tx = st.tex; scan(st, f, x0, y0, x1, y1, (q, i, a, u, v) => { const t = S(T, u * .7, v * .7) * .6 + S(T, (u + v) * .22, (v - u) * 1.3) * .4, m = clamp((a * 1.35 + .1 - t * tx * 1.2) / .42, 0, 1), h = (S(N, u * 2.2, v * 2.2) - .5) * 34 * tx, w = (1 - m) * 26; d[q] = r + h + w; d[q + 1] = g + h * .5 + w; d[q + 2] = b - h * .4 + w; d[q + 3] = 255 * .86 * m * (.6 + .4 * a); }); }
  });

  /* ============ 3. GIZ DE CERA — massa opaca, granulada, falha nos vales e acumula em grumos ============ */
  B.add('cera', {
    nome: 'Lápis de cera', motor: 'campo', canais: 2, mix: 'source-over', alfa: 1, tam: [6, 70, 20], def: { op: 1, int: .62, tex: .7 }, pontas: ['Redonda', 'Quebrada', 'Lateral'], dinamica: 'leve', cor: '#e58a2f',
    gap: z => Math.max(.8, z * .09), raio: (z, tip) => z * (tip === 2 ? 1.5 : .62),
    stamp(st, x, y, p, an) { const z = st.size, t = st.tip; if (t === 2) { for (let k = -2; k <= 2; k++) dab(st, x + Math.cos(-.5) * k * z * .5, y + Math.sin(-.5) * k * z * .5, z * .34, st.int * (.08 + .2 * p), .1); return; } const n = t === 1 ? 3 : 1; for (let k = 0; k < n; k++) { const o = t === 1 ? .55 : .16; dab(st, x + (st.rnd() - .5) * z * o, y + (st.rnd() - .5) * z * o, z * (n > 1 ? .24 : .36 + .14 * p) * (.88 + st.rnd() * .24), st.int * (.1 + .34 * p), .15); } },
    shade(st, f, d, x0, y0, x1, y1) { const [r, g, b] = st.rgb, tx = st.tex; scan(st, f, x0, y0, x1, y1, (q, i, a, u, v) => { const t1 = S(T, u * .42, v * .42), t2 = S(T, u * .95 + 90, v * .95), t = t1 * .62 + t2 * .38, m = smooth(-.03, .13, a * 1.12 - t * tx * 1.12), l = (t2 - .5) * 44 * tx + (S(N, u * 3, v * 3) - .5) * 22 - (a > .8 ? (a - .8) * 90 * (t1 - .35) : 0); d[q] = r + l; d[q + 1] = g + l; d[q + 2] = b + l; d[q + 3] = 255 * .97 * m; }); }
  });

  /* ============ 4. ESFEROGRÁFICA — esfera que falha, engrossa com pressão e solta borrões ============ */
  B.add('esfero', {
    nome: 'Caneta esferográfica', motor: 'tinta', mix: 'multiply', alfa: 1, tam: [1, 8, 2.4], def: { op: 1, int: .75, tex: .5 }, pontas: ['Fina', 'Média', 'Falhando'], dinamica: 'media', cor: '#23419a',
    gap: z => 1.1, raio: z => z * 1.2, begin(st) { st.skip = 0; st.g.lineCap = 'butt'; },
    stamp(st, x, y, p, an, dist, first) {
      const g = st.g, z = st.size, w = z * ([.62, .85, .75][st.tip] + .45 * p), n = S(N, dist * .9 + st.it.seed % 512, 7), dry = st.tip === 2 ? .4 : .05 * st.tex; g.fillStyle = g.strokeStyle = st.color;
      if (first) { g.globalAlpha = .9; g.beginPath(); g.arc(x, y, w * .5, 0, TAU); g.fill(); return; } const a = st.prev; if (st.skip > 0) { st.skip--; g.globalAlpha = .16; } else { g.globalAlpha = clamp((.42 + .5 * st.int) * (.72 + .4 * n), 0, 1); if (n < dry && st.rnd() < .5) st.skip = 1 + st.rnd() * 5 | 0; }
      const ex = (x - a[0]) * .18, ey = (y - a[1]) * .18; g.lineWidth = w; g.beginPath(); g.moveTo(a[0] - ex, a[1] - ey); g.lineTo(x, y); g.stroke();
      if (st.rnd() < .0035 + .004 * st.tex) { g.globalAlpha = .85; g.beginPath(); g.ellipse(x, y, w * (.7 + st.rnd() * .4), w * .6, an, 0, TAU); g.fill(); } g.globalAlpha = 1;
    }
  });

  /* ============ 5. PONTA FINA — nanquim técnico: largura constante, 100% opaco ============ */
  B.add('fina', {
    nome: 'Caneta de ponta fina', motor: 'tinta', mix: 'source-over', alfa: 1, tam: [1, 14, 3.4], def: { op: 1, int: 1, tex: 0 }, pontas: ['Redonda', 'Tracejada', 'Pontilhada'], dinamica: 'fixa', cor: '#1d1c22',
    gap: () => 1.6, raio: z => z * .6,
    stamp(st, x, y, p, an, dist, first) { const g = st.g, z = st.size; g.strokeStyle = g.fillStyle = st.color; if (st.tip === 2) { const k = Math.floor(dist / (z * 2.6)); if (first || k !== st.k) { g.beginPath(); g.arc(x, y, z * .55, 0, TAU); g.fill(); st.k = k; } return; } if (st.tip === 1 && dist % (z * 6) > z * 3.4) return; g.lineWidth = z; g.beginPath(); const a = first ? [x, y] : st.prev; g.moveTo(a[0], a[1]); g.lineTo(x + (first ? .01 : 0), y); g.stroke(); }
  });

  /* ============ 6. TINTEIRO — rápido engrossa, devagar afina; a tinta varia de tom e empoça ============ */
  B.add('tinteiro', {
    nome: 'Caneta tinteiro', motor: 'tinta', mix: 'multiply', alfa: 1, tam: [2, 40, 9], def: { op: 1, int: .85, tex: .4 }, pontas: ['Flexível', 'Média', 'Extrafina'], dinamica: 'rapida', estab: .62, cor: '#1f2a44',
    gap: z => clamp(z * .1, .7, 1.6), raio: z => z * .75, begin(st) { st.r = 0; },
    stamp(st, x, y, p, an, dist, first) {
      const g = st.g, z = st.size, v = [[.09, .58], [.18, .3], [.08, .16]][st.tip], R = z * (v[0] + v[1] * p) * smooth(-z * .25, z * 1.4, dist); const r = first ? z * v[0] : st.r + (R - st.r) * .28;
      const pool = (1 - st.int) * 26 + (S(N, dist * .5 + st.it.seed % 512, 40) - .5) * 40 * st.tex, k = st.rgb; g.fillStyle = `rgb(${clamp(k[0] + pool, 0, 255) | 0},${clamp(k[1] + pool, 0, 255) | 0},${clamp(k[2] + pool * 1.25, 0, 255) | 0})`;
      if (first) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } else capsule(g, st.prev, [x, y], st.r, r); st.r = r;
    }
  });

  /* ============ 7. CALIGRAFIA — pena chata em ângulo fixo: a direção define o grosso e o fino ============ */
  B.add('caligrafia', {
    nome: 'Caneta de caligrafia', motor: 'tinta', mix: 'multiply', alfa: 1, tam: [4, 70, 18], def: { op: 1, int: .9, tex: .4 }, pontas: ['45°', '30°', '60°', 'Pincel chato 0°'], dinamica: 'media', estab: .5, cor: '#26222c',
    gap: z => clamp(z * .06, .7, 2), raio: z => z * .62,
    stamp(st, x, y, p, an, dist, first) {
      const g = st.g, a = -[Math.PI / 4, Math.PI / 6, Math.PI / 3, 0][st.tip], h = st.size * .5 * (.86 + .2 * p), nx = Math.cos(a) * h, ny = Math.sin(a) * h, e = (S(N, dist * .7 + st.it.seed % 512, 90) - .5) * 30 * st.tex + (1 - st.int) * 40, k = st.rgb;
      g.strokeStyle = g.fillStyle = `rgb(${clamp(k[0] + e, 0, 255) | 0},${clamp(k[1] + e, 0, 255) | 0},${clamp(k[2] + e, 0, 255) | 0})`; nib(g, first ? [x, y] : st.prev, [x, y], nx, ny, Math.max(.7, st.size * .07));
    }
  });

  /* ============ 8. MARCADOR — tinta translúcida, uniforme no traço, que escurece ao sobrepor ============ */
  B.add('marcador', {
    nome: 'Marcador', motor: 'tinta', mix: 'multiply', alfa: .8, tam: [4, 110, 26], def: { op: 1, int: .8, tex: .5 }, pontas: ['Chanfrada', 'Redonda', 'Pincel'], dinamica: 'media', cor: '#4f9d9a',
    gap: z => clamp(z * .05, .8, 3), raio: z => z * .66, begin(st) { st.str = Array.from({ length: 7 }, () => [st.rnd() * 1.8 - .9, .04 + st.rnd() * .09, st.rnd() * 400]); },
    stamp(st, x, y, p, an, dist, first) {
      const g = st.g, z = st.size, a = first ? [x, y, p] : st.prev, c = F.col.mix(st.color, '#ffffff', (1 - st.int) * .45); g.globalCompositeOperation = 'source-over'; g.strokeStyle = g.fillStyle = c; let nx, ny;
      if (st.tip === 0) { const q = -.95; nx = Math.cos(q) * z * .42; ny = Math.sin(q) * z * .42; nib(g, a, [x, y], nx, ny, z * .3); }
      else { const r = st.tip === 1 ? z * .5 : z * (.14 + .46 * p) * smooth(-z * .3, z, dist); const r0 = first ? r : st.r; capsule(g, a, [x, y], r0, r); st.r = r; nx = -Math.sin(an) * r; ny = Math.cos(an) * r; }
      if (first || !st.tex) return; g.globalCompositeOperation = 'source-atop'; g.lineCap = 'butt';           // estrias da ponta de feltro
      for (const [o, w, ph] of st.str) { const v = S(N, dist * .35 + ph, ph) - .5; g.strokeStyle = v > 0 ? `rgba(0,0,0,${v * .1 * st.tex})` : `rgba(255,255,255,${-v * .26 * st.tex})`; g.lineWidth = z * w; g.beginPath(); g.moveTo(a[0] + nx * o, a[1] + ny * o); g.lineTo(x + nx * o, y + ny * o); g.stroke(); } g.lineCap = 'round'; g.globalCompositeOperation = 'source-over';
    }
  });

  /* ============ 9. MARCA-TEXTO — faixa fluorescente reta, transparente, deixa o texto legível ============ */
  B.add('marcatexto', {
    nome: 'Marca-texto', motor: 'tinta', mix: 'multiply', alfa: .62, tam: [10, 90, 34], def: { op: 1, int: .8, tex: .3 }, pontas: ['Chanfrada', 'Redonda'], dinamica: 'fixa', estab: .6, cor: '#f6e73c',
    gap: z => 2, raio: z => z * .6,
    stamp(st, x, y, p, an, dist, first) { const g = st.g, z = st.size, a = first ? [x, y] : st.prev, [h, s, v] = F.col.hsv(st.color); g.strokeStyle = g.fillStyle = F.col.fromHsv(h, Math.min(1, s * (.55 + .6 * st.int)), Math.min(1, v + .12)); if (st.tip === 1) { g.lineWidth = z; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(x + .01, y); g.stroke(); } else { g.lineJoin = 'miter'; nib(g, a, [x, y], z * .07, -z * .47, z * .06); } }
  });

  /* ============ 10. PINCEL — cerdas independentes, cada uma com sua carga de tinta que vai secando ============ */
  B.add('pincel', {
    nome: 'Pincel', motor: 'tinta', mix: 'source-over', alfa: 1, tam: [6, 120, 34], def: { op: 1, int: .7, tex: .55 }, pontas: ['Cheio', 'Seco', 'Fino'], dinamica: 'rapida', estab: .5, cor: '#22212b',
    gap: z => clamp(z * .05, 1, 3), raio: z => z * .66,
    begin(st) { const n = clamp(st.size * [1.5, 1.1, .8][st.tip] | 0, 14, 90); st.h = Array.from({ length: n }, () => { const q = st.rnd() * TAU, r = Math.sqrt(st.rnd()); return { x: Math.cos(q) * r, y: Math.sin(q) * r, w: .5 + st.rnd(), l: .25 + st.rnd(), ph: st.rnd() * 500, px: 0, py: 0 }; }); st.sp = .1; },
    stamp(st, x, y, p, an, dist, first) {
      const g = st.g, z = st.size, R = z * .5 * [.22 + .95 * p, .4 + .75 * p, .06 + .5 * p][st.tip] * smooth(-z * .15, z * .8, dist); st.sp = first ? R * .5 : lerp(st.sp, R, .22); const n = st.h.length, w = Math.max(.6, z / Math.sqrt(n) * .5), life = z * (14 + 60 * st.int) * [1, .4, 1.2][st.tip];
      g.strokeStyle = st.color; g.fillStyle = st.color; g.beginPath(); let c = 0;
      for (const b of st.h) { const bx = x + b.x * st.sp, by = y + b.y * st.sp; if (!first) { const dry = dist / (life * b.l) + (st.tip === 1 ? .62 : 0), k = S(N, dist * .45 + b.ph, b.ph) + (S(T, bx * .6, by * .6) - .5) * .5 * st.tex; if (k > (dry - .35) * .8 * (st.tex * 1.4 + .25)) { g.moveTo(b.px, b.py); g.lineTo(bx, by); c++; } } b.px = bx; b.py = by; }
      g.lineWidth = w * (.6 + .8 * Math.min(1, st.sp / (z * .4))); g.globalAlpha = .93; if (c) g.stroke(); g.globalAlpha = 1; if (first) { g.beginPath(); g.arc(x, y, st.sp * .8, 0, TAU); g.fill(); }
    }
  });

  /* ============ 11. AQUARELA — água e pigmento: borda que escurece, granulação e cores que se fundem úmidas ============ */
  B.add('aquarela', {
    nome: 'Aquarela', motor: 'campo', canais: 4, umida: true, mix: 'multiply', alfa: 1, tam: [14, 260, 84], def: { op: 1, int: .5, tex: .6 }, pontas: ['Molhada', 'Aguada', 'Seca'], dinamica: 'media', estab: .45, escala: 1.6, cor: '#4a90a4',
    gap: z => Math.max(1.4, z * .07), raio: z => z * .72,
    stamp(st, x, y, p) {
      const z = st.size, r = z * .5 * (.68 + .5 * p) * (.93 + st.rnd() * .14), s = st.s, f = st.f, jx = x + (st.rnd() - .5) * z * .07, jy = y + (st.rnd() - .5) * z * .07, px = (jx - st.win.x) * s, py = (jy - st.win.y) * s, R = r * s * 1.18, x0 = Math.max(0, Math.ceil(px - R)), x1 = Math.min(f.w - 1, Math.floor(px + R)), y0 = Math.max(0, Math.ceil(py - R)), y1 = Math.min(f.h - 1, Math.floor(py + R)); if (x1 < x0 || y1 < y0) return;
      const [cr, cg, cb] = st.rgb, A = f.a, W = f.b, C = f.c, iR = 1 / (R * R), wet = [.17, .24, .15][st.tip];
      for (let j = y0; j <= y1; j++) { const dy = j - py, o = j * f.w; for (let i = x0; i <= x1; i++) { const dx = i - px, d = 1 - (dx * dx + dy * dy) * iR; if (d <= 0) continue; const k = d * d * (3 - 2 * d) * wet, n = o + i, a = A[n], c = n * 3; A[n] = a + k * (1 - a); W[n] += k * .1;           // W: quanto pigmento se acumulou
        if (a < .02) { C[c] = cr; C[c + 1] = cg; C[c + 2] = cb; } else { const m = k * .85; C[c] += (cr - C[c]) * m; C[c + 1] += (cg - C[c + 1]) * m; C[c + 2] += (cb - C[c + 2]) * m; } } }
      f.mark(x0, y0, x1, y1);
    },
    shade(st, f, d, x0, y0, x1, y1) {
      const tx = st.tex, it = .3 + st.int * .95, w = st.tip === 1, dry = st.tip === 2, C = f.c, W = f.b;
      scan(st, f, x0, y0, x1, y1, (q, i, a, u, v) => {
        const n = S(N, u * .62, v * .62) * .55 + S(N, u * 2.3 + 60, v * 2.3) * .3 + S(T, u * .5, v * .5) * .15, h = a + (n - .5) * (w ? .3 : .52) * (.35 + tx), e0 = .3, body = smooth(e0, e0 + (w ? .3 : .055), h); if (body <= 0) return;
        const rim = 1 - smooth(e0 + .02, e0 + .3, h), pool = S(N, u * .34 + 130, v * .34 + 40), g = S(T, u * .62, v * .62) - .5; let al = body * it * (.3 + .3 * pool * (.4 + tx) + .16 * Math.min(1, W[i]) + (w ? .02 : .3) * rim * rim + g * .13 * tx); if (dry) al *= smooth(-.1, .2, a * 1.05 - S(T, u * .5, v * .5) * tx);
        const c = i * 3, k = (pool - .5) * 16; d[q] = C[c] + k; d[q + 1] = C[c + 1] + k * .4; d[q + 2] = C[c + 2] - k; d[q + 3] = 255 * clamp(al, 0, .97);
      });
    }
  });

  /* ============ 12. PINTURA — massa opaca com relevo: sulcos das cerdas recebem luz ============ */
  B.add('pintura', {
    nome: 'Pincel de pintura', motor: 'campo', canais: 2, mix: 'source-over', alfa: 1, tam: [10, 200, 54], def: { op: 1, int: .7, tex: .6 }, pontas: ['Chato', 'Redondo', 'Leque'], dinamica: 'media', estab: .45, escala: 2, cor: '#c9503c',
    gap: z => Math.max(1.2, z * .045), raio: z => z * .62,
    begin(st) { const r = st.rnd, P = st.pr = new Float32Array(66); let v = r(); for (let i = 0; i < 66; i++) { v = v * .35 + r() * .65; P[i] = v; } st.an = null; },
    stamp(st, x, y, p, an, dist, first) {
      if (first) { st.p0 = [x, y, p]; return; } if (st.an == null) st.an = an; else { let q = an - st.an; q = Math.atan2(Math.sin(q), Math.cos(q)); st.an += q * .16; }
      const f = st.f, s = st.s, z = st.size, R = z * .5 * (.82 + .24 * p) * s, F2 = [.2, .85, .3][st.tip], L = R * F2, px = (x - st.win.x) * s, py = (y - st.win.y) * s, c = Math.cos(st.an), n = Math.sin(st.an), E = Math.ceil(R + 1), x0 = Math.max(0, px - E | 0), x1 = Math.min(f.w - 1, px + E | 0), y0 = Math.max(0, py - E | 0), y1 = Math.min(f.h - 1, py + E | 0); if (x1 < x0 || y1 < y0) return;
      const A = f.a, H = f.b, P = st.pr, dry = clamp((dist / (z * (6 + st.int * 40)) - .25) * .9, 0, st.tip === 2 ? .9 : .72) + (st.tip === 2 ? .3 : 0);
      for (let j = y0; j <= y1; j++) { const dy = j - py, o = j * f.w; for (let i = x0; i <= x1; i++) { const dx = i - px, u = (dx * c + dy * n) / L, v = (-dx * n + dy * c) / R, e = 1 - (st.tip === 0 ? Math.max(u * u, v * v) : u * u + v * v); if (e <= 0) continue; const b = (v * .5 + .5) * 64, k = b | 0, h = P[k] + (P[k + 1] - P[k]) * (b - k), sw = S(N, dist * .16 + h * 90, v * 60 + 200); const m = Math.min(1, e * R * .13) * smooth(dry - .16, dry + .06, h * .75 + sw * .32), t = o + i; if (m > A[t]) A[t] = m; else A[t] += (1 - A[t]) * m * .06; H[t] += (h * .8 + sw * .4 - H[t]) * .5 * m; } } f.mark(x0, y0, x1, y1);
    },
    end(st) { if (st.p0 && st.an == null) { st.an = -.4; this.stamp(st, ...st.p0, -.4, .01, false); } },
    shade(st, f, d, x0, y0, x1, y1) { const [r, g, b] = st.rgb, H = f.b, w = f.w, tx = st.tex, m = f.w * f.h; scan(st, f, x0, y0, x1, y1, (q, i, a, u, v) => { const l = i > w && i < m - w ? ((H[i + 1] - H[i - 1]) * .55 + (H[i + w] - H[i - w]) * .85) : 0, k = clamp(-l * 230 * tx, -52, 60) + (H[i] - .55) * 34 * tx + (S(N, u * .9, v * .9) - .5) * 14; d[q] = r + k; d[q + 1] = g + k; d[q + 2] = b + k; d[q + 3] = 255 * Math.min(1, a * 1.15); }); }
  });
})();
