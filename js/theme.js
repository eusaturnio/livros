/* Livros — aparência: clara, escura ou automática, e a cor de destaque que acompanha a capa do caderno em foco. */
(function () {
  const F = window.Folha, C = F.col, root = document.documentElement, H = F.theme = { pref: 'auto', dark: false };
  const mq = matchMedia('(prefers-color-scheme: dark)');
  if (/Mac|iPhone|iPad|iPod/.test(navigator.platform || '') || /iPhone|iPad|Macintosh/.test(navigator.userAgent)) root.style.setProperty('--f', '-apple-system, system-ui, Inter, sans-serif');  // nos aparelhos Apple, a fonte do sistema
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, lum = h => { const [r, g, b] = C.rgb(h); return .2126 * lin(r) + .7152 * lin(g) + .0722 * lin(b); }, con = (a, b) => { a = lum(a); b = lum(b); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  /* escolhe, entre as cores da capa, a mais viva que ainda se lê bem sobre o fundo */
  H.pickTint = (cover, dark) => { const bg = dark ? '#2a2a2d' : '#f4f4f8', to = dark ? '#ffffff' : '#000000'; let best = null; for (const c of [cover.s, ...cover.c]) { const [h, s, v] = C.hsv(c); if (s < .22) continue; const o = C.fromHsv(h, Math.min(.92, s * 1.4), Math.min(.9, Math.max(.5, v))); let k = 0, m = o; while (con(m, bg) < 4.6 && k < 1) { k += .05; m = C.mix(o, to, k); } const score = s * .5 + v * .15 - k * 1.3 + (c === cover.s ? .4 : 0); if (!best || score > best.score) best = { m, score }; } return best ? best.m : dark ? '#e6e3f0' : '#4b4b55'; };
  /* a cor do aplicativo é fixa; o livro aberto empresta a cor da própria capa */
  H.tint = b => { const t = b ? H.pickTint(b.cover, H.dark) : H.dark ? '#6cc3cf' : '#17606b'; root.style.setProperty('--tint', t); root.style.setProperty('--ont', con(t, '#ffffff') >= 4.5 ? '#ffffff' : '#0c1a1d'); };
  /* a faixa do relógio, no celular, usa a cor de fundo do documento (iPhone) ou a theme-color (Android).
     As duas seguem o alto da tela: a aba, a página aberta (H.pagina), a ficha do livro (topo) e o escurecido das janelas */
  H.pagina = null; H.barra = () => {
    let c = H.pagina || (H.dark ? '#0d0d10' : '#fdfdfe'); for (const x of F.lib?.stack || []) c = x.topo ? x.topo : x.el.parentElement.classList.contains('limpo') ? c : C.mix(c, '#000000', H.dark ? .65 : .3);
    document.body.style.backgroundColor = c; const m = F.$('meta[name=theme-color]'); if (m) m.content = c;
  };
  H.apply = () => {
    const page = root.getAttribute('data-theme'), sys = page === 'dark' ? true : page === 'light' ? false : mq.matches; H.dark = H.pref === 'auto' ? sys : H.pref === 'escuro'; document.body.classList.toggle('dk', H.dark); root.style.colorScheme = H.dark ? 'dark' : 'light';
    H.barra(); F.scene.look(H.dark); H.tint(); F.app?.retexture?.(); F.reader?.paint?.();
  };
  H.set = p => { H.pref = p; F.db.kv('tema', p); H.apply(); };
  H.init = async () => { H.pref = await F.db.kv('tema') || 'auto'; mq.addEventListener?.('change', H.apply); new MutationObserver(H.apply).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); H.apply(); };
})();
