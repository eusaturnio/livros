/* Livros — camada web: endereço de cada caderno e página, botão Voltar, instalação, uso sem internet e proteção entre abas. */
(function () {
  const F = window.Folha, A = F.app, L = F.lib, S = F.scene, inClaude = !!(window.claude && window.claude.use), W = F.web = {};
  const http = /^https?:$/.test(location.protocol);

  /* ---------- endereço: #c-<caderno> e #c-<caderno>-<página>; recarregar volta ao mesmo lugar ---------- */
  const parse = h => { const m = /^#c-([a-z0-9]+)(?:-(\d+))?$/.exec(h || ''); return m ? { id: m[1], n: m[2] ? +m[2] - 1 : null } : null; };
  const now = () => { const b = A.book; if (!b) return ''; return '#c-' + b.id + (F.mode === 'edit' && F.edit.page ? '-' + (b.pages.indexOf(F.edit.page.id) + 1) : ''); };
  const depth = h => { const p = parse(h); return !p ? 0 : p.n == null ? 1 : 2; };
  let last = '', going = false, skip = false;
  W.track = () => {                                                  // chamado a cada mudança de estado estável
    if (going || inClaude || !F.ready) return; const h = now(); if (h === last) return; const d = depth(h) - depth(last), url = h || location.pathname + location.search;
    try { if (d > 0) { if (d === 2) history.pushState({ d: 1 }, '', h.replace(/-\d+$/, '')); history.pushState({ d: depth(h) }, '', url); } else if (d < 0) { skip = true; history.go(d); setTimeout(() => { skip = false; }, 600); } else history.replaceState({ d: depth(h) }, '', url); } catch (e) { } last = h;
    const b = A.book; document.title = b ? b.title + ' · Livros' : 'Livros: cadernos de desenho';
  };
  const settle = async () => { for (let i = 0; i < 160 && !['library', 'book', 'grid', 'edit'].includes(F.mode); i++) await F.wait(50); await F.wait(90); };
  W.goto = async h => {
    going = true; try { await settle(); const p = parse(h), b = p && L.books.find(x => x.id === p.id);
      if (!b) { if (F.mode === 'edit') await A.leave(); if (A.book) await A.closeBook(); }
      else { if (F.mode === 'edit' && (p.n == null || A.book !== b || A.book.pages.indexOf(F.edit.page.id) !== p.n)) await A.leave(); if (A.book !== b) { await A.goto(b, p.n == null ? undefined : p.n); } else if (p.n != null && F.mode !== 'edit') await A.enter(p.n); }
      last = now();
    } finally { going = false; }
  };
  if (!inClaude) addEventListener('popstate', () => { if (skip) { skip = false; return; } document.querySelector('#search')?.remove(); L.closeSheet(); L.closeCtx?.(); F.tray.closeSheet(); F.tray.closePop(); W.goto(location.hash); });

  /* ---------- duas abas gravando a mesma biblioteca ---------- */
  const guard = () => { if (!navigator.locks) return; navigator.locks.request('livros-biblioteca', { ifAvailable: true }, k => { if (k) return new Promise(() => { }); if (inClaude) return F.toast('O Livros está aberto em outra janela. Desenhe em uma de cada vez.'); const box = F.el('div', { id: 'dup', role: 'alertdialog', 'aria-label': 'Livros aberto em outra aba' }, F.el('div', null, F.el('h2', null, 'O Livros já está aberto em outra aba'), F.el('p', null, 'Desenhar nas duas ao mesmo tempo pode sobrescrever páginas. Feche a outra aba e continue por aqui.'), F.el('button', { type: 'button', class: 'big', onclick: () => location.reload() }, 'Já fechei, continuar'), F.el('button', { type: 'button', class: 'lk', onclick: () => box.remove() }, 'Só consultar'))); document.body.append(box); }).catch(() => { }); };

  /* ---------- instalar, tela cheia e uso sem internet ---------- */
  let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); addEventListener('appinstalled', () => { ask = null; F.toast('Livros instalado. Abra pelo ícone, mesmo sem internet.'); });
  const alone = () => matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone, ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  W.canInstall = () => !inClaude && http && !alone() && (!!ask || ios); W.install = async () => { if (ask) { const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => { }); } else F.toast('No Safari: toque em Compartilhar e depois em Adicionar à Tela de Início.'); };
  W.canFull = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen) && !alone(); W.full = () => { const d = document, r = d.documentElement; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else Promise.resolve((r.requestFullscreen || r.webkitRequestFullscreen).call(r)).catch(() => F.toast('A tela cheia não está disponível aqui.')); };
  const worker = () => {
    if (inClaude || !http || !('serviceWorker' in navigator)) return; const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(r => { const wait = w => F.toast('Há uma versão nova do Livros.', 'Atualizar', async () => { await F.edit.save(); w.postMessage('agora'); }); if (r.waiting && had) wait(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && had) wait(w); }); }); }).catch(() => { });
    let re = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !re) { re = true; location.reload(); } });
  };
  /* após o início: retoma o endereço pedido */
  W.start = async () => { guard(); worker(); const h = location.hash; if (!inClaude && parse(h)) { last = ''; try { history.replaceState({ d: 0 }, '', location.pathname + location.search); } catch (e) { } await W.goto(h); last = ''; W.track(); } };
})();
