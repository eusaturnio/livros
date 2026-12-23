/* Livros — Consultar: o que é esta palavra, ou quem é esta pessoa, sem sair da página e sem spoiler.
   Palavra comum: significado no Wikcionário. Nome próprio: trechos do próprio livro, só até a página em que a pessoa está.
   Para a internet vai apenas a palavra escolhida, nunca o trecho. Não há inteligência artificial: o que não for encontrado é dito como não encontrado. */
(function () {
  const F = window.Folha, B = F.book, DB = F.db, { el, ico } = F, { clamp } = F.u, Q = F.consulta = {};
  const fold = Q.fold = s => s.normalize('NFD').replace(/[\u0300-\u036f\u00ad]/g, '').toLowerCase(), nf = n => n.toLocaleString('pt-BR'), LET = /[\p{L}\p{M}\p{N}]/u;

  /* ---------- o termo escolhido ---------- */
  Q.limpa = s => s.replace(/\u00ad/g, '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  Q.serve = s => { s = Q.limpa(s); return s.length > 1 && s.length < 61 && s.split(' ').length < 6; };
  /* o livro como lista de pedaços { s, p }: parágrafos com a posição, ou páginas inteiras em PDF */
  Q.pedacos = async b => { if (b.kind === 'texto') { const d = await B.doc(b.id); return d.blocks.filter(x => x.s && x.t !== 'img').map(x => ({ s: x.s, p: x.o, h: x.t[0] === 'h' })); } const d = await DB.get('docs', b.id); return (d?.txt || []).map((s, n) => ({ s: s || '', p: n, pg: true })); };
  const sing = w => w.length < 4 ? w : w.replace(/(oes|aes|aos)$/, 'ao').replace(/ns$/, 'm').replace(/([rz])es$/, '$1').replace(/s$/, '');
  /* todas as aparições: iguais sem olhar acento, maiúscula e plural simples */
  Q.acha = (ps, termo) => {
    const alvo = fold(termo).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(sing), r = []; if (!alvo.length) return r;
    for (const x of ps) { const w = [...x.s.matchAll(/[\p{L}\p{M}\p{N}\u00ad]+/gu)]; for (let i = 0; i + alvo.length <= w.length; i++) { let k = 0; while (k < alvo.length && sing(fold(w[i + k][0])) === alvo[k]) k++; if (k < alvo.length) continue; const a = w[i].index, z = w[i + k - 1].index + w[i + k - 1][0].length; r.push({ x, a, z, p: x.pg ? x.p : x.p + a }); i += k - 1; } } return r;
  };
  /* nome próprio: maiúscula no meio da frase, e nunca em minúscula no livro */
  Q.nome = (termo, l) => { const t = termo.split(' '), cap = w => /^\p{Lu}/u.test(w); if (!cap(t[0]) || !cap(t[t.length - 1])) return false; let meio = 0; for (const o of l) { const s = o.x.s; if (o.x.h) continue; if (!cap(s[o.a])) return false; const antes = s.slice(0, o.a).replace(/[\s"'“”‘’«(\[]+$/u, ''); if (antes && !/[.!?…:;—–-]$/u.test(antes)) meio++; } return meio > 0 || t.length > 1; };
  /* a frase em volta, sem passar do limite de leitura */
  Q.frase = (o, lim) => { const s = o.x.s, fim = o.x.pg ? s.length : Math.min(s.length, Math.max(o.z, lim - o.x.p)); let a = Math.max(0, o.a - 90), z = Math.min(fim, o.z + 110); const ini = s.slice(a, o.a).match(/^[\s\S]*[.!?…]\s+(?=\S)/u); if (ini) a += ini[0].length; else if (a) a += (s.slice(a, o.a).indexOf(' ') + 1); const f = s.slice(o.z, z).search(/[.!?…](\s|$)/u); if (f >= 0) z = o.z + f + 1; else if (z < s.length) { const e = s.lastIndexOf(' ', z); if (e > o.z) z = e; } return [(a && !ini ? '…' : '') + s.slice(a, o.a), s.slice(o.a, o.z), s.slice(o.z, z) + (f < 0 && z < s.length ? '…' : '')]; };

  /* ---------- formas básicas: "faróis" → farol, "entreolham" → entreolhar ---------- */
  const NOM = [[/ões$/, 'ão'], [/ães$/, 'ão'], [/ãos$/, 'ão'], [/óis$/, 'ol'], [/éis$/, 'el'], [/ais$/, 'al'], [/uis$/, 'ul'], [/eis$/, 'il', 'el'], [/is$/, 'il'], [/ns$/, 'm'], [/([rz])es$/, '$1'], [/ses$/, 's', 'se'], [/s$/, '']];
  const GEN = [[/ora$/, 'or'], [/ona$/, 'ão'], [/oa$/, 'ão'], [/ã$/, 'ão'], [/esa$/, 'ês'], [/eia$/, 'eu'], [/a$/, 'o', '']], DIM = [[/z[io]nh([oa])$/, ''], [/inh([oa])$/, '$1'], [/qu(inh)([oa])$/, 'c$2'], [/gu(inh)([oa])$/, 'g$2'], [/[íi]ssim[oa]$/, 'o', 'e', ''], [/amente$/, 'o', 'a'], [/mente$/, '']];
  const FIM = { ar: 'o as a amos ais am ei aste ou astes aram ava avas ávamos avam ara aras áramos arei arás ará aremos arão aria arias aríamos ariam e es emos em asse asses ássemos assem ares armos arem ando ado ada ados adas á', er: 'o es e emos eis em i este eu estes eram ia ias íamos iam era eras êramos erei erás erá eremos erão eria erias eríamos eriam a as amos am esse esses êssemos essem eres ermos erem endo ido ida idos idas ê', ir: 'o es e imos is em i iste iu istes iram ia ias íamos iam ira iras íramos irei irás irá iremos irão iria irias iríamos iriam a as amos am isse isses íssemos issem ires irmos irem indo ido ida idos idas í' };
  const FV = Object.entries(FIM).flatMap(([c, s]) => s.split(' ').map(f => [f, c])).sort((a, b) => b[0].length - a[0].length);
  Q.formas = (w, lang = 'pt') => {
    const r = new Set([w]), put = l => l.forEach(x => x.length > 1 && r.add(x)), troca = (x, regras) => regras.flatMap(([re, ...p]) => re.test(x) ? p.map(q => x.replace(re, q)) : []);
    if (lang === 'en') { put(troca(w, [[/ies$/, 'y'], [/ied$/, 'y'], [/(ch|sh|s|x|z)es$/, '$1'], [/s$/, ''], [/(.)\1(ed|ing)$/, '$1'], [/ed$/, '', 'e'], [/ing$/, '', 'e'], [/ly$/, '']])); return [...r]; } if (lang !== 'pt') return [w, ...(/s$/.test(w) ? [w.slice(0, -1)] : [])];
    const m = w.match(/^(.+?)-(me|te|se|nos|vos|lhes?|[nl]?[oa]s?)$/); if (m) { const b = /^l[oa]/.test(m[2]) ? m[1].replace(/á$/, 'ar').replace(/ê$/, 'er').replace(/i$/, 'ir').replace(/ô$/, 'or') : m[1]; return [...new Set([w, ...Q.formas(b)])].slice(0, 48); }
    const s = [w, ...troca(w, NOM)]; put(s); const g = s.flatMap(x => troca(x, GEN)), d = s.flatMap(x => troca(x, DIM)); put(d); put(g); put(d.flatMap(x => troca(x, GEN)));
    for (const [f, c] of FV) { if (!w.endsWith(f)) continue; const t = w.slice(0, -f.length); if (t.length < 2) continue; put([t + c]); if (/^[eéê]/.test(f) && c === 'ar') put([[/qu$/, 'c'], [/gu$/, 'g'], [/c$/, 'ç']].filter(([x]) => x.test(t)).map(([x, y]) => t.replace(x, y) + c)); if (/^[oa]/.test(f) && c !== 'ar') put([[/ç$/, 'c'], [/j$/, 'g'], [/g$/, 'gu']].filter(([x]) => x.test(t)).map(([x, y]) => t.replace(x, y) + c)); } return [...r].slice(0, 48);
  };

  /* ---------- Wikcionário: lê o texto da página ---------- */
  const GEN0 = { m: 'masculino', f: 'feminino', c: 'comum de dois gêneros', mf: 'masculino e feminino', '2g': 'comum de dois gêneros', sm: 'masculino', sf: 'feminino' };
  const tira = Q.tira = s => {
    s = s.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, ''); for (let i = 0; i < 6 && /\{\{/.test(s); i++) s = s.replace(/\{\{([^{}]*)\}\}/g, (_, q) => { const [n, ...a] = q.split('|').map(x => x.trim()), v = a.filter(x => !/^\w+=/.test(x)); if (/^escopo2$/i.test(n)) return v.length ? `(${v.join(', ')}) ` : ''; if (/^escopo$/i.test(n)) return v.length > 1 ? `(${v.slice(1).join(', ')}) ` : ''; if (/^(l|link|link preto|ligação|ll|lp|etimo|xlatio)$/i.test(n)) return v[v.length - 1] || ''; return ''; });
    s = s.replace(/\[\[(?:ficheiro|file|imagem|image|categoria)[^\]]*\]\]/gi, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\[https?:\S+ ?([^\]]*)\]/g, '$1').replace(/'{2,}/g, '').replace(/<[^>]+>/g, ''); return s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/\(\s+/g, '(').trim();
  };
  const CLASSE = /^(forma |locu[çc]|substantivo|adje[c]?tivo|verbo|adv[ée]rbio|pronome|preposi|conjun|interjei|numeral|artigo|express|fraseologia|contra[çc]|prefixo|sufixo|sigla|abreviatura|acr[ôo]nimo|part[íi]cula|antrop[ôo]nimo|top[ôo]nimo)/i;
  /* devolve { ent: [{ classe, sentidos }], sin: [], raiz: [] } — `raiz` são as palavras de que esta é só uma forma */
  Q.ler = (txt, lang = 'pt') => {
    const h = [...txt.matchAll(/^=\s*(?:\{\{-([\w-]+?)-\}\}|([^={}\n]+))\s*=\s*$/gm)], nomes = { pt: /^portugu/i, en: /^ingl/i, es: /^espanhol/i, fr: /^franc/i, it: /^italian/i, de: /^alem/i }, i = h.findIndex(x => x[1] ? x[1] === lang : nomes[lang]?.test(x[2].trim())), o = { ent: [], sin: [], raiz: [] }; if (i < 0) return o;
    let e = null, sin = false; for (const l of txt.slice(h[i].index + h[i][0].length, h[i + 1]?.index ?? txt.length).split('\n')) {
      const t = l.match(/^(={2,6})\s*(.*?)\s*\1\s*$/); if (t) { const m = t[2].match(/^\{\{(?:PEPB\|[^|}]*\|)?([^|}]+)/), n = tira((m ? m[1] : t[2]).replace(/<sup>.*?<\/sup>/g, '')).replace(/[\d¹²³,.:]+$/, '').trim(); sin = /^(sin[ôó]nimos?|-sin-)/i.test(n); e = null; if (CLASSE.test(n)) o.ent.push(e = { classe: n.toLowerCase(), sentidos: [] }); continue; }
      if (sin && /^[*#:]/.test(l)) { const v = [...l.replace(/\{\{[^{}]*\}\}/g, '').matchAll(/\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g)].map(x => tira(x[2] || x[1])).filter(x => x && !/:/.test(x)); for (const x of v) if (!o.sin.includes(x)) o.sin.push(x); continue; }
      if (!e) continue; if (!e.g && !e.sentidos.length) { const g = l.match(/\{\{gram[áa]tica\|([^}|]+)/) || l.match(/\{\{(m|f|mf|c|2g)(?:\|[^}]*)?\}\}/); if (g && GEN0[g[1].trim()] && /^(forma de )?substantivo/.test(e.classe)) { e.g = 1; e.classe += ' ' + GEN0[g[1].trim()]; } }
      if (!/^#+(?![*:#])/.test(l)) continue; const c = l.replace(/^#+\s*/, ''), fx = c.match(/(?:do verbo|plural d[eoa]|feminino(?: plural| singular)? d[eo]|flex[ãa]o d[eo]|partic[íi]pio(?: passado)? d[eo]|ger[úu]ndio d[eo]|diminutivo de|aumentativo de|superlativo (?:absoluto )?(?:sint[ée]tico )?de|conjuga[çc][ãa]o d[eo](?: verbo)?)\s*'*\[\[([^\]|#]+)/i); if (fx) { if (!o.raiz.includes(fx[1])) o.raiz.push(fx[1]); continue; } const v = tira(c); if (v.length > 1) e.sentidos.push(v);
    } for (const x of txt.matchAll(/\{\{aviso\.flex[ãa]o\|([^}|]+)/g)) if (!o.raiz.length) o.raiz.push(x[1].trim()); o.ent = o.ent.filter(x => x.sentidos.length); return o;
  };

  /* ---------- internet ---------- */
  const pega = async (host, o) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(`https://${host}/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', redirects: '1', ...o }), { signal: c.signal, referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw Error('rede'); return (await r.json()).query?.pages || []; } finally { clearTimeout(t); } };
  /* respostas já vistas ficam no aparelho e abrem sem internet */
  let guard = null; const memo = async (k, f) => { guard ||= new Map(await DB.kv('consultas') || []); if (guard.has(k)) { const v = guard.get(k); guard.delete(k); guard.set(k, v); return v; } const v = await f(); if (v) { guard.set(k, v); while (guard.size > 400) guard.delete(guard.keys().next().value); DB.kv('consultas', [...guard]).catch(() => { }); } return v; };
  Q.dic = (termo, lang = 'pt') => memo(`d:${lang}:${termo}`, async () => {
    const busca = async l => new Map((await pega('pt.wiktionary.org', { prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: l.join('|') })).filter(x => !x.missing && x.revisions).map(x => [x.title, Q.ler(x.revisions[0].slots.main.content, lang)])), l = termo.includes(' ') ? [termo] : Q.formas(termo, lang), m = await busca(l);
    for (const w of l) { const r = m.get(w); if (!r) continue; if (r.ent.length) return { w, ...r }; const raiz = r.raiz.filter(x => x !== w).slice(0, 3); if (!raiz.length) continue; const m2 = await busca(raiz); for (const x of raiz) { const q = m2.get(x); if (q?.ent.length) return { w: x, ...q }; } } return null;
  });
  /* Wikipédia: só o começo do artigo, só o que combina com o termo; obras, personagens e o próprio livro ficam à parte */
  const OBRA = /\b(personage[mn]|personagens|fict[íi]ci|fic[çc][ãa]o|romance|filme|longa-metragem|miniss[ée]rie|telenovela|novela|s[ée]rie|livro|conto|pe[çc]a (?:de teatro|teatral)|[áa]lbum|can[çc][ãa]o|epis[óo]dio|mang[áa]|anime|jogo eletr[ôo]nico)\b/i;
  const EHOBRA = /^[^\n]{0,160}?\s(é|foi|são|eram|era)\s(?:um|uma|o|a|os|as)\s[^.]{0,45}?(personage|fict[íi]c|romance|filme|longa-metragem|miniss|telenovela|novela|s[ée]rie|livro|conto|pe[çc]a (?:de teatro|teatral)|[áa]lbum|can[çc][ãa]o|epis[óo]dio|mang[áa]|anime|jogo)/i;
  Q.risco = (x, b) => { const e = fold(x.extract || ''), t = fold((b?.title || '').split(/[:(]/)[0].trim()); return OBRA.test(x.description || '') || EHOBRA.test(x.extract || '') || t.length > 3 && (e.includes(t) || fold(x.title).includes(t)); };
  /* tira o parêntese de pronúncia, com os parênteses de dentro */
  const semSom = s => { const i = s.search(/\s*\((?:pronunci|AFI|IPA|\[)/i); if (i < 0 || i > 120) return s; let n = 0, k = s.indexOf('(', i); for (; k < s.length; k++) { if (s[k] === '(') n++; else if (s[k] === ')' && !--n) break; } return s.slice(0, i) + s.slice(k + 1); };
  Q.wiki = (termo, b) => memo(`w:${b?.id || ''}:${termo}`, async () => {
    const p = { prop: 'extracts|pageprops|description|info', inprop: 'url', exintro: '1', explaintext: '1', exsentences: '3', ppprop: 'disambiguation' }, T = termo[0].toUpperCase() + termo.slice(1), [a, s] = await Promise.all([pega('pt.wikipedia.org', { ...p, titles: T }), pega('pt.wikipedia.org', { ...p, generator: 'search', gsrsearch: termo, gsrlimit: '6', exlimit: '6' })]), al = fold(termo).split(/[^\p{L}\p{N}]+/u).filter(Boolean), vistos = new Set(), r = { bons: [], obra: [] };
    for (const x of [...a.map(q => ({ ...q, ex: true })), ...s.sort((q, w) => q.index - w.index)]) { if (x.missing || !x.extract || vistos.has(x.pageid) || x.pageprops && 'disambiguation' in x.pageprops) continue; vistos.add(x.pageid); const t = fold(x.title).split(/[^\p{L}\p{N}]+/u); if (!x.ex && !al.every(w => t.includes(w))) continue; const o = { t: x.title, d: x.description || '', e: semSom(x.extract).replace(/\s+/g, ' ').trim(), u: x.fullurl || `https://pt.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, '_'))}` }; (Q.risco(x, b) ? r.obra : r.bons).push(o); } return r;
  });

  /* ---------- a janela ---------- */
  let cx = null, antes = null; Q.aberta = () => !!cx; Q.fecha = () => { cx?.remove(); cx = null; antes?.focus?.({ preventScroll: true }); antes = null; };
  const liga = (t, u) => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t), tx = (t, c) => el('p', { class: c || null }, t), bt = (t, f, i) => el('button', { type: 'button', class: 'cnb', onclick: f }, i ? el('span', { html: ico(i, 18) }) : null, el('span', null, t));
  /* um trecho do livro que leva até ele; também usado no Universo */
  Q.item = (b, x, lim, ir, aqui) => { const [a, m, z] = Q.frase(x, lim), aq = aqui != null && (x.x.pg ? x.p === aqui : Math.abs(x.p - aqui) < 3), c = B.chapter(b, x.p); return el('button', { type: 'button', class: 'cni', disabled: aq, onclick: () => ir(x.p) }, el('span', null, a, el('mark', null, m), z), el('small', null, [aq ? 'Você está aqui' : `Página ${nf(B.pageOf(b, x.p))}`, c?.t].filter(Boolean).join(', '))); };
  Q.cartao = x => el('div', { class: 'cnk' }, el('b', null, x.t), x.d ? el('small', null, x.d) : null, tx(x.e), el('p', { class: 'cnf' }, liga('Ler na Wikipédia', x.u), ', CC BY-SA'));
  /* ---------- quem é o personagem: um resumo curto da Wikipédia ----------
     1. o artigo do próprio personagem; 2. a lista de personagens no artigo do livro; 3. a primeira frase do artigo do livro que o cita.
     Só vale o que for mesmo deste livro (cita o título ou o autor). Se não houver, devolve null: nunca um homônimo. */
  const pal = s => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean), curto = b => (b.title || '').split(/[:(]/)[0].trim(), ABREV = /(?:^|[\s("“])(?:\p{L}|Mr|Mrs|Ms|Dr|Dra|Sr|Sra|Srta|St|Sta|Sto|cap|pág|vol|séc)\.$/iu;
  const frases = s => { const r = []; let a = 0; for (const m of s.matchAll(/[.!?…]["”»)]?\s+(?=["“«(]?[\p{Lu}\d])/gu)) { if (ABREV.test(s.slice(a, m.index + 1))) continue; r.push(s.slice(a, m.index + m[0].length).trim()); a = m.index + m[0].length; } if (s.slice(a).trim()) r.push(s.slice(a).trim()); return r; };
  const breve = (s, n = 3) => { let o = ''; for (const f of frases(s.replace(/\s+/g, ' ').trim()).slice(0, n)) { if (o && o.length + f.length > 480) break; o += (o ? ' ' : '') + f; } return o.length > 700 ? o.slice(0, o.lastIndexOf(' ', 690)) + '…' : o; };
  const PERS = /personage[mn]|fict[íi]ci/i, TELA = /\b(filme|longa-metragem|miniss[ée]rie|telenovela|televis|epis[óo]dio|[áa]lbum|can[çc][ãa]o|jogo)/i, LIVRO = /\b(romance|livro|novela|conto|obra|pe[çc]a|epopeia|poema|colet[âa]nea|autobiografia|mem[óo]rias)/i;
  /* procura o nome no texto corrido do artigo do livro */
  Q.cita = (txt, nome, fora) => {
    const al = pal(nome), tem = s => { const w = new Set(pal(s)); return al.every(x => w.has(x)); }, l = txt.split('\n').map(x => x.trim()).filter(Boolean), H = /^(={2,6})\s*(.*?)\s*\1$/; let nv = 0, melhor = null;
    for (let i = 0; i < l.length; i++) {
      const h = l[i].match(H); if (h) { const n = h[1].length; if (PERS.test(h[2])) { nv = nv || n; continue; } if (nv && n <= nv) nv = 0; if (nv && tem(h[2]) && l[i + 1] && !H.test(l[i + 1])) return { t: h[2], e: breve(l[i + 1]), k: 'lista' }; continue; } if (!nv) continue;
      const m = l[i].match(/^(.{2,70}?)(?:\s*[:–—]\s|\s+-\s|,\s|\s(?=(?:é|era|foi|são|eram)\s))/u), ini = (m ? m[1] : l[i].length < 60 && !/[.!?]$/.test(l[i]) ? l[i] : '').replace(/^["“'\s]+|["”'\s]+$/g, ''); if (!ini || !tem(ini)) continue; const corpo = m ? l[i] : l[i + 1] && !H.test(l[i + 1]) ? l[i + 1] : ''; if (corpo && (!melhor || pal(ini).length < melhor.n)) melhor = { n: pal(ini).length, t: ini, e: breve(corpo), k: 'lista' };
    } if (melhor) { delete melhor.n; return melhor; }
    const sem = s => fora.reduce((x, f) => f ? x.split(f).join(' ') : x, s); let vale = true; for (const x of l) { const h = x.match(H); if (h) { vale = /enredo|sinopse|resumo|hist[óo]ria|trama|argumento|narrativa|parte|volume|livro|cap[íi]tulo/i.test(h[2]); continue; } if (vale && tem(sem(x))) for (const f of frases(x)) if (tem(sem(f))) return { t: nome, e: breve(f, 1), k: 'enredo' }; } return null;
  };
  const inteiro = new Map();
  const quem1 = async (nome, b) => {
    const h = 'pt.wikipedia.org', tb = curto(b), ft = fold(tb), au = pal(b.author || '').filter(w => w.length > 3), p = { prop: 'extracts|pageprops|description|info', inprop: 'url', exintro: '1', explaintext: '1', exsentences: '3', ppprop: 'disambiguation' }, busca = q => pega(h, { ...p, generator: 'search', gsrsearch: q, gsrlimit: '8', exlimit: '8' }).then(l => l.sort((x, z) => x.index - z.index)), al = pal(nome), url = x => x.fullurl || `https://pt.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, '_'))}`;
    const doAutor = f => au.length && au.filter(w => f.includes(w)).length >= Math.ceil(au.length / 2), ok = x => !x.missing && x.extract && !(x.pageprops && 'disambiguation' in x.pageprops), so = s => s.replace(/["\\]/g, ' ');
    const [s1, s2, ti] = await Promise.all([busca(so(`${nome} ${tb}`)), busca(`intitle:"${so(nome)}" personagem`), tb ? pega(h, { ...p, titles: tb }) : []]), vistos = new Set();
    for (const x of [...s2, ...s1]) { if (!ok(x) || vistos.has(x.pageid)) continue; vistos.add(x.pageid); const e = semSom(x.extract).replace(/\s+/g, ' ').trim(), f1 = frases(e)[0], suj = f1.split(/\s(?:é|era|foi|são)\s/)[0], d = x.description || '', tudo = fold(d + ' ' + e); if (TELA.test(d) || /\((?:filme|miniss|s[ée]rie|[áa]lbum|telenovela)/i.test(x.title) || !(PERS.test(d) || PERS.test(f1.slice(suj.length, suj.length + 120)))) continue; /* um nome solto precisa estar no título ou no apelido: “Pádua” não é Maria Capitolina de Pádua */ const w = new Set(pal(x.title + ' ' + (al.length > 1 ? suj : (suj.match(/conhecid[oa][\s\S]*/) || [''])[0]))); if (!al.every(q => w.has(q)) || !(ft.length > 2 && tudo.includes(ft) || doAutor(tudo))) continue; return { t: x.title.replace(/\s*\([^)]*\)$/, ''), d, e: breve(e), u: url(x), k: 'artigo' }; }
    const ehLivro = x => { if (!ok(x)) return false; const d = x.description || '', e = fold(x.extract), t = fold(x.title); return !TELA.test(d) && !/\((?:filme|miniss|s[ée]rie|[áa]lbum|telenovela)/i.test(x.title) && LIVRO.test(d + ' ' + x.extract.slice(0, 300)) && (t.includes(ft) || e.slice(0, 260).includes(ft)) && (!au.length || doAutor(fold(d) + ' ' + e)); };
    if (!ft) return null; let o = [...ti, ...s1].find(ehLivro); if (!o && b.author) o = (await busca(so(`${tb} ${b.author}`))).find(ehLivro); if (!o) return null;
    if (!inteiro.has(o.title)) { inteiro.set(o.title, (await pega(h, { prop: 'extracts', explaintext: '1', titles: o.title }))[0]?.extract || ''); if (inteiro.size > 6) inteiro.delete(inteiro.keys().next().value); } const c = Q.cita(inteiro.get(o.title), nome, [tb, o.title, b.author]); return c && { ...c, d: '', u: url(o), art: o.title };
  };
  Q.quem = (nomes, b) => { nomes = [...new Set(nomes.map(Q.limpa).filter(Boolean))]; return memo(`q:${curto(b)}|${b.author || ''}|${nomes.join('/')}`, async () => { for (const n of nomes) { const r = await quem1(n, b); if (r) return r; } return null; }); };
  /* a parte "Quem é": espera um toque, por causa do spoiler, a não ser que a pessoa tenha terminado o livro ou pedido para ver sempre */
  Q.quemEl = (nomes, b) => {
    const s = el('section', { class: 'cnq', 'aria-live': 'polite' }), sempre = () => b.done || b.univ?.wk, marca = v => { b.univ ||= { n: [], tipos: {} }; b.univ.wk = v; F.lib.saveBook(b); }, h = () => el('h3', null, 'Quem é');
    const espera = () => s.replaceChildren(h(), bt('Ver o resumo da Wikipédia', vai, 'eye'), tx('Pode contar o que você ainda não leu.', 'cnf'));
    const vai = async () => {
      s.replaceChildren(h(), tx('Consultando…', 'dim')); try { const v = await Q.quem(nomes, b); if (!s.isConnected) return;
        const opc = b.done ? '' : (() => { const on = !!b.univ?.wk, a = bt(on ? 'Voltar a esconder os resumos deste livro' : 'Mostrar sempre neste livro', () => { marca(!on); on ? espera() : a.replaceWith(tx('Pronto. Os próximos resumos deste livro aparecem direto.', 'cnf')); }); return a; })();
        if (!v) return s.replaceChildren(h(), tx('Não encontrei um resumo deste personagem na Wikipédia.', 'dim'), liga('Perguntar ao Google', 'https://www.google.com/search?' + new URLSearchParams({ q: `Quem é ${nomes[0]} no livro ${curto(b)}?` })), opc);
        s.replaceChildren(h(), el('div', { class: 'cnk' }, el('b', null, v.t), v.d ? el('small', null, v.d) : null, tx(v.e), el('p', { class: 'cnf' }, liga('Wikipédia', v.u), v.k === 'artigo' ? ', CC BY-SA' : `, no artigo “${v.art}”, CC BY-SA`)), opc);
      } catch (e) { if (s.isConnected) s.replaceChildren(h(), tx(navigator.onLine === false ? 'Você está sem internet.' : 'Não consegui consultar agora.', 'dim'), bt('Tentar de novo', vai)); } };
    if (sempre()) queueMicrotask(vai); else espera(); if (sempre()) s.append(h()); return s;
  };

  /* o: { termo, livro, lim (posição até onde já leu), aqui, area (retângulo da seleção), raiz, ir(p) } */
  Q.abre = async o => {
    Q.fecha(); const { livro: b, lim } = o, termo = Q.limpa(o.termo), idi = /^[a-z]{2}/.exec((b.lang || 'pt').toLowerCase())?.[0] || 'pt', cb = el('div', { class: 'cnc' }), me = cx = el('div', { id: 'cons', role: 'dialog', 'aria-label': `Consultar ${termo}`, tabindex: '-1' }, el('div', { class: 'cnh' }, el('h2', null, termo), F.btn('x', 'Fechar', Q.fecha)), cb);
    antes = o.raiz; me.addEventListener('pointerdown', e => e.stopPropagation()); me.addEventListener('wheel', e => e.stopPropagation(), { passive: true }); o.raiz.append(me);
    const lugar = () => { if (cx !== me) return; const q = o.area, H = innerHeight, w = me.offsetWidth, sob = H - q.bottom - 24, aci = q.top - 24, baixo = sob >= Math.min(320, aci) || sob >= aci; me.style.left = clamp(q.left + q.width / 2 - w / 2, 8, Math.max(8, innerWidth - w - 8)) + 'px'; const h = clamp(baixo ? sob : aci, 220, 440); me.style.maxHeight = h + 'px'; me.style.top = baixo ? Math.min(q.bottom + 12, H - h - 12) + 'px' : 'auto'; me.style.bottom = baixo ? 'auto' : Math.min(H - q.top + 12, H - h - 12) + 'px'; }; lugar(); me.focus({ preventScroll: true });
    const ps = await Q.pedacos(b), todas = Q.acha(ps, termo), nome = Q.nome(termo, todas), lidas = todas.filter(x => x.p <= lim), resto = todas.length - lidas.length; if (cx !== me) return; me.dataset.tipo = nome ? 'nome' : 'palavra';

    /* neste livro */
    let ate = lim; const item = x => Q.item(b, x, ate, p => { Q.fecha(); o.ir(p); }, o.aqui);
    const livro = () => { const s = el('section', null, el('h3', null, 'Neste livro')), l = el('div', { class: 'cnl' }), n = lidas.length, desenha = (tudo, futuro) => { ate = futuro ? Infinity : lim;
      const v = futuro ? todas : lidas; if (!v.length) return l.replaceChildren(tx('Não encontrei outras aparições até esta página.', 'dim')); const curto = !tudo && v.length > 4, r = []; if (nome && !futuro && n > 1) r.push(el('h4', null, 'Primeira vez'), item(v[0]), el('h4', null, 'Mais recentes'), ...(curto ? v.slice(-2) : v.slice(1)).reverse().map(item)); else r.push(...(curto ? v.slice(0, 3) : v.slice(0, 150)).map(item)); if (curto) r.push(bt(`Ver as ${nf(v.length)}`, () => desenha(true, futuro))); if (!futuro && resto) r.push(bt('Mostrar também o que ainda não li', () => desenha(true, true), 'eye')); l.replaceChildren(...r); if (futuro) l.prepend(tx('Atenção: há trechos adiante da sua página.', 'cna')); };
      const cont = n === 1 ? '1 vez até aqui' : `${nf(n)} vezes até aqui`; if (nome) { s.append(tx(cont, 'dim'), l); desenha(); } else { const a = bt(n ? cont : 'Nenhuma vez até aqui', () => { const on = l.childElementCount; a.setAttribute('aria-expanded', !on); on ? l.replaceChildren() : desenha(); }, 'down'); a.classList.add('cnd'); a.setAttribute('aria-expanded', 'false'); s.append(a, l); } return s; };

    /* internet: cada busca mostra o que está fazendo, o erro com nova tentativa, e a ausência */
    const rede = (s, f, cheio) => { const l = el('div', { class: 'cnl', 'aria-live': 'polite' }), vai = async () => { l.replaceChildren(tx('Consultando…', 'dim')); try { const v = await f(); if (cx === me) l.replaceChildren(...cheio(v).filter(Boolean)); } catch (e) { if (cx === me) l.replaceChildren(tx(navigator.onLine === false ? 'Você está sem internet. As palavras que já consultou continuam disponíveis.' : 'Não consegui consultar agora.', 'dim'), bt('Tentar de novo', vai)); } }; s.append(l); vai(); };
    const google = () => liga('Pesquisar no Google', 'https://www.google.com/search?' + new URLSearchParams({ q: nome ? termo : `${termo} significado` }));
    const dicio = () => { const s = el('section', null, el('h3', null, 'Significado')), baixa = nome ? termo : termo.toLowerCase(); rede(s, () => Q.dic(baixa, idi), v => {
      if (!v) return [tx('O Wikcionário ainda não tem esta palavra.', 'dim'), google()]; const r = []; if (v.w !== baixa) r.push(el('p', { class: 'cnw' }, `De “${v.w}”`)); let n = 0; const MAX = 4, l = v.ent.map(e => { const it = e.sentidos.map(t => el('li', { class: n++ >= MAX ? 'cnm' : null }, t)); return el('div', { class: it.every(x => x.className === 'cnm') ? 'cnm' : null }, el('h4', null, e.classe), el('ol', null, it)); }); r.push(...l); if (n > MAX) { const m = bt(`Ver mais ${n - MAX}`, () => { s.classList.add('tudo'); m.remove(); }); r.push(m); }
      if (v.sin.length) r.push(el('h4', null, 'Sinônimos'), tx(v.sin.slice(0, 12).join(', '))); r.push(el('p', { class: 'cnf' }, liga('Wikcionário', `https://pt.wiktionary.org/wiki/${encodeURIComponent(v.w)}`), ', CC BY-SA')); return r; }); return s; };
    const cartao = Q.cartao;
    const enci = () => { const s = el('section', null, el('h3', null, 'Wikipédia')); rede(s, () => Q.wiki(termo, b), v => { const r = v.bons.slice(0, 1).map(cartao), out = v.bons.slice(1, 4); if (out.length) { const d = el('div', { class: 'cnl' }, el('h4', null, 'Pode ser também'), ...out.map(x => bt(x.d ? `${x.t}: ${x.d}` : x.t, e => e.currentTarget.replaceWith(cartao(x))))); r.push(d); } if (!r.length) r.push(tx(v.obra.length ? 'Só encontrei artigos sobre livros, filmes ou personagens.' : 'Não encontrei um artigo com este nome.', 'dim')); if (v.obra.length) { const m = bt(v.obra.length > 1 ? `Mostrar ${v.obra.length} artigos sobre obras (pode ter spoiler)` : 'Mostrar o artigo sobre uma obra (pode ter spoiler)', () => m.replaceWith(...v.obra.map(cartao)), 'eye'); r.push(m); } if (!v.bons.length && !v.obra.length) r.push(google()); return r; }); return s; };
    const pede = (t, f, i) => { const a = bt(t, () => { const s = f(); a.replaceWith(s); s.scrollIntoView({ block: 'nearest' }); }, i); return a; };
    cb.append(...(nome ? [Q.quemEl([termo], b), livro(), pede('Procurar como lugar ou pessoa real', enci, 'search'), pede('Ver no dicionário', dicio, 'book')] : [dicio(), todas.length ? livro() : '', pede('Procurar na Wikipédia', enci, 'search')]), tx(nome ? 'Só quando você pede, vão para a internet este nome, o título e o autor do livro.' : 'Só esta palavra vai para a internet.', 'cnf')); lugar();
  };
  addEventListener('resize', () => cx && Q.fecha());
})();
