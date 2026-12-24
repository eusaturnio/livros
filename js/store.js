/* Livros — armazenamento local (IndexedDB): livros, texto, arquivos originais, anotações e cópia de segurança. */
(function () {
  const F = window.Folha, U = F.u;
  const DB = F.db = {}; let db = null; const mem = {};
  const STORES = ['books', 'pages', 'thumbs', 'blobs', 'kv', 'docs', 'files'];

  DB.open = () => new Promise(ok => {
    let done = false; const fin = d => { if (!done) { done = true; db = d; ok(!!d); } };
    try {
      const r = indexedDB.open('livros', 2);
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
  DB.put = async (s, v) => { if (v.blob instanceof Blob && (s === 'thumbs' || s === 'blobs' || s === 'files')) v = { id: v.id, type: v.blob.type, buf: await v.blob.arrayBuffer() }; return put(s, v); };
  const put = (s, v) => run(s, 'readwrite', (o, m) => { m ? m.set(v.id, v) : o.put(v); }).catch(e => {
    F.toast(e && e.name === 'QuotaExceededError' ? 'Sem espaço no navegador. Exclua um livro que você já leu e tente de novo.' : 'Não foi possível salvar agora.'); throw e;
  });
  DB.del = (s, id) => run(s, 'readwrite', (o, m) => { m ? m.delete(id) : o.delete(id); });
  /* tudo o que pertence a um livro tem o identificador dele como prefixo: "livro:chave" */
  const pre = id => IDBKeyRange.bound(id + ':', id + ':\uffff');
  DB.keys = (s, id) => run(s, 'readonly', (o, m) => m ? [...m.keys()].filter(k => k.startsWith(id + ':')) : o.getAllKeys(pre(id)));
  DB.allOf = (s, id) => run(s, 'readonly', (o, m) => m ? [...m.values()].filter(v => v.id.startsWith(id + ':')) : o.getAll(pre(id))).then(a => a.map(thaw));
  DB.delOf = (s, id) => run(s, 'readwrite', (o, m) => { if (m) { for (const k of [...m.keys()]) if (k.startsWith(id + ':')) m.delete(k); } else o.delete(pre(id)); });
  DB.kv = async (id, v) => v === undefined ? (await DB.get('kv', id))?.v : DB.put('kv', { id, v });
  DB.persistent = () => !!db;

  const blobs = new Map();                                      // imagens decodificadas em memória
  F.bitmap = async id => { if (blobs.has(id)) return blobs.get(id); const p = DB.get('blobs', id).then(r => r ? F.loadImg(r.blob) : null).catch(() => null); blobs.set(id, p); const b = await p; blobs.set(id, b); for (const k of blobs.keys()) { if (blobs.size <= 90) break; if (k !== id && !blobs.get(k)?.then) blobs.delete(k); } return b; };
  F.bitmapNow = id => { const b = blobs.get(id); return b && !b.then ? b : null; };
  F.addBlob = async blob => { const id = U.uid(); await DB.put('blobs', { id, blob }); return id; };
  F.readyPage = page => Promise.all([F.book?.ready(page.paper), ...page.items.filter(i => i.blob).map(i => F.bitmap(i.blob))]);

  F.dropBlob = id => blobs.delete(id);
  F.savePage = async page => { page.updated = Date.now(); if (page.items.length) await DB.put('pages', page); else await DB.del('pages', page.id); F.emit('thumb', page.id); };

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

  /* ---------- cópia de segurança: um único arquivo .livros (zip) com livros, notas, metas e anotações ---------- */
  const enc = o => new TextEncoder().encode(JSON.stringify(o)), dec = u => JSON.parse(new TextDecoder().decode(u)), KV = ['pastas', 'metas', 'leitura', 'conforto', 'dias', 'cores'];
  F.exportLib = async () => {
    const z = {}, types = {}; z['livros.json'] = enc({ formato: 'livros', versao: 2, data: new Date().toISOString(), livros: await DB.all('books'), paginas: await DB.all('pages'), kv: Object.fromEntries(await Promise.all(KV.map(async k => [k, await DB.kv(k)]))), universos: (await DB.all('kv')).filter(x => x.id.startsWith('uni:')) });
    for (const d of await DB.all('docs')) z['textos/' + d.id + '.json'] = enc(d); for (const s of ['blobs', 'files']) for (const r of await DB.all(s)) { z[s + '/' + encodeURIComponent(r.id)] = new Uint8Array(await r.blob.arrayBuffer()); types[s + '/' + r.id] = r.blob.type; }
    z['tipos.json'] = enc(types); return new Blob([fflate.zipSync(z, { level: 0 })], { type: 'application/zip' });
  };
  F.importLib = async file => {
    let z, d; try { z = fflate.unzipSync(new Uint8Array(await file.arrayBuffer())); d = dec(z['livros.json']); } catch (e) { throw new Error('Este arquivo não é uma cópia de segurança do Livros.'); } if (d.formato !== 'livros' || !Array.isArray(d.livros)) throw new Error('Este arquivo não é uma cópia de segurança do Livros.'); const types = z['tipos.json'] ? dec(z['tipos.json']) : {};
    for (const k in z) { if (/^textos\//.test(k)) await DB.put('docs', dec(z[k])); const m = /^(blobs|files)\/(.+)$/.exec(k); if (m) { const id = decodeURIComponent(m[2]); await DB.put(m[1], { id, blob: new Blob([z[k]], { type: types[m[1] + '/' + id] || '' }) }); F.dropBlob(id); } }
    /* pesquisas já feitas voltam junto; se as duas existem, fica a mais completa */ const peso = v => Object.keys(v?.cats || {}).length * 100 + Object.keys(v?.fundo || {}).length; for (const u of d.universos || []) if (/^uni:/.test(u?.id || '') && u.v && peso(u.v) >= peso(await DB.kv(u.id))) await DB.kv(u.id, u.v); F.ia?.esquece(); for (const p of d.paginas || []) await DB.put('pages', p); for (const b of d.livros) await DB.put('books', b);
    const dias = { ...(d.kv?.dias || {}) }, mine = await DB.kv('dias') || {}; for (const k in mine) if (!dias[k] || mine[k].min > dias[k].min) dias[k] = mine[k]; await DB.kv('dias', dias); const pa = await DB.kv('pastas') || [], ids = new Set(pa.map(p => p.id)); await DB.kv('pastas', [...pa, ...(d.kv?.pastas || []).filter(p => !ids.has(p.id))]); for (const k of ['metas', 'leitura', 'conforto', 'cores']) if (d.kv?.[k]) await DB.kv(k, d.kv[k]); if (d.kv?.leitura && !d.kv.conforto?.base) { const c = d.kv.conforto || await DB.kv('conforto'); if (c) await DB.kv('conforto', { ...c, base: 0 }); } return d.livros.length;
  };
})();
