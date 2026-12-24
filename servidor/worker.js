/* Livros — servidor próprio (opcional), para a Cloudflare Workers (plano gratuito).
   Guarda as chaves do Gemini e do Google Livros fora do navegador. O aplicativo conhece só este endereço e uma senha.

   Como publicar:
   1. Em dash.cloudflare.com, crie um Worker e cole este arquivo inteiro.
   2. Em Settings > Variables and Secrets, crie como "Secret":
        GEMINI_KEY   a chave do Gemini
        LIVROS_KEY   a chave do Google Livros (opcional)
        SENHA        uma senha longa, inventada por você
        ORIGEM       https://eusaturnio.github.io
   3. No Livros: Ajustes > Google Livros e Gemini > Servidor próprio. Cole o endereço do Worker e a senha. */
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta';
const igual = async (a, b) => { const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), [x, y] = await Promise.all([h(a), h(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; };

export default {
  async fetch(req, env) {
    const origem = req.headers.get('origin') || '', certa = origem === env.ORIGEM, cors = { 'access-control-allow-origin': certa ? origem : 'null', 'access-control-allow-headers': 'content-type,x-livros-senha', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-max-age': '86400', vary: 'origin', 'cache-control': 'no-store' };
    const diz = (s, m) => new Response(JSON.stringify({ error: { code: s, message: m } }), { status: s, headers: { ...cors, 'content-type': 'application/json' } });
    if (!env.SENHA || !env.ORIGEM) return diz(500, 'Servidor sem SENHA ou ORIGEM configuradas.');
    if (!certa) return diz(403, 'Origem não autorizada.'); if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!await igual(req.headers.get('x-livros-senha') || '', env.SENHA)) return diz(401, 'Senha incorreta.');
    const u = new URL(req.url), g = u.pathname.match(/^\/gemini\/(gemini-[a-z0-9.-]{1,60})$/); let r;
    try {
      if (g && req.method === 'POST') { const c = await req.text(); if (c.length > 400000) return diz(413, 'Pedido grande demais.'); r = await fetch(`${GOOGLE}/models/${g[1]}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY || '' }, body: c }); }
      else if (u.pathname === '/modelos' && req.method === 'GET') r = await fetch(`${GOOGLE}/models?pageSize=200`, { headers: { 'x-goog-api-key': env.GEMINI_KEY || '' } });
      else if (u.pathname === '/livros' && req.method === 'GET') { if (!env.LIVROS_KEY) return diz(404, 'Sem chave do Google Livros.'); const p = new URLSearchParams({ q: (u.searchParams.get('q') || '').slice(0, 300), maxResults: '10', country: 'BR', printType: 'books', key: env.LIVROS_KEY }); r = await fetch('https://www.googleapis.com/books/v1/volumes?' + p); }
      else return diz(404, 'Caminho desconhecido.');
    } catch (e) { return diz(502, 'O Google não respondeu.'); }
    return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
  },
};
