/* Livros — capas: arte original gerada por código. cover = { m: motivo, c: [fundo, a, b, c, d], s: cor da lombada, img?, label? } */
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

  let weave; const linen = () => { if (weave) return weave; const c = F.cv(256, 256), x = c.getContext('2d'), d = x.createImageData(256, 256), r = U.rng(3); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const o = (j * 256 + i) * 4, v = ((i >> 1) + (j >> 1)) % 2 ? 1 : -1, n = v * .6 + (r() - .5) * 1.6; d.data[o] = d.data[o + 1] = d.data[o + 2] = n > 0 ? 255 : 0; d.data[o + 3] = Math.abs(n) * 13; } x.putImageData(d, 0, 0); return weave = c; };
  const SP = 92;                                                    // largura da fita da lombada, em px da textura
  F.drawCover = (cover, title) => {
    const c = F.cv(W, H), x = c.getContext('2d'), k = cover.c; x.fillStyle = k[0]; x.fillRect(0, 0, W, H);
    x.save(); x.beginPath(); x.rect(SP, 0, W, H); x.clip(); const im = cover.img && F.bitmapNow(cover.img);
    if (im) { const s = Math.max((W - SP) / im.width, H / im.height); x.drawImage(im, SP + (W - SP - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s); }
    else { x.translate(SP * .5, 0); (M[cover.m] || M.liso)[1](x, k, U.rng(7)); } x.restore();
    if (cover.label) { x.fillStyle = 'rgba(0,0,0,.16)'; x.beginPath(); x.roundRect(SP + 86, 186, W - SP - 166, 170, 10); x.fill(); x.fillStyle = '#f6f0e3'; x.beginPath(); x.roundRect(SP + 84, 180, W - SP - 166, 170, 10); x.fill(); x.strokeStyle = 'rgba(60,40,40,.28)'; x.lineWidth = 2; x.beginPath(); x.roundRect(SP + 96, 192, W - SP - 190, 146, 5); x.stroke(); let z = 46; x.fillStyle = '#332c38'; x.textAlign = 'center'; x.textBaseline = 'middle'; do x.font = `700 ${z}px Grotesk, system-ui, sans-serif`; while (x.measureText(title).width > W - SP - 220 && --z > 16); x.fillText(title, SP + (W - SP) / 2 + 1, 266); }
    x.fillStyle = cover.s; x.fillRect(0, 0, SP, H); x.fillStyle = x.createPattern(linen(), 'repeat'); x.fillRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, SP + 30, 0); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(.32, 'rgba(0,0,0,0)'); g.addColorStop(.42, 'rgba(0,0,0,.26)'); g.addColorStop(.5, 'rgba(255,255,255,.1)'); g.addColorStop(.6, 'rgba(0,0,0,0)'); g.addColorStop(.75, 'rgba(0,0,0,.0)'); g.addColorStop(.762, 'rgba(0,0,0,.24)'); g.addColorStop(.85, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, SP + 30, H);
    const e = x.createLinearGradient(W - 26, 0, W, 0); e.addColorStop(0, 'rgba(255,255,255,0)'); e.addColorStop(.7, 'rgba(255,255,255,.12)'); e.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = e; x.fillRect(W - 26, 0, 26, H); return c;
  };
  F.drawSpine = (cover, title) => {
    const c = F.cv(128, 960), x = c.getContext('2d'); x.fillStyle = cover.s; x.fillRect(0, 0, 128, 960); x.fillStyle = x.createPattern(linen(), 'repeat'); x.fillRect(0, 0, 128, 960);
    x.fillStyle = C.a(cover.c[1], .9); for (const y of [58, 72, 884, 898]) x.fillRect(0, y, 128, 5);
    x.save(); x.translate(64, 110); x.rotate(Math.PI / 2); let z = 52; x.textBaseline = 'middle'; x.fillStyle = C.lum(cover.s) > .55 ? '#2b2530' : '#fbf5ea'; do x.font = `700 ${z}px Grotesk, system-ui, sans-serif`; while (x.measureText(title).width > 740 && --z > 18); x.fillText(title, 0, 2); x.restore(); return c;
  };
  F.randomCover = () => { const k = Object.keys(M).slice(1), s = F.schemes[Math.random() * F.schemes.length | 0]; return { m: k[Math.random() * k.length | 0], c: [...s], s: s[2] }; };
})();
