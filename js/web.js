/* Livros — camada web: botão Voltar, instalação, uso sem internet e proteção entre abas. */
(function () {
  const F = window.Folha, A = F.app, L = F.lib, W = F.web = {}, http = /^https?:$/.test(location.protocol);
  const alone = () => matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone, ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /* ---------- botão Voltar: fecha a janela de cima, a tela cheia, a página, o livro ou a aba, nessa ordem ---------- */
  const depth = () => L.stack.length + (F.reader?.on ? 1 : 0) + (F.mode === 'edit' ? 2 : F.mode === 'book' ? 1 : 0) + (F.mode === 'library' && L.tab !== 'inicio' && !A.book ? 1 : 0); let have = 0, skip = 0, tm = 0;
  W.track = () => { document.title = A.book ? A.book.title + ' · Livros' : 'Livros'; if (!F.ready) return; clearTimeout(tm); tm = setTimeout(() => { if (!['library', 'book', 'edit'].includes(F.mode)) return; const d = depth() > 0 ? 1 : 0; try { if (d > have) { history.pushState({ l: 1 }, ''); have = 1; } else if (d < have) { have = 0; skip++; history.back(); } } catch (e) { } }, 60); };
  addEventListener('popstate', async () => { if (skip) { skip--; return; } have = 0; if (F.edit.sel) F.edit.deselect(); else if (L.closeTop()) { } else if (F.consulta.aberta()) F.consulta.fecha(); else if (F.reader?.on) await A.closeBook(); else if (F.mode === 'edit') await A.leave(); else if (F.mode === 'book') await A.closeBook(); else if (F.mode === 'library' && L.tab !== 'inicio') { L.tab = 'inicio'; L.paint(); } W.track(); });

  /* ---------- toque: arrastar a partir da borda da tela não volta de página sem querer ---------- */
  if (ios) { const EDGE = 22; addEventListener('touchstart', e => { const t = e.changedTouches[0]; if (!e.cancelable || F.mode === 'library' && !L.is3D() && !F.reader?.on || (t.clientX > EDGE && t.clientX < innerWidth - EDGE) || t.target.closest?.('button,a,input,textarea,label,.card')) return; e.preventDefault(); }, { passive: false, capture: true }); }

  /* ---------- duas abas gravando a mesma biblioteca ---------- */
  const guard = () => { if (!navigator.locks) return; navigator.locks.request('livros-biblioteca', { ifAvailable: true }, k => { if (k) return new Promise(() => { }); F.soLer = true; const box = F.el('div', { id: 'dup', role: 'alertdialog', 'aria-label': 'Livros aberto em outra aba' }, F.el('div', null, F.el('h2', null, 'O Livros já está aberto em outra aba'), F.el('p', null, 'Usar as duas ao mesmo tempo pode apagar anotações. Feche a outra aba e continue por aqui.'), F.el('button', { type: 'button', class: 'big', onclick: () => location.reload() }, 'Já fechei, continuar'), F.el('button', { type: 'button', class: 'lk', onclick: () => { box.remove(); document.body.append(F.el('button', { id: 'sol', type: 'button', title: 'Recarregar para voltar a salvar', onclick: () => location.reload() }, 'Só consulta: nada é salvo')); } }, 'Só consultar'))); document.body.append(box); }).catch(() => { }); };

  /* ---------- pedir ao navegador para não apagar os livros quando faltar espaço ---------- */
  W.proteger = async () => { try { if (L.books.length > 1 && navigator.storage?.persist && !await navigator.storage.persisted()) await navigator.storage.persist(); } catch (e) { } };
  /* ---------- teclado do celular: as janelas ficam acima dele ---------- */
  const vv = window.visualViewport; if (vv) { const f = () => { const k = Math.abs(vv.scale - 1) < .05 ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0, on = k > 90; document.documentElement.style.setProperty('--kb', on ? k + 'px' : '0px'); document.body.classList.toggle('kb', on); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); }

  /* ---------- instalar e uso sem internet ---------- */
  let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); addEventListener('appinstalled', () => { ask = null; F.toast('Livros instalado. Abra pelo ícone, mesmo sem internet.'); });
  W.canInstall = () => http && !alone() && (!!ask || ios); W.install = async () => { if (ask) { const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => { }); } else F.toast('No Safari: toque em Compartilhar e depois em Adicionar à Tela de Início.'); };
  const worker = () => {
    if (!http || !('serviceWorker' in navigator)) return; const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(r => { const wait = w => F.toast('Há uma versão nova do Livros.', 'Atualizar', async () => { await F.edit.save(); w.postMessage('agora'); }); if (r.waiting && had) wait(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && had) wait(w); }); }); }).catch(() => { });
    let re = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !re) { re = true; location.reload(); } });
  };
  W.start = () => { guard(); worker(); W.track(); W.proteger(); setTimeout(() => F.nuvem?.start(), 300); };
})();
