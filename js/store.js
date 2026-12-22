/* Livros — armazenamento local (IndexedDB), modelos de dados, exportação e importação. */
(function () {
  const F = window.Folha, U = F.u;
  const DB = F.db = {}; let db = null; const mem = {};
  const STORES = ['books', 'pages', 'thumbs', 'blobs', 'kv'];

  DB.open = () => new Promise(ok => {
    let done = false; const fin = d => { if (!done) { done = true; db = d; ok(!!d); } };
    try {
      const r = indexedDB.open('livros', 1);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
      r.onsuccess = () => fin(r.result); r.onerror = () => fin(null); r.onblocked = () => fin(null);
      setTimeout(() => fin(null), 6000);
    } catch (e) { fin(null); }
  });
  const run = (store, mode, fn) => new Promise((ok, no) => {
    if (!db) { mem[store] ||= new Map(); return ok(fn(null, mem[store])); }
    const t = db.transaction(store, mode), rq = fn(t.objectStore(store));
    t.oncomplete = () => ok(rq && rq.result); t.onerror = t.onabort = () => no(t.error || new Error('idb'));
  });
  /* imagens são gravadas como bytes: o Safari recusa Blob no IndexedDB em alguns modos. Registros antigos com Blob continuam legíveis. */
  const thaw = r => { if (r && r.buf) { r = { id: r.id, blob: new Blob([r.buf], { type: r.type }) }; } return r; };
  DB.get = (s, id) => run(s, 'readonly', (o, m) => m ? m.get(id) : o.get(id)).then(thaw);
  DB.all = s => run(s, 'readonly', (o, m) => m ? [...m.values()] : o.getAll()).then(a => a.map(thaw));
  DB.put = async (s, v) => { if (v.blob instanceof Blob && (s === 'thumbs' || s === 'blobs')) v = { id: v.id, type: v.blob.type, buf: await v.blob.arrayBuffer() }; return put(s, v); };
  const put = (s, v) => run(s, 'readwrite', (o, m) => { m ? m.set(v.id, v) : o.put(v); }).catch(e => {
    F.toast(e && e.name === 'QuotaExceededError' ? 'Sem espaço no navegador. Exporte um caderno e libere espaço.' : 'Não foi possível salvar agora.'); throw e;
  });
  DB.del = (s, id) => run(s, 'readwrite', (o, m) => { m ? m.delete(id) : o.delete(id); });
  DB.kv = async (id, v) => v === undefined ? (await DB.get('kv', id))?.v : DB.put('kv', { id, v });
  DB.persistent = () => !!db;

  /* ---------- modelos ---------- */
  F.newPaper = (t = 'branco') => ({ t });
  F.newPage = (bookId, paper) => ({ id: U.uid(), bookId, name: '', fav: false, paper: { ...(paper || F.newPaper()) }, items: [], updated: Date.now() });
  F.newBook = (title, cover) => ({ id: U.uid(), title, cover, pages: [], paper: F.newPaper(), created: Date.now(), opened: Date.now(), last: 0, fav: false });

  const blobs = new Map();                                      // imagens decodificadas em memória
  F.bitmap = async id => { if (blobs.has(id)) return blobs.get(id); const p = DB.get('blobs', id).then(r => r ? F.loadImg(r.blob) : null).catch(() => null); blobs.set(id, p); const b = await p; blobs.set(id, b); return b; };
  F.bitmapNow = id => { const b = blobs.get(id); return b && !b.then ? b : null; };
  F.addBlob = async blob => { const id = U.uid(); await DB.put('blobs', { id, blob }); return id; };
  F.blobIds = page => { const s = new Set(); for (const it of page.items) if (it.blob) s.add(it.blob); if (page.paper.img) s.add(page.paper.img); return s; };
  F.readyPage = page => Promise.all([...F.blobIds(page)].map(F.bitmap));

  F.savePage = async (page, thumbCanvas) => {
    page.updated = Date.now(); await DB.put('pages', page);
    if (thumbCanvas) { const blob = await F.toBlob(thumbCanvas, 'image/webp', .9).catch(() => F.toBlob(thumbCanvas)); await DB.put('thumbs', { id: page.id, blob }); F.emit('thumb', page.id); }
  };
  F.clonePage = async (page, bookId) => {
    const p = structuredClone(page); p.id = U.uid(); p.bookId = bookId || page.bookId; p.updated = Date.now(); await DB.put('pages', p);
    const t = await DB.get('thumbs', page.id); if (t) await DB.put('thumbs', { id: p.id, blob: t.blob }); return p;
  };
  F.dropPage = async id => { await DB.del('pages', id); await DB.del('thumbs', id); };

  /* limpeza de imagens que nenhum caderno usa mais (só ao iniciar, quando não há "desfazer" pendente) */
  F.sweep = async () => {
    const used = new Set(); for (const p of await DB.all('pages')) F.blobIds(p).forEach(b => used.add(b));
    for (const b of await DB.all('books')) { if (b.cover.img) used.add(b.cover.img); if (b.paper.img) used.add(b.paper.img); }
    for (const t of await DB.kv('templates') || []) if (t.paper.img) used.add(t.paper.img);
    for (const b of await DB.all('blobs')) if (!used.has(b.id)) await DB.del('blobs', b.id);
  };

  /* ---------- eventos ---------- */
  const L = {}; F.on = (e, f) => (L[e] ||= []).push(f); F.emit = (e, ...a) => (L[e] || []).forEach(f => f(...a));

  /* ---------- salvar arquivo: ponte do Claude, folha de compartilhamento ou download ---------- */
  let dl; const bridge = () => dl ||= (window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null));
  if (window.claude?.use) bridge();
  F.saveFile = async (name, blob, share) => {
    name = name.replace(/[\\/:*?"<>|#&']+/g, ' ').replace(/\s+/g, ' ').trim();
    if (window.claude?.use) {
      const d = await bridge(); if (!d) return F.toast('Este visualizador não permite salvar arquivos.');
      try { await d.save({ filename: name, data: blob }); F.toast('Arquivo entregue.'); } catch (e) { F.toast(e.code === 'declined' ? 'Salvamento cancelado.' : 'Não foi possível salvar o arquivo aqui.'); }
      return;
    }
    const file = new File([blob], name, { type: blob.type });
    if (share && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = F.el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  F.openFile = (accept, multiple) => new Promise(ok => {
    const i = F.el('input', { type: 'file', accept, style: 'display:none', 'aria-hidden': 'true' }); if (multiple) i.multiple = true;
    i.onchange = () => { ok([...i.files]); i.remove(); }; i.addEventListener('cancel', () => { ok([]); i.remove(); }); document.body.append(i); i.click();
  });

  /* ---------- projeto .json ---------- */
  const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  const unb64 = s => { const [h, d] = s.split(','), bin = atob(d), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: /data:([^;]*)/.exec(h)[1] }); };
  F.exportBooks = async books => {
    const out = { formato: 'livros', versao: 1, data: new Date().toISOString(), cadernos: [], paginas: [], miniaturas: {}, arquivos: {} };
    const need = new Set();
    for (const b of books) {
      out.cadernos.push(b); if (b.cover.img) need.add(b.cover.img); if (b.paper.img) need.add(b.paper.img);
      for (const id of b.pages) { const p = await DB.get('pages', id); if (!p) continue; out.paginas.push(p); F.blobIds(p).forEach(x => need.add(x)); const t = await DB.get('thumbs', id); if (t) out.miniaturas[id] = await b64(t.blob); }
    }
    for (const id of need) { const r = await DB.get('blobs', id); if (r) out.arquivos[id] = await b64(r.blob); }
    return new Blob([JSON.stringify(out)], { type: 'application/json' });
  };
  F.importBooks = async file => {
    let d; try { d = JSON.parse(await file.text()); } catch (e) { throw new Error('Este arquivo não é um projeto do Livros.'); }
    if (!['livros', 'folha'].includes(d.formato) || !Array.isArray(d.cadernos) || !Array.isArray(d.paginas)) throw new Error('Este arquivo não é um projeto do Livros.');
    const map = {}, nid = o => map[o] ||= U.uid(), out = [];
    for (const [id, s] of Object.entries(d.arquivos || {})) await DB.put('blobs', { id: nid(id), blob: unb64(s) });
    for (const p of d.paginas) {
      const o = p.id; p.id = nid(o); p.bookId = nid(p.bookId); p.items = (p.items || []).map(it => it.blob ? { ...it, blob: map[it.blob] || it.blob } : it);
      if (p.paper?.img) p.paper.img = map[p.paper.img]; await DB.put('pages', p);
      if (d.miniaturas?.[o]) await DB.put('thumbs', { id: p.id, blob: unb64(d.miniaturas[o]) });
    }
    for (const b of d.cadernos) {
      const known = new Set(d.paginas.map(p => p.id)); b.id = nid(b.id); b.pages = b.pages.map(nid).filter(x => known.has(x));
      if (b.cover.img) b.cover.img = map[b.cover.img]; if (b.paper?.img) b.paper.img = map[b.paper.img]; b.opened = Date.now(); if (!b.pages.length) continue;
      await DB.put('books', b); out.push(b);
    }
    if (!out.length) throw new Error('O arquivo não contém cadernos.'); return out;
  };

  /* ---------- PDF (um JPEG por página, sem bibliotecas) ---------- */
  F.makePDF = async (title, n, getCanvas, onStep) => {
    const enc = new TextEncoder(), parts = [], off = []; let len = 0;
    const w = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (i, f) => { off[i] = len; w(i + ' 0 obj\n'); f(); w('\nendobj\n'); };
    const W = 960, H = 720; w('%PDF-1.4\n%\xE2\xE3\n');
    const hx = 'FEFF' + [...title].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    obj(1, () => w('<</Type/Catalog/Pages 2 0 R>>'));
    obj(2, () => w(`<</Type/Pages/Count ${n}/Kids[${Array.from({ length: n }, (_, i) => 4 + i * 3 + ' 0 R').join(' ')}]>>`));
    obj(3, () => w(`<</Title<${hx}>/Producer(Livros)>>`));
    for (let i = 0; i < n; i++) {
      onStep && onStep(i); const c = await getCanvas(i), j = new Uint8Array(await (await F.toBlob(c, 'image/jpeg', .93)).arrayBuffer()), k = 4 + i * 3;
      obj(k, () => w(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${k + 2} 0 R>>>>/Contents ${k + 1} 0 R>>`));
      const s = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`; obj(k + 1, () => w(`<</Length ${s.length}>>stream\n${s}\nendstream`));
      obj(k + 2, () => { w(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); w(j); w('\nendstream'); });
    }
    const x = len, tot = 4 + n * 3; w(`xref\n0 ${tot}\n0000000000 65535 f \n`); for (let i = 1; i < tot; i++) w(String(off[i]).padStart(10, '0') + ' 00000 n \n');
    w(`trailer\n<</Size ${tot}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${x}\n%%EOF`); return new Blob(parts, { type: 'application/pdf' });
  };
})();
