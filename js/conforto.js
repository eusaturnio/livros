/* Livros — Conforto de leitura: uma camada de preferências por cima dos Ajustes de leitura.
   Cada recurso tem identificador, seção, valor padrão e plano. Um valor `null` quer dizer "como está nos Ajustes": restaurar o padrão
   só tira a camada, e o registro dos Ajustes ('leitura') nunca é alterado daqui. O texto do livro também não: tudo é estilo ou desenho por cima. */
(function () {
  const F = window.Folha, U = F.u, B = F.book, L = F.lib, DB = F.db, K = F.col, { el, $, ico } = F, { clamp } = U, C = F.conforto = {};

  /* ---------- recursos ---------- */
  /* muda: o que precisa ser refeito quando o valor troca (cor, medida, texto, rolagem, efeito, movimento) */
  const REC = C.recursos = {
    tema: { sec: 'aparencia', muda: 'cor', plano: 'base' }, fundo: { sec: 'aparencia', muda: 'cor', plano: 'base' }, texto: { sec: 'aparencia', muda: 'cor', plano: 'base' },
    contraste: { sec: 'aparencia', muda: 'cor', plano: 'base', padrao: 100 }, temperatura: { sec: 'aparencia', muda: 'cor', plano: 'base', padrao: 0 },
    fonte: { sec: 'tipografia', muda: 'medida', plano: 'base' }, tamanho: { sec: 'tipografia', muda: 'medida', plano: 'base' }, linhas: { sec: 'tipografia', muda: 'medida', plano: 'base' },
    letras: { sec: 'tipografia', muda: 'medida', plano: 'base', padrao: 0 }, palavras: { sec: 'tipografia', muda: 'medida', plano: 'base', padrao: 0 }, largura: { sec: 'tipografia', muda: 'medida', plano: 'base' }, margem: { sec: 'tipografia', muda: 'medida', plano: 'base', padrao: 0 },
    regua: { sec: 'foco', muda: 'efeito', plano: 'base', padrao: false }, paragrafo: { sec: 'foco', muda: 'efeito', plano: 'base', padrao: false }, limpo: { sec: 'foco', muda: 'efeito', plano: 'base', padrao: false }, intensidade: { sec: 'foco', muda: 'efeito', plano: 'base', padrao: 50 },
    transicao: { sec: 'movimento', muda: 'movimento', plano: 'base' }, reduzir: { sec: 'movimento', muda: 'movimento', plano: 'base', padrao: false }, parado: { sec: 'movimento', muda: 'movimento', plano: 'base', padrao: false }, rolagem: { sec: 'movimento', muda: 'rolagem', plano: 'base' },
    bionica: { sec: 'experimental', muda: 'texto', plano: 'base', padrao: false }, janela: { sec: 'experimental', muda: 'efeito', plano: 'base', padrao: false }, janelaLinhas: { sec: 'experimental', muda: 'efeito', plano: 'base', padrao: 3 }, guiada: { sec: 'experimental', muda: 'efeito', plano: 'base' }, ritmo: { sec: 'experimental', muda: 'efeito', plano: 'base', padrao: 180 },
  };
  /* disponibilidade: hoje os planos liberam tudo. No futuro, basta mudar o `plano` de um recurso e responder aqui o que a pessoa tem */
  C.planos = { base: true, premium: true }; C.pode = id => !!REC[id] && C.planos[REC[id].plano] !== false;

  /* ---------- preferências ---------- */
  /* perfis.geral vale para todos os livros; livros[id] vale só para um. `antes` guarda o estado anterior, para poder voltar */
  let D = { v: 1, perfil: 'geral', perfis: { geral: { nome: 'Geral', val: {} } }, livros: {}, antes: null }, R, livro = null;
  const cam = () => D.livros[livro] || D.perfis[D.perfil].val, grava = () => DB.kv('conforto', D), salvar = F.debounce(grava, 250);
  C.carregar = async () => { try { await salvar.flush(); const v = await DB.kv('conforto'); if (v?.v === 1 && v.perfis?.[v.perfil]) D = { ...D, ...v }; } catch (e) { } };
  const val = C.val = id => { const v = C.pode(id) ? cam()[id] : null; return v ?? REC[id].padrao ?? null; }, mexido = id => cam()[id] != null, algum = s => Object.keys(REC).some(k => (!s || REC[k].sec === s) && mexido(k));
  C.sobrepoe = () => algum('aparencia') || algum('tipografia') || mexido('rolagem'); C.livroSo = () => !!D.livros[livro];
  const copia = o => JSON.parse(JSON.stringify(o)); let aberto = null;
  const lembra = () => { if (aberto) { D.antes = aberto; aberto = null; } };
  C.por = (o, fim = true) => { lembra(); const c = cam(), m = new Set(); for (const k in o) { if (!REC[k]) continue; if (o[k] == null || o[k] === REC[k].padrao) delete c[k]; else c[k] = o[k]; m.add(REC[k].muda); } salvar(); return C.aplicar(m, fim); };
  /* mudou nos Ajustes de leitura: vale a última escolha, então a camada solta aquele item */
  const PAR = { s: ['tamanho'], f: ['fonte'], l: ['linhas'], m: ['largura', 'margem'], roll: ['rolagem'], t: ['tema', 'fundo', 'texto'] };
  C.soltar = o => { const c = cam(); let n = 0; for (const k in o) for (const q of PAR[k] || []) if (c[q] != null) { delete c[q]; n++; } if (n) salvar(); };

  /* ---------- o que o leitor recebe ---------- */
  C.FONTES = { Literata: ['Literata, Georgia, serif', 'serif'], Lora: ['Lora, Georgia, serif', 'serif'], Inter: ['Inter, system-ui, sans-serif', 'sans'], Lexend: ['Lexend, system-ui, sans-serif', 'sans'], Atkinson: ['Atkinson, Verdana, sans-serif', 'facil'], OpenDyslexic: ['OpenDyslexic, Verdana, sans-serif', 'facil'] };
  C.TEMAS = { marfim: ['Marfim', '#fbf7ec', '#2f2a22'], creme: ['Creme', '#f5ebd3', '#3a2f22'], sepia: ['Sépia', '#e9d8b4', '#43321f'], claro: ['Claro', '#ffffff', '#1d1d1f'], escuro: ['Escuro', '#141417', '#d6d6da'], seu: ['Sua cor', '#e3ecdf', '#24302a'] };
  const lin = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, luz = h => { const [r, g, b] = K.rgb(h); return .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b); }; C.razao = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  C.escuro = h => luz(h) < .18; C.filtro = () => { const c = val('contraste'), q = val('temperatura'); return (c === 100 ? '' : `contrast(${c / 100})`) + (q ? ` sepia(${q * .006})` : '') || 'brightness(1)'; };
  const morno = (h, t) => { const [r, g, b] = K.rgb(h); return K.hex(r, g * (1 - .16 * t), b * (1 - .42 * t)); };
  /* recebe [fundo, texto] dos Ajustes e devolve [fundo, texto, secundário] */
  C.cores = (bg, fg, dim) => {
    const t = val('tema'), T = C.TEMAS[t]; if (T) { bg = t === 'seu' ? val('fundo') || T[1] : T[1]; fg = t === 'seu' ? val('texto') || T[2] : T[2]; }
    const c = val('contraste'), esc = C.escuro(bg); if (c < 100) fg = K.mix(fg, bg, (100 - c) / 100 * 1.1); else if (c > 100) { const k = (c - 100) / 50; fg = K.mix(fg, esc ? '#ffffff' : '#000000', k); bg = K.mix(bg, esc ? '#000000' : '#ffffff', k * .8); }
    const q = val('temperatura') / 100; if (q) { bg = morno(bg, q); fg = esc ? morno(fg, q) : fg; } if (!T && c === 100 && !q) return [bg, fg, dim]; return [bg, fg, K.mix(fg, bg, .36)];
  };
  C.medidas = o => { const f = val('fonte'); if (f) o.fam = C.FONTES[f][0]; if (mexido('tamanho')) o.s = val('tamanho'); if (mexido('linhas')) o.lh = val('linhas'); if (mexido('rolagem')) o.roll = val('rolagem'); o.le = val('letras'); o.pa = val('palavras'); o.larg = val('largura'); o.mar = val('margem'); return o; };
  /* suave, instantanea, reduzida (sem deslizar) ou parada (sem animação nenhuma) */
  C.mov = () => val('parado') ? 'parada' : val('transicao') === 'instantanea' ? 'instantanea' : val('reduzir') ? 'reduzida' : val('transicao') || (F.calm ? 'instantanea' : 'suave');
  /* negrito no começo das palavras: só cerca as letras com uma marca de estilo, sem mudar nenhuma */
  C.bionica = s => { const f = document.createDocumentFragment(); let i = 0; for (const m of s.matchAll(/[\p{L}\p{M}]+/gu)) { const w = m[0], n = w.length < 2 ? 1 : w.length < 4 ? Math.ceil(w.length / 2) : Math.round(w.length * .42); if (m.index > i) f.append(s.slice(i, m.index)); const b = document.createElement('b'); b.className = 'bio'; b.textContent = w.slice(0, n); f.append(b); i = m.index + n; } if (i < s.length) f.append(s.slice(i)); return f; };

  C.aplicar = (m, fim) => {
    if (!R?.on) return; if (m.has('movimento')) anda(); if (m.has('cor')) R.paint(); let p; if (m.has('texto') || m.has('rolagem')) p = R.refazer(true); else if (m.has('medida')) p = R.refazer(false, fim); C.efeitos(); mostra(); p?.then(mostra); return p;
  };
  const anda = () => document.body.classList.toggle('parado', !!R?.on && C.mov() === 'parada');

  /* ---------- efeitos de foco: linha, parágrafo, janela e leitura guiada ---------- */
  let root, box, tx, tras, frente, faixa, cima, baixo, pil, LN = [], at = 0, chave = '', guia = null;
  const linha = () => val('regua') || val('janela') || !!guia, liga = () => R.on && !R.imagem() && (linha() || val('paragrafo'));
  C.montar = r => { root = r; box = $('#lbox', r); tx = $('#ltx', r); box.before(tras = el('div', { id: 'cftras', 'aria-hidden': 'true' }, faixa = el('i'))); box.after(frente = el('div', { id: 'cffrente', 'aria-hidden': 'true' }, cima = el('i'), baixo = el('i')));
    let g = null; root.addEventListener('pointerdown', e => { g = e.pointerType === 'mouse' || e.target.closest('#lbar,.selp,button') ? null : { x: e.clientX, y: e.clientY, on: false }; });
    root.addEventListener('pointermove', e => { if (!liga() || guia) return; if (e.pointerType === 'mouse') { if (!e.buttons) perto(e.clientY); return; } if (!g || R.rolando()) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.on && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.3) { g.on = true; g.i = at; } if (g.on) ir(clamp(g.i + Math.round(dy / passo()), 0, LN.length - 1)); });
    for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, () => { g = null; }); let raf = 0; box.addEventListener('scroll', () => { if (!liga() || !R.rolando()) return; raf ||= requestAnimationFrame(() => { raf = 0; ler(); if (rolou > performance.now()) perto(alvo); else perto(meio()); }); }, { passive: true });
  };
  let rolou = 0, alvo = 0; const meio = () => box.getBoundingClientRect().top + box.clientHeight * .38, passo = () => LN.length > 1 ? Math.max(12, (LN[LN.length - 1].t - LN[0].t) / (LN.length - 1)) * .8 : 24;
  /* linhas à vista, medidas no texto já montado */
  const ler = () => {
    LN = []; if (!R.on || R.imagem()) return; const roll = R.rolando(), q = box.getBoundingClientRect(), t0 = roll ? q.left : tx.getBoundingClientRect().left + R.janela(), ins = r => r.width > .5 && r.bottom > q.top + 2 && r.top < q.bottom - 2 && (roll || r.right > t0 + 1 && r.left < t0 + q.width - 1), g = document.createRange();
    for (const e of tx.querySelectorAll('[data-b]')) { const E = [...e.getClientRects()]; if (!E.some(ins)) { if (LN.length && E.length && (roll ? E[0].top > q.bottom : E[0].left > t0 + q.width)) break; continue; } let l = null; const i = +e.dataset.b; if (e.tagName === 'IMG') { const r = E[0]; LN.push({ t: r.top, b: r.bottom, l: r.left - t0 + q.left, r: r.right - t0 + q.left, i, n: 0 }); continue; } g.selectNodeContents(e); for (const r of g.getClientRects()) { if (!ins(r)) continue; if (l && Math.abs((r.top + r.bottom) / 2 - (l.t + l.b) / 2) < (l.b - l.t) * .5) { l.t = Math.min(l.t, r.top); l.b = Math.max(l.b, r.bottom); l.l = Math.min(l.l, r.left - t0 + q.left); l.r = Math.max(l.r, r.right - t0 + q.left); } else LN.push(l = { t: r.top, b: r.bottom, l: r.left - t0 + q.left, r: r.right - t0 + q.left, i, n: 1 }); } }
  };
  const perto = y => { let k = 0, m = 1e9; LN.forEach((l, i) => { const v = Math.abs((l.t + l.b) / 2 - y); if (v < m) { m = v; k = i; } }); ir(k); };
  const ir = i => { at = clamp(i, 0, Math.max(0, LN.length - 1)); desenha(); };
  const desenha = () => {
    const on = liga() && LN.length > 0, l = LN[at], k = val('intensidade') / 100, q = box?.getBoundingClientRect(); if (!root) return; const fx = on && (val('regua') || guia), jan = on && val('janela');
    tras.classList.toggle('on', !!fx); frente.classList.toggle('on', !!jan); tx.classList.toggle('foco', !!on && !!val('paragrafo')); root.style.setProperty('--fo', Math.round(100 - 82 * k) + '%'); root.style.setProperty('--fi', Math.round(4 + 20 * k) + '%'); root.style.setProperty('--fj', String(.25 + .7 * k));
    for (const e of tx.querySelectorAll('.cur')) if (!on || +e.dataset.b !== l.i) e.classList.remove('cur'); if (!on) return; if (val('paragrafo')) tx.querySelector(`[data-b="${l.i}"]`)?.classList.add('cur'); const pad = 4;
    if (fx) Object.assign(faixa.style, { top: l.t - pad + 'px', height: l.b - l.t + pad * 2 + 'px', left: q.left + (R.rolando() ? parseFloat(getComputedStyle(box).paddingLeft) : 0) - 10 + 'px', width: tx.offsetWidth + 20 + 'px' });
    if (jan) { const n = val('janelaLinhas'), a = LN[Math.max(0, at - (n - 1 >> 1))], z = LN[Math.min(LN.length - 1, at + (n >> 1))]; cima.style.height = Math.max(0, a.t - pad) + 'px'; baixo.style.top = z.b + pad + 'px'; }
  };
  /* chamado quando a página muda: volta para a primeira linha; se só o desenho mudou, fica na mesma altura */
  C.pagina = k => { if (!root) return; if (!liga()) { chave = ''; return desenha(); } const y = LN[at] && (LN[at].t + LN[at].b) / 2; ler(); if (R.rolando()) perto(meio()); else if (k === chave && y != null) perto(y); else ir(0); chave = k; };
  C.efeitos = () => { if (!R?.on) return; root.classList.toggle('semdist', !!val('limpo')); C.pagina(chave || R.chave()); };
  /* setas para cima e para baixo andam de linha em linha */
  C.tecla = s => { if (!liga() || guia || R.rolando()) return false; if (s > 0 && at >= LN.length - 1) R.turn(1); else if (s < 0 && !at) { chave = ''; Promise.resolve(R.turn(-1)).then(() => ir(LN.length - 1)); } else ir(at + s); return true; };

  /* leitura guiada: a faixa anda no ritmo escolhido e vira a página sozinha */
  const palavras = l => { if (!l?.n) return 6; const w = tx.offsetWidth || 1, f = parseFloat(getComputedStyle(tx).fontSize) || 20; return clamp((l.r - l.l) / (f * 2.9), .8, w / f); };
  const tique = () => { clearTimeout(guia?.tm); if (!guia || guia.pausa) return; guia.tm = setTimeout(async () => {
    if (!guia || guia.pausa) return; if (document.hidden || L.stack.length) return tique(); if (R.rolando()) { const n = LN[at + 1], fim = box.scrollTop + box.clientHeight >= box.scrollHeight - 4; if (!n && fim) { const c0 = R.chave(); await R.trecho(1); if (L.stack.length || R.chave() === c0) return C.parar(); } else if (fim || !n) ir(at + 1); else { const c = (n.t + n.b) / 2, v = c - meio(); if (v > 4) { const s0 = box.scrollTop; rolou = performance.now() + 500; alvo = meio(); box.scrollTo({ top: s0 + v, behavior: C.mov() === 'suave' ? 'smooth' : 'auto' }); } else ir(at + 1); } }
    else if (at >= LN.length - 1) { const c0 = R.chave(); chave = ''; await R.turn(1); if (L.stack.length || R.chave() === c0) return C.parar(); await F.wait(C.mov() === 'suave' ? 320 : 60); } else ir(at + 1); tique(); }, palavras(LN[at]) / val('ritmo') * 60000); };
  C.guiando = () => !!guia; C.pausar = () => { if (!guia) return false; guia.pausa = !guia.pausa; pilula(); tique(); return true; };
  C.guiar = () => { if (R.imagem()) return; guia = { pausa: false, tm: 0 }; pil = el('div', { id: 'cfguia', role: 'toolbar', 'aria-label': 'Leitura guiada' }); root.append(pil); pilula(); C.efeitos(); tique(); };
  C.parar = () => { if (!guia) return; clearTimeout(guia.tm); guia = null; pil?.remove(); pil = null; C.efeitos(); };
  const pilula = () => { if (!pil) return; const r = d => { C.por({ ritmo: clamp(val('ritmo') + d, 60, 500) }); pilula(); tique(); }; pil.replaceChildren(F.btn('minus', 'Mais devagar', () => r(-20)), F.btn(guia.pausa ? 'tocar' : 'pausar', guia.pausa ? 'Continuar' : 'Pausar', () => C.pausar()), F.btn('plus', 'Mais depressa', () => r(20)), el('span', { 'aria-live': 'polite' }, `${val('ritmo')} por minuto`), F.btn('x', 'Encerrar a leitura guiada', C.parar)); };

  /* ---------- ligação com o leitor ---------- */
  C.abriu = async (leitor, id) => { R = leitor; livro = id; await C.carregar(); anda(); };
  C.fechou = () => { C.parar(); chave = ''; LN = []; desenha(); document.body.classList.remove('parado'); };

  /* ---------- painel ---------- */
  let previa = null, secAberta = 'aparencia'; const mostra = () => previa?.();
  const nf = (v, d = 0) => v.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d });
  C.painel = () => {
    aberto = { perfil: D.perfil, geral: copia(D.perfis[D.perfil].val), livro: copia(D.livros[livro] ?? null) }; const doc = R.imagem(), w = el('div', { class: 'cf' }), N = R.efetivo, novas = [];
    const am = el('div', { class: 'cfp', 'aria-hidden': 'true' }), frase = R.amostra(); previa = () => { const s = root.style; for (const k of ['--bg', '--fg', '--ls', '--ll', '--lf', '--le', '--pa', '--fi', '--fo']) am.style.setProperty(k, s.getPropertyValue(k)); am.classList.toggle('reg', !doc && !!(val('regua') || val('janela'))); am.classList.toggle('par', !doc && !!val('paragrafo')); const p = (t, c) => { const e = el('p', { class: c }); e.append(!doc && val('bionica') ? C.bionica(t) : t); return e; }; am.replaceChildren(p(frase[0], 'a'), p(frase[1], 'z')); };
    /* cada controle sabe se redesenhar, para o painel não piscar enquanto se arrasta */
    const todos = () => { for (const f of novas) f(); }, muda = async (o, fim) => { const p = C.por(o, fim); todos(); await p; };
    const rot = (t, d) => el('span', { class: 'cft' }, el('b', null, t), d ? el('small', null, d) : null);
    const desliza = (id, t, min, max, step, fmt, padrao, d) => { const pd = () => padrao ? padrao() : REC[id].padrao, r = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': t }), o = el('button', { type: 'button', class: 'cfv', onclick: () => muda({ [id]: null }, true) }), v = () => mexido(id) ? val(id) : pd(); const dz = () => { if (document.activeElement !== r || !r.dataset.uso) r.value = v(); r.style.setProperty('--v', (r.value - min) / (max - min) * 100 + '%'); o.textContent = fmt(+r.value); o.disabled = !mexido(id); o.title = mexido(id) ? 'Voltar ao padrão' : ''; o.setAttribute('aria-label', `${t}: ${o.textContent}${mexido(id) ? '. Voltar ao padrão' : ''}`); r.setAttribute('aria-valuetext', o.textContent); }; let raf = 0; r.oninput = () => { r.dataset.uso = '1'; raf ||= requestAnimationFrame(() => { raf = 0; muda({ [id]: +r.value }, false); }); }; r.onchange = () => { delete r.dataset.uso; cancelAnimationFrame(raf); raf = 0; muda({ [id]: +r.value }, true); }; novas.push(dz); return el('div', { class: 'cfr' }, el('div', null, rot(t, d), o), r); };
    const chave1 = (id, t, d) => { const i = el('input', { type: 'checkbox', role: 'switch', class: 'cfs', onchange: () => muda({ [id]: i.checked }, true) }); novas.push(() => { i.checked = !!val(id); }); return el('label', { class: 'cfk' }, rot(t, d), i); };
    const foca = (e, f) => { const i = [...e.querySelectorAll('button')].indexOf(document.activeElement); f(); if (i >= 0) e.querySelectorAll('button')[i]?.focus({ preventScroll: true }); };
    const opcoes = (id, l, pd) => { const s = el('div', { class: 'sg', role: 'group' }); novas.push(() => foca(s, () => s.replaceChildren(...l.map(([v, n]) => { const on = (val(id) ?? pd()) === v; return el('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': on, onclick: () => muda({ [id]: v }, true) }, n); })))); return s; };
    const vivo = f => { const e = el('div', { class: 'cfl' }); novas.push(() => foca(e, () => F.put(e, f()))); return e; };

    const cores = () => { const t = val('tema'); return [el('div', { class: 'tms cf3' }, Object.entries(C.TEMAS).map(([k, x]) => { const bg = k === 'seu' ? val('fundo') || x[1] : x[1], fg = k === 'seu' ? val('texto') || x[2] : x[2]; return el('button', { type: 'button', class: t === k ? 'on' : '', 'aria-pressed': t === k, style: `background:${bg};color:${fg}`, onclick: () => muda({ tema: t === k ? null : k }, true) }, x[0]); }))]; };
    const seu = el('div', { class: 'cfc' }); { const cor = (id, t, i) => { const e = el('input', { type: 'color', 'aria-label': t, oninput: () => muda({ tema: 'seu', [id]: e.value }, true) }); novas.push(() => { e.value = val(id) || C.TEMAS.seu[i]; }); return el('label', null, e, t); }; seu.append(cor('fundo', 'Fundo', 1), doc ? '' : cor('texto', 'Texto', 2)); novas.push(() => { seu.hidden = val('tema') !== 'seu'; }); }
    const aviso = vivo(() => { const [bg, fg] = R.cores(), r = C.razao(bg, fg); return [el('p', { class: 'dim' + (r < 4.5 ? ' cfa' : '') }, r < 4.5 ? `Contraste de ${nf(r, 1)} para 1: baixo, pode cansar a vista. O mínimo recomendado é 4,5.` : `Contraste de ${nf(r, 1)} para 1.`)]; });
    const fontes = () => [['serif', 'Com serifa'], ['sans', 'Sem serifa'], ['facil', 'Mais legíveis']].flatMap(([g, t]) => [el('h4', null, t), el('div', { class: 'fts cf2' }, Object.entries(C.FONTES).filter(([, x]) => x[1] === g).map(([f]) => { const on = (val('fonte') || R.fonte()) === f; return el('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': on, style: `--ff:${f}`, onclick: () => muda({ fonte: val('fonte') === f ? null : f }, true) }, el('span', null, 'Aa'), f); }))]);
    const pct = v => `${nf(v)}%`, SEC = [
      ['aparencia', 'sun', 'Aparência da página', () => { const t = val('tema'); return t ? C.TEMAS[t][0] : 'Como nos Ajustes'; }, [vivo(cores), seu, desliza('contraste', 'Contraste', 60, 150, 5, pct), doc ? null : aviso, desliza('temperatura', 'Temperatura', 0, 100, 5, v => v ? pct(v) : 'Neutra', null, 'Deixa as cores mais quentes, com menos azul.')]],
      doc ? null : ['tipografia', 'type', 'Tipografia', () => `${val('fonte') || R.fonte()}, ${N().s}`, [vivo(fontes), el('p', { class: 'dim' }, 'OpenDyslexic foi desenhada pensando em pessoas com dislexia. O resultado varia de pessoa para pessoa.'), desliza('tamanho', 'Tamanho da letra', 14, 40, 1, v => nf(v), () => R.base().s), desliza('linhas', 'Entre linhas', 1.2, 2.4, .05, v => nf(v, 2), () => R.base().lh), desliza('letras', 'Entre letras', 0, .15, .01, v => v ? pct(v * 100) : 'Normal'), desliza('palavras', 'Entre palavras', 0, .6, .05, v => v ? pct(v * 100) : 'Normal'), desliza('largura', 'Largura da coluna', 30, 98, 1, pct, () => R.larguraBase()), desliza('margem', 'Margens internas', 0, 60, 2, v => v ? '+' + nf(v) : 'Normal')]],
      doc ? null : ['foco', 'alvo', 'Foco e concentração', () => [val('regua') && 'Régua', val('paragrafo') && 'Parágrafo', val('limpo') && 'Sem distrações'].filter(Boolean).join(', ') || 'Desligado', [chave1('regua', 'Régua de leitura', 'Destaca a linha atual. Arraste o dedo para cima ou para baixo, ou use o mouse.'), chave1('paragrafo', 'Foco por parágrafo', 'Suaviza os outros parágrafos.'), chave1('limpo', 'Sem distrações', 'Esconde o número da página e a fita. Toque no meio da tela para ver os botões.'), desliza('intensidade', 'Intensidade dos destaques', 10, 100, 5, pct), bt('Desligar todos os efeitos', () => { C.parar(); muda({ regua: null, paragrafo: null, limpo: null, janela: null, bionica: null }, true); })]],
      ['movimento', 'vento', 'Movimento e navegação', () => ({ suave: 'Suave', instantanea: 'Instantânea', reduzida: 'Reduzido', parada: 'Sem animações' })[C.mov()] + (doc ? '' : N().roll ? ', rolagem' : ', páginas'), [el('h4', null, 'Passagem entre páginas'), opcoes('transicao', [['suave', 'Suave'], ['instantanea', 'Instantânea']], () => F.calm ? 'instantanea' : 'suave'), chave1('reduzir', 'Reduzir movimentos', 'A página troca com um esmaecer curto, sem deslizar.'), chave1('parado', 'Desligar animações', 'Nada se move durante a leitura, nem os painéis.'), ...(doc ? [] : [el('h4', null, 'Navegação'), opcoes('rolagem', [[false, 'Virar páginas'], [true, 'Rolagem contínua']], () => R.base().roll)])]],
      doc ? null : ['experimental', 'frasco', 'Experimental', () => [val('bionica') && 'Leitura biônica', val('janela') && 'Régua', guia && 'Guiada'].filter(Boolean).join(', ') || 'Desligado', [el('p', { class: 'dim' }, 'Ideias para testar. Não há comprovação científica de que melhorem a leitura: use se for agradável para você.'), chave1('bionica', 'Leitura biônica', 'Destaca o começo de cada palavra.'), chave1('janela', 'Régua de acompanhamento', 'Mostra só algumas linhas por vez e suaviza o resto.'), desliza('janelaLinhas', 'Linhas à mostra', 1, 7, 1, v => nf(v)), el('h4', null, 'Leitura guiada'), el('p', { class: 'dim' }, 'Uma faixa percorre as linhas no ritmo escolhido e vira a página sozinha.'), desliza('ritmo', 'Palavras por minuto', 60, 500, 10, v => nf(v)), vivo(() => [bt(guia ? 'Encerrar a leitura guiada' : 'Começar a leitura guiada', () => { if (guia) { C.parar(); todos(); } else { m.close(); C.guiar(); } }, guia ? '' : 'pri')])]],
    ].filter(Boolean); if (!SEC.some(s => s[0] === secAberta)) secAberta = 'aparencia';
    function bt(t, f, c = '') { return el('button', { type: 'button', class: 'bt ' + c, onclick: f }, t); }
    const blocos = SEC.map(([id, ic, t, res, corpo]) => { const c = el('div', { class: 'cfb', id: 'cf-' + id, role: 'region', 'aria-label': t }, el('div', null, ...corpo.filter(Boolean))), s = el('small'), h = el('button', { type: 'button', class: 'cfh', 'aria-controls': 'cf-' + id, onclick: () => { secAberta = secAberta === id ? '' : id; abre(); if (secAberta) setTimeout(() => h.scrollIntoView({ block: 'start', behavior: C.mov() === 'suave' ? 'smooth' : 'auto' }), C.mov() === 'parada' ? 0 : 280); } }, el('span', { html: ico(ic, 21) }), el('span', { class: 'cft' }, el('b', null, t), s), el('span', { class: 'cfx', html: ico('down', 16) })), e = el('section', { 'data-s': id }, h, c); novas.push(() => { s.textContent = res(); s.classList.toggle('tn', algum(id)); }); return e; });
    const abre = () => blocos.forEach(e => { const on = e.dataset.s === secAberta; e.classList.toggle('on', on); e.firstChild.setAttribute('aria-expanded', on); e.lastChild.inert = !on; });
    const troca = (v, perf) => { D.perfis[D.perfil].val = v.geral; if (v.livro) D.livros[livro] = v.livro; else delete D.livros[livro]; }, tudo = () => { salvar(); const p = C.aplicar(new Set(['cor', 'texto', 'medida', 'efeito', 'movimento']), true); todos(); return p; };
    const escopo = vivo(() => [el('div', { class: 'sg', role: 'group', 'aria-label': 'Onde aplicar' }, [[false, 'Todos os livros'], [true, 'Só este livro']].map(([v, n]) => el('button', { type: 'button', class: C.livroSo() === v ? 'on' : '', 'aria-pressed': C.livroSo() === v, onclick: () => { if (C.livroSo() === v) return; lembra(); if (v) D.livros[livro] = copia(D.perfis[D.perfil].val); else delete D.livros[livro]; tudo(); } }, n)))]);
    const volta = bt('Voltar às anteriores', () => { const a = D.antes; if (!a) return; const h = { perfil: D.perfil, geral: copia(D.perfis[D.perfil].val), livro: copia(D.livros[livro] ?? null) }; aberto = null; troca(a); D.antes = h; tudo(); }), zera = bt('Restaurar padrão', () => { lembra(); if (C.livroSo()) D.livros[livro] = {}; else D.perfis[D.perfil].val = {}; C.parar(); tudo(); F.toast('Conforto de leitura no padrão. Seus Ajustes de leitura continuam iguais.'); });
    novas.push(() => { volta.disabled = !D.antes; zera.disabled = !algum(); });
    F.put(w, am, ...blocos, el('div', { class: 'cff' }, el('h4', null, 'Aplicar em'), escopo, el('div', { class: 'row' }, volta, zera))); abre(); previa(); todos(); const m = L.modal('Conforto de leitura', [w], { cls: 'lado conf', onclose: () => { previa = null; aberto = null; salvar.cancel(); grava(); if (guia) tique(); setTimeout(() => { if (R.on && !L.stack.length) root.focus({ preventScroll: true }); }, 0); } }); m.el.closest('.scrim').classList.add('limpo');
  };
})();
