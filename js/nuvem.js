/* Livros — salvar no Google Drive e ter os mesmos livros em todos os aparelhos.
   No Drive há uma pasta "Livros". Cada livro tem dois arquivos:
     "Título.livros"         texto, imagens e arquivo original. Muda raramente, e também abre em Ajustes, Importar
     "Dados/Título.json"     marcações, notas, desenhos e o ponto da leitura. Pequeno, vai a cada mudança
   e "Dados/biblioteca.json" guarda pastas, metas, dias de leitura, cores e a lista do que foi excluído.
   Cada aparelho lembra como o arquivo estava na última vez (a base). Com ela dá para saber quem mudou o quê e juntar os dois lados.
   Um livro só sai de um aparelho quando a pessoa o exclui no Livros. Arquivo que some do Drive, erro ou lista vazia nunca apagam nada aqui. */
(function () {
  const F = window.Folha, U = F.u, DB = F.db, B = F.book, L = F.lib, ST = F.stats, K = F.cofre, D = F.drive, G = F.google, { el, put, ico } = F, N = F.nuvem = { on: false, auto: true, st: 'local', passo: '', ult: 0, pend: 0, ask: null };
  const pl = (n, a, b) => `${n.toLocaleString('pt-BR')} ${n === 1 ? a : b}`, bt = (t, f, c = '', at = {}) => el('button', { type: 'button', class: 'bt ' + c, onclick: f, ...at }, t), dimp = t => el('p', { class: 'dim' }, t), JS = 'application/json';
  const tam = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : b < 1e9 ? (b / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB' : (b / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' GB';
  const quando = t => { if (!t) return 'ainda não'; const m = Math.round((Date.now() - t) / 6e4), d = new Date(t), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : d.toDateString() === new Date().toDateString() ? `hoje, ${h}` : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) + `, ${h}`; };

  /* ---------- juntar: b = como estava, l = aqui, r = no Drive ---------- */
  const canon = N.canon = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(q => [q, v[q]])) : v) ?? '';
  const ig = (a, b) => a === b || canon(a) === canon(b), obj = x => !!x && typeof x === 'object' && !Array.isArray(x), CONJ = new Set(['marks', 'fitas', 'reads', 'pastas', 'genres', 'n', 'tg', 'items', 'paginas']), INTEIRO = new Set(['cover', 'pub', 'gb', 'r', 'at']);
  const m3 = N.m3 = (b, l, r, k) => {
    if (ig(l, r) || ig(r, b)) return l; if (ig(l, b)) return r; if (Array.isArray(l) && Array.isArray(r) && CONJ.has(k)) return conj(Array.isArray(b) ? b : [], l, r);
    if (obj(l) && obj(r) && !INTEIRO.has(k)) { const o = {}, q = obj(b) ? b : {}; for (const x of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = m3(q[x], l[x], r[x], x); if (v !== undefined) o[x] = v; } return o; } return l === undefined ? r : l;
  };
  /* listas: o que um lado acrescentou fica, o que um lado tirou sai, e o que foi mudado de um lado e tirado do outro fica */
  const conj = (b, l, r) => { const id = x => obj(x) ? x.id ?? canon(x) : canon(x), mb = new Map(b.map(x => [id(x), x])), ml = new Map(l.map(x => [id(x), x])), mr = new Map(r.map(x => [id(x), x])), o = []; for (const [i, x] of ml) { if (mr.has(i)) o.push(obj(x) ? m3(mb.get(i), x, mr.get(i)) : x); else if (!mb.has(i) || !ig(x, mb.get(i))) o.push(x); } for (const [i, x] of mr) if (!ml.has(i) && (!mb.has(i) || !ig(x, mb.get(i)))) o.push(x); return o; };
  const LUGAR = ['pos', 'started', 'done', 'opened'], FOLHA = ['lay', 'st', 'lv', 'len', 'toc'];
  N.junta = (base, a, c) => {                                                  // a, c: { livro, paginas }
    c = JSON.parse(JSON.stringify(c)); const x = a.livro, y = c.livro; let v; if (base) { v = { ...m3(base.livro, x, y) }; const so = (ks, o) => { for (const k of ks) if (o[k] === undefined) delete v[k]; else v[k] = o[k]; }, mudou = (ks, o) => ks.some(k => !ig(o[k], base.livro[k]));
      if (mudou(LUGAR, x) && mudou(LUGAR, y)) so(LUGAR, (y.opened || 0) > (x.opened || 0) ? y : x); so(FOLHA, mudou(FOLHA, x) ? x : y); if (v.audio && x.audio?.at && y.audio?.at) v.audio = { ...v.audio, at: y.audio.at.em > x.audio.at.em ? y.audio.at : x.audio.at }; } else v = F.juntaLivro(x, y);
    /* duas marcações da mesma cor no mesmo trecho, uma de cada aparelho: fica uma, com as notas das duas */
    const ids = new Set((x.marks || []).map(m => m.id)), out = [], de = (v.marks || []).map(m => ({ ...m })), daqui = de.filter(m => ids.has(m.id)); for (const m of de) { const q = !ids.has(m.id) && daqui.find(p => F.cruza(p, m)); if (!q) out.push(m); else if (m.nt && !(q.nt || '').includes(m.nt)) q.nt = q.nt ? q.nt + '\n' + m.nt : m.nt; } v.marks = out; v.fitas = [...(v.fitas || [])].sort((p, q) => p - q); v.reads = [...(v.reads || [])].sort((p, q) => p - q);
    return { livro: v, paginas: conj(base?.paginas || [], a.paginas, c.paginas).filter(p => p.items?.length) };
  };
  /* dias: páginas e minutos lidos em dois aparelhos no mesmo dia se somam */
  const semPg = d => Object.fromEntries(Object.entries(d || {}).map(([k, { pg, ...v }]) => [k, v]));
  N.juntaBib = (b, l, r) => { const o = { apagados: m3(b?.apagados, l.apagados, r.apagados) || {}, pastas: conj(b?.pastas || [], l.pastas, r.pastas), metas: m3(b?.metas, l.metas, r.metas), cores: m3(b?.cores, l.cores, r.cores), dias: {} }; for (const k of new Set([...Object.keys(l.dias), ...Object.keys(r.dias)])) { const x = l.dias[k], y = r.dias[k], z = b?.dias?.[k]; if (!x || !y) { o.dias[k] = x || y; continue; } const s = q => b ? Math.max(x[q] || 0, y[q] || 0, (x[q] || 0) + (y[q] || 0) - (z?.[q] || 0)) : Math.max(x[q] || 0, y[q] || 0); o.dias[k] = { min: s('min'), n: s('n'), ...(x.ok || y.ok ? { ok: 1 } : {}) }; } return o; };

  /* ---------- o que há neste aparelho ---------- */
  const limpo = b => { const { pages, ...r } = b; return JSON.parse(JSON.stringify(r)); }, dados = async b => ({ livro: limpo(b), paginas: JSON.parse(JSON.stringify(await DB.allOf('pages', b.id))) });
  const meus = async () => (await DB.all('books')).filter(b => b.fmt !== 'Guia'), biblioteca = async () => JSON.parse(JSON.stringify({ apagados: await K.conf('apagados') || {}, pastas: await DB.kv('pastas') || [], metas: await DB.kv('metas') || null, cores: await DB.kv('cores') || null, dias: semPg(await DB.kv('dias')) }));
  const idsDe = async id => [...(await DB.keys('blobs', id)).map(x => 'blobs/' + x), ...(await DB.keys('files', id)).filter(x => !x.includes(':audio-')).map(x => 'files/' + x)].sort(), assina = async (b, ids) => (await K.sha(K.utf([...ids, b.rico || 0, b.orig ? 1 : 0].join('|')))).slice(0, 20);
  let recs = {}; const guarda = () => K.conf('recs', recs), base = (k, v) => K.conf('base:' + k, v);
  const difere = async b => !recs['b:' + b.id] || recs['b:' + b.id].pend || !ig(await dados(b), await base('b:' + b.id)), falta = async b => !recs['c:' + b.id] || recs['c:' + b.id].pend || recs['c:' + b.id].sig !== await assina(b, await idsDe(b.id));
  N.conta = async () => { let n = 0; for (const b of await meus()) if (await difere(b) || await falta(b)) n++; if (recs.l && !ig(await biblioteca(), await base('l'))) n = Math.max(n, 1); return N.pend = n; };

  /* exclusão feita aqui: fica anotada antes, para seguir aos outros aparelhos */
  let calado = false; const tira0 = B.remove; B.remove = async b => { if (!calado && !F.soLer && b.fmt !== 'Guia' && (N.on || recs['c:' + b.id] || recs['b:' + b.id])) { const a = await K.conf('apagados') || {}; a[b.id] = { t: b.title, em: Date.now() }; await K.conf('apagados', a).catch(() => { }); } return tira0(b); };

  /* ---------- uma rodada ---------- */
  const so = (st, passo = '') => { N.st = st; N.passo = passo; F.emit('nuvem'); }, passo = t => so('sinc', t), espera = () => Object.assign(new Error('depois'), { depois: true });
  /* só troca dados com a estante parada: nenhum livro, janela ou campo aberto */
  const livre = () => F.ready && F.mode === 'library' && !F.app.book && !F.reader?.on && !document.getElementById('busy') && L.stack.every(x => x === painel) && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  const nome = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110) || 'Sem título', titulo = b => nome(b.title + (b.author ? ' - ' + b.author : ''));
  const MEU = "appProperties has { key='app' and value='livros' }", chave = f => f.appProperties?.livros, fora = f => !!(f.explicitlyTrashed || f.trashed);
  const le = async f => { const o = JSON.parse(K.txt(await D.download(f.id, f.sha256Checksum))); if (!/^livros-/.test(o.formato) || !o.conteudo) throw D.err('ilegivel'); if (o.versao > 1) throw D.err('versao'); return o.conteudo; }, embala = (formato, conteudo) => K.utf(JSON.stringify({ formato, versao: 1, conteudo }));

  async function conta() { const a = await D.about(), u = { id: a.user.permissionId, email: a.user.emailAddress }, c = await K.conf('conta'); N.espaco = a.storageQuota || null; if (c && c.id !== u.id) { N.ask = { antiga: c.email, nova: u }; throw Object.assign(new Error('conta'), { ask: true }); } if (!c) await K.conf('conta', u); G.mail = u.email; }
  async function lista() {
    const m = new Map(), poe = f => { const k = chave(f); if (!k) return; const l = m.get(k) || []; l.push(f); l.sort((a, b) => a.createdTime < b.createdTime ? -1 : a.createdTime > b.createdTime ? 1 : a.id < b.id ? -1 : 1); m.set(k, l); }; for (const f of await D.list(MEU + ' and trashed=false')) poe(f);
    /* conhecido, mas fora da lista: pergunta por ele. Se saiu mesmo, esquece o registro, e o livro daqui sobe de novo */
    const some = []; for (const k in recs) { if (m.has(k)) continue; let f = null; try { f = await D.meta(recs[k].id); } catch (e) { if (e.k !== 'sumiu') throw e; } if (f && !fora(f)) poe(f); else if (!(recs[k].pend && !f)) some.push(k); }
    if (some.length) { if (recs.l && !some.includes('l')) { const f = await D.meta(recs.l.id); if (f.headRevisionId !== m.get('l')?.[0]?.headRevisionId) throw espera(); } } return [m, some];
  }
  const pasta = async (m, k, n, pai) => { const f = m.get(k)?.[0]; if (f) { recs[k] = { id: f.id }; return f.id; } const id = recs[k]?.id || await D.newId(); recs[k] = { id, pend: 1 }; await guarda(); try { await D.folder(id, n, pai, { app: 'livros', livros: k }); } catch (e) { if (e.k !== 'existe') throw e; } recs[k] = { id }; await guarda(); return id; };
  /* envia e confere. Antes de trocar um arquivo, confirma que ninguém mexeu nele desde a última leitura */
  const envia = async (m, k, { name, pai, bytes, mime, x, passoDe }) => {
    const f = m.get(k)?.[0]; let r; if (f) { const g = await D.meta(f.id); if (fora(g) || g.headRevisionId !== (recs[k]?.rev || f.headRevisionId)) throw espera(); r = await D.upload({ id: f.id, meta: { name, ...(x ? { appProperties: x } : {}) }, bytes, mime, onStep: passoDe }); }
    else { const id = recs[k]?.pend ? recs[k].id : await D.newId(); recs[k] = { id, pend: 1 }; await guarda(); r = await D.upload({ id, create: true, meta: { name, parents: [pai], appProperties: { app: 'livros', livros: k, ...x } }, bytes, mime, onStep: passoDe }); }
    recs[k] = { id: r.id, rev: r.headRevisionId, ...(x || {}) }; await guarda(); for (const o of (m.get(k) || []).slice(1)) await D.trash(o.id).catch(() => { }); m.set(k, [r]);
  };
  /* põe o livro juntado no banco e no que está na memória, de uma vez */
  const aplica = async (v, paginas) => { const o = L.books.find(q => q.id === v.id), n = JSON.parse(JSON.stringify(v)); if (o) { for (const k of Object.keys(o)) if (k !== 'pages' && !(k in n)) delete o[k]; Object.assign(o, n); B.forget(o.id); B.load(o); } else L.books.push(B.load(n)); await DB.put('books', v); const ps = new Set(paginas.map(p => p.id)); for (const k of await DB.keys('pages', v.id)) if (!ps.has(k)) await DB.del('pages', k); for (const p of paginas) await DB.put('pages', p); await F.bitmap(v.cover.img); };
  const semDig = async () => { for (const x of await meus()) if (x.dig == null) { const o = L.books.find(q => q.id === x.id) || x; await B.digital(o); await B.save(o); } };
  /* livros exatamente iguais, no mesmo formato, viram um só. Fica o de menor identificador, para todos os aparelhos escolherem o mesmo.
     Vale a leitura mais adiantada; marcações, notas, bilhetes, leituras e pastas dos dois se somam */
  const longe = b => b.done ? 1e12 : b.started ? b.pos || 0 : -1;
  const funde = async (pulo, vivo, antigos) => {
    const g = new Map(); let feito = null; for (const b of await meus()) if (b.dig && !pulo.has(b.id)) g.set(b.dig, [...(g.get(b.dig) || []), b.id]);
    for (const l of g.values()) for (const id of l.sort().slice(1)) {
      const a = await DB.get('books', l[0]), o = await DB.get('books', id); if (!a || !o || a.kind !== o.kind || a.len !== o.len || a.n !== o.n) continue; const da = await dados(a), dd = await dados(o), guia = longe(o) > longe(a) || longe(o) === longe(a) && o.added < a.added, [x, y] = guia ? [dd, da] : [da, dd];
      const ob = B.setPages({ ...o }), ab = B.setPages({ ...a }), levadas = new Map(); for (const p of dd.paginas) { const i = +p.id.split(':')[1], n = canon(a.st) === canon(o.st) ? i : B.spreadOf(B.pageOf(ab, B.posOf(ob, B.first(i)))), k = a.id + ':' + n, q = levadas.get(k); levadas.set(k, q ? { ...q, items: [...q.items, ...p.items] } : { ...p, id: k }); }
      const v = N.junta(null, { livro: { ...x.livro, id: a.id }, paginas: da.paginas }, { livro: { ...y.livro, id: a.id }, paginas: [...levadas.values()] }); for (const k of FOLHA) if (da.livro[k] === undefined) delete v.livro[k]; else v.livro[k] = da.livro[k];
      for (const k of LUGAR) v.livro[k] = x.livro[k]; Object.assign(v.livro, { opened: Math.max(a.opened || 0, o.opened || 0), added: Math.min(a.added, o.added), dig: a.dig, cover: a.cover });
      /* a capa de quem leu mais, se for outra */
      const c1 = guia && await DB.get('blobs', o.cover.img), c0 = guia && await DB.get('blobs', a.cover.img), troca = c1 && c0 && c1.blob.size !== c0.blob.size && a.id + ':capa-' + o.id; vivo(); calado = true;
      try { /* os arquivos de áudio deste aparelho acompanham o livro que fica */ if (v.livro.audio) v.livro.audio = { ...v.livro.audio, l: v.livro.audio.l.map(q => q.k === 'arq' ? { ...q, v: q.v.replace(o.id + ':', a.id + ':') } : q), ...(v.livro.audio.at ? { at: { ...v.livro.audio.at, v: v.livro.audio.at.v.replace(o.id + ':', a.id + ':') } } : {}) }; for (const k of await DB.keys('files', o.id)) if (k.includes(':audio-') && v.livro.audio?.l.some(q => q.v === k.replace(o.id + ':', a.id + ':'))) await DB.bruto('files', { id: k.replace(o.id + ':', a.id + ':'), blob: (await DB.get('files', k)).blob }); if (troca) { await DB.put('blobs', { id: troca, blob: c1.blob }); v.livro.cover = { ...o.cover, img: troca }; } await K.conf('apagados', { ...await K.conf('apagados'), [o.id]: antigos[o.id] || { t: o.title, em: Date.now(), junto: a.id } }); await aplica(v.livro, v.paginas); L.books = L.books.filter(q => q.id !== o.id); await B.remove(o); if (troca) await DB.del('blobs', a.cover.img); } finally { calado = false; } feito = v.livro;
    } return feito;
  };

  async function rodada() {
    if (!N.contaOk) { await conta(); N.contaOk = true; } const [m, some] = await lista(), pode = livre(); let mudou = false, adiou = false, erroLivro = null; const antigos = {}; await semDig(); const vivo = () => { if (!livre()) throw espera(); };

    /* 1. biblioteca: antes de tudo, porque diz o que foi excluído */
    const lj = m.get('l') || [], novoL = lj.some(f => f.headRevisionId !== recs.l?.rev) || lj.length > 1; let bib = await biblioteca();
    /* um livro que voltou por aqui, de uma cópia, deixa de contar como excluído */
    let volta = false; for (const b of await meus()) if (bib.apagados[b.id]) { delete bib.apagados[b.id]; volta = true; } if (volta) await K.conf('apagados', bib.apagados);
    if (novoL && !pode) adiou = true; else if (novoL) {
      const antes = bib.apagados; let bs = await base('l'), ult; for (const f of lj) { const r = await le(f); bib = JSON.parse(JSON.stringify(N.juntaBib(bs, bib, r))); ult = r; } vivo(); calado = true; try {
        for (const b of await meus()) { if (!bib.apagados[b.id] || antes[b.id]) continue; const tb = bib.apagados[b.id]; if (tb.junto) { antigos[b.id] = tb; delete bib.apagados[b.id]; continue; } const bl = await base('b:' + b.id), d = await dados(b), miolo = q => canon([q.livro.marks, q.livro.nota, q.livro.univ, q.livro.fitas, q.paginas]); if (bl && miolo(bl) !== miolo(d)) { delete bib.apagados[b.id]; continue; } vivo(); L.books = L.books.filter(x => x.id !== b.id); await B.remove(b); for (const k of ['b:', 'c:']) { delete recs[k + b.id]; await base(k + b.id, null); } mudou = true; }
        await K.conf('apagados', bib.apagados); const pg = await DB.kv('dias') || {}; for (const k in pg) if (pg[k].pg && bib.dias[k]) bib.dias[k] = { ...bib.dias[k], pg: pg[k].pg }; await DB.kv('dias', bib.dias); await DB.kv('pastas', bib.pastas); L.pastas = bib.pastas; if (bib.metas) await DB.kv('metas', bib.metas); if (bib.cores) await B.cores(bib.cores); await ST.load();
      } finally { calado = false; } if (lj.length === 1) await base('l', ult); recs.l = { id: lj[0].id, rev: lj[0].headRevisionId }; await guarda(); mudou = true;
    }

    for (const k of some) { delete recs[k]; await base(k, null); } if (some.length) await guarda();

    /* 2. receber */
    const cheg = [...m.keys()].filter(k => k.startsWith('b:') && m.has('c:' + k.slice(2)) && !bib.apagados[k.slice(2)]).map(k => k.slice(2)), aqui = new Map((await meus()).map(b => [b.id, b])), ler = cheg.filter(id => !aqui.has(id) || m.get('b:' + id).some(f => f.headRevisionId !== recs['b:' + id]?.rev) || m.get('c:' + id)[0].headRevisionId !== recs['c:' + id]?.rev), pulo = new Set(ler);
    if (ler.length && !pode) adiou = true; else for (const [i, id] of ler.entries()) {
      try {
        const cf = m.get('c:' + id)[0], bf = m.get('b:' + id), t = nome(cf.name.replace(/\.livros$/, '')); passo(`Recebendo ${i + 1} de ${ler.length}: ${t}`); let a = await DB.get('books', id); const rc = recs['c:' + id];
        const rs = []; for (const f of bf) rs.push(await le(f));
        const quer = !a || cf.headRevisionId !== rc?.rev && cf.appProperties?.sig !== await assina(a, await idsDe(id)); let ab = null; if (quer) { const by = await D.download(cf.id, cf.sha256Checksum), sig0 = a && await assina(a, await idsDe(id)); vivo(); calado = true; try { ab = await F.abreLivro(new Blob([by])); if (a && rc && sig0 === rc.sig) for (const k of await idsDe(id)) if (!ab.ids.includes(k)) await DB.del(k.split('/')[0], k.slice(k.indexOf('/') + 1)); } finally { calado = false; } }
        a = await DB.get('books', id); let v = a ? await dados(a) : rs[0]; const bs = a ? await base('b:' + id) : null; if (a) for (const r of rs) v = N.junta(bs, v, r); vivo(); calado = true;
        try { await aplica(v.livro, v.paginas); } finally { calado = false; }
        await base('b:' + id, rs[rs.length - 1]); recs['b:' + id] = { id: bf[0].id, rev: bf[0].headRevisionId, ...(bf.length > 1 ? { pend: 1 } : {}) }; recs['c:' + id] = { id: cf.id, rev: cf.headRevisionId, sig: cf.appProperties?.sig }; await guarda(); mudou = true; pulo.delete(id);
      } catch (e) { if (!e.k || ['auth', 'rede', 'cheio', 'servidor'].includes(e.k)) { if (mudou) pinta(); throw e; } erroLivro = e; }                 // arquivo ruim: fica só ele de fora
    }
    /* 3. o mesmo livro, posto na estante em mais de um aparelho */
    if (pode) { await semDig(); vivo(); const f = await funde(pulo, vivo, antigos); if (f) { mudou = true; F.toast(`“${f.title}” estava repetido. Juntei em um só${f.started && !f.done ? `, na página ${B.pageOf(f, f.pos)}` : ''}.`); } }
    if (mudou) pinta();

    /* 4. enviar. Com coisa por receber, só segue o que já existe lá, para não duplicar livros */
    const raiz = await pasta(m, 'r', 'Livros', null), dir = await pasta(m, 'd', 'Dados', raiz), agora = await biblioteca();
    if (!(novoL && !pode) && (lj.length !== 1 || !ig(agora, await base('l')))) { await envia(m, 'l', { name: 'biblioteca.json', pai: dir, bytes: embala('livros-biblioteca', agora), mime: JS }); await base('l', agora); }
    for (const id in agora.apagados) { for (const k of ['b:' + id, 'c:' + id]) { if (!(novoL && !pode)) for (const f of m.get(k) || []) await D.trash(f.id); if (recs[k]) { delete recs[k]; await base(k, null); } } } await guarda();
    const vai = []; for (const b of await meus()) { if (pulo.has(b.id) || adiou && !recs['b:' + b.id]) continue; const c = await falta(b), d = await difere(b); if (c || d) vai.push([b.id, c, d]); }
    for (const [i, [id, c, d]] of vai.entries()) {
      let b = await DB.get('books', id); if (!b) continue; const t = `Salvando ${i + 1} de ${vai.length}: ${b.title}`; passo(t); const sig = await assina(b, await idsDe(id));
      if (c) { if (m.get('c:' + id)?.[0]?.appProperties?.sig === sig) recs['c:' + id] = { id: m.get('c:' + id)[0].id, rev: m.get('c:' + id)[0].headRevisionId, sig }; else await envia(m, 'c:' + id, { name: titulo(b) + '.livros', pai: raiz, bytes: new Uint8Array(await (await F.exportLib(null, id)).arrayBuffer()), mime: 'application/zip', x: { sig }, passoDe: q => passo(`${t} (${Math.round(q * 100)}%)`) }); await guarda(); }
      b = await DB.get('books', id); if (!b) continue; if (d) { const v = await dados(b); await envia(m, 'b:' + id, { name: titulo(b) + '.json', pai: dir, bytes: embala('livros-dados', v), mime: JS }); await base('b:' + id, v); }
    }
    N.livros = { n: 0, t: 0 }; for (const [k, l] of m) if (k.startsWith('c:') && !agora.apagados[k.slice(2)]) { N.livros.n++; N.livros.t += +l[0].size || 0; } if (erroLivro) throw erroLivro; if (adiou) throw espera();
  }
  const pinta = () => { if (F.mode !== 'library' || F.app.book) return; const f = F.scene.focused?.()?.id; L.sync(L.books.some(b => b.id === f) ? f : undefined); L.paint(); };

  /* ---------- quando ---------- */
  const DIZ = { rede: 'Sem conexão com o Google. Suas mudanças estão salvas aqui e seguem depois.', cheio: 'O Google Drive está sem espaço. As mudanças ficam salvas aqui.', versao: 'O Drive foi gravado por uma versão mais nova do Livros. Atualize este aparelho.', integridade: 'Um arquivo chegou incompleto do Drive. Vou tentar de novo.', ilegivel: 'Um arquivo do Drive não pôde ser lido. Os outros livros foram salvos.' };
  let rodando = null, tm = 0, seq = 0, sujo = false; const logo = N.logo = ms => { clearTimeout(tm); if (N.on && N.auto) tm = setTimeout(() => N.roda(), ms); };
  N.roda = () => rodando ||= (async () => {
    if (!N.on || F.soLer || N.ask) return false; if (navigator.onLine === false) { so('off', DIZ.rede); return false; } if (!G.ok()) { await N.conta().catch(() => { }); so('entrar'); return false; } sujo = false; so('sinc', 'Conferindo o Drive');
    try { await rodada(); N.ult = Date.now(); await K.conf('ultima', N.ult); await N.conta(); seq = 0; so('ok'); if (N.pend || sujo) logo(4000); return true; }
    catch (e) { calado = false; await N.conta().catch(() => { }); if (e.ask) so('ask'); else if (e.depois) { so('espera'); if (++seq < 40) logo(Math.min(60000, 3000 * seq)); } else if (e.k === 'auth') so('entrar'); else if (e.k === 'rede') so('off', DIZ.rede); else { console.error(e); so('erro', DIZ[e.k] || 'O Google Drive não respondeu direito. Vou tentar de novo.'); } return false; }
  })().finally(() => { rodando = null; });
  F.on('gravou', (s, id) => { if (calado || !N.on || s === 'thumbs' || s === 'kv' && !['pastas', 'dias', 'metas', 'cores'].includes(id)) return; sujo = true; if (N.st === 'ok') so('espera'); if (N.auto && !rodando) { clearTimeout(tm); logo(F.mode === 'library' && !F.app.book ? 3000 : 25000); } });
  addEventListener('online', () => logo(500)); addEventListener('offline', () => N.on && so('off', DIZ.rede)); document.addEventListener('visibilitychange', () => { if (!N.on || !N.auto) return; if (document.hidden) { if (sujo && G.ok()) N.roda(); } else logo(800); });
  setInterval(() => { if (N.on && N.auto && !document.hidden && (G.ok() ? !rodando : N.st !== 'entrar' && N.st !== 'off')) N.roda(); }, 45000);
  N.start = async () => { if (!G.works()) return; try { N.on = !!await K.conf('ligado'); N.auto = await K.conf('auto') ?? true; N.ult = await K.conf('ultima') || 0; recs = await K.conf('recs') || {}; await G.load(); } catch (e) { N.morto = true; return; } if (N.on) { N.st = G.ok() ? 'espera' : 'entrar'; await N.conta().catch(() => { }); logo(1500); } F.emit('nuvem'); if (F.mode === 'library' && N.on) L.paint(); };

  const falha = e => { if (e?.code !== 'cancelada') F.toast(e?.message || 'Não deu certo. Tente de novo.'); };
  /* direto no toque, sem espera antes: o navegador só abre a janela assim */
  N.entra = trocar => { const p = G.connect(trocar); F.emit('nuvem'); return p.then(async () => { N.on = true; N.contaOk = false; N.ask = null; await K.conf('ligado', true); F.toast('Conectado ao Google Drive.'); await N.roda(); if (F.mode === 'library' && !L.stack.length) L.paint(); }).catch(falha).finally(() => F.emit('nuvem')); };
  const sai = () => L.ask('Desconectar o Google Drive?', 'Os livros continuam neste aparelho e no Drive. Só param de se atualizar um com o outro.', 'Desconectar', async () => { N.on = false; clearTimeout(tm); N.contaOk = false; N.ask = null; await G.forget(); await K.conf('ligado', false); so('local'); L.paint(); });
  const outraConta = async () => { const u = N.ask.nova, sel = ['conta', 'acesso', 'selo', 'ligado', 'auto'], g = {}; for (const k of sel) g[k] = await K.conf(k); await K.limpa(); g.conta = u; for (const k of sel) if (g[k] !== undefined) await K.conf(k, g[k]); recs = {}; N.ask = null; N.ult = 0; N.contaOk = false; N.roda(); };

  /* ---------- botão no Início ---------- */
  const OLHA = () => !N.on ? ['nuvem', 'Salvar no Google Drive', ''] : { ok: ['nuvem', 'Tudo salvo no Google Drive', ''], sinc: ['nuvem', 'Salvando no Google Drive', 'vai'], espera: ['nuvem', 'Mudanças para salvar no Google Drive', 'vai'], off: ['nuvem', 'Sem conexão com o Google', 'fora'], entrar: ['nuvem', 'Entrar de novo no Google', 'pede'], erro: ['nuvem', 'O Google Drive precisa de atenção', 'pede'], ask: ['nuvem', 'O Google Drive precisa de você', 'pede'], local: ['nuvem', 'Google Drive', ''] }[N.st];
  let bot = null; const veste = () => { if (!bot) return; const [, t, c] = OLHA(); bot.className = 'ib nv ' + (N.on ? 'liga ' : '') + c; bot.title = t; bot.setAttribute('aria-label', t); };
  N.botao = () => { if (!G.works() || N.morto) return null; bot ||= F.btn('nuvem', '', () => N.on && N.st === 'entrar' && navigator.onLine !== false ? N.entra() : N.abre()); veste(); return bot; };
  /* no Início, só quando há algo que ainda não foi salvo e falta entrar */
  N.aviso = () => N.on && N.st === 'entrar' && N.pend ? el('div', { class: 'aviso' }, el('p', null, `${pl(N.pend, 'mudança está salva', 'mudanças estão salvas')} só neste aparelho. Entre no Google para ${N.pend === 1 ? 'ela ir' : 'irem'} ao Drive.`), el('div', { class: 'row l' }, bt('Entrar com Google', () => N.entra(), 'pri'))) : null;

  /* ---------- página ---------- */
  let painel = null, desenha = () => { }; const lin = (a, b) => el('div', { class: 'nvl' }, el('span', null, a), el('b', null, b));
  const codigo = () => { const i = el('input', { type: 'text', placeholder: 'FOLHA-…', 'aria-label': 'Código', autocomplete: 'off', spellcheck: 'false' }), m = L.modal('Colar código', [el('p', { class: 'tx' }, 'Use só se a janela do Google mostrou um código para copiar.'), el('div', { class: 'fld' }, i), el('div', { class: 'row' }, bt('Cancelar', () => m.close()), bt('Conectar', () => G.code(i.value).then(() => m.close(), falha), 'pri'))], { cls: 'sm' }); i.focus(); };
  const excluidos = async () => { const a = await K.conf('apagados') || {}; if (!G.ok() || !Object.keys(a).length) return []; const m = new Map(); for (const f of await D.list(MEU + ' and trashed=true')) { const k = chave(f); if (k && a[k.slice(2)]) m.set(k, f); } return Object.keys(a).filter(id => !a[id].junto && m.has('b:' + id) && m.has('c:' + id)).map(id => ({ id, ...a[id], f: [m.get('c:' + id), m.get('b:' + id)] })).sort((x, y) => y.em - x.em); };
  const verExcluidos = async () => { const w = el('div', { class: 'aj' }, dimp('Procurando no Drive…')); L.modal('Livros excluídos', [w], { cls: 'sm' }); const mostra = async () => { let l; try { l = await excluidos(); } catch (e) { return put(w, dimp('Não consegui consultar o Drive agora.')); } put(w, dimp(l.length ? 'O Google guarda por 30 dias o que vai para a lixeira dele. Devolver traz o livro com as marcações.' : 'Nenhum livro excluído na lixeira do Drive.'), l.map(x => el('div', { class: 'nvl' }, el('span', null, el('b', null, x.t), el('small', null, `Excluído ${quando(x.em)}`)), bt('Devolver', async e => { e.target.disabled = true; try { for (const f of x.f) await D.trash(f.id, false); const a = await K.conf('apagados') || {}; delete a[x.id]; await K.conf('apagados', a); F.toast(`“${x.t}” está voltando para a estante.`); L.closeAll(); N.roda(); } catch (q) { e.target.disabled = false; F.toast('Não consegui devolver agora.'); } })))); }; mostra(); };
  N.abre = () => {
    const w = el('div', { class: 'aj nvp' }); desenha = async () => {
      if (!painel) return; const o = [], c = await K.conf('conta').catch(() => null), ok = G.ok();
      if (!N.on) o.push(el('p', { class: 'tx' }, 'Seus livros, marcações, notas e o ponto da leitura ficam salvos no seu Google Drive e aparecem em todos os aparelhos em que você entrar com a mesma conta.'), el('div', { class: 'row l' }, bt(G.waiting() ? 'Abrir a janela do Google de novo' : 'Entrar com Google', () => N.entra(), 'pri'), G.waiting() ? bt('Colar código', codigo) : null), dimp('É a mesma conexão do Folha, então a janela do Google mostra o nome Folha. Os livros vão para uma pasta própria, chamada Livros, separada dos cadernos.'), dimp('Este acesso só alcança arquivos criados pelo Livros e pelo Folha, nunca o resto do seu Drive.'));
      else {
        if (N.ask) o.push(el('div', { class: 'aviso' }, el('p', null, `Estes livros são salvos na conta ${N.ask.antiga}. Você entrou com ${N.ask.nova.email}. Nada foi enviado.`), el('div', { class: 'row l' }, bt('Entrar com a conta de antes', () => N.entra(true), 'pri'), bt('Usar esta conta', () => L.ask('Usar ' + N.ask.nova.email + '?', 'Os livros deste aparelho vão para o Drive dessa conta. Na conta anterior tudo fica como está.', 'Usar esta conta', outraConta)))));
        const est = { ok: 'Tudo salvo', sinc: N.passo || 'Salvando', espera: 'Há mudanças para salvar', off: 'Sem conexão', entrar: 'Falta entrar no Google', erro: 'Não terminou', ask: 'Precisa de você', local: 'Pronto' }[N.st];
        o.push(el('div', { class: 'nve ' + N.st, 'aria-live': 'polite' }, el('span', { html: ico('nuvem', 26) }), el('div', null, el('b', null, est), el('small', null, N.st === 'off' || N.st === 'erro' ? N.passo : `Última vez: ${quando(N.ult)}`))));
        o.push(el('div', { class: 'row l' }, !ok && !N.ask ? bt('Entrar com Google', () => N.entra(), 'pri') : N.ask ? null : bt('Salvar agora', () => N.roda().then(r => r && F.toast('Tudo salvo no Google Drive.')), 'pri', { disabled: N.st === 'sinc' }), G.waiting() ? bt('Colar código', codigo) : null)); if (!ok) o.push(dimp('O Google libera o acesso por cerca de 1 hora de cada vez. Enquanto isso, tudo continua salvo neste aparelho.'));
        o.push(el('label', { class: 'tg' }, el('input', { type: 'checkbox', checked: N.auto, onchange: async e => { N.auto = e.target.checked; await K.conf('auto', N.auto); logo(200); } }), 'Salvar sozinho'), lin('Conta', c?.email || '…'), lin('Pasta no Drive', 'Livros'), N.livros ? lin('No Drive', `${pl(N.livros.n, 'livro', 'livros')} (${tam(N.livros.t)})`) : null, N.pend ? lin('Para salvar', pl(N.pend, 'item', 'itens')) : null, N.espaco?.limit ? lin('Espaço livre no Drive', tam(Math.max(0, N.espaco.limit - N.espaco.usage))) : null);
        o.push(dimp('Excluir um livro aqui também o tira do Drive e dos outros aparelhos. Ele fica 30 dias na lixeira do Drive. O fundo, a letra e o tamanho do texto são de cada aparelho.'), el('div', { class: 'row l' }, ok ? bt('Livros excluídos', verExcluidos) : null, bt('Desconectar', sai)));
      } put(w, ...o);
    }; painel = L.modal('Salvar no Google Drive', [w], { cls: 'sm', onclose: () => { painel = null; if (F.mode === 'library') setTimeout(() => !L.stack.length && L.paint(), 0); } }); desenha();
  };
  const des = F.debounce(() => desenha(), 120); let era = ''; F.on('nuvem', () => { veste(); if (painel) des(); const k = N.st + (N.pend > 0); if (k !== era) { era = k; if (livre() && !L.stack.length && L.tab === 'inicio' && (N.st === 'entrar' || N.st === 'ok')) L.paint(); } });
})();
