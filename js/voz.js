/* Livros — ouvir o livro: a voz do próprio aparelho lê frase por frase, destaca o que está lendo e vira a página. Nada sai do aparelho por aqui. */
(function () {
  const F = window.Folha, DB = F.db, { el, $ } = F, V = F.voz = { on: false }, sy = window.speechSynthesis; let pr = { r: 1 }, R, root, bar, camada, l = [], i = 0, vez = 0, parada = false, meu = false, vazias = 0;
  V.tem = () => !!sy && 'SpeechSynthesisUtterance' in window; const VEL = [.8, 1, 1.2, 1.4, 1.6, 1.8], nf = v => v.toLocaleString('pt-BR') + '×';
  V.carrega = async () => { pr = { ...pr, ...await DB.kv('voz') }; if (!VEL.includes(pr.r)) pr.r = 1; }; const grava = () => DB.kv('voz', pr);
  const idioma = () => (R?.livro()?.lang || 'pt').replace('_', '-').toLowerCase(), minhas = () => { const g = idioma().split('-')[0], q = v => v.lang.replace('_', '-').toLowerCase(); return (sy?.getVoices() || []).filter(v => q(v).split('-')[0] === g).sort((a, z) => (q(z) === (g === 'pt' ? 'pt-br' : idioma())) - (q(a) === (g === 'pt' ? 'pt-br' : idioma())) || z.localService - a.localService); };
  /* frases de um parágrafo; as compridas são cortadas na pontuação para a voz não parar no meio */
  const frases = s => { const o = []; let a = 0; const poe = z => { while (z - a > 260) { const t = s.slice(a, a + 260), k = Math.max(t.lastIndexOf('; '), t.lastIndexOf(', '), t.lastIndexOf(': ')), c = k > 60 ? k + 2 : t.lastIndexOf(' ') > 0 ? t.lastIndexOf(' ') + 1 : 260; o.push([a, a + c]); a += c; } if (z > a) o.push([a, z]); a = z; }; for (const m of s.matchAll(/[.!?…]+["”»’)]*\s+(?=["“«‘(—–-]?\s*[\p{Lu}\d])/gu)) if (!/(^|\s)(\p{Lu}|sr|sra|dr|dra|prof|d|v|st|mr|mrs|etc)\.\s*$/iu.test(s.slice(a, m.index + m[0].length))) poe(m.index + m[0].length); poe(s.length); return o; };
  const junta = async p => {
    l = []; i = 0; if (R.texto()) { for (const e of R.folha() || []) for (const [a, z] of frases(e.textContent)) l.push({ e, s: e.textContent.slice(a, z) }); return; }
    const d = R.doc(), k = F.book.blockAt(d, p); for (let n = k; n < d.blocks.length && l.length < 400; n++) { const x = d.blocks[n]; if (!x.s || x.t === 'hr') continue; let s = x.s; for (const q of x.k || []) if (q[3]) s = s.slice(0, q[0]) + ' '.repeat(q[1] - q[0]) + s.slice(q[1]); for (const [a, z] of frases(s)) if (x.o + z > p && /[\p{L}\p{N}]/u.test(s.slice(a, z))) l.push({ a: x.o + a, z: x.o + z, s: s.slice(a, z) }); }
  };
  const limpa = () => { camada?.replaceChildren(); root?.querySelectorAll('.ouvindo').forEach(e => e.classList.remove('ouvindo')); };
  const mostra = async q => { limpa(); if (q.e) { q.e.classList.add('ouvindo'); q.e.scrollIntoView({ block: 'nearest', behavior: F.calm ? 'auto' : 'smooth' }); return; } meu = true; await R.levar(q.a); meu = false; if (V.on && l[i] === q) camada.replaceChildren(...R.caixas(q.a, q.z).map(r => el('i', { style: `left:${r.x - 2}px;top:${r.y - 1}px;width:${r.width + 4}px;height:${r.height + 2}px` }))); };
  const fala = async () => {
    const my = ++vez; sy.cancel(); if (!V.on || parada) return; const q = l[i]; if (!q) return adiante(my); await mostra(q); if (my !== vez) return; F.stats.active(); const u = new SpeechSynthesisUtterance(q.s), v = minhas(); u.lang = v.length ? v[0].lang : idioma() === 'pt' ? 'pt-BR' : idioma(); const e = v.find(x => x.voiceURI === pr.v) || v[0]; if (e) { u.voice = e; u.lang = e.lang; } u.rate = pr.r;
    /* frase que continua na página seguinte: vira quando a voz chega lá */
    u.onboundary = async e => { if (my !== vez || q.a == null) return; const p = q.a + e.charIndex; if (p >= R.ate() && p < q.z) { meu = true; await R.levar(p); meu = false; if (my === vez) camada.replaceChildren(...R.caixas(q.a, q.z).map(r => el('i', { style: `left:${r.x - 2}px;top:${r.y - 1}px;width:${r.width + 4}px;height:${r.height + 2}px` }))); } };
    u.onend = () => { if (my !== vez) return; i++; fala(); }; u.onerror = e => { if (my !== vez || /cancel|interrupt/.test(e.error)) return; V.pausa(true); F.toast('A voz do aparelho parou. Toque em continuar.'); }; V.u = u; sy.speak(u);
  };
  const adiante = async my => {
    if (R.texto()) { const b = R.livro(), n = R.aqui(); if (n + 1 >= b.n) { V.para(); return F.toast('Fim do livro.'); } meu = true; await R.turn(1); meu = false; if (my !== vez || !V.on) return; await junta(0); if (!l.length && ++vazias > 4) { V.para(); return F.toast('Estas páginas são imagens, sem texto para ouvir.'); } if (l.length) vazias = 0; return fala(); }
    const d = R.doc(), u = l[l.length - 1]; if (u && u.z < d.len - 1) { await junta(u.z); if (l.length && my === vez) return fala(); } V.para(); F.toast('Fim do livro.');
  };
  const desenha = () => bar?.replaceChildren(F.btn('left', 'Frase anterior', () => { i = Math.max(0, i - 1); parada = false; desenha(); fala(); }), F.btn(parada ? 'tocar' : 'pausar', parada ? 'Continuar' : 'Pausar', () => V.pausa(!parada)), F.btn('right', 'Próxima frase', () => { i++; parada = false; desenha(); fala(); }), el('button', { type: 'button', class: 'vel', 'aria-label': `Velocidade ${nf(pr.r)}. Trocar`, title: 'Velocidade', onclick: () => { pr.r = VEL[(VEL.indexOf(pr.r) + 1) % VEL.length]; grava(); desenha(); if (!parada) fala(); } }, nf(pr.r)), F.btn('x', 'Parar de ouvir', () => V.para()));
  V.pausa = p => { if (!V.on || parada === p) return; parada = p; desenha(); if (p) { vez++; sy.cancel(); } else fala(); };
  V.para = () => { if (!V.on) return; V.on = false; vez++; sy.cancel(); limpa(); bar?.remove(); camada?.remove(); bar = camada = null; l = []; };
  V.abre = async p => {
    R = F.reader; if (!V.tem() || !R.on) return; F.conforto.parar(); F.audio?.para(); V.para(); /* o primeiro som precisa sair no próprio toque */ sy.cancel(); sy.speak(new SpeechSynthesisUtterance(' ')); if (R.imagem() && !R.texto()) await R.modoTexto(true); if (R.imagem() && !R.texto()) return;
    root = $('#ler'); V.on = true; parada = false; vazias = 0; root.append(camada = el('div', { id: 'lvz', 'aria-hidden': 'true' }), bar = el('div', { id: 'vzbar', role: 'toolbar', 'aria-label': 'Ouvir o livro' })); desenha(); await junta(p ?? R.aqui()); fala();
  };
  /* a pessoa virou a página: a voz recomeça de onde ela parou para olhar */
  V.segue = async () => { if (!V.on || meu) return; const my = ++vez; sy.cancel(); await junta(R.aqui()); if (my === vez) fala(); };
  V.opcoes = todos => { R ||= F.reader; const v = minhas(), esc = v.find(x => x.voiceURI === pr.v) || v[0]; return [el('h4', null, 'Velocidade'), el('div', { class: 'sg', role: 'group' }, VEL.map(r => el('button', { type: 'button', class: pr.r === r ? 'on' : '', 'aria-pressed': pr.r === r, onclick: () => { pr.r = r; grava(); desenha(); if (V.on && !parada) fala(); todos(); } }, nf(r)))), v.length > 1 ? el('label', { class: 'fld' }, 'Voz', el('select', { class: 'vsel', onchange: e => { pr.v = e.target.value; grava(); if (V.on && !parada) fala(); } }, v.map(x => el('option', { value: x.voiceURI, selected: x === esc }, `${x.name} (${x.lang})`)))) : null]; };
  sy?.addEventListener?.('voiceschanged', () => { }); if (sy) sy.getVoices(); document.addEventListener('visibilitychange', () => { if (document.hidden && V.on) V.pausa(true); });
})();
