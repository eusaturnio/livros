/* Livros — aplicação: estados (estante → livro aberto → página), transições contínuas, navegação, posição de leitura e atalhos. */
(function () {
  const F = window.Folha, U = F.u, S = F.scene, L = F.lib, E = F.edit, T = F.tray, R = F.render, B = F.book, ST = F.stats, { el, $, btn } = F, { clamp, lerp } = U, DB = F.db;
  const A = F.app = { book: null, n: 1 }, pages = new Map(); let gl, busy = false, from = null, chrono = 0; F.mode = 'busy';
  const mode = m => { F.mode = m; if (m !== 'edit') document.body.classList.remove('zoomed'); document.body.dataset.mode = m; if (m !== 'edit') { T.closePop(); T.closeSheet(); } if (['library', 'book', 'edit'].includes(m)) queueMicrotask(() => F.web?.track()); };
  A.idx = () => clamp(Math.round(S.pos), 0, (A.book?.pages.length || 1) - 1); A.pageNo = () => A.n;
  const count = () => B.count(A.book), firstOf = i => Math.min(B.first(i), count()), both = () => !E.single();
  A.page = async id => { if (E.page?.id === id) return E.page; if (pages.has(id)) return pages.get(id); const [b, i] = id.split(':'), p = await DB.get('pages', id) || { id, items: [] }; p.paper = { t: 'livro', b, i: +i }; pages.set(id, p); return p; };
  S.pageCanvas = async id => R.page(await A.page(id), F.light ? 1200 : 1500);
  A.retexture = () => { if (!A.book) return; B.relayout(A.book.id); S.dropTextures(); if (F.mode === 'edit') E.redraw(); L.bookBar(); };

  /* ---------- posição de leitura ---------- */
  const save = F.debounce(() => { if (A.book) L.saveBook(A.book); }, 500);
  A.setPos = (n, z = n, pos) => {                                    // n e z: primeira e última página à vista
    const b = A.book, c = count(); n = clamp(n, 1, c); z = clamp(z, n, c); A.n = n; const p = pos ?? B.posOf(b, z === c && c > 2 ? c : n); if (b.done && n > 1 && n < c) b.done = false; if (!b.done && (n > 1 || pos > 0)) b.started = true; if (!b.done) b.pos = p; b.opened = Date.now(); save(); ST.see(b, n, z); L.bookBar();
  };
  const settle = () => { const i = A.idx(); if (Math.max(1, i * 2) > A.n || i * 2 + 1 < A.n || both()) A.setPos(firstOf(i), Math.min(count(), i * 2 + 1)); else A.setPos(A.n, A.n); };

  /* ---------- abrir e fechar ---------- */
  A.openBook = async (b, n) => {
    if (busy || F.mode !== 'library') return; busy = true; const i = S.books.indexOf(b); if (Math.round(S.target) !== i) S.focus(i); A.book = b; F.theme.tint(b); b.opened = Date.now(); n ??= b.done || !b.started ? 1 : B.pageOf(b, b.pos); A.n = clamp(n, 1, count()); mode('opening'); await B.ready({ b: b.id, i: B.spreadOf(A.n) }).catch(() => { }); await S.openBook(b.id, B.spreadOf(A.n)); mode('book'); busy = false; settle(); L.paint(); ending = false;
  };
  /* de qualquer tela: leva até a estante 3D e abre o livro com a mesma animação */
  A.openFrom = async (b, pos) => {
    if (busy) return; L.closeAll(); await B.renew(b); if (F.reader?.on) await F.reader.close(); if (F.mode === 'edit') await A.leave(); if (A.book && A.book !== b) await A.closeBook(true); if (A.book === b) return pos == null ? null : A.goPos(pos); if (F.mode !== 'library') return;
    if (!S.ok) { A.book = b; A.n = B.pageOf(b, pos ?? b.pos); return F.reader.open(); } const origin = { tab: L.tab, view: L.view }; if (!S.books.includes(b)) { const l = L.shown(); S.setBooks([b, ...l]); } from = L.is3D() ? null : origin; S.focus(S.books.indexOf(b)); if (from) { gl.classList.remove('off'); S.start(); S.snap(); document.body.dataset.v3 = '1'; } await F.wait(F.calm ? 10 : from ? 120 : 380); await A.openBook(b, pos == null ? undefined : B.pageOf(b, pos));
  };
  A.closeBook = async quick => {
    if (busy || !A.book) return; if (F.mode === 'edit') await A.leave(); if (F.mode !== 'book') return; const b = A.book; if (!quick && !ending && atEnd() && !b.done) { ending = true; return L.theEnd(b); }
    busy = true; ST.stop(); save.cancel(); L.saveBook(b); L.closeAll(); mode('closing'); await S.closeBook(); A.book = null; F.theme.tint(); pages.clear(); if (from) { L.tab = from.tab; L.view = from.view; from = null; } mode('library'); busy = false; L.sync(b.id); L.paint();
  };
  A.home = async () => { if (F.reader?.on) await F.reader.close(); if (F.mode === 'edit') await A.leave(); ending = true; await A.closeBook(true); L.tab = 'inicio'; L.paint(); };
  let ending = false; const atEnd = () => A.book && count() > 2 && A.idx() * 2 + 1 >= count();

  /* ---------- navegar no livro ---------- */
  A.goPage = async n => { const b = A.book; n = clamp(n, 1, count()); const i = B.spreadOf(n); A.n = n; if (F.mode === 'edit') { if (B.spreadOf(n) !== spread()) await A.turn(i - spread(), n % 2); else if (E.single()) await E.setHalf(n % 2); return seen(); } if (F.mode !== 'book') return; await S.go(i); A.n = n; if (both()) settle(); else A.setPos(n); };
  A.goPos = async p => { const n = B.pageOf(A.book, p); if (F.reader?.on) return F.reader.go(p); await A.goPage(n); };
  A.relay = async (b, l) => { const p = b.pos, n0 = A.n, at = B.posOf(b, n0); await B.setLay(b, l); if (A.book === b) { S.pagesChanged(B.spreadOf(B.pageOf(b, at))); S.dropTextures(); pages.clear(); A.n = B.pageOf(b, at); await B.ready({ b: b.id, i: B.spreadOf(A.n) }); if (F.mode === 'edit') { F.mode = 'edit'; E.half = A.n % 2; await E.open(await A.page(b.pages[B.spreadOf(A.n)])); chrome(); } L.bookBar(); } b.pos = p; L.saveBook(b); };
  /* apaga uma anotação da lista de marcações, sem precisar abrir a página */
  A.dropItem = async (b, i, it) => { const id = b.id + ':' + i; if (E.page?.id === id) await E.save(); const p = E.page?.id === id ? E.page : pages.get(id) || await DB.get('pages', id); if (!p) return; const k = JSON.stringify(it); p.items = p.items.filter(x => x !== it && JSON.stringify(x) !== k); await F.savePage(p); E.forgetHist(id); if (E.page?.id === id) await E.open(p); else if (A.book === b) S.dropPageTexture(id); };
  /* fita de marcar página */
  const mine = () => { const b = A.book, i = F.mode === 'edit' ? spread() : A.idx(), ns = both() ? [i * 2, i * 2 + 1] : [F.mode === 'edit' ? i * 2 + E.half : A.n]; return b.fitas.filter(f => ns.includes(B.pageOf(b, f))); };
  A.hasRibbon = () => !!A.book && mine().length > 0; A.ribbon = () => { const b = A.book, l = mine(); if (l.length) b.fitas = b.fitas.filter(f => !l.includes(f)); else { const i = F.mode === 'edit' ? spread() : A.idx(), n = both() ? Math.min(count(), i * 2 + 1) : F.mode === 'edit' ? i * 2 + E.half : A.n; b.fitas = [...b.fitas, B.posOf(b, Math.max(1, n))].sort((a, z) => a - z); } L.saveBook(b); const id = b.pages[F.mode === 'edit' ? spread() : A.idx()]; if (F.mode === 'edit') E.redraw(); else S.dropPageTexture(id); L.bookBar(); chrome(); };

  /* ---------- página de perto: anotar ---------- */
  const spread = () => A.book.pages.indexOf(E.page.id), showGL = () => { gl.classList.remove('off'); S.start(); S.renderNow(); }, hideGL = () => { gl.classList.add('off'); S.stop(); };
  const seen = () => { const i = spread(); if (both()) A.setPos(firstOf(i), Math.min(count(), i * 2 + 1)); else A.setPos(Math.max(1, i * 2 + E.half)); chrome(); };
  A.enter = async (n, tool) => {
    if (busy || !A.book || F.mode !== 'book') return; busy = true; const b = A.book; n = clamp(n ?? A.n, 1, count()); const k = B.spreadOf(n); mode('opening'); if (Math.abs(S.pos - k) > .01) await S.go(k); E.half = n % 2; const p = await A.page(b.pages[k]); await F.readyPage(p); await S.zoomIn(E.rect()); F.mode = 'edit'; T.pick(tool || 'mao'); await E.open(p); mode('edit'); await F.wait(60); hideGL(); busy = false; seen();
  };
  A.annotate = () => { const go = () => T.pen(); if (F.mode === 'book') A.enter(A.n, T.last && T.last !== 'mao' && T.last !== 'borracha' ? T.last : 'esfero'); else if (F.mode === 'edit') go(); };
  const texNow = () => { S.setPageTexture(E.page.id, E.snapshot(F.light ? 1200 : 1600)); }, rectNow = () => ({ x: E.v.x, y: E.v.y, w: F.PW * E.v.s, h: F.PH * E.v.s });
  A.leave = async () => { if (busy) { if (F.mode === 'edit') setTimeout(A.leave, 70); return; } if (F.mode !== 'edit') return; busy = true; E.flush(); E.deselect(true); const p = E.page; await new Promise(r => requestAnimationFrame(r)); texNow(); const rect = rectNow(); S.flat = 1; S.rect = rect; S.pos = spread(); showGL(); mode('closing'); await S.zoomOut(rect); await E.save(); pages.set(p.id, p); E.page = null; mode('book'); busy = false; L.paint(); };
  /* virar a folha sem sair da página: a cena 3D assume, com a folha curvando em tamanho real */
  const lend = async () => { E.flush(); E.deselect(true); texNow(); E.save(); S.flat = 1; S.rect = rectNow(); S.pos = spread(); showGL(); mode('turning'); };
  const land = async k => { const p = await A.page(A.book.pages[k]); await E.save(); if (E.page && E.page !== p) pages.set(E.page.id, E.page); await F.readyPage(p); F.mode = 'edit'; await E.open(p); mode('edit'); await F.wait(50); hideGL(); seen(); };
  const fitFirst = async () => { const r = E.rect(); if (Math.abs(E.v.x - r.x) + Math.abs(E.v.y - r.y) + Math.abs(E.v.s * F.PW - r.w) > 1) await E.fit(); };
  A.turn = async (d, half) => {
    if (busy || F.mode !== 'edit') return; const i = spread(), one = E.single(); if (one && half == null) { if (d > 0 && !E.half && i * 2 + 1 <= count()) { await E.setHalf(1); return seen(); } if (d < 0 && E.half && i > 0) { await E.setHalf(0); return seen(); } }
    const k = i + d; if (k < 0) return F.toast('Esta é a primeira página.'); if (k >= A.book.pages.length || k * 2 > count()) return A.book.done ? F.toast('Você está na última página.') : L.theEnd(A.book); busy = true; await fitFirst(); await lend(); const r0 = S.rect; E.half = one ? half ?? (d > 0 ? 0 : 1) : 0; const r1 = E.rect(); if (one && Math.abs(r1.x - r0.x) > 1) F.tween(620, e => { S.rect = { ...r1, x: lerp(r0.x, r1.x, e) }; S.kick(); }); await S.go(k, 700); await land(k); busy = false;
  };
  let sc = null; F.on('scrub', async (w, dx) => {
    if (E.single()) { if (w === 'start') sc = { one: true, x: 0 }; else if (w === 'move' && sc) sc.x = dx; else if (w === 'end' && sc) { const x = dx || sc.x; sc = null; if (Math.abs(x) > .035) A.turn(x < 0 ? 1 : -1); } return; }
    if (w === 'start') { if (busy) return; busy = true; sc = { x: 0, k: spread(), v: 0, t: 0 }; const s = sc; await fitFirst(); await lend(); s.ready = true; S.scrub(s.k - s.x); if (s.end) s.end(); }
    else if (w === 'move' && sc) { const n = performance.now(); sc.v = sc.v * .6 + (dx - sc.x) / Math.max(1, n - sc.t) * .4 * 1000; sc.t = n; sc.x = dx * 1.6; if (sc.ready) S.scrub(sc.k - sc.x); }
    else if (w === 'end' && sc) { const s = sc, f = async () => { sc = null; let k = Math.abs(s.x) > .32 || Math.abs(s.v) > .7 ? s.k - Math.sign(s.x) : s.k; k = clamp(k, 0, S.max()); await S.go(k, 420); await land(k); busy = false; }; s.ready ? f() : s.end = f; }
  });
  F.on('turn', d => A.turn(d)); F.on('leave', () => A.leave()); F.on('tapmid', () => { if (E.single()) document.body.classList.toggle('notray'), F.emit('tray'); });

  /* ---------- leitura em tela cheia ---------- */
  A.read = async opts => { if (!A.book) return; if (F.mode === 'edit') { A.n = both() ? firstOf(spread()) : spread() * 2 + E.half; await A.leave(); } await F.reader.open(opts); };
  A.fromReader = async (pos, n) => { if (!S.ok) { L.saveBook(A.book); A.book = null; mode('library'); return L.paint(); } A.n = n; S.pos = B.spreadOf(n); S.pagesChanged(S.pos); S.dropTextures(); S.kick(); L.bookBar(); };

  /* ---------- moldura do editor ---------- */
  let eu, er, en, mk; const chrome = () => { if (!E.page) return; const h = E.can(); eu.disabled = !h.undo; er.disabled = !h.redo; const i = spread(), n = both() ? Math.min(count(), i * 2 + 1) : i * 2 + E.half; en.textContent = `${Math.max(1, n)} de ${count()}`; $('#prev').disabled = i === 0; const on = A.hasRibbon(); mk.classList.toggle('tn', on); mk.classList.toggle('cheio', on); };
  const mountEd = p => p.append(el('div', { id: 'el', class: 'bar0' }, el('div', { class: 'gl' }, btn('left', 'Voltar ao livro (Esc)', () => A.leave())), el('div', { class: 'gl' }, eu = btn('undo', 'Desfazer (Ctrl+Z)', E.undo), er = btn('redo', 'Refazer (Ctrl+Shift+Z)', E.redo, 'xs'))), en = el('div', { id: 'en' }), el('div', { id: 'er', class: 'bar0' }, el('div', { class: 'gl' }, mk = btn('mark', 'Marcar esta página', () => A.ribbon(), 'xs'), btn('type', 'Ajustes de leitura', () => L.paperOpts(A.book)), btn('full', 'Ler em tela cheia (F)', () => A.read())), el('div', { class: 'gl fl xs' }, btn('check', 'Concluir', () => A.leave()))), el('button', { id: 'prev', class: 'side', type: 'button', 'aria-label': 'Página anterior', html: F.ico('left', 22), onclick: () => A.turn(-1) }), el('button', { id: 'next', class: 'side', type: 'button', 'aria-label': 'Próxima página', html: F.ico('right', 22), onclick: () => A.turn(1) }));
  F.on('hist', chrome);

  /* ---------- gestos sobre a cena 3D ---------- */
  function sceneInput() {
    let d = null; gl.addEventListener('pointerdown', e => { if (busy || e.button) return; document.activeElement?.blur?.(); try { gl.setPointerCapture(e.pointerId); } catch (x) { } if (d) return; const m = F.mode; d = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, t: e.timeStamp, vx: 0, m, s0: S.scroll, p0: S.pos, mv: false }; if (m === 'library') { const h = S.pick(e.clientX, e.clientY); d.hit = h?.book; if (h) d.hold = setTimeout(() => { if (!d || d.mv) return; d.held = true; navigator.vibrate?.(12); const b = S.books.find(b => b.id === d.hit); if (b) { S.focus(S.books.indexOf(b)); L.context(b); } }, 480); S.target = S.scroll; } });
    gl.addEventListener('pointermove', e => {
      if (!d) { if (e.pointerType === 'mouse' && !busy) gl.style.cursor = S.pick(e.clientX, e.clientY) ? 'pointer' : ''; return; } if (e.pointerId !== d.id || d.held) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Math.max(1, e.timeStamp - d.t); d.vx = d.vx * .6 + (e.clientX - d.lx) / dt * .4; d.lx = e.clientX; d.t = e.timeStamp; if (!d.mv && Math.hypot(dx, dy) < 7) return; d.mv = true; clearTimeout(d.hold);
      if (d.m === 'library') { S.drag = true; let q = d.s0 - dx / S.pxPerSlot(); const M = S.books.length - 1; if (q < 0) q = -.35 * (1 - Math.exp(q)); if (q > M) q = M + .35 * (1 - Math.exp(M - q)); S.target = q; } else if (d.m === 'book') S.scrub(d.p0 - dx / Math.min(innerWidth * .42, 430));
    });
    const end = e => {
      if (!d || e.pointerId !== d.id) return; const q = d; d = null; clearTimeout(q.hold); S.drag = false; if (q.held) return; const go = e.type === 'pointerup';
      if (q.m === 'library') { if (q.mv) { S.focus(Math.round(S.scroll - q.vx * 260 / S.pxPerSlot())); return L.focusChanged(); } if (!go) return S.focus(Math.round(S.target)); S.focus(Math.round(S.target)); if (!q.hit) return; const i = S.books.findIndex(b => b.id === q.hit); if (i === Math.round(q.s0)) A.openBook(S.books[i]); else { S.focus(i); L.focusChanged(); } }
      else if (q.m === 'book') { if (q.mv) { const p = S.pos, k = clamp(Math.round(p - q.vx * .55), Math.floor(q.p0) - 3, Math.ceil(q.p0) + 3); let to = Math.round(p); if (Math.abs(q.vx) > .25) to = q.vx < 0 ? Math.max(Math.ceil(p), k) : Math.min(Math.floor(p), k); if (p > S.max() + .02 && !A.book.done) L.theEnd(A.book); return S.go(clamp(to, 0, S.max())).then(ok => ok && settle()); } if (!go) return; const h = S.pick(e.clientX, e.clientY); if (!h) return A.closeBook(); const i = A.idx(); if (h.page !== i) return S.go(clamp(h.page, 0, S.max())).then(ok => ok && settle()); const n = both() ? A.n : e.clientX < innerWidth / 2 ? Math.max(1, i * 2) : Math.min(count(), i * 2 + 1); A.enter(n); }
    }; gl.addEventListener('pointerup', end); gl.addEventListener('pointercancel', end);
    gl.addEventListener('contextmenu', e => { e.preventDefault(); if (busy || F.mode !== 'library' || d) return; const h = S.pick(e.clientX, e.clientY), b = h && S.books.find(b => b.id === h.book); if (b) { S.focus(S.books.indexOf(b)); L.focusChanged(); L.context(b); } });
    let acc = 0, at = 0; gl.addEventListener('wheel', e => { e.preventDefault(); if (busy) return; const q = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, u = e.deltaMode ? 30 : 1; if (e.ctrlKey && F.mode === 'book') { if (e.deltaY < -3) A.enter(); if (e.deltaY > 6) A.closeBook(); return; } const n = performance.now(); if (n - at > 220) acc = 0; at = n; acc += q * u; if (Math.abs(acc) >= 46) { const s = Math.sign(acc); acc = 0; step(s); } }, { passive: false });
  }
  const step = s => { if (F.mode === 'library') { S.focus(Math.round(S.target) + s); L.focusChanged(); } else if (F.mode === 'book') { const k = (A.wt ?? A.idx()) + s; if (k > S.max() && !A.book.done) return L.theEnd(A.book); A.wt = clamp(k, 0, S.max()); S.go(A.wt, 520).then(ok => { if (ok) { A.wt = null; settle(); } }); } };

  /* ---------- teclado ---------- */
  const KEY = { b: 'esfero', p: 'grafite', m: 'marcatexto', t: 'fita', n: 'bilhete', e: 'borracha', a: 'mao', v: 'mao' };
  addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !/range|checkbox|radio/.test(e.target.type)) { if (e.key === 'Escape') { e.target.blur(); L.closeTop(); } return; } const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey, m = F.mode, no = () => e.preventDefault(), onb = e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ');
    if (e.key === 'Escape') { if ($('.pop')) return T.closePop(); if (L.closeTop()) return; if (F.reader?.on) return F.reader.esc(); if (m === 'edit') { if (E.sel) return E.deselect(); if (T.tool !== 'mao') return T.free(); return A.leave(); } if (m === 'book') return A.closeBook(); return; } if (L.stack.length || onb) return; if (F.reader?.on) return F.reader.key(e, k); if (e.target.type === 'range') return; if (k === '/' && !c && m === 'library') { no(); return L.go('buscar'); }
    if (m === 'library') { if (!L.is3D()) return; if (k === 'arrowleft') step(-1); if (k === 'arrowright') step(1); if (k === 'enter' && S.focused()) A.openBook(S.focused()); }
    else if (m === 'book') { if (k === 'arrowleft' || k === 'pageup') step(-1); if (k === 'arrowright' || k === 'pagedown' || k === ' ') { no(); step(1); } if (k === 'enter') A.enter(); if (k === 'f' && !c) A.read(); if (k === 'd' && !c) A.ribbon(); }
    else if (m === 'edit') {
      if (c) { if (k === 'z') { no(); e.shiftKey ? E.redo() : E.undo(); } else if (k === 'y') { no(); E.redo(); } else if (k === 'c' && E.sel) { no(); E.copy(); } else if (k === 'x' && E.sel) { no(); E.cut(); } else if (k === 'd') { no(); E.dup(); } else if (k === '=' || k === '+') { no(); E.zoom(1.25); } else if (k === '-') { no(); E.zoom(.8); } else if (k === '0') { no(); E.fit(); } return; }
      if (E.key(e)) return no(); if (k === ' ') { no(); return E.space(true); } if (k === 'delete' || k === 'backspace') { no(); return E.del(); } if (k === 'pagedown' || (k === 'arrowright' && !E.sel)) return A.turn(1); if (k === 'pageup' || (k === 'arrowleft' && !E.sel)) return A.turn(-1); if (k === '0') return E.fit(); if (k === 'f') return A.read(); if (k === 'd') return A.ribbon(); if (KEY[k]) T.pick(KEY[k]);
    }
  });
  addEventListener('keyup', e => { if (e.key === ' ') E.space(false); }); ST.reading = () => F.reader?.on || (F.mode === 'book' || F.mode === 'edit') && !!A.book;
  addEventListener('pagehide', () => { if (A.book) L.saveBook(A.book); }); addEventListener('visibilitychange', () => { if (document.hidden && A.book) L.saveBook(A.book); });

  /* ---------- início ---------- */
  (async () => {
    gl = $('#gl'); await DB.open(); await F.fonts(); S.ok = S.init(gl); if (!S.ok) gl.classList.add('off'); await F.theme.init(); L.mount($('#ui')); L.mountBook($('#ui')); E.mount($('#ed')); mountEd($('#ed')); await T.load(); T.mount($('#ed')); sceneInput(); S.onFrame = L.focusChanged;
    const f = await DB.kv('filtros'); if (f) { L.fo.ord = f.ord || L.fo.ord; L.view = f.view === 'grid' ? 'grid' : 'row'; } S.view = 'row'; if (!await DB.kv('visto')) { try { $('#load').textContent = 'Preparando a sua estante…'; await F.guia?.(); await DB.kv('visto', 1); } catch (e) { console.error(e); } }
    await L.reload(); setTimeout(() => F.online.fill(), 4000); mode('library'); L.sync(); const i0 = S.books.reduce((m, b, i, a) => b.opened > a[m].opened ? i : m, 0); S.scroll = S.target = S.books.length ? i0 : 0; L.paint(); $('#load').remove(); if (!DB.persistent()) F.toast('Este navegador bloqueou o armazenamento: os livros somem ao fechar a página.'); navigator.storage?.persist?.().catch(() => { }); F.ready = true; F.web?.start();
  })();
})();
