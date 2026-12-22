/* Livros — busca de informações na internet: Apple Livros (Brasil), Open Library e, com chave própria, Google Livros. */
(function () {
  const F = window.Folha, U = F.u, DB = F.db, B = F.book, L = F.lib, { el, ico } = F, N = F.online = {};
  const fold = s => [...(s || '')].map(c => c.normalize('NFD')[0].toLowerCase()).join('').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), nf = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const main = s => fold((s || '').split(/[:(\[–—|]| - /)[0]) || fold(s), text = h => { const d = new DOMParser().parseFromString((h || '').replace(/<br\s*\/?>|<\/p>/gi, '\n'), 'text/html'); return d.body.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
  N.key = () => { try { return localStorage.getItem('livros-google') || ''; } catch (e) { return ''; } }; N.setKey = k => { try { k ? localStorage.setItem('livros-google', k) : localStorage.removeItem('livros-google'); } catch (e) { } };
  /* nome de arquivo vira título: tira extensão, sublinhados e o nome de quem distribuiu */
  N.clean = s => (s || '').replace(/\.(epub|pdf|mobi|azw3?|txt|docx|fb2|cbz)$/i, '').replace(/[_+]+/g, ' ').replace(/[([][^)\]]*(z-?lib|library|pdfdrive|epub|\.com|\.org|\.net)[^)\]]*[)\]]/gi, ' ').replace(/\s+/g, ' ').trim();
  const json = async (u, o = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(u, { ...o, signal: c.signal }); if (!r.ok) throw Object.assign(new Error('http ' + r.status), { status: r.status }); return await r.json(); } finally { clearTimeout(t); } };
  const GEN = l => { const a = (l || []).filter(g => g !== 'Livros'), o = F.formats.genres(a).filter(g => g !== 'Ficção'); return (o.length ? o : a.length ? ['Ficção'] : []).slice(0, 3); };
  const SRC = {
    apple: async q => ((await json('https://itunes.apple.com/search?' + new URLSearchParams({ term: q, country: 'BR', media: 'ebook', limit: '12' }))).results || []).map(r => ({ src: 'Apple Livros', title: r.trackName, author: r.artistName || '', y2: +(r.releaseDate || '').slice(0, 4) || null, desc: text(r.description), genres: GEN(r.genres), thumb: r.artworkUrl100, cover: (r.artworkUrl100 || '').replace(/\/\d+x\d+bb\./, '/900x1400bb.'), avg: r.averageUserRating || 0, n: r.userRatingCount || 0 })),
    ol: async q => ((await json('https://openlibrary.org/search.json?' + new URLSearchParams({ q, limit: '10', fields: 'key,title,author_name,ratings_average,ratings_count,first_publish_year,subject,cover_i' }))).docs || []).map(r => ({ src: 'Open Library', ol: r.key, title: r.title, author: (r.author_name || [])[0] || '', year: r.first_publish_year || null, desc: '', genres: F.formats.genres((r.subject || []).slice(0, 30)).filter(g => g !== 'Ficção').slice(0, 2), thumb: r.cover_i ? `https://covers.openlibrary.org/b/id/${r.cover_i}-M.jpg` : '', cover: r.cover_i ? `https://covers.openlibrary.org/b/id/${r.cover_i}-L.jpg` : '', avg: r.ratings_average || 0, n: r.ratings_count || 0 })),
    google: async q => ((await json('https://www.googleapis.com/books/v1/volumes?' + new URLSearchParams({ q, maxResults: '10', country: 'BR', printType: 'books', key: N.key() }))).items || []).map(i => { const v = i.volumeInfo || {}, th = (v.imageLinks?.thumbnail || '').replace(/^http:/, 'https:'); return { src: 'Google Livros', title: v.title || '', author: (v.authors || []).join(', '), y2: +(v.publishedDate || '').slice(0, 4) || null, desc: text(v.description), genres: GEN(v.categories), thumb: th, cover: '', avg: v.averageRating || 0, n: v.ratingsCount || 0 }; }),
  };
  const sur = a => { const w = fold((a || '').split(/,|&| e | and /)[0]).split(' ').filter(x => x.length > 2 && !/^(filho|junior|neto)$/.test(x)); return w[w.length - 1] || ''; };
  const sameA = (a, b) => { const x = sur(a), y = sur(b); return !!x && !!y && (fold(b).split(' ').includes(x) || fold(a).split(' ').includes(y)); }, sameT = (a, b) => { const x = main(a), y = main(b); return x === y || fold(a) === fold(b); };
  const LIXO = /\b(resumo|analise|summary|resenha|guia de (estudo|leitura)|workbook|study guide)\b/;
  const score = (r, t, a) => { const x = main(t), y = main(r.title); let s = sameT(r.title, t) ? 6 : y.startsWith(x) || x.startsWith(y) && y.length > 5 ? 3 : 0; if (a) s += sameA(r.author, a) ? 4 : -2; if (LIXO.test(fold(r.title)) && !LIXO.test(fold(t))) s -= 6; if (r.desc) s += .6; if (r.cover) s += .3; return s + Math.min(1, Math.log10(1 + r.n) / 4); };
  /* consulta as fontes ao mesmo tempo; devolve null só quando nenhuma respondeu */
  N.search = async (q, t = q, a = '') => {
    const ks = N.key() ? ['apple', 'google', 'ol'] : ['apple', 'ol'], rs = await Promise.allSettled(ks.map(k => SRC[k](q))); if (rs.every(r => r.status === 'rejected')) return null; const l = rs.flatMap(r => r.value || []).filter(r => r.title); l.google = rs[ks.indexOf('google')]?.reason?.status || 0;
    for (const r of l) { r.score = score(r, t, a); const g = l.filter(x => x.n && sameT(x.title, r.title) && sameA(x.author, r.author)), n = g.reduce((s, x) => s + x.n, 0); r.pub = n ? { avg: Math.round(g.reduce((s, x) => s + x.avg * x.n, 0) / n * 10) / 10, n, de: [...new Set(g.map(x => x.src))] } : null; const o = l.find(x => x.year && sameT(x.title, r.title) && sameA(x.author, r.author)); r.year ||= o?.year || r.y2 || null; }
    const o = l.sort((x, y) => y.score - x.score), out = o.filter((r, i) => r.src !== 'Open Library' || !o.some((x, j) => j !== i && x.src !== r.src && sameT(x.title, r.title) && sameA(x.author, r.author))); out.google = l.google; return out;
  };
  N.query = (t, a) => (N.clean(t).split(/[:(–—]/)[0].trim() + ' ' + (a || '').split(/[,&]/)[0].trim()).trim();
  N.find = async (t, a) => { t = N.clean(t); let l = await N.search(N.query(t, a), t, a); if (l && a && !(l[0]?.score >= 6)) { const m = await N.search(N.query(t, ''), t, a); if (m?.length && (!l.length || m[0].score > l[0].score)) l = m; } return l; };
  N.more = async r => { if (r.desc || !r.ol) return r; try { const w = await json(`https://openlibrary.org${r.ol}.json`); r.desc = text(typeof w.description === 'string' ? w.description : w.description?.value || ''); } catch (e) { } return r; };
  N.cover = async r => { for (const u of [r.cover, r.thumb]) if (u) try { const x = await fetch(u); if (!x.ok) continue; const b = await x.blob(), im = await F.loadImg(b); if (im.width > 90) return { blob: b, im }; } catch (e) { } return null; };

  /* completa um livro sozinho: só preenche o que está vazio, e só com título e autor batendo */
  L.publico = async (b, force) => {
    if (!force && (b.pub && !(b.pub.none && b.pub.v !== 2) || await DB.kv('semPublico'))) return; const l = await N.find(b.title, b.author); if (!l) return 'erro'; const r = l.find(x => x.score >= (b.author ? 9 : 6) && !(!b.author && fold(b.title).length < 6));
    b.pub = r?.pub ? { ...r.pub, at: Date.now() } : { none: 1, v: 2, at: Date.now() }; if (r) { if (!b.desc) { const d = l.find(x => x.desc && x.score >= r.score - 1.7 && sameT(x.title, r.title)) || r; await N.more(d); b.desc = (d.desc || '').slice(0, 3000); } b.author ||= r.author; b.year ||= r.year; if (!b.genres.length) b.genres = (l.find(x => x.genres.length && sameT(x.title, r.title) && sameA(x.author, r.author)) || r).genres.slice(0, 3); }
    if (L.books.includes(b)) { await B.save(b); L.refichar(b); } return 'ok';
  };
  /* livros antigos sem nota: tenta de novo aos poucos, com o aplicativo aberto */
  N.fill = async () => { if (await DB.kv('semPublico') || navigator.onLine === false) return; const l = L.books.filter(b => b.fmt !== 'Guia' && (!b.pub || b.pub.none && b.pub.v !== 2)).slice(0, 25); let ok = 0; for (const b of l) { await F.wait(3600); if (!L.books.includes(b)) continue; const r = await L.publico(b); if (r === 'erro') break; if (r) ok++; } if (ok && F.mode === 'library' && !document.querySelector('.scrim')) L.paint(); };

  /* painel de busca usado em Editar livro e em Adicionar livro */
  N.panel = (get, pick, auto) => {
    const inp = el('input', { type: 'search', 'aria-label': 'Buscar o livro na internet', placeholder: 'Título e autor', enterkeyhint: 'search', autocomplete: 'off' }), res = el('div', { class: 'ores', 'aria-live': 'polite' }), msg = t => res.replaceChildren(el('p', { class: 'dim' }, t)); let tok = 0;
    const go = async () => {
      const q = inp.value.trim(), k = ++tok; if (!q) return inp.focus(); res.replaceChildren(el('p', { class: 'dim' }, el('span', { class: 'gira' }), 'Procurando…')); const { title, author } = get(), own = q === N.query(title, author), l = await (own ? N.find(title, author) : N.search(q, q, '')); if (k !== tok) return; if (!l) return msg('Não consegui acessar as fontes agora. Confira a internet e tente de novo.');
      if (!l.length) return msg('Nada encontrado. Tente só o título, ou o título original.');
      res.replaceChildren(...(l.google && l.google !== 200 ? [el('p', { class: 'dim' }, 'O Google Livros recusou a chave guardada em Ajustes. Mostrando as outras fontes.')] : []), ...l.slice(0, 8).map(r => { const b = el('button', { type: 'button', class: 'ore', onclick: async () => { for (const x of res.children) x.classList?.toggle('on', x === b); b.setAttribute('aria-busy', 'true'); await N.more(r); await pick(r); b.removeAttribute('aria-busy'); } }, r.thumb ? el('img', { src: r.thumb, alt: '', loading: 'lazy' }) : el('i'), el('span', null, el('b', null, r.title), el('small', null, [r.author, r.year].filter(Boolean).join(', ')), el('small', null, [r.pub ? `★ ${nf(r.pub.avg, 1)} (${nf(r.pub.n)})` : 'Sem nota', r.src].join(' · ')))); return b; }));
    };
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; setTimeout(() => { const { title, author } = get(); inp.value = N.query(title, author); if (auto) go(); });
    return el('div', { class: 'onl' }, el('div', { class: 'onb' }, inp, el('button', { type: 'button', class: 'bt pri', onclick: go }, 'Buscar')), res);
  };
})();
