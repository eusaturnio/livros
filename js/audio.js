/* Livros — audiolivro por links do YouTube, acompanhando a leitura.
   O YouTube não entrega o som ao aplicativo, só o tempo do vídeo. O lugar no texto é calculado por esse tempo e pelos pontos que a pessoa
   acerta tocando na palavra que está ouvindo: entre dois pontos a conta fica presa neles, e depois do último segue o ritmo da narração.
   Guardado no livro: audio = { l: [{ v, t, d }] vídeos em ordem, pts: [{ id, v, s, p, em }] pontos, at: { v, s, p, em } onde parou } */
(function () {
  const F = window.Folha, U = F.u, B = F.book, L = F.lib, { el, put, ico } = F, { clamp } = U, X = F.audio = { on: false }, VEL = [.75, 1, 1.25, 1.5, 1.75, 2], nv = v => v.toLocaleString('pt-BR') + '×';
  const hora = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, q = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}`; };

  /* ---------- links ---------- */
  X.id = s => { s = (s || '').trim(); if (/^[\w-]{11}$/.test(s)) return s; let u; try { u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); } catch (e) { return ''; } const h = u.hostname.replace(/^(www|m|music)\./, ''), v = h === 'youtu.be' ? u.pathname.split('/')[1] : /^youtube(-nocookie)?\.com$/.test(h) ? u.searchParams.get('v') || (/^\/(?:shorts|embed|live|v)\/([^/?]+)/.exec(u.pathname) || [])[1] : ''; return /^[\w-]{11}$/.test(v || '') ? v : ''; };
  X.link = (v, s) => `https://www.youtube.com/watch?v=${v}${s > 1 ? `&t=${Math.floor(s)}s` : ''}`; X.tem = b => !!b?.audio?.l?.length;
  /* a aba Audiobook de Editar livro: devolve os campos e uma função que confere e entrega o que guardar */
  X.campos = b => {
    const lista = el('div', { class: 'aul' }), linhas = [], mais = el('button', { type: 'button', class: 'bt', onclick: () => { nova().i.focus(); ver(); } }, 'Adicionar mais um link'), velho = new Map((b.audio?.l || []).map(x => [x.v, x]));
    const ver = () => { linhas.forEach((q, k) => { q.n.textContent = linhas.length > 1 ? `Vídeo ${k + 1}` : 'Link do YouTube'; q.x.hidden = linhas.length < 2 && !q.i.value; const v = X.id(q.i.value), o = velho.get(v); q.s.textContent = !q.i.value.trim() ? '' : v ? [o?.t, o?.d ? hora(o.d) : ''].filter(Boolean).join(', ') : 'Este não parece um link de vídeo do YouTube.'; q.s.classList.toggle('ruim', !!q.i.value.trim() && !v); }); mais.hidden = !linhas.some(q => X.id(q.i.value)) || linhas.some(q => !q.i.value.trim()); };
    const nova = (v = '') => { const q = {}; q.n = el('span'); q.s = el('small'); q.i = el('input', { type: 'url', inputmode: 'url', placeholder: 'https://youtu.be/…', autocomplete: 'off', spellcheck: 'false', value: v, 'aria-label': 'Link do YouTube' }); q.i.addEventListener('input', ver); q.x = F.btn('x', 'Tirar este link', () => { if (linhas.length > 1) { linhas.splice(linhas.indexOf(q), 1); q.e.remove(); } else q.i.value = ''; ver(); }); q.e = el('div', { class: 'aui' }, el('label', { class: 'fld' }, q.n, q.i), q.x, q.s); linhas.push(q); lista.append(q.e); return q; };
    for (const x of b.audio?.l || []) nova(X.link(x.v)); if (!linhas.length) nova(); ver();
    const els = el('div', { class: 'aud0 w' }, el('p', { class: 'dim' }, 'Cole o link do audiolivro no YouTube. Se ele estiver dividido em vários vídeos, adicione um link para cada, na ordem.'), lista, el('div', { class: 'row l' }, mais), el('p', { class: 'dim' }, 'O botão Ouvir aparece na ficha do livro e na leitura. O vídeo toca direto do YouTube, com internet.'));
    return { els, le: () => { const l = [], vistos = new Set(); for (const q of linhas) { if (!q.i.value.trim()) continue; const v = X.id(q.i.value); if (!v) { q.i.focus(); return { erro: /[?&]list=/.test(q.i.value) ? 'Este link é de uma playlist. Cole o link de cada vídeo.' : 'Um dos links não é de um vídeo do YouTube.' }; } if (vistos.has(v)) { q.i.focus(); return { erro: 'Há dois links do mesmo vídeo.' }; } vistos.add(v); l.push(velho.get(v) || { v }); } if (!l.length) return { audio: null }; const a = b.audio || {}; return { audio: { ...a, l, pts: (a.pts || []).filter(p => vistos.has(p.v)), ...(a.at && !vistos.has(a.at.v) ? { at: null } : {}) } }; } };
  };

  /* ---------- tempo ↔ texto ---------- */
  X.fim = b => b.kind === 'texto' ? b.len : b.n || 0;
  X.mapa = b => {
    const a = b.audio, sab = a.l.filter(x => x.d).map(x => x.d), med = sab.length ? sab.reduce((p, q) => p + q, 0) / sab.length : 3600, ini = new Map(); let T = 0; for (const x of a.l) { ini.set(x.v, T); T += x.d || med; } const N = X.fim(b);
    /* os pontos mais novos mandam; um antigo que os contradiga fica de fora */
    const ok = []; for (const p of [...(a.pts || [])].sort((x, y) => y.em - x.em)) { if (!ini.has(p.v)) continue; const q = { t: ini.get(p.v) + p.s, p: p.p }; if (q.t < T && ok.every(o => Math.abs(o.t - q.t) > 1 && (o.t < q.t ? o.p <= q.p : o.p >= q.p))) ok.push(q); } ok.sort((x, y) => x.t - y.t);
    const l = ok[0]?.t > 0 || !ok.length ? [{ t: 0, p: 0 }, ...ok] : ok, u = l[l.length - 1], g = (N - u.p) / Math.max(1, T - u.t), k = [...ok].reverse().find(o => u.t - o.t >= 180), r = k ? clamp((u.p - k.p) / (u.t - k.t), g * .6, g * 1.7) : g;
    if (r > 0 && u.p < N) { const tf = u.t + (N - u.p) / r; l.push(tf < T ? { t: tf, p: N } : { t: T, p: Math.min(N, u.p + r * (T - u.t)) }); } if (l[l.length - 1].t < T) l.push({ t: T, p: N });
    const entre = (x, y, z) => { if (z <= l[0][x]) return l[0][y]; for (let i = 1; i < l.length; i++) if (z <= l[i][x]) { const p = l[i - 1], q = l[i], d = q[x] - p[x]; return d > 0 ? p[y] + (q[y] - p[y]) * (z - p[x]) / d : p[y]; } return l[l.length - 1][y]; };
    return { T, pos: (v, s) => entre('t', 'p', (ini.get(v) || 0) + s), tempo: p => { const t = entre('p', 't', p); let o = a.l[0]; for (const x of a.l) if (ini.get(x.v) <= t + .01) o = x; return { v: o.v, s: Math.max(0, t - ini.get(o.v)) }; } };
  };
  X.ponto = (b, v, s, p) => { const a = b.audio; a.pts = [{ id: U.uid(), v, s: Math.round(s * 10) / 10, p, em: Date.now() }, ...(a.pts || []).filter(q => q.v !== v || Math.abs(q.s - s) > 8)].sort((x, y) => y.em - x.em).slice(0, 300); };

  /* ---------- o player do YouTube ---------- */
  let api = null; const carrega = () => api ||= new Promise((ok, no) => { if (window.YT?.Player) return ok(window.YT); const t = setTimeout(() => falha(), 15000), falha = () => { clearTimeout(t); api = null; no(new Error(navigator.onLine === false ? 'Para ouvir pelo YouTube é preciso internet.' : 'Não consegui abrir o YouTube agora.')); }; window.onYouTubeIframeAPIReady = () => { clearTimeout(t); ok(window.YT); }; const s = el('script', { src: 'https://www.youtube.com/iframe_api' }); s.onerror = () => { s.remove(); falha(); }; document.head.append(s); });
  let b, yt, cx, R, vid = '', toc = false, segue = true, minha = null, tm = 0, vel = 1, vez = 0, ult = 0, corpo, msg = '', falhou = false, pega = false, modal = null, pronto = false;
  const item = v => b.audio.l.find(x => x.v === v), num = () => b.audio.l.findIndex(x => x.v === vid), seg = () => { try { return yt?.getCurrentTime?.() || 0; } catch (e) { return 0; } }, naLeitura = () => !!R?.on && !modal;
  const lugar = () => R.imagem() ? R.pos() : R.aqui();
  const guarda = ja => { if (!b?.audio || !vid || !pronto) return; if (!ja && Date.now() - ult < 15000) return; ult = Date.now(); b.audio.at = { v: vid, s: Math.round(seg()), p: B.fisico(b) ? 0 : b.pos, em: Date.now() }; L.saveBook(b); };
  /* título e duração, que só o player sabe */
  const anota = () => { const x = item(vid); if (!x) return; try { const d = yt.getDuration(), t = yt.getVideoData?.()?.title; if (d > 0 && Math.abs((x.d || 0) - d) > 1) { x.d = Math.round(d); L.saveBook(b); } if (t && x.t !== t) { x.t = t.slice(0, 120); L.saveBook(b); } } catch (e) { } };

  /* ---------- acompanhar ---------- */
  const leva = async p => { if (!naLeitura()) return; const my = vez; if (R.imagem()) { const n = clamp(Math.floor(p), 0, b.n - 1); if (R.pos() !== n) await R.go(n); } else { const h = R.aqui(), folga = 4 * b.len / Math.max(600, X.mapa(b).T); if (!(p < h && h - p < folga)) await R.levar(clamp(Math.floor(p), 0, b.len - 1)); } if (my === vez) minha = R.pos(); };
  let indo = false; const passo = async () => {
    if (!X.on || !pronto) return; tempo(); if (!toc) return; F.stats.active(); anota(); guarda(); if (!naLeitura() || indo || pega) return;
    /* a página mudou sem ser por aqui: a pessoa foi olhar outra coisa, e o texto espera */
    if (segue && minha != null && R.pos() !== minha) { segue = false; desenha(); } if (!segue || R.marcando()) return; indo = true; try { await leva(X.mapa(b).pos(vid, seg())); } finally { indo = false; }
  };
  const vai = async (v, s, tocar = true) => { vid = v; falhou = false; msg = ''; const o = { videoId: v, startSeconds: Math.max(0, s) }; tocar ? yt.loadVideoById(o) : yt.cueVideoById(o); desenha(); };
  const pula = d => { const x = item(vid), t = seg() + d, i = num(); if (t < 0 && i > 0) { const q = b.audio.l[i - 1]; return vai(q.v, Math.max(0, (q.d || 0) + t)); } if (x?.d && t >= x.d && b.audio.l[i + 1]) return vai(b.audio.l[i + 1].v, 0); yt.seekTo(Math.max(0, t), true); setTimeout(passo, 300); };
  const trazAudio = () => { const { v, s } = X.mapa(b).tempo(lugar()); segue = true; minha = R.pos(); msg = ''; v === vid ? (yt.seekTo(s, true), yt.playVideo()) : vai(v, s); desenha(); };
  const acerta = () => { pega = !pega; if (!pega) { R.pega = null; return desenha(); } const v = vid; R.pega = p => { pega = false; if (!X.on || p == null) return desenha(); X.ponto(b, v, Math.max(0, (v === vid ? seg() : 0) - .8 * vel), p); L.saveBook(b); segue = true; minha = R.pos(); desenha(); F.toast('Pronto. O texto segue o áudio a partir daqui.'); }; desenha(); };

  /* ---------- aparência ---------- */
  let hor = null; const tempo = () => { if (!hor) return; const x = item(vid); const q = x?.d && x.d < 3600 ? ` / ${hora(x.d)}` : ''; put(hor, el('b', null, hora(seg()), q ? el('i', null, q) : null), b.audio.l.length > 1 ? el('span', null, `Vídeo ${num() + 1} de ${b.audio.l.length}`) : x?.d >= 3600 ? el('span', null, `de ${hora(x.d)}`) : null); };
  const lk = (t, f, c = '') => el('button', { type: 'button', class: 'aub ' + c, onclick: f }, t);
  const desenha = () => {
    if (!corpo) return; const pode = pronto && !falhou && naLeitura(); put(corpo, el('div', { class: 'au1' }, hor = el('span'), el('button', { type: 'button', class: 'vel', title: 'Velocidade', 'aria-label': `Velocidade ${nv(vel)}. Trocar`, onclick: () => { vel = VEL[(VEL.indexOf(vel) + 1) % VEL.length]; yt?.setPlaybackRate?.(vel); desenha(); } }, nv(vel)), F.btn('x', 'Parar de ouvir', () => X.para())),
      el('div', { class: 'au2' }, F.btn('volta15', 'Voltar 15 segundos', () => pronto && pula(-15)), F.btn(toc ? 'pausar' : 'tocar', toc ? 'Pausar' : 'Continuar', () => pronto && (toc ? yt.pauseVideo() : yt.playVideo()), 'tn'), F.btn('avan15', 'Avançar 15 segundos', () => pronto && pula(15))),
      falhou ? [el('p', { role: 'status' }, msg), el('a', { class: 'aub', href: X.link(vid, seg()), target: '_blank', rel: 'noopener' }, 'Abrir no YouTube'), b.audio.l[num() + 1] ? lk('Próximo vídeo', () => vai(b.audio.l[num() + 1].v, 0)) : null] : msg ? el('p', { role: 'status' }, msg) : pega ? el('p', { role: 'status' }, 'Toque na palavra que você está ouvindo.') : null, pega ? lk('Cancelar', acerta) : pode && !segue ? [lk('Ouvir daqui', trazAudio, 'pri'), lk('Ir até o áudio', () => { segue = true; minha = null; desenha(); leva(X.mapa(b).pos(vid, seg())); })] : pode ? lk('Acertar o texto', acerta) : null); tempo();
  };
  const ERRO = { 2: 'O link deste vídeo não está certo.', 100: 'Este vídeo foi tirado do YouTube ou é privado.', 101: 'O dono deste vídeo não deixa tocar fora do YouTube.', 150: 'O dono deste vídeo não deixa tocar fora do YouTube.' };
  const monta = async () => {
    const my = ++vez; let Y; try { Y = await carrega(); } catch (e) { if (my === vez) { X.para(); F.toast(e.message); } return; } if (my !== vez) return; const a = b.audio; let em;
    /* começa de onde o áudio parou; se a leitura andou sem ele, começa de onde ela está */
    if (B.fisico(b) || !X.fim(b)) em = a.at || { v: a.l[0].v, s: 0 }; else if (a.at && item(a.at.v) && (b.pos === a.at.p || B.pageOf(b, b.pos) === B.pageOf(b, a.at.p))) em = a.at; else em = X.mapa(b).tempo(naLeitura() ? lugar() : b.pos); if (!item(em.v)) em = { v: a.l[0].v, s: 0 }; vid = em.v;
    yt = new Y.Player(cx.querySelector('.autv>div'), { width: '100%', height: '100%', videoId: vid, playerVars: { start: Math.ceil(em.s), autoplay: 1, playsinline: 1, rel: 0, origin: location.origin, hl: 'pt' }, events: {
      onReady: async () => { if (my !== vez) return; pronto = true; minha = naLeitura() ? R.pos() : null; anota(); if (em.s > 1 && Math.abs(seg() - em.s) > 5) yt.seekTo(em.s, true); yt.playVideo(); desenha(); clearInterval(tm); tm = setInterval(passo, 700); setTimeout(() => { if (my === vez && !toc && !msg) { msg = 'Toque no vídeo para começar.'; desenha(); } }, 2500); },
      onStateChange: e => { if (my !== vez) return; const t = e.data === 1; if (t) { msg = ''; falhou = false; if (vel !== 1) yt.setPlaybackRate?.(vel); anota(); F.voz.para(); } if (t !== toc && (t || e.data === 2 || e.data === 0)) { toc = t; if (!t) guarda(true); desenha(); } if (e.data === 0) { const n = b.audio.l[num() + 1]; if (n) vai(n.v, 0); else F.toast('Fim do audiolivro.'); } },
      onError: e => { if (my !== vez) return; toc = false; falhou = true; msg = ERRO[e.data] || 'O YouTube não conseguiu tocar este vídeo.'; desenha(); } } });
  };
  /* durante a leitura o vídeo fica embaixo, ou ao lado em telas largas, e o texto se ajusta ao espaço que sobra */
  const abre = () => { toc = pronto = pega = false; segue = true; minha = null; msg = ''; falhou = false; vel = 1; hor = null; X.on = true; cx = el('div', { id: 'aud', role: 'region', 'aria-label': 'Audiolivro' }, el('div', { class: 'autv' }, el('div')), corpo = el('div', { class: 'auc' }, el('p', { role: 'status' }, 'Abrindo o YouTube…'))); };
  X.inicia = async () => { R = F.reader; const q = F.app.book; if (!R.on || !X.tem(q)) return; if (X.on) return X.para(); F.voz.para(); F.conforto.parar(); b = q; modal = null; abre(); document.body.append(cx); document.body.classList.add('comaudio'); const p = lugar(); await R.refaz(); if (!X.on) return; if (!R.imagem()) await R.levar(p); monta(); };
  X.ouvir = async q => {
    R = F.reader; if (!X.tem(q)) return; if (!B.fisico(q)) { await F.app.openFrom(q); if (R.on && F.app.book === q && !X.on) return X.inicia(); return; }
    X.para(); L.closeAll(); b = q; abre(); modal = L.modal(q.title, [cx], { cls: 'sm', onclose: () => { modal = null; X.para(); } }); monta();
  };
  X.para = () => { if (!X.on) return; guarda(true); X.on = false; vez++; clearInterval(tm); if (R) R.pega = null; try { yt?.destroy?.(); } catch (e) { } yt = null; cx?.remove(); cx = corpo = hor = null; vid = ''; toc = pronto = false; const tinha = document.body.classList.contains('comaudio'); document.body.classList.remove('comaudio'); const m = modal; modal = null; m?.close(); if (tinha && R?.on) R.refaz(); };
  X.pegando = () => pega; X.solta = () => pega && acerta(); addEventListener('pagehide', () => X.on && guarda(true)); document.addEventListener('visibilitychange', () => { if (document.hidden && X.on) guarda(true); });
})();
