/* Livros — leitura dos arquivos de livro. Cada formato vira a mesma estrutura:
   { kind:'texto'|'pdf'|'imagens', title, author, desc, year, lang, genres, cover:Blob, blocks, toc, res }
   blocks = [{ t:'p'|'h1'|'h2'|'q'|'hr'|'img', s:'texto', r:[[início, fim, 1 itálico | 2 negrito | 3 ambos]], src }] */
(function () {
  const F = window.Folha, X = F.formats = {}, U8 = b => new Uint8Array(b), txt = u => new TextDecoder().decode(u), clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const fail = m => Object.assign(new Error(m), { say: true });
  const DRM = 'Este livro tem proteção contra cópia (DRM) e só abre no aplicativo da loja onde foi comprado.';
  X.accept = '.epub,.pdf,.mobi,.azw,.azw3,.prc,.txt,.docx,.fb2,.cbz,.html,.htm,.zip';
  X.names = ['EPUB', 'PDF', 'MOBI', 'AZW3', 'TXT', 'DOCX', 'FB2', 'CBZ'];
  const mime = n => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' })[(n.split('.').pop() || '').toLowerCase()];
  const strip = h => { const d = new DOMParser().parseFromString(h || '', 'text/html'); return clean(d.body.textContent); };
  const year = s => { const m = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(s || ''); return m ? +m[1] : null; };

  /* ---------- HTML → blocos ---------- */
  const BLK = new Set('address article aside blockquote body center dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table tr ul title subtitle epigraph poem stanza v cite text-author empty-line annotation'.split(' '));
  const SKIP = new Set('script style head template noscript iframe object audio video math rt rp button input select textarea'.split(' '));
  X.html = (root, out, ids, img) => {                                 // img(elemento) → chave da imagem ou null
    let cur = null; const flush = () => { if (cur) { let s = cur.s.replace(/ +$/, ''); if (s) { const b = { t: cur.t, s }; const r = cur.r.map(q => [q[0], Math.min(q[1], s.length), q[2]]).filter(q => q[1] > q[0]); if (r.length) b.r = r; out.push(b); } } cur = null; };
    const add = (v, st, type) => { v = v.replace(/[\s\u200b\ufeff]+/g, ' '); if (!cur) { v = v.replace(/^ /, ''); if (!v) return; cur = { t: type, s: '', r: [] }; } if (cur.s.endsWith(' ')) v = v.replace(/^ /, ''); if (!v) return; const a = cur.s.length; cur.s += v; if (st) { const l = cur.r[cur.r.length - 1]; if (l && l[1] === a && l[2] === st) l[1] = cur.s.length; else cur.r.push([a, cur.s.length, st]); } };
    const walk = (n, st, type) => {
      if (n.nodeType === 3 || n.nodeType === 4) return add(n.data, st, type); if (n.nodeType !== 1) return; const g = n.localName.toLowerCase(); if (SKIP.has(g)) return; if (g === 'nav' && /toc|landmarks|page-list/.test(n.getAttribute('epub:type') || '')) return;
      const id = n.getAttribute('id') || (g === 'a' && n.getAttribute('name')); if (id && ids && !ids.has(id)) ids.set(id, out.length + (cur && cur.s ? 1 : 0));
      if (g === 'br') { const t = cur?.t; flush(); return t; } if (g === 'hr') { flush(); out.push({ t: 'hr', s: '' }); return; }
      if (g === 'img' || g === 'image') { const k = img && img(n); if (k) { flush(); out.push({ t: 'img', s: '', src: k }); } return; }
      const blk = BLK.has(g); if (blk) flush(); let s = st, t = type; if (/^(i|em|cite|dfn|var|emphasis)$/.test(g)) s |= 1; if (/^(b|strong)$/.test(g)) s |= 2; const css = n.getAttribute('style') || ''; if (/italic/.test(css)) s |= 1; if (/font-weight:\s*(bold|[6-9]00)/.test(css)) s |= 2;
      if (/^h[12]$/.test(g)) t = 'h1'; else if (/^h[3-6]$/.test(g)) t = 'h2'; else if (g === 'blockquote' || g === 'epigraph') t = 'q'; if (g === 'li') add('•\u00a0', 0, t); if (t === 'h1' || t === 'h2') s &= 1;
      for (const c of n.childNodes) walk(c, s, t); if (blk) flush(); if (g === 'td' || g === 'th') add(' ', 0, t);
    }; walk(root, 0, 'p'); flush(); return out;
  };

  /* ---------- zip ---------- */
  const unzip = u => { try { return fflate.unzipSync(u); } catch (e) { throw fail('O arquivo está incompleto ou danificado.'); } };
  const pick = (z, p) => z[p] || z[Object.keys(z).find(k => k.toLowerCase() === p.toLowerCase())];
  const resolve = (base, href) => { try { return decodeURIComponent(new URL(href, 'http://x/' + base.split('/').map(encodeURIComponent).join('/')).pathname.slice(1)); } catch (e) { return href; } };
  const xml = u => { let s = typeof u === 'string' ? u : txt(u); const d = new DOMParser().parseFromString(s.replace(/^\ufeff/, ''), 'application/xml'); return d.getElementsByTagName('parsererror').length ? null : d; };
  const tags = (d, n) => [...d.getElementsByTagNameNS('*', n)], tag = (d, n) => tags(d, n)[0], val = (d, n) => clean(tag(d, n)?.textContent);

  /* ---------- EPUB ---------- */
  X.epub = async u => {
    const z = unzip(u), enc = pick(z, 'META-INF/encryption.xml'); if (enc) { const d = xml(enc), al = d ? tags(d, 'EncryptedData').map(e => tag(e, 'EncryptionMethod')?.getAttribute('Algorithm') || '') : []; if (al.some(a => !/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(a))) throw fail(DRM); }
    const c = pick(z, 'META-INF/container.xml'), op = c && tag(xml(c), 'rootfile')?.getAttribute('full-path') || Object.keys(z).find(k => /\.opf$/i.test(k)); if (!op || !pick(z, op)) throw fail('Este EPUB não tem o índice que descreve o livro.');
    const o = xml(pick(z, op)); if (!o) throw fail('O índice deste EPUB está danificado.'); const man = new Map(tags(o, 'item').map(i => [i.getAttribute('id'), { p: resolve(op, i.getAttribute('href') || ''), m: i.getAttribute('media-type') || '', q: i.getAttribute('properties') || '' }]));
    const B = { kind: 'texto', title: val(o, 'title'), author: tags(o, 'creator').map(e => clean(e.textContent)).filter(Boolean).slice(0, 3).join(', '), desc: strip(tag(o, 'description')?.textContent), lang: val(o, 'language'), year: year(val(o, 'date')), genres: tags(o, 'subject').map(e => clean(e.textContent)), blocks: [], toc: [], res: new Map() };
    const at = new Map(), res = (p) => { if (B.res.has(p)) return p; const d = pick(z, p), m = mime(p); if (!d || !m) return null; B.res.set(p, new Blob([d], { type: m })); return p; };
    for (const r of tags(o, 'itemref')) {
      const it = man.get(r.getAttribute('idref')); if (!it || !pick(z, it.p)) continue; const ids = new Map(), n0 = B.blocks.length; at.set(it.p, { n0, ids }); if (/svg/.test(it.m)) continue; const s = txt(pick(z, it.p)); let d = xml(s); if (!d || !tag(d, 'body')) d = new DOMParser().parseFromString(s, 'text/html'); const body = tag(d, 'body') || d.documentElement;
      X.html(body, B.blocks, ids, e => { const h = e.getAttribute('src') || e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); return h && !/^data:/.test(h) ? res(resolve(it.p, h)) : null; });
      if (B.blocks.length > n0) B.blocks[n0].nb = 1;                   // cada arquivo do EPUB começa em página nova
    }
    const go = (base, href, t) => { const [p, id] = (href || '').split('#'), a = at.get(p ? resolve(base, p) : base); t = clean(t); if (a && t) B.toc.push({ t: t.slice(0, 140), b: id && a.ids.has(decodeURIComponent(id)) ? a.ids.get(decodeURIComponent(id)) : a.n0 }); };
    const nav = [...man.values()].find(i => /\bnav\b/.test(i.q)), ncx = [...man.values()].find(i => /ncx/.test(i.m)); if (nav && pick(z, nav.p)) { const d = new DOMParser().parseFromString(txt(pick(z, nav.p)), 'text/html'), n = [...d.querySelectorAll('nav')].find(e => /toc/.test(e.getAttribute('epub:type') || '')) || d.querySelector('nav'); n?.querySelectorAll('a[href]').forEach(a => go(nav.p, a.getAttribute('href'), a.textContent)); }
    if (!B.toc.length && ncx && pick(z, ncx.p)) { const d = xml(pick(z, ncx.p)); if (d) for (const p of tags(d, 'navPoint')) go(ncx.p, tag(p, 'content')?.getAttribute('src'), tag(p, 'navLabel')?.textContent); }
    const cm = tags(o, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content'), ci = [...man.values()].find(i => /cover-image/.test(i.q)) || man.get(cm) || [...man.entries()].find(([k, i]) => /^image\//.test(i.m) && /cover|capa/i.test(k + i.p))?.[1]; let ck = ci && /^image\//.test(ci.m) ? res(ci.p) : null; if (!ck) { const f = B.blocks.slice(0, 4).find(b => b.t === 'img'); ck = f?.src; } if (ck) { B.cover = B.res.get(ck); if (B.blocks[0]?.t === 'img' && B.blocks[0].src === ck) { B.blocks.shift(); for (const t of B.toc) t.b = Math.max(0, t.b - 1); if (B.blocks[0]) delete B.blocks[0].nb; } }
    return B;
  };

  /* ---------- MOBI e AZW3 (Kindle) ---------- */
  X.mobi = async (u, file) => {
    const v = new DataView(u.buffer, u.byteOffset), r0 = v.getUint32(78); if (v.getUint16(r0 + 12)) throw fail(DRM); const { MOBI } = await import(new URL('vendor/mobi.js', document.baseURI).href);
    let bk; try { bk = await new MOBI({ unzlib: async a => fflate.unzlibSync(a) }).open(file); } catch (e) { console.warn(e); throw fail('Não consegui abrir este arquivo do Kindle. Se ele foi comprado na Amazon, provavelmente tem proteção contra cópia.'); }
    const m = bk.metadata || {}, arr = a => a == null ? [] : Array.isArray(a) ? a : [a], nm = a => clean(typeof a === 'string' ? a : a?.name), B = { kind: 'texto', title: clean(m.title), author: arr(m.author).map(nm).filter(Boolean).slice(0, 3).join(', '), desc: strip(m.description), lang: arr(m.language)[0] || '', year: year(m.published), genres: arr(m.subject).map(nm), blocks: [], toc: [], res: new Map() }, st = [];
    for (const [i, s] of bk.sections.entries()) {
      let d; try { d = await s.createDocument(); } catch (e) { continue; } const ids = new Map(), n0 = B.blocks.length, body = d.body || tag(d, 'body') || d.documentElement, map = new Map(); st[i] = { n0, d, ids };
      for (const e of body.querySelectorAll('img,image')) { try { const src = e.getAttribute('src') || e.getAttribute('href') || e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || ''; let b, k; if (/^kindle:/.test(src)) { k = src; if (!B.res.has(k)) b = [].concat(await bk.loadResourceBlob(src))[0]; } else if (/^blob:/.test(src)) { k = src; if (!B.res.has(k)) b = await (await fetch(src)).blob(); } else if (e.getAttribute('recindex')) { k = 'r' + e.getAttribute('recindex'); if (!B.res.has(k)) b = new Blob([await bk.mobi.loadResource(+e.getAttribute('recindex') - 1)]); } if (b) B.res.set(k, b); if (k && B.res.has(k)) map.set(e, k); } catch (x) { } }
      X.html(body, B.blocks, ids, e => map.get(e)); if (B.blocks.length > n0) B.blocks[n0].nb = 1;
    }
    const fl = l => (l || []).flatMap(t => [t, ...fl(t.subitems)]); for (const t of fl(bk.toc)) { try { const r = await bk.resolveHref(t.href), s = st[r.index]; if (!s) continue; let b = s.n0; const e = r.anchor && r.anchor(s.d), id = e?.id || e?.getAttribute?.('name'); if (id && s.ids.has(id)) b = s.ids.get(id); if (clean(t.label)) B.toc.push({ t: clean(t.label).slice(0, 140), b }); } catch (e) { } }
    try { B.cover = await bk.getCover() || null; } catch (e) { } try { bk.destroy?.(); } catch (e) { } return B;
  };

  /* ---------- FB2 ---------- */
  X.fb2 = async u => {
    let s = txt(u); const e = /encoding=["']([\w-]+)/.exec(s.slice(0, 200)); if (e && !/utf-8/i.test(e[1])) try { s = new TextDecoder(e[1]).decode(u); } catch (x) { } const d = xml(s); if (!d) throw fail('Este FB2 está danificado.'); const ti = tag(d, 'title-info') || d, B = { kind: 'texto', title: val(ti, 'book-title'), author: tags(ti, 'author').map(a => clean([val(a, 'first-name'), val(a, 'middle-name'), val(a, 'last-name')].join(' '))).filter(Boolean).slice(0, 3).join(', '), desc: clean(tag(ti, 'annotation')?.textContent), lang: val(ti, 'lang'), year: year(val(ti, 'date')), genres: tags(ti, 'genre').map(g => clean(g.textContent).replace(/_/g, ' ')), blocks: [], toc: [], res: new Map() };
    for (const b of tags(d, 'binary')) { try { B.res.set('#' + b.getAttribute('id'), new Blob([Uint8Array.from(atob(b.textContent.replace(/\s/g, '')), c => c.charCodeAt(0))], { type: b.getAttribute('content-type') || 'image/jpeg' })); } catch (x) { } } const hr = e => e && ([...e.attributes].find(a => a.localName === 'href')?.value), cv = tag(ti, 'coverpage'); if (cv) B.cover = B.res.get(hr(tag(cv, 'image')));
    const sec = (n, dep) => { for (const c of n.children) { if (c.localName === 'title') { const t = [...c.children].map(p => clean(p.textContent)).filter(Boolean).join('. ') || clean(c.textContent); if (t) { B.toc.push({ t: t.slice(0, 140), b: B.blocks.length }); B.blocks.push({ t: dep > 1 ? 'h2' : 'h1', s: t }); } } else if (c.localName === 'section') sec(c, dep + 1); else X.html(c, B.blocks, null, e => { const h = hr(e); return B.res.has(h) ? h : null; }); } }; tags(d, 'body').forEach(b => sec(b, 0)); return B;
  };

  /* ---------- DOCX ---------- */
  X.docx = async u => {
    const z = unzip(u), dx = pick(z, 'word/document.xml'); if (!dx) throw fail('Este arquivo não é um documento do Word.'); const d = xml(dx), core = pick(z, 'docProps/core.xml') && xml(pick(z, 'docProps/core.xml')), sty = pick(z, 'word/styles.xml') && xml(pick(z, 'word/styles.xml')), rel = pick(z, 'word/_rels/document.xml.rels') && xml(pick(z, 'word/_rels/document.xml.rels')), W = (e, n) => e?.getAttribute('w:' + n) ?? e?.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main', n);
    const names = new Map(sty ? tags(sty, 'style').map(s => [W(s, 'styleId'), (W(tag(s, 'name'), 'val') || '').toLowerCase()]) : []), rels = new Map(rel ? tags(rel, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]) : []), on = e => e && !/^(0|false)$/.test(W(e, 'val') || '');
    const B = { kind: 'texto', title: core ? val(core, 'title') : '', author: core ? val(core, 'creator') : '', desc: core ? val(core, 'description') : '', lang: '', year: null, genres: core && val(core, 'subject') ? [val(core, 'subject')] : [], blocks: [], toc: [], res: new Map() };
    for (const p of tags(d, 'p')) { const pr = tag(p, 'pPr'), sn = pr && names.get(W(tag(pr, 'pStyle'), 'val')) || '', h = /^(heading|título|titulo) ?(\d)/.exec(sn), t = sn === 'title' ? 'h1' : h ? (+h[2] < 2 ? 'h1' : 'h2') : /quote|citação/.test(sn) ? 'q' : 'p', b = { t, s: '' }, r = []; for (const x of tags(p, 'r')) { const q = tag(x, 'rPr'), st = t[0] === 'h' ? 0 : (q && on(tag(q, 'i')) ? 1 : 0) | (q && on(tag(q, 'b')) ? 2 : 0), a = b.s.length; for (const c of x.children) { if (c.localName === 't') b.s += c.textContent; else if (c.localName === 'tab' || c.localName === 'br') b.s += ' '; else if (c.localName === 'drawing' || c.localName === 'pict') { const bl = tag(c, 'blip'), k = bl && rels.get([...bl.attributes].find(q => q.localName === 'embed')?.value), f = k && pick(z, 'word/' + k); if (f && mime(k)) { B.res.set(k, new Blob([f], { type: mime(k) })); B.blocks.push({ t: 'img', s: '', src: k }); } } } if (st && b.s.length > a) r.push([a, b.s.length, st]); } if (!b.s.trim()) continue; if (r.length) b.r = r; if (t === 'h1') B.toc.push({ t: clean(b.s).slice(0, 140), b: B.blocks.length }); B.blocks.push(b); } return B;
  };

  /* ---------- texto puro ---------- */
  const CAP = /^(cap[ií]tulo|chapter|parte|part|livro|book|canto|ato|cena|pr[óo]logo|ep[ií]logo|pref[áa]cio|introdu[çc][ãa]o|posf[áa]cio)\b[^.!?]{0,70}[.:]?$/i, ROM = /^[IVXLCDM]{1,7}\.?$/;
  X.txt = async u => {
    let s; if (u[0] === 255 && u[1] === 254) s = new TextDecoder('utf-16le').decode(u); else if (u[0] === 254 && u[1] === 255) s = new TextDecoder('utf-16be').decode(u); else try { s = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { s = new TextDecoder('windows-1252').decode(u); }
    s = s.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'); const B = { kind: 'texto', title: '', author: '', desc: '', lang: '', year: null, genres: [], blocks: [], toc: [], res: new Map() }; const g = s.slice(0, 4000), gt = /^Title:\s*(.+)$/m.exec(g), ga = /^Author:\s*(.+)$/m.exec(g); if (gt) B.title = clean(gt[1]); if (ga) B.author = clean(ga[1]);
    const L = s.split('\n'), full = L.filter(l => l.trim()), wrap = full.length > 20 && full.filter(l => l.length > 50 && l.length < 85).length > full.length * .5 && /\n\s*\n/.test(s), par = wrap ? s.split(/\n\s*\n/).map(clean) : L.map(clean); let last = -9; for (const p of par) { if (!p) continue; if (/^([*\-_=~#·•]\s*){3,}$/.test(p)) { B.blocks.push({ t: 'hr', s: '' }); continue; } if (p.length < 90 && (CAP.test(p) || ROM.test(p))) { B.toc.push({ t: p, b: B.blocks.length }); B.blocks.push({ t: 'h1', s: p }); last = B.blocks.length; } else if (B.blocks.length === last && p.length < 60 && !/[.!?…:;,"”—-]$/.test(p)) { B.blocks.push({ t: 'h2', s: p }); B.toc[B.toc.length - 1].t += ': ' + p; } else B.blocks.push({ t: 'p', s: p }); } return B;
  };
  X.htm = async u => { const d = new DOMParser().parseFromString(txt(u), 'text/html'), B = { kind: 'texto', title: clean(d.title), author: clean(d.querySelector('meta[name=author]')?.content), desc: clean(d.querySelector('meta[name=description]')?.content), lang: d.documentElement.lang, year: null, genres: [], blocks: [], toc: [], res: new Map() }; X.html(d.body, B.blocks, null, null); return B; };

  /* ---------- PDF ---------- */
  let pj; X.pdfjs = async () => { if (!pj) { pj = await import(new URL('vendor/pdf/pdf.min.mjs', document.baseURI).href); pj.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf/pdf.worker.min.mjs', document.baseURI).href; } return pj; };
  X.pdf = async (u, file, step) => {
    const P = await X.pdfjs(); let d; try { d = await P.getDocument({ data: u.slice(), isEvalSupported: false }).promise; } catch (e) { throw fail(e?.name === 'PasswordException' ? 'Este PDF pede senha. Salve uma cópia sem senha e tente de novo.' : 'Não consegui abrir este PDF. O arquivo pode estar danificado.'); }
    const md = (await d.getMetadata().catch(() => ({}))).info || {}, B = { kind: 'pdf', title: clean(md.Title), author: clean(md.Author), desc: /^(unspecified|untitled)$/i.test(clean(md.Subject)) ? '' : clean(md.Subject), lang: '', year: year(md.CreationDate?.replace(/^D:(\d{4}).*/, '$1')), genres: [], n: d.numPages, toc: [], res: new Map(), txt: [] }; if (/^(untitled|sem título|microsoft word|documento\d*)/i.test(B.title)) B.title = '';
    const pg = await d.getPage(1), v = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 900 / v.width }), c = F.cv(vp.width, vp.height); await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; B.cover = await F.toBlob(c, 'image/jpeg', .9);
    for (let i = 1; i <= d.numPages; i++) { try { const t = await (await d.getPage(i)).getTextContent(); B.txt.push(clean(t.items.map(x => x.str + (x.hasEOL ? ' ' : '')).join(''))); } catch (e) { B.txt.push(''); } if (i % 10 === 0) step && step(i / d.numPages); }
    const walk = async l => { for (const o of l || []) { try { let q = o.dest; if (typeof q === 'string') q = await d.getDestination(q); if (q) { const n = typeof q[0] === 'object' ? await d.getPageIndex(q[0]) : q[0]; if (clean(o.title)) B.toc.push({ t: clean(o.title).slice(0, 140), b: n }); } } catch (e) { } await walk(o.items); } }; await walk(await d.getOutline().catch(() => null)); d.destroy(); return B;
  };

  /* ---------- quadrinhos ---------- */
  X.cbz = async u => { const z = unzip(u), l = Object.keys(z).filter(k => mime(k) && !/__MACOSX|\/\./.test(k) && z[k].length).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); if (!l.length) throw fail('Não encontrei páginas neste arquivo.'); const B = { kind: 'imagens', title: '', author: '', desc: '', lang: '', year: null, genres: ['Quadrinhos'], n: l.length, toc: [], res: new Map(l.map((k, i) => ['p' + i, new Blob([z[k]], { type: mime(k) })])) }; const ci = Object.keys(z).find(k => /ComicInfo\.xml$/i.test(k)), d = ci && xml(z[ci]); if (d) { B.title = clean([val(d, 'Series'), val(d, 'Number') && '#' + val(d, 'Number'), val(d, 'Title')].filter(Boolean).join(' ')); B.author = val(d, 'Writer'); B.desc = val(d, 'Summary'); B.year = year(val(d, 'Year')); } B.cover = B.res.get('p0'); return B; };

  /* ---------- entrada única ---------- */
  X.open = async (file, step) => {
    const u = U8(await file.arrayBuffer()), ext = (file.name.split('.').pop() || '').toLowerCase(), hd = String.fromCharCode(...u.subarray(0, 8)), id = String.fromCharCode(...u.subarray(60, 68)); let k;
    if (hd.startsWith('%PDF') || ext === 'pdf') k = 'pdf'; else if (id === 'BOOKMOBI') k = 'mobi'; else if (hd.startsWith('PK')) { const names = []; try { fflate.unzipSync(u, { filter: f => { names.push(f.name); return false; } }); } catch (e) { throw fail('O arquivo está incompleto ou danificado.'); } k = names.some(n => /^META-INF\/container\.xml$/i.test(n) || /\.opf$/i.test(n)) ? 'epub' : names.includes('word/document.xml') ? 'docx' : names.some(n => /\.fb2$/i.test(n)) ? 'fbz' : names.some(mime) ? 'cbz' : null; } else if (hd.startsWith('Rar!') || ext === 'cbr') throw fail('Quadrinhos em CBR usam um formato fechado. Converta para CBZ e adicione de novo.'); else if (/^(kfx|azw8|kpf)$/.test(ext) || hd.startsWith('CONT') || hd.includes('DRMION')) throw fail('Este é o formato novo do Kindle (KFX), que só abre no aplicativo da Amazon.'); else if (ext === 'fb2' || /<FictionBook/.test(txt(u.subarray(0, 600)))) k = 'fb2'; else if (/^html?$|^xhtml$/.test(ext)) k = 'htm'; else if (ext === 'doc') throw fail('O formato .doc é antigo. Salve o arquivo como .docx e tente de novo.'); else if (/^(txt|text|md)$/.test(ext) || !ext) k = 'txt';
    if (!k) throw fail('Não conheço este formato. Aceito ' + X.names.join(', ') + '.'); let B; if (k === 'fbz') { const z = unzip(u); B = await X.fb2(z[Object.keys(z).find(n => /\.fb2$/i.test(n))]); k = 'fb2'; } else B = await X[k](u, file, step);
    B.fmt = k === 'mobi' ? (/^azw3?$/.test(ext) ? ext.toUpperCase() : 'MOBI') : k === 'htm' ? 'HTML' : k.toUpperCase(); B.size = file.size;
    if (B.kind === 'texto' && !B.blocks.some(b => b.s)) { if (!B.blocks.length) throw fail('Este arquivo não tem texto para ler.'); }
    const nm = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim(), sp = /^(.{2,60}?)\s+-\s+(.{2,})$/.exec(nm); if (!B.title) { B.title = sp ? sp[2] : nm; if (!B.author && sp) B.author = sp[1]; }
    if (/^[^,]+, [^,]+$/.test(B.author)) B.author = B.author.split(', ').reverse().join(' '); B.genres = X.genres(B.genres); return B;
  };

  /* assuntos do arquivo → gêneros em português, sem repetição */
  const G = [[/science fiction|sci-?fi|ficç[ãa]o cient/i, 'Ficção científica'], [/fantas/i, 'Fantasia'], [/horror|terror|ghost|vampir|g[óo]tic/i, 'Terror'], [/detective|mystery|mist[ée]rio|polic|crime|thriller|suspense/i, 'Suspense e policial'], [/romance|love stor|amor/i, 'Romance'], [/poe(sia|try|ms|mas)|poesia/i, 'Poesia'], [/drama|teatro|theat/i, 'Teatro'], [/biogra|mem[óo]ir|mem[óo]rias/i, 'Biografia'], [/hist[óo]r(y|ia|ic)/i, 'História'], [/philosoph|filosof/i, 'Filosofia'], [/child|juvenile|infant/i, 'Infantojuvenil'], [/comic|graphic novel|quadrinho|mang[áa]/i, 'Quadrinhos'], [/self-help|autoajuda|desenvolvimento pessoal/i, 'Autoajuda'], [/business|neg[óo]cio|econom|finan/i, 'Negócios'], [/psicolog|psycholog/i, 'Psicologia'], [/relig|espirit|b[íi]bl/i, 'Religião'], [/adventure|aventura/i, 'Aventura'], [/short stor|contos/i, 'Contos'], [/brazil|brasil/i, 'Literatura brasileira'], [/comput|program|tecnolog|technolog/i, 'Tecnologia'], [/scien|ci[êe]ncia/i, 'Ciência'], [/cook|culin|receita/i, 'Culinária'], [/fiction|ficç[ãa]o|novel|literat/i, 'Ficção']];
  X.genreList = [...G.map(g => g[1])]; X.genres = l => { const o = []; for (const s of (l || []).flatMap(s => s.split(/[;|]/))) { const g = G.find(q => q[0].test(s)); const n = g ? g[1] : s.length < 24 && /^[A-ZÀ-Ý]/.test(s) ? s.trim() : null; if (n && !o.includes(n)) o.push(n); } return (o.length > 1 ? o.filter(x => x !== 'Ficção') : o).slice(0, 4); };
})();
