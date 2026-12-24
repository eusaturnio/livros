/* Livros — metas de leitura: páginas diferentes lidas e minutos de leitura por dia. */
(function () {
  const F = window.Folha, DB = F.db, S = F.stats = { dias: {}, metas: { u: 'pag', pag: 20, min: 20 } }; let last = 0, timer = 0;
  const key = S.key = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const save = F.debounce(() => DB.kv('dias', S.dias).catch(() => { }), 600), day = () => S.dias[key()] ||= { min: 0, n: 0, pg: {} };
  S.load = async () => { S.dias = await DB.kv('dias') || {}; Object.assign(S.metas, await DB.kv('metas')); const k = key(); for (const d in S.dias) if (d !== k) delete S.dias[d].pg; };
  S.of = (d, u = S.metas.u) => { const q = S.dias[typeof d === 'string' ? d : key(d)]; return q ? u === 'pag' ? q.n || 0 : Math.floor(q.min || 0) : 0; };
  S.setMeta = o => { Object.assign(S.metas, o); DB.kv('metas', S.metas); };
  const check = () => { const d = day(), m = S.metas; if (d.ok || S.of(new Date()) < m[m.u]) return; d.ok = 1; save(); F.toast(`Meta batida! Você leu ${S.of(new Date())} ${m.u === 'pag' ? 'páginas' : 'minutos'} hoje.`); };
  S.active = () => { last = Date.now(); }; for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, S.active, { passive: true, capture: true });
  /* a página conta quando fica alguns segundos na tela; reler a mesma página no mesmo dia não conta de novo */
  S.see = (b, from, to) => { clearTimeout(timer); timer = setTimeout(() => { if (document.hidden) return; const d = day(), l = (d.pg ||= {})[b.id] ||= []; let ch = false; for (let n = from; n <= to; n++) if (!l.includes(n)) { l.push(n); d.n = (d.n || 0) + 1; ch = true; } if (ch) { save(); check(); } }, S.delay ?? 2600); }; S.stop = () => clearTimeout(timer);
  /* páginas informadas à mão, em livros sem arquivo */
  S.soma = (b, from, to) => { const d = day(), l = (d.pg ||= {})[b.id] ||= []; let ch = false; for (let n = from; n <= to; n++) if (!l.includes(n)) { l.push(n); d.n = (d.n || 0) + 1; ch = true; } if (ch) { save(); check(); } };
  setInterval(() => { if (document.hidden || !S.reading?.() || Date.now() - last > 180000) return; day().min += .25; save(); check(); }, 15000);
  S.streak = () => { const m = S.metas, d = new Date(); let n = 0; if (S.of(d) < m[m.u]) d.setDate(d.getDate() - 1); while (S.of(d) >= m[m.u]) { n++; d.setDate(d.getDate() - 1); } return n; };
})();
