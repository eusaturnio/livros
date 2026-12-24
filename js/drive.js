/* Livros — conversa com o Google. Três partes:
     1. cofre   um banco à parte, com o que a sincronização precisa lembrar; o acesso ao Google fica cifrado neste aparelho
     2. Drive   pedir, conferir e repetir quando a falha é passageira. Um erro daqui nunca significa "foi apagado"
     3. entrada a mesma do Folha: escopo drive.file, que só alcança arquivos criados por estes aplicativos, e acesso de cerca de 1 hora */
(function () {
  const F = window.Folha, K = F.cofre = {}, S = () => crypto.subtle; let abre = null;
  const db = () => abre ||= new Promise((ok, no) => { const r = indexedDB.open('livros-nuvem', 1); r.onupgradeneeded = () => r.result.createObjectStore('conf', { keyPath: 'id' }); r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = r.onblocked = () => { abre = null; no(new Error('Este navegador não deixou guardar os dados da sincronização.')); }; });
  const tx = async (modo, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('conf', modo), r = fn(t.objectStore('conf')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error || new Error('idb')); }); };
  K.conf = async (id, v) => v === undefined ? (await tx('readonly', o => o.get(id)))?.v : tx('readwrite', o => v === null ? o.delete(id) : o.put({ id, v })); K.limpa = () => tx('readwrite', o => o.clear());
  K.rand = n => crypto.getRandomValues(new Uint8Array(n)); K.utf = s => new TextEncoder().encode(s); K.txt = b => new TextDecoder().decode(b);
  K.b64 = b => { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); }; K.unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  K.sha = async b => [...new Uint8Array(await S().digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  /* a chave que cifra o acesso não pode ser exportada pelo navegador */
  const selo = async () => { let k = await K.conf('selo'); if (!k) { k = await S().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await K.conf('selo', k); } return k; };
  K.seal = async (id, v) => { const iv = K.rand(12); await K.conf(id, { iv, c: await S().encrypt({ name: 'AES-GCM', iv }, await selo(), K.utf(JSON.stringify(v))) }); };
  K.unseal = async id => { const b = await K.conf(id); if (!b) return null; try { return JSON.parse(K.txt(await S().decrypt({ name: 'AES-GCM', iv: b.iv }, await selo(), b.c))); } catch (e) { return null; } };
})();

(function () {
  const F = window.Folha, K = F.cofre, D = F.drive = {}, API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3', FOLDER = 'application/vnd.google-apps.folder';
  D.FOLDER = FOLDER; D.FIELDS = 'id,name,mimeType,parents,trashed,explicitlyTrashed,appProperties,headRevisionId,sha256Checksum,size,createdTime,modifiedTime';
  D.fetch = (...a) => fetch(...a); D.token = async () => { throw err('auth'); }; D.expired = () => { }; D.wait = ms => new Promise(r => setTimeout(r, ms)); D.stats = { up: 0, down: 0, calls: 0 };
  /* k: 'rede' sem conexão · 'auth' acesso vencido · 'cheio' Drive sem espaço · 'sumiu' 404 · 'existe' 409 · 'negado' · 'servidor' · 'integridade' */
  const err = (k, m) => Object.assign(new Error(m || k), { k }); D.err = err;

  const qs = o => { const s = new URLSearchParams(); for (const k in o || {}) if (o[k] != null) s.set(k, o[k]); const t = s.toString(); return t ? '?' + t : ''; };
  async function send(method, url, { headers = {}, body, tries = 5, ok = [], ms = 60000 } = {}) {
    for (let n = 0, fresh = false; ; n++) {
      const token = await D.token(); let r; const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
      try { D.stats.calls++; r = await D.fetch(url, { method, body, headers: { ...headers, Authorization: 'Bearer ' + token }, signal: ac.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); }
      catch (e) { if (n < 2 && navigator.onLine !== false) { await D.wait(600 * 2 ** n); continue; } throw err('rede'); } finally { clearTimeout(t); }
      if (r.ok || ok.includes(r.status)) return r;
      if (r.status === 401) { D.expired(token); if (fresh) throw err('auth'); fresh = true; continue; }                  // token() devolve outro acesso ou lança 'auth'
      let why = ''; try { const j = await r.json(); why = j.error?.errors?.[0]?.reason || j.error?.status || ''; } catch (e) { }
      const slow = r.status === 429 || r.status >= 500 || /rateLimit|RESOURCE_EXHAUSTED/i.test(why); if (slow && n < tries) { await D.wait(Math.min(32000, 500 * 2 ** n) + Math.random() * 400); continue; }
      if (slow) throw err('servidor', why); if (/storageQuota/i.test(why)) throw err('cheio'); if (r.status === 404) throw err('sumiu'); if (r.status === 409) throw err('existe'); throw Object.assign(err('negado', why), { status: r.status });
    }
  }
  const json = async (...a) => { const r = await send(...a); try { return await r.json(); } catch (e) { throw err('rede'); } };                  // corpo cortado no meio conta como falha de rede

  D.about = () => json('GET', API + '/about' + qs({ fields: 'user(displayName,emailAddress,permissionId),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)' }));
  let pool = []; D.newId = async () => { if (!pool.length) pool = (await json('GET', API + '/files/generateIds' + qs({ count: 100, space: 'drive', fields: 'ids' }))).ids; return pool.pop(); };
  D.meta = id => json('GET', `${API}/files/${id}` + qs({ fields: D.FIELDS }));
  D.list = async q => { const out = []; let pageToken; do { const r = await json('GET', API + '/files' + qs({ q, pageSize: 1000, spaces: 'drive', fields: `nextPageToken,incompleteSearch,files(${D.FIELDS})`, pageToken })); if (r.incompleteSearch) throw err('servidor', 'lista incompleta'); out.push(...r.files); pageToken = r.nextPageToken; } while (pageToken); return out; };
  D.startToken = async () => (await json('GET', API + '/changes/startPageToken' + qs({ fields: 'startPageToken' }))).startPageToken;
  D.changes = async from => { const out = []; let pageToken = from, next = from; while (pageToken) { const r = await json('GET', API + '/changes' + qs({ pageToken, pageSize: 1000, spaces: 'drive', includeRemoved: true, fields: `nextPageToken,newStartPageToken,changes(fileId,removed,file(${D.FIELDS}))` })); out.push(...(r.changes || [])); next = r.newStartPageToken || next; pageToken = r.nextPageToken; } return { list: out, next }; };

  D.download = async (id, sha) => { const r = await send('GET', `${API}/files/${id}?alt=media`, { ms: 300000 }); let b; try { b = new Uint8Array(await r.arrayBuffer()); } catch (e) { throw err('rede'); } D.stats.down += b.length; if (sha && await K.sha(b) !== sha) throw err('integridade'); return b; };
  D.folder = (id, name, parent, appProperties) => json('POST', API + '/files' + qs({ fields: D.FIELDS }), { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, name, mimeType: FOLDER, parents: parent ? [parent] : undefined, appProperties }) });
  D.patch = (id, meta, move) => json('PATCH', `${API}/files/${id}` + qs({ fields: D.FIELDS, addParents: move?.to, removeParents: move?.from }), { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta || {}) });
  D.trash = (id, on = true) => D.patch(id, { trashed: on });
  D.remove = async id => { try { await send('DELETE', `${API}/files/${id}`, {}); } catch (e) { if (e.k !== 'sumiu') throw e; } };

  /* envio: até 4 MB num pedido só; acima disso em partes, retomando de onde parou. No fim, o resumo SHA-256 que o Drive calculou tem de
     bater com o do que saiu daqui. id novo = arquivo reservado antes: repetir um envio nunca cria outro */
  const SMALL = 4 * 1024 * 1024, PART = 8 * 1024 * 1024; D.limits = { SMALL, PART };
  D.upload = async ({ id, create, meta, bytes, mime, onStep }) => {
    const sha = await K.sha(bytes), done = async f => { if (f.sha256Checksum && f.sha256Checksum !== sha) throw err('integridade'); D.stats.up += bytes.length; return f; }, method = create ? 'POST' : 'PATCH', path = create ? '/files' : '/files/' + id, m = JSON.stringify({ ...meta, ...(create ? { id, mimeType: mime } : {}) });
    const again = async e => { if (create && e.k === 'existe') { const f = await D.meta(id); if (f.sha256Checksum === sha) return f; return D.upload({ id, meta: { ...meta, parents: undefined }, bytes, mime, onStep }); } throw e; };
    if (bytes.length <= D.limits.SMALL) {
      const cut = 'livros' + K.b64(K.rand(12)).replace(/\W/g, ''), body = new Blob([`--${cut}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${m}\r\n--${cut}\r\nContent-Type: ${mime}\r\n\r\n`, bytes, `\r\n--${cut}--`]);
      try { return await done(await json(method, UP + path + qs({ uploadType: 'multipart', fields: D.FIELDS }), { headers: { 'Content-Type': 'multipart/related; boundary=' + cut }, body, ms: 180000 })); } catch (e) { return again(e); }
    }
    let to; try { const r = await send(method, UP + path + qs({ uploadType: 'resumable', fields: D.FIELDS }), { headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': bytes.length }, body: m }); to = r.headers.get('Location'); } catch (e) { return again(e); }
    if (!to || !/^https:\/\/www\.googleapis\.com\//.test(to)) throw err('servidor', 'sem endereço de envio');
    let at = 0, miss = 0; const from = r => { const g = r.headers.get('Range'); return g ? +g.split('-')[1] + 1 : 0; };
    while (true) {
      const end = Math.min(at + D.limits.PART, bytes.length); try {
        const r = await send('PUT', to, { headers: { 'Content-Range': miss ? `bytes */${bytes.length}` : `bytes ${at}-${end - 1}/${bytes.length}` }, body: miss ? undefined : bytes.subarray(at, end), ok: [308], tries: 3, ms: 300000 });
        if (r.status === 308) { at = from(r); miss = 0; onStep?.(at / bytes.length); continue; } return await done(await r.json().catch(() => { throw err('rede'); }));
      } catch (e) { if ((e.k === 'rede' || e.k === 'servidor') && miss < 4) { miss++; await D.wait(800 * miss); continue; } throw e; }
    }
  };
})();

(function () {
  /* o ID de cliente identifica o site para o Google; não é senha nem segredo. É o mesmo do Folha, e a página de volta também: por isso
     nada novo precisa ser cadastrado no Google */
  const CLIENT = '21817430219-98buhjbvg0ce3mng5dtt7r8d1bqv4cpu.apps.googleusercontent.com', SCOPE = 'https://www.googleapis.com/auth/drive.file', AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  const F = window.Folha, K = F.cofre, G = F.google = { mail: '' }; let pass = null, nonce = null, espera = null; const volta = () => new URL('/folha/google.html', location.origin).href;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  G.works = () => !(window.claude && window.claude.use) && /^https?:$/.test(location.protocol) && !!window.crypto?.subtle && !!window.indexedDB;
  G.load = async () => { pass = await K.unseal('acesso'); G.mail = (await K.conf('conta'))?.email || ''; };
  G.ok = () => !!pass && pass.exp - Date.now() > 45000; G.token = async () => { if (G.ok()) return pass.t; throw F.drive.err('auth'); };
  G.expired = t => { if (pass?.t === t) { pass = null; K.conf('acesso', null); } }; G.forget = async () => { pass = null; await K.conf('acesso', null); };
  F.drive.token = G.token; F.drive.expired = G.expired;
  const POR = { access_denied: 'Você não autorizou o acesso.' }, take = async m => {
    if (!nonce || m.state !== nonce) throw new Error('A resposta do Google não veio deste pedido, então não foi usada.'); if (m.error) throw new Error(POR[m.error] || 'O Google recusou a conexão.');
    if (!String(m.scope || '').split(' ').includes(SCOPE)) throw new Error('O Google não liberou o acesso ao Drive. Na tela dele, deixe a opção do Drive marcada.'); nonce = null; pass = { t: m.access_token, exp: Date.now() + (+m.expires_in || 3600) * 1000 }; await K.seal('acesso', pass);
  };
  /* chamado direto no toque: a janela precisa abrir antes de qualquer espera */
  G.connect = trocar => {
    espera?.stop(); nonce = 'j.' + [...K.rand(16)].map(x => x.toString(16).padStart(2, '0')).join(''); const url = AUTH + '?' + new URLSearchParams({ client_id: CLIENT, redirect_uri: volta(), response_type: 'token', scope: SCOPE, include_granted_scopes: 'false', state: nonce, ...(G.mail && !trocar ? { login_hint: G.mail } : {}), ...(trocar ? { prompt: 'select_account' } : {}) });
    const w = window.open(volta() + '#ir=' + encodeURIComponent(url), 'livros-google', 'popup,width=480,height=640');
    return new Promise((ok, no) => {
      const ch = 'BroadcastChannel' in window ? new BroadcastChannel('folha-google') : null; let t, dead; const end = (f, v) => { clearInterval(t); clearTimeout(dead); removeEventListener('message', msg); ch?.close(); espera = null; f(v); };
      const got = async (m, back) => { if (!m || m.folha !== 'google' || !m.state || m.state !== nonce) return; back({ folha: 'recebido', state: m.state }); try { await take(m); end(ok); } catch (e) { end(no, e); } };
      const msg = e => { if (e.origin === location.origin) got(e.data, x => e.source?.postMessage(x, location.origin)); }; addEventListener('message', msg); if (ch) ch.onmessage = e => got(e.data, x => ch.postMessage(x));
      espera = { stop: () => end(no, Object.assign(new Error('Conexão cancelada.'), { code: 'cancelada' })), code: async s => { let m; try { m = JSON.parse(K.txt(K.unb64(s.trim().replace(/^FOLHA-/, '')))); } catch (e) { throw new Error('Este código não está completo. Copie de novo.'); } await take(m); end(ok); } };
      if (!w) { if (!ios) end(no, new Error('O navegador bloqueou a janela do Google. Permita janelas deste site e toque de novo.')); } else t = setInterval(() => { if (w.closed && !dead) dead = setTimeout(() => end(no, new Error('A janela do Google foi fechada antes de terminar.')), ios ? 60000 : 1500); }, 700);         // no iPhone a janela pode parecer fechada enquanto está aberta
    });
  };
  G.waiting = () => !!espera; G.code = s => espera ? espera.code(s) : Promise.reject(new Error('Toque em Entrar com Google primeiro.'));
})();
