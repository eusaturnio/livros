/* Livros — cena 3D (Three.js): livros, abertura, leque de folhas, virada com curvatura e aproximação até o editor.
   Geometria: caderno fechado = duas capas + lombada + miolo. Aberto = folhas independentes presas na lombada.
   A folha j tem na frente a metade direita da página j-1 e no verso a metade esquerda da página j. */
(function () {
  const F = window.Folha, U = F.u, T = THREE, { clamp, lerp, smooth } = U;
  const PW = 2, PH = 3, BW = 2.06, BH = 3.12, FOV = 26, TAN = Math.tan(FOV / 2 * Math.PI / 180), HALF = Math.PI / 2;
  const S = F.scene = { mode: 'library', view: 'row', scroll: 0, target: 0, pos: 0, books: [], open: 0, flat: 0, cur: null, dirty: true };
  let R, sc, cam, sun, wallMat, cvs, W = 1, H = 1, last = 0, running = false;
  const objs = new Map(), leaves = new Map(), texs = new Map();
  S.lift = 0; S.exit = 0; S.rowY = 0; S.rowYT = 0;

  /* ---------- texturas e materiais (cores em sRGB direto, para casar com o editor em DOM) ---------- */
  T.ColorManagement.enabled = false;
  const mkTex = c => { const t = new T.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
  const plain = (r, g, b) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
  const WHITE = plain(246, 243, 238), GLS = 'varying vec3 vN;varying vec2 vU;varying vec3 vP;';
  const bookMat = (map, kind) => new T.ShaderMaterial({
    shadowSide: T.DoubleSide, uniforms: { map: { value: map }, kind: { value: kind }, th: { value: 1 } },
    vertexShader: GLS + 'void main(){vN=normalize(mat3(modelMatrix)*normal);vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: GLS + `uniform sampler2D map;uniform float kind,th;
      void main(){vec3 n=normalize(vN),L=normalize(vec3(-.35,.55,.76));float d=max(dot(n,L),0.);vec3 c;
        if(kind>.5){float z=vP.z*th*46.;float l=.5+.5*sin(z*6.283);c=mix(vec3(.79,.77,.76),vec3(.97,.95,.92),smoothstep(.12,.6,l));c*=.9+.1*sin(z*1.7+vP.y*2.);}
        else c=texture2D(map,vU).rgb;
        float sh=.6+.51*d;vec3 h=normalize(L+vec3(0.,0.,1.));sh+=pow(max(dot(n,h),0.),26.)*.05*(1.-step(.5,kind));
        gl_FragColor=vec4(c*sh,1.);}`
  });
  const leafMat = () => new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { tA: { value: WHITE }, tB: { value: WHITE }, uA: { value: new T.Vector2(.5, .5) }, uB: { value: new T.Vector2(.5, -.5) }, amt: { value: 1 }, dim: { value: 0 }, shE: { value: 0 }, shK: { value: 0 }, rim: { value: 0 }, big: { value: 0 }, cc: { value: new T.Color() } },
    vertexShader: GLS + 'void main(){vN=normal;vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: GLS + `uniform sampler2D tA,tB;uniform vec2 uA,uB;uniform float amt,dim,shE,shK,rim,big;uniform vec3 cc;
      void main(){bool f=gl_FrontFacing;vec3 n=normalize(vN);if(!f)n=-n;vec2 q=f?uA:uB;vec2 uv=vec2(q.x+q.y*vU.x,vU.y);
        vec2 mq=vec2(vU.x*1.03,(vU.y-.5)*1.04+.5);bool in_=(big>.5&&!f)||(big<-.5&&f);
        if(in_)uv=vec2(q.x+q.y*min(mq.x,1.),clamp(mq.y,0.,1.));
        vec3 c=f?texture2D(tA,uv).rgb:texture2D(tB,uv).rgb;
        if(in_){vec2 k=vec2(1.-mq.x,.5-abs(mq.y-.5))*vec2(2.,3.);float r=.03;vec2 g=max(vec2(r)-k,0.);float o=step(r,length(g))+step(k.x,0.)+step(k.y,0.);c=mix(c,cc,min(o,1.));}vec3 L=normalize(vec3(-.42,.34,.84));
        float d=dot(n,L)/L.z;float s=mix(1.,clamp(.5+.5*d,.52,1.03),amt);
        s*=1.-amt*.15*exp(-vU.x*9.)-amt*.05*exp(-vU.x*2.4);
        s*=1.-dim;
        s*=1.-rim*.34*exp(-max(vU.x-.83,0.)*26.);
        s*=1.-shK*(1.-smoothstep(shE-.34,shE+.2,vU.x));
        gl_FragColor=vec4(c*s,1.);}`
  });

  /* ---------- geometria ---------- */
  const roundShape = (w, h, r) => { const s = new T.Shape(), y = h / 2; s.moveTo(0, -y); s.lineTo(w - r, -y); s.absarc(w - r, -y + r, r, -HALF, 0, false); s.lineTo(w, y - r); s.absarc(w - r, y - r, r, 0, HALF, false); s.lineTo(0, y); s.closePath(); return s; };
  const extr = (w, h, r, d, bev) => { const g = new T.ExtrudeGeometry(roundShape(w, h, r), { depth: d, bevelEnabled: !!bev, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3, curveSegments: 10 }), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, clamp(p.getX(i) / w, .002, .998), clamp(p.getY(i) / h + .5, .002, .998)); return g; };
  let boardG, blockG, spineG;
  const BT = .05;
  function geoms() {
    boardG = extr(BW, BH, .034, BT - .028, .008); boardG.translate(0, 0, .014);
    blockG = extr(PW - .02, PH - .02, .02, 1, 0); blockG.translate(.02, 0, -.5);
    spineG = new T.CylinderGeometry(.5, .5, BH, 20, 1, false, Math.PI, Math.PI); spineG.scale(.035, 1, 1);
    const uv = spineG.attributes.uv, p = spineG.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, clamp(p.getZ(i) + .5, .01, .99), p.getY(i) / BH + .5);
  }
  const thick = n => .13 + Math.min(n, 320) * .0021;

  /* ---------- livro fechado: a altura segue a proporção da própria capa ---------- */
  const ratio = b => F.coverH(b.cover) / F.CW * BW / BH;
  function makeBook(b) {
    const g = new T.Group(), inner = new T.Group(); inner.position.x = -BW / 2; g.add(inner);
    const tc = mkTex(F.drawCover(b.cover)), ts = mkTex(F.drawSpine(b.cover, b.title, b.author)), tb = plain(...F.col.rgb(F.col.mix(b.cover.c[0], '#000000', .06)));
    const mc = bookMat(tc, 0), mb = bookMat(tb, 0), ms = bookMat(ts, 0), mp = bookMat(WHITE, 1);
    const f = new T.Mesh(boardG, mc), k = new T.Mesh(boardG, mb), s = new T.Mesh(spineG, ms), p = new T.Mesh(blockG, mp);
    for (const m of [f, k, s, p]) { m.castShadow = true; m.userData.book = b.id; inner.add(m); }
    const o = { b, g, f, k, s, p, tc, ts, tb, mc, ms, mb, mp, x: 0, y: -6, z: 0, ry: 0, rx: 0, sc: .8, ar: ratio(b) }; sizeBook(o); sc.add(g); return o;
  }
  const sizeBook = o => { const t = o.t = thick(o.b.pages.length); o.p.scale.z = t; o.mp.uniforms.th.value = t; o.f.position.z = t / 2; o.k.position.z = -t / 2 - BT; o.s.scale.z = t + BT * 2 - .005; o.s.position.x = .004; };
  const freeBook = o => { sc.remove(o.g); for (const t of [o.tc, o.ts, o.tb]) t.dispose(); for (const m of [o.mc, o.ms, o.mb, o.mp]) m.dispose(); };
  S.refresh = b => {                                                 // capa, título ou número de páginas mudou
    const o = objs.get(b.id); if (!o) return; o.b = b; o.ar = ratio(b); sizeBook(o);
    const up = (k, m, t) => { o[k].dispose(); o[k] = t; m.uniforms.map.value = t; }; up('tc', o.mc, mkTex(F.drawCover(b.cover))); up('ts', o.ms, mkTex(F.drawSpine(b.cover, b.title, b.author))); up('tb', o.mb, plain(...F.col.rgb(F.col.mix(b.cover.c[0], '#000000', .06)))); S.dirty = true;
  };
  /* só os livros próximos do centro existem em 3D; os outros são criados ao se aproximar */
  const NEAR = 9, born = (b, i, list) => { const o = makeBook(b), p = place(i, list); objs.set(b.id, o); Object.assign(o, { x: p.x, y: p.y, z: p.z, ry: p.ry, rx: p.rx, sc: p.sc }); if (!F.bitmapNow(b.cover.img)) F.bitmap(b.cover.img).then(() => S.refresh(b)); return o; };
  S.setBooks = list => {
    const keep = new Set(list.map(b => b.id)); for (const [id, o] of objs) if (!keep.has(id)) { freeBook(o); objs.delete(id); }
    list.forEach(b => { const o = objs.get(b.id); if (o) { o.b = b; o.ar = ratio(b); sizeBook(o); } });
    S.books = list; S.target = clamp(S.target, 0, Math.max(0, list.length - 1)); S.dirty = true;
  };
  S.snap = () => { S.scroll = S.target; S.books.forEach((b, i) => { if (Math.abs(i - S.scroll) > NEAR) return; const o = objs.get(b.id) || born(b, i, S.books), p = place(i); Object.assign(o, { x: p.x, y: p.y, z: p.z, ry: p.ry, rx: p.rx, sc: p.sc }); apply(o); }); S.renderNow(); };
  S.focused = () => S.books[Math.round(clamp(S.target, 0, S.books.length - 1))];
  S.focus = i => { S.target = clamp(i, 0, S.books.length - 1); if (S.view === 'table') { const { cols, rh } = tableDims(); S.rowYT = clamp((i / cols | 0) * rh - rh * .4, 0, tableMax()); } S.dirty = true; };

  /* ---------- organizações da biblioteca ---------- */
  const viewH = () => { const a = W / H; if (S.view === 'row' && rowVH) return rowVH; return Math.max(S.view === 'table' ? 8.2 : 7.1, (S.view === 'table' ? 5.2 : 3.9) / a); };
  /* fileira: o livro da frente ocupa o espaço que sobra entre o topo e a legenda, qualquer que seja o tamanho da tela.
     Recebe em pixels o topo livre, a base livre (barra de ícones) e a altura da legenda; devolve onde o livro termina */
  let rowVH = 0, rowCY = -.24; const ZF = 2.1, base = () => Math.max(7.1, 3.9 / (W / H));
  S.fit = (top, bot, cap, gap = 16) => {
    const ar = Math.max(.9, ...S.books.map(ratio)), full = BH * .95 * ar, zt = ZF * 2 * TAN, h = clamp(Math.min(full / (base() - zt) * H, bot - top - cap - gap), 90, H), V = full * H / h, y0 = top + Math.max(0, (bot - top - cap - gap - h) / 2), mid = y0 + h / 2, yb = -.08 - BH * .95 / 2 + full / 2;
    const vh = V + zt, cy = yb - (H / 2 - mid) * V / H; if (Math.abs(vh - rowVH) + Math.abs(cy - rowCY) > .001) { rowVH = vh; rowCY = cy; S.dirty = true; } return y0 + h;
  };
  const viewW = () => viewH() * W / H;
  function tableDims() { const vw = viewW() * .9, cols = Math.max(2, Math.min(7, Math.floor(vw / 2.55))); return { cols, cw: vw / cols, rh: 3.55 }; }
  const tableMax = () => { const { cols, rh } = tableDims(); return Math.max(0, Math.ceil(S.books.length / cols) * rh - viewH() + 2.2); };
  function place(i, list = S.books) {
    const o = i - S.scroll, f = smooth(0, 1, 1 - Math.abs(o)), sg = clamp(o, -1, 1);
    if (S.view === 'table') {
      const { cols, cw, rh } = tableDims(), c = i % cols, r = i / cols | 0, sel = i === Math.round(S.target) ? 1 : 0;
      return { x: (c - (Math.min(cols, Math.max(list.length, 1)) - 1) / 2) * cw, y: viewH() / 2 - 2.75 - r * rh + S.rowY, z: sel * .35, ry: 0, rx: -.07, sc: .8 };
    }
    if (S.view === 'shelf') {
      const w = k => Math.max(.3, thick(list[k].pages.length)) * 1.06 + .16; let x = 0; const at = p => { let a = 0; const n = Math.floor(p); for (let k = 0; k < n; k++) a += (w(k) + w(k + 1 < list.length ? k + 1 : k)) / 2; if (n < list.length - 1) a += (w(n) + w(n + 1)) / 2 * (p - n); return a; };
      x = at(i) - at(clamp(S.scroll, 0, Math.max(0, list.length - 1))); return { x: x + sg * 1.42, y: -.25, z: lerp(-1.02, 1.1, f), ry: lerp(HALF, .5, f), rx: 0, sc: 1.04 };
    }
    return { x: o * 2.42 + sg * .42, y: -.28 + .2 * f, z: 1.9 * f, ry: 0, rx: -.1, sc: .95 };
  }

  /* ---------- folhas do caderno aberto ---------- */
  const NX = 22, RC = .03, rowsY = (() => { const a = []; for (let i = 0; i <= 6; i++) a.push(RC * (1 - Math.cos(i / 6 * HALF))); const top = a.map(v => PH - v).reverse(); return [...a, PH * .3, PH * .5, PH * .7, ...top]; })();
  function leafGeo() { const g = new T.BufferGeometry(), n = (NX + 1) * rowsY.length, idx = []; for (let r = 0; r < rowsY.length - 1; r++) for (let c = 0; c < NX; c++) { const a = r * (NX + 1) + c; idx.push(a, a + 1, a + NX + 2, a, a + NX + 2, a + NX + 1); } g.setIndex(idx); for (const [k, z] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * z), z)); g.boundingSphere = new T.Sphere(new T.Vector3(), 20); return g; }
  function shapeLeaf(m, hx, hz, th, curl, twist, big) {
    const g = m.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, Q = g.attributes.uv.array; const kx = 1 + (BW / PW - 1) * big - .02 * S.flat * !!big, ky = 1 + (BH / PH - 1) * big - .02 * S.flat * !!big; let q = 0;
    for (const y0 of rowsY) {
      const e = Math.max(RC - y0, RC - (PH - y0), 0), len = (PW - (RC - Math.sqrt(Math.max(0, RC * RC - e * e)))) * kx, y = (y0 - PH / 2) * ky, tw = twist * (.5 - y0 / PH); let x = hx, z = hz, ds = len / NX;
      for (let c = 0; c <= NX; c++) {
        const s = c / NX, a = th + curl * (Math.pow(s, .8) - .42) + tw * s, i = q * 3, u = c * ds / (PW * kx);
        P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = -Math.sin(a); N[i + 1] = 0; N[i + 2] = Math.cos(a); Q[q * 2] = u; Q[q * 2 + 1] = y0 / PH; q++;
        const am = th + curl * (Math.pow((c + .5) / NX, .8) - .42) + tw * s; x += Math.cos(am) * ds; z += Math.sin(am) * ds;
      }
    }
    for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true;
  }
  const getLeaf = j => {
    let m = leaves.get(j); if (m) return m; const N = S.cur.b.pages.length; m = new T.Mesh(leafGeo(), leafMat()); m.castShadow = true; m.userData.leaf = j; m.frustumCulled = false; const u = m.material.uniforms;
    u.cc.value.set(F.col.mix(S.cur.b.cover.s, S.cur.b.cover.c[0], .15)); u.big.value = j === 0 ? 1 : j === N ? -1 : 0; if (j === 0) { u.tA.value = S.cur.tc; u.uA.value.set(0, 1); } if (j === N) { u.tB.value = S.cur.tb; u.uB.value.set(1, -1); }
    sc.add(m); leaves.set(j, m); return m;
  };
  const clearLeaves = () => { for (const m of leaves.values()) { sc.remove(m); m.geometry.dispose(); m.material.dispose(); } leaves.clear(); for (const t of texs.values()) t.t && t.t.dispose(); texs.clear(); };
  S.pageCanvas = null;                                               // (id) => Promise<canvas>, fornecido pelo app
  const texOf = i => {
    const id = S.cur.b.pages[i]; if (id == null) return WHITE; let e = texs.get(id);
    if (!e) { e = { t: null }; texs.set(id, e); S.pageCanvas(id).then(c => { if (texs.get(id) !== e || e.t) return; e.t = mkTex(c); S.dirty = true; }).catch(() => { }); } return e.t || WHITE;
  };
  const prune = () => { if (texs.size < 40) return; const ids = S.cur.b.pages, c = Math.round(S.pos), near = new Set(ids.slice(Math.max(0, c - 14), c + 15)); for (const [id, e] of texs) if (!near.has(id)) { e.t && e.t.dispose(); texs.delete(id); } };
  S.dropTextures = () => { for (const e of texs.values()) e.t && e.t.dispose(); texs.clear(); S.dirty = true; };
  S.setPageTexture = (id, c) => { const e = texs.get(id); if (e && e.t) e.t.dispose(); texs.set(id, { t: mkTex(c) }); S.dirty = true; };
  S.dropPageTexture = id => { const e = texs.get(id); if (e?.t) e.t.dispose(); texs.delete(id); S.dirty = true; };
  S.pagesChanged = pos => { for (const m of leaves.values()) { sc.remove(m); m.geometry.dispose(); m.material.dispose(); } leaves.clear(); if (S.cur) { sizeBook(S.cur); S.pos = clamp(pos ?? S.pos, 0, S.cur.b.pages.length - 1); } S.dirty = true; };

  const SEE = 8, A0 = .235;
  function layLeaves() {
    prune();
    const N = S.cur.b.pages.length, o = S.open, fl = S.flat, c0 = S.pos + .5, near = new Set(), t = S.cur.t; let fp = -1;
    for (let j = 0; j <= N; j++) { const u = j - c0; if (Math.abs(u) - .5 < SEE || j === 0 || j === N) near.add(j); }
    for (const [j, m] of leaves) if (!near.has(j)) { sc.remove(m); m.geometry.dispose(); m.material.dispose(); leaves.delete(j); }
    const far = Math.max(1, Math.min(SEE + .5, Math.max(c0, N - c0)));
    // folha em movimento, para a sombra que ela projeta nas vizinhas
    for (const j of near) { const u = j - c0; if (Math.abs(u) < .499) fp = .5 - u; }
    for (const j of near) {
      const m = getLeaf(j), u = j - c0, a = Math.abs(u), side = u < 0 ? -1 : 1, d = Math.max(0, a - .5), dc = Math.min(d, SEE + .15), big = j === 0 || j === N, un = m.material.uniforms;
      const al = A0 * Math.exp(-dc * .3) * (1 - fl); let th, hx, hz, curl = 0, tw = 0;
      if (a < .5) { const p = .5 - u, base = A0 * (1 - fl); th = base + (Math.PI - 2 * base) * p; hx = 0; hz = .001; curl = Math.sin(p * Math.PI * 2) * (big ? .12 : 1.2) + Math.sin(p * Math.PI) * (big ? 0 : .16) * (p < .5 ? 1 : -1); tw = big ? 0 : Math.sin(p * Math.PI) * .22; }
      else { const g = d < 1 ? smooth(.5, 1, d) : dc; th = side > 0 ? al : Math.PI - al; hx = side * (.36 * g - .008 * g * g + (big ? .17 * Math.min(1, g) : 0)) * (1 - fl); hz = -.46 * g - (big ? .02 : .004 * d); }
      // fechado: todas as folhas apontam para a câmera, empilhadas na espessura do miolo
      const fs = Math.max(.5, Math.min(SEE + .5, side < 0 ? c0 : N - c0)), rel = clamp(a / fs, 0, 1), e = clamp(o * 1.75 - .75 * (1 - rel), 0, 1), ee = F.ease.io(e);
      const hc = (clamp(u / (far * 2), -.5, .5)) * t * (big ? 1.12 : .92);
      th = lerp(HALF, th, ee); hx = lerp(hc, hx, ee); hz = lerp(0, hz, ee) + lerp(-1.02, 0, F.ease.sine(o)); curl = curl * ee - Math.sin(ee * Math.PI) * .5 * side * (big ? 0 : 1);
      shapeLeaf(m, hx, hz, th, curl, tw * ee, big ? 1.001 - S.flat : 0);
      un.amt.value = (1 - fl * (a < .5 ? .25 : 1)) * lerp(big ? 1 : .2, 1, ee); un.dim.value = Math.min(.2, dc * .026) * ee; un.rim.value = smooth(.3, 1, d) * ee * (1 - fl);
      if (j > 0) un.tA.value = texOf(j - 1); if (j < N) un.tB.value = texOf(j);
      un.shK.value = 0; if (fp >= 0 && a > .5 && a < 1.6) { const onR = fp < .5; if ((onR && side > 0) || (!onR && side < 0)) { const an = Math.PI * fp; un.shE.value = Math.abs(Math.cos(an)) * .95 + .12; un.shK.value = .36 * Math.sin(an); } else { un.shE.value = .3; un.shK.value = .14 * Math.sin(Math.PI * fp); } }
    }
  }

  let shade = .3; S.look = dark => { if (!wallMat) return; wallMat.color.set(dark ? 0x000000 : 0x4c4c68); shade = dark ? .55 : .32; S.plank(dark ? '#35353b' : '#e3e3ea'); S.dirty = true; };
  /* ---------- câmera ---------- */
  const bookVH = () => Math.max(6.5, 5.15 / (W / H)), BOOKY = .12;
  function pose() {
    wallMat.opacity = shade * (1 - S.flat); const e = S.lift; let vh = lerp(viewH(), bookVH(), e), cx = 0, cy = S.view === 'table' && !S.lift ? 0 : S.view === 'row' ? lerp(rowCY, -.24, e) : -.24;
    let D = vh / (2 * TAN); if (S.flat > 0 && S.rect) { const r = S.rect, wpp = PH / r.h, Df = wpp * H / (2 * TAN), k = S.flat; const X = -(r.x + r.w / 2 - W / 2) * wpp, Y = (r.y + r.h / 2 - H / 2) * wpp + BOOKY; D = Math.exp(lerp(Math.log(D), Math.log(Df), k)); cx = lerp(0, X, k); cy = lerp(0, Y, k); }
    cam.position.set(cx, cy, D); cam.updateMatrixWorld();
  }
  S.project = (x, y, z) => { const v = new T.Vector3(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
  S.world = (px, py, z = 0) => { const D = cam.position.z - z, k = 2 * D * TAN / H; return [cam.position.x + (px - W / 2) * k, cam.position.y - (py - H / 2) * k]; };

  /* ---------- quadro ---------- */
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; step(dt);
  }
  function step(dt) {
    let mv = S.dirty; S.dirty = false; const ap = (k, to, sp) => { const d = to - S[k]; if (Math.abs(d) > .0004) { S[k] += d * (1 - Math.exp(-sp * dt)); mv = true; } else S[k] = to; };
    if (S.mode === 'library') { ap('scroll', S.target, S.drag ? 40 : 11); ap('rowY', S.rowYT, 14); }
    const lib = S.exit < 1; const sy = S.view === 'shelf' && S.exit === 0 ? 0 : -6; if (Math.abs(sy - S.shelfY) > .002) { S.shelfY += (sy - S.shelfY) * (1 - Math.exp(-(S.exit ? 16 : 9) * dt)); mv = true; } shelf.position.y = -.25 - BH / 2 * 1.04 - .09 + S.shelfY; shelf.visible = S.shelfY > -5.9;
    S.books.forEach((b, i) => {
      let o = objs.get(b.id); const dist = Math.abs(i - S.scroll); if (o && o === S.cur) return; if (dist > NEAR) { if (o) { if (dist > NEAR + 6) { freeBook(o); objs.delete(b.id); } else o.g.visible = false; } return; } if (!o) { if (!lib) return; o = born(b, i, S.books); mv = true; } o.g.visible = lib; if (!lib) return; const p = o.held ? { x: o.held.x, y: o.held.y, z: 2.7, ry: 0, rx: -.16, sc: .95 } : place(i), a = i - (S.cur ? S.books.indexOf(S.cur.b) : S.scroll);
      if (S.exit > 0) p.x += (a < 0 ? -1 : 1) * S.exit * viewW() * .85; const k = 1 - Math.exp(-(S.drag || S.exit > 0 ? 34 : 13) * dt); for (const q of ['x', 'y', 'z', 'ry', 'rx', 'sc']) { const d = p[q] - o[q]; if (Math.abs(d) > .0006) { o[q] += d * k; mv = true; } else o[q] = p[q]; }
      apply(o);
    });
    if (S.cur && S.openFn) { S.openFn(); mv = true; S.openFn = null; }
    if (!mv) return; if (S.cur && S.leafOn) layLeaves(); pose(); R.render(sc, cam); S.onFrame && S.onFrame();
  }
  S.step = step; S.kick = () => { S.dirty = true; };
  /* prateleira da vista em estante */
  let shelf; S.plank = c => { if (!shelf) return; const t = plain(...F.col.rgb(c)), u = shelf.material.uniforms.map; u.value.dispose(); u.value = t; S.dirty = true; };
  const apply = o => { const k = o === S.cur ? lerp(o.ar, 1, S.lift) : o.ar; o.g.position.set(o.x, o.y - (1 - k) * BH / 2 * o.sc, o.z); o.g.rotation.set(o.rx, o.ry, 0); o.g.scale.set(o.sc, o.sc * k, o.sc); };
  S.start = () => { if (running || !R) return; running = true; cvs.style.visibility = ''; last = performance.now(); S.dirty = true; requestAnimationFrame(frame); };
  S.stop = () => { running = false; };
  S.box = id => { const o = objs.get(id); if (!o) return null; const w = BW / 2 * o.sc, h = BH / 2 * o.sc, z = o.z + o.t / 2, a = S.project(o.x - w, o.y + h, z), b = S.project(o.x + w, o.y - h, z); a[1] += (b[1] - a[1]) * (1 - o.ar); return { x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1] }; };

  S.capture = (id, pad = 4) => { const o = objs.get(id), q = S.box(id); if (!o || !q) return null; const vis = [...objs.values()].map(x => [x, x.g.visible]); for (const [x] of vis) x.g.visible = x === o; S.wall.visible = false; const sv = shelf.visible; shelf.visible = false; pose(); R.render(sc, cam); const k = cvs.width / W, x = q.x - q.w * .04 - pad, y = q.y - pad, w = q.w * 1.08 + pad * 2, h = q.h * 1.03 + pad * 2, c = F.cv(w * k, h * k); c.getContext('2d').drawImage(cvs, x * k, y * k, c.width, c.height, 0, 0, c.width, c.height); for (const [a, v] of vis) a.g.visible = v; S.wall.visible = true; shelf.visible = sv; S.renderNow(); return { c, x, y, w, h }; };

  /* ---------- abrir / fechar ---------- */
  const openEnd = o => ({ x: 0, y: 0, z: 0, ry: -HALF, rx: 0, sc: 1 });
  S.openBook = async (id, k) => {
    const o = objs.get(id); S.mode = 'opening'; S.cur = o; S.drag = false; S.pos = clamp(k, 0, o.b.pages.length - 1); S.open = 0; S.flat = 0; for (let i = -7; i <= 7; i++) texOf(Math.round(S.pos) + i);
    const a = { x: o.x, y: o.y, z: o.z, ry: o.ry, rx: o.rx, sc: o.sc }, b = openEnd(o); o.g.visible = true;
    await F.tween(620, (e, t) => { S.exit = F.ease.in(clamp(t * 1.25, 0, 1)); S.lift = e; const up = Math.sin(t * Math.PI) * 1.2; for (const q of ['x', 'y', 'ry', 'rx', 'sc']) o[q] = lerp(a[q], b[q], e); o.z = lerp(a.z, b.z, e) + up; apply(o); S.dirty = true; });
    S.exit = 1; S.lift = 1; S.leafOn = true; o.f.visible = o.k.visible = o.s.visible = false;
    await F.tween(980, e => { S.open = e; o.g.visible = e < .035; S.dirty = true; }, t => F.ease.sine(Math.pow(t, .85))); S.open = 1; S.mode = 'book'; S.dirty = true;
  };
  S.closeBook = async () => {
    const o = S.cur; S.mode = 'closing'; const i = S.books.indexOf(o.b); if (i >= 0) { S.target = S.scroll = i; }
    await F.tween(720, e => { S.open = 1 - e; o.g.visible = S.open < .035; S.dirty = true; }, t => F.ease.sine(t)); S.leafOn = false; o.f.visible = o.k.visible = o.s.visible = true; clearLeaves(); sizeBook(o); o.g.visible = true;
    const a = openEnd(o), b = i >= 0 ? place(i) : a; await F.tween(600, (e, t) => { S.exit = 1 - F.ease.out(clamp(t * 1.15 - .1, 0, 1)); S.lift = 1 - e; for (const q of ['x', 'y', 'ry', 'rx', 'sc']) o[q] = lerp(a[q], b[q], e); o.z = lerp(a.z, b.z, e) + Math.sin(t * Math.PI) * 1.2; apply(o); S.dirty = true; });
    S.exit = 0; S.lift = 0; S.cur = null; S.mode = 'library'; S.dirty = true;
  };

  /* ---------- virar páginas ---------- */
  let flipT = 0; S.max = () => S.cur.b.pages.length - 1;
  /* saltos longos folheiam só as últimas páginas do caminho */
  S.go = async (k, ms) => { k = clamp(k, 0, S.max()); if (Math.abs(k - S.pos) > 7) S.pos = k - Math.sign(k - S.pos) * 5; const a = S.pos, my = ++flipT, n = Math.abs(k - a); if (n < .001) { S.pos = k; return true; } ms = ms || clamp(480 + n * 170, 380, 1300) * (n < .6 ? .7 : 1); await F.tween(ms, e => { if (my === flipT) { S.pos = lerp(a, k, e); S.dirty = true; } }, F.ease.sine); return my === flipT; };
  S.scrub = p => { flipT++; const m = S.max(); if (p < 0) p = -.1 * (1 - Math.exp(p * 3)); if (p > m) p = m + .1 * (1 - Math.exp((m - p) * 3)); S.pos = p; S.dirty = true; };

  /* ---------- aproximar até a página encaixar no editor ---------- */
  S.zoomIn = async (rect, ms = 520) => { S.rect = rect; const a = S.flat; await F.tween(ms, e => { S.flat = lerp(a, 1, e); S.dirty = true; }); };
  S.zoomOut = async (rect, ms = 560) => { if (rect) S.rect = rect; await F.tween(ms, e => { S.flat = 1 - e; S.dirty = true; }); S.flat = 0; };
  S.renderNow = () => { S.dirty = true; step(0); };

  /* ---------- apontar ---------- */
  const ray = new T.Raycaster(); S.pick = (px, py) => {
    ray.setFromCamera(new T.Vector2(px / W * 2 - 1, 1 - py / H * 2), cam);
    if (S.leafOn) { const h = ray.intersectObjects([...leaves.values()], false)[0]; if (!h) return null; const j = h.object.userData.leaf, right = h.face.normal.dot(ray.ray.direction) < 0; return { page: right ? j - 1 : j }; }
    const h = ray.intersectObjects(S.books.map(b => objs.get(b.id)?.g).filter(Boolean), true)[0]; return h ? { book: h.object.userData.book } : null;
  };
  S.hold = (id, px, py) => { const o = objs.get(id); if (!o) return; if (px == null) o.held = null; else { const [x, y] = S.world(px, py, 2.7); o.held = { x, y }; } S.dirty = true; };
  S.slotAt = (px, py) => { let best = 0, bd = 1e9; const [x, y] = S.world(px, py, 0); S.books.forEach((b, i) => { const p = place(i), d = Math.hypot(p.x - x, S.view === 'table' ? p.y - y : 0); if (d < bd) { bd = d; best = i; } }); return best; };
  S.pxPerSlot = () => (S.view === 'shelf' ? .85 : 2.42) / viewW() * W; S.pxPerRowUnit = () => H / viewH();
  S.scrollRows = d => { S.rowYT = clamp(S.rowYT + d, 0, tableMax()); S.dirty = true; };
  S.setView = v => { S.view = v; S.rowYT = 0; S.focus(Math.round(S.target)); };

  S.resize = () => { W = innerWidth; H = innerHeight; if (!R) return; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); S.dirty = true; };
  S.init = canvas => {
    cvs = canvas; try { R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return false; }
    R.outputColorSpace = T.LinearSRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; sc = new T.Scene(); cam = new T.PerspectiveCamera(FOV, 1, 1, 120); geoms();
    sun = new T.DirectionalLight(0xffffff, 1); sun.position.set(-.7, 1.7, 11); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 7, bottom: -7, near: 1, far: 30 }); sun.shadow.bias = -.002; sun.shadow.radius = 4; sc.add(sun);
    wallMat = new T.ShadowMaterial({ color: 0x120e2c, opacity: .34 }); const w = new T.Mesh(new T.PlaneGeometry(80, 60), wallMat); w.position.z = -1.12; w.receiveShadow = true; sc.add(w); S.wall = w; shelf = new T.Mesh(new T.BoxGeometry(70, .16, 2.7), bookMat(plain(90, 80, 100), 0)); shelf.castShadow = true; shelf.position.set(0, -9, -.2); sc.add(shelf); S.shelfY = -6;
    S.resize(); addEventListener('resize', S.resize); canvas.addEventListener('webglcontextrestored', () => { S.dirty = true; }); return true;
  };
})();
