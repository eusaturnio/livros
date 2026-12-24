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
  /* áudio é grande demais para passar pela memória: vai como arquivo, do jeito que está */
  DB.bruto = async (s, v) => { if (F.soLer) return; try { await run(s, 'readwrite', (o, m) => { m ? m.set(v.id, v) : o.put(v); }); avisa(s, v.id); } catch (e) { if (e?.name === 'QuotaExceededError') throw e; await DB.put(s, v); } };
  DB.put = async (s, v) => { if (v.blob instanceof Blob && (s === 'thumbs' || s === 'blobs' || s === 'files')) v = { id: v.id, type: v.blob.type, buf: await v.blob.arrayBuffer() }; return put(s, v); };
  /* "Só consultar", com o Livros aberto em outra aba: esta aba não grava nada */
  F.soLer = false;
  const avisa = (s, id) => F.emit('gravou', s, id);
  const put = (s, v) => F.soLer ? Promise.resolve() : run(s, 'readwrite', (o, m) => { m ? m.set(v.id, v) : o.put(v); }).then(() => avisa(s, v.id), e => {
    F.toast(e && e.name === 'QuotaExceededError' ? 'Sem espaço no navegador. Exclua um livro que você já leu e tente de novo.' : 'Não foi possível salvar agora.'); throw e;
  });
  DB.del = (s, id) => F.soLer ? Promise.resolve() : run(s, 'readwrite', (o, m) => { m ? m.delete(id) : o.delete(id); }).then(() => avisa(s, id));
  /* tudo o que pertence a um livro tem o identificador dele como prefixo: "livro:chave" */
  const pre = id => IDBKeyRange.bound(id + ':', id + ':\uffff');
  DB.keys = (s, id) => run(s, 'readonly', (o, m) => m ? [...m.keys()].filter(k => k.startsWith(id + ':')) : o.getAllKeys(pre(id)));
  DB.allOf = (s, id) => run(s, 'readonly', (o, m) => m ? [...m.values()].filter(v => v.id.startsWith(id + ':')) : o.getAll(pre(id))).then(a => a.map(thaw));
  DB.ids = s => run(s, 'readonly', (o, m) => m ? [...m.keys()] : o.getAllKeys());
  DB.delOf = (s, id) => F.soLer ? Promise.resolve() : run(s, 'readwrite', (o, m) => { if (m) { for (const k of [...m.keys()]) if (k.startsWith(id + ':')) m.delete(k); } else o.delete(pre(id)); });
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
      const d = await bridge(); if (!d) { F.toast('Este visualizador não permite salvar arquivos.'); return false; }
      try { await d.save({ filename: name, data: blob }); F.toast('Arquivo entregue.'); return true; } catch (e) { F.toast(e.code === 'declined' ? 'Salvamento cancelado.' : 'Não foi possível salvar o arquivo aqui.'); }
      return false;
    }
    const file = new File([blob], name, { type: blob.type });
    if (share && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; if (e.name === 'NotAllowedError' && share !== 2 && F.pronto) return F.pronto(name, blob); } }
    const a = F.el('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return true;
  };
  F.openFile = (accept, multiple) => new Promise(ok => {
    const i = F.el('input', { type: 'file', accept, style: 'display:none', 'aria-hidden': 'true' }); if (multiple) i.multiple = true;
    i.onchange = () => { ok([...i.files]); i.remove(); }; i.addEventListener('cancel', () => { ok([]); i.remove(); }); document.body.append(i); i.click();
  });

  /* ---------- cópia de segurança: um único arquivo .livros (zip) com livros, notas, metas e anotações ---------- */
  const enc = o => new TextEncoder().encode(JSON.stringify(o)), dec = u => JSON.parse(new TextDecoder().decode(u)), KV = ['pastas', 'metas', 'leitura', 'conforto', 'dias', 'cores'];
  /* o arquivo é montado aos pedaços e lido um registro por vez: a biblioteca inteira nunca fica na memória */
  /* so: exporta um livro só, sem as preferências */
  F.exportLib = async (passo, so) => {
    const partes = [], tipos = {}; let buf = [], n = 0, erro = null; const solta = () => { if (buf.length) partes.push(new Blob(buf)); buf = []; n = 0; };
    const z = new fflate.Zip((e, c) => { if (e) erro = e; else { buf.push(c); n += c.length; if (n > 4e6) solta(); } }), poe = (nome, u) => { const f = new fflate.ZipPassThrough(nome); z.add(f); f.push(u, true); if (erro) throw erro; };
    poe('livros.json', enc({ formato: 'livros', versao: 2, data: new Date().toISOString(), livros: so ? [await DB.get('books', so)] : await DB.all('books'), paginas: so ? await DB.allOf('pages', so) : await DB.all('pages'), kv: so ? {} : Object.fromEntries(await Promise.all(KV.map(async k => [k, await DB.kv(k)]))) }));
    const l = []; for (const s of ['docs', 'blobs', 'files']) for (const id of so ? s === 'docs' ? [so] : await DB.keys(s, so) : await DB.ids(s)) if (!id.includes(':audio-')) l.push([s, id]);
    for (const [i, [s, id]] of l.entries()) { const r = await DB.get(s, id); if (!r) continue; if (s === 'docs') poe('textos/' + id + '.json', enc(r)); else { poe(s + '/' + encodeURIComponent(id), new Uint8Array(await r.blob.arrayBuffer())); tipos[s + '/' + id] = r.blob.type; } if (i % 8 === 0) passo?.(i / l.length); }
    poe('tipos.json', enc(tipos)); z.end(); if (erro) throw erro; solta(); return new Blob(partes, { type: 'application/zip' });
  };
  /* lê o índice do zip e abre só o registro pedido */
  const lerZip = async file => {
    const fim = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()); let p = fim.byteLength - 22; while (p >= 0 && fim.getUint32(p, true) !== 0x06054b50) p--; if (p < 0) throw new Error('zip');
    const v = new DataView(await file.slice(fim.getUint32(p + 16, true), fim.getUint32(p + 16, true) + fim.getUint32(p + 12, true)).arrayBuffer()), td = new TextDecoder(), m = new Map(); for (let i = 0; i + 46 <= v.byteLength && v.getUint32(i, true) === 0x02014b50;) { const a = v.getUint16(i + 28, true); m.set(td.decode(new Uint8Array(v.buffer, i + 46, a)), { c: v.getUint16(i + 10, true), n: v.getUint32(i + 20, true), t: v.getUint32(i + 24, true), o: v.getUint32(i + 42, true) }); i += 46 + a + v.getUint16(i + 30, true) + v.getUint16(i + 32, true); }
    return { nomes: [...m.keys()], ler: async nome => { const e = m.get(nome); if (!e) return null; const h = new DataView(await file.slice(e.o, e.o + 30).arrayBuffer()), a = e.o + 30 + h.getUint16(26, true) + h.getUint16(28, true), u = new Uint8Array(await file.slice(a, a + e.n).arrayBuffer()); return e.c ? fflate.inflateSync(u, { out: new Uint8Array(e.t) }) : u; } };
  };
  /* abre a cópia de um livro só: grava texto, imagens e arquivo, e devolve o que havia nela */
  F.abreLivro = async file => {
    const z = await lerZip(file), d = dec(await z.ler('livros.json')), t = await z.ler('tipos.json'), tipos = t ? dec(t) : {}, ids = []; if (d.formato !== 'livros' || d.livros?.length !== 1) throw new Error('livro');
    for (const k of z.nomes) { const x = /^textos\/(.+)\.json$/.exec(k), m = /^(blobs|files)\/(.+)$/.exec(k); if (x) await DB.put('docs', dec(await z.ler(k))); else if (m) { const id = decodeURIComponent(m[2]); await DB.put(m[1], { id, blob: new Blob([await z.ler(k)], { type: tipos[m[1] + '/' + id] || '' }) }); F.dropBlob(id); ids.push(m[1] + '/' + id); } } return { livro: d.livros[0], ids };
  };
  const cruza = F.cruza = (x, y) => (x.f != null) === (y.f != null) && (x.pg || y.pg ? x.pg === y.pg && x.r.some(p => y.r.some(q => Math.abs(p[1] - q[1]) < .004 && p[0] < q[0] + q[2] && q[0] < p[0] + p[2])) : x.a < y.b && y.a < x.b);
  /* mesmo livro aqui e na cópia: nada do que está aqui se perde. Marcações, notas, leituras e pastas se somam; o ponto da leitura é o mais recente */
  F.juntaLivro = (a, c) => {
    const r = { ...a }, un = (x, y) => [...new Set([...(x || []), ...(y || [])])], igual = a.kind === c.kind && a.len === c.len && a.n === c.n;
    r.reads = un(a.reads, c.reads).sort((x, y) => x - y); r.pastas = un(a.pastas, c.pastas); r.nota = a.nota || c.nota; for (const k of ['author', 'desc', 'year', 'isbn', 'pub', 'gb', 'audio']) r[k] = a[k] || c[k]; if (!a.genres?.length) r.genres = c.genres || [];
    if (c.univ?.n?.length) { const t = new Set((a.univ?.n || []).map(x => JSON.stringify(x))); r.univ = { ...c.univ, ...a.univ, n: [...(a.univ?.n || []), ...c.univ.n.filter(x => !t.has(JSON.stringify(x)))] }; }
    if (!igual) return r; r.fitas = un(a.fitas, c.fitas).sort((x, y) => x - y); if ((c.opened || 0) > (a.opened || 0)) { r.pos = c.pos; r.started = c.started; r.done = c.done; r.opened = c.opened; } else if (r.reads.length && !r.started) r.done = true;
    r.marks = (a.marks || []).map(m => ({ ...m }));
    for (const m of c.marks || []) { const q = r.marks.filter(x => x.id === m.id || cruza(x, m)); if (!q.length) r.marks.push(m); else if (m.nt && !q.some(x => x.nt)) q[0].nt = m.nt; } return r;
  };
  F.importLib = async file => {
    const ruim = () => new Error('Este arquivo não é uma cópia de segurança do Livros.'); if (F.soLer) throw new Error('Esta aba está só para consulta. Feche a outra e tente de novo.');
    let z, d, tipos; try { z = await lerZip(file); d = dec(await z.ler('livros.json')); const t = await z.ler('tipos.json'); tipos = t ? dec(t) : {}; } catch (e) { throw ruim(); } if (d.formato !== 'livros' || !Array.isArray(d.livros)) throw ruim();
    const meus = new Map((await DB.all('books')).map(b => [b.id, b])), vazia = [...meus.values()].every(b => b.fmt === 'Guia'), guia = [...meus.values()].some(b => b.fmt === 'Guia'), fora = new Set(d.livros.filter(b => b.fmt === 'Guia' && guia && !meus.has(b.id) && !b.marks?.length).map(b => b.id)), dono = id => id.split(':')[0], tem = { docs: new Set(await DB.ids('docs')), blobs: new Set(await DB.ids('blobs')), files: new Set(await DB.ids('files')) };
    for (const k of z.nomes) { const t = /^textos\/(.+)\.json$/.exec(k), m = /^(blobs|files)\/(.+)$/.exec(k); if (t) { if (!tem.docs.has(t[1]) && !fora.has(t[1])) await DB.put('docs', dec(await z.ler(k))); } else if (m) { const id = decodeURIComponent(m[2]); if (tem[m[1]].has(id) || fora.has(dono(id))) continue; await DB.put(m[1], { id, blob: new Blob([await z.ler(k)], { type: tipos[m[1] + '/' + id] || '' }) }); F.dropBlob(id); } }
    let novos = 0, juntos = 0; const mesmas = new Set(); for (const b of d.livros) { if (fora.has(b.id)) continue; const a = meus.get(b.id); if (!a || (a.st || []).length === (b.st || []).length) mesmas.add(b.id); if (a) juntos++; else novos++; await DB.put('books', a ? F.juntaLivro(a, b) : b); }
    for (const p of d.paginas || []) { if (!mesmas.has(dono(p.id))) continue; const q = await DB.get('pages', p.id); if (!q || (p.updated || 0) > (q.updated || 0)) await DB.put('pages', p); }
    const dias = { ...(d.kv?.dias || {}) }, mine = await DB.kv('dias') || {}; for (const k in mine) if (!dias[k] || (mine[k].n || 0) >= (dias[k].n || 0) && mine[k].min >= dias[k].min) dias[k] = mine[k]; else dias[k] = { ...dias[k], n: Math.max(mine[k].n || 0, dias[k].n || 0), min: Math.max(mine[k].min, dias[k].min) }; await DB.kv('dias', dias); const pa = await DB.kv('pastas') || [], ids = new Set(pa.map(p => p.id)); await DB.kv('pastas', [...pa, ...(d.kv?.pastas || []).filter(p => !ids.has(p.id))]);
    /* as preferências da cópia só entram num aparelho novo, sem livros */
    for (const k of ['metas', 'leitura', 'conforto', 'cores']) if (d.kv?.[k] && (vazia || await DB.kv(k) === undefined)) await DB.kv(k, d.kv[k]); if (vazia && d.kv?.leitura && !d.kv.conforto?.base) { const c = d.kv.conforto || await DB.kv('conforto'); if (c) await DB.kv('conforto', { ...c, base: 0 }); } return { novos, juntos };
  };
})();
