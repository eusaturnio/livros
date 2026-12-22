# Livros: cadernos de desenho

Cópia independente do [Folha](https://github.com/eusaturnio/folha), com armazenamento próprio no navegador. Importa também projetos `.json` exportados pelo Folha.

![Biblioteca de cadernos do Livros](icons/capa.jpg)

Cadernos 3D que abrem e folheiam com páginas que se curvam. São 12 instrumentos de desenho, cada um com o próprio traço, além de borracha, esfuminho, tesoura, formas, régua, imagens e modelos de papel. Dá para bloquear objetos, exportar em PNG e PDF e usar sem internet.

Aplicativo web estático: não há servidor, conta nem etapa de compilação. Os cadernos ficam no navegador de quem usa.

## Publicação

Este repositório ainda não está publicado. Ao ativar o GitHub Pages na branch `main`, o endereço será https://eusaturnio.github.io/livros/ e cada envio atualizará o site.

### Em outra hospedagem

Envie **o conteúdo desta pasta** para qualquer hospedagem de arquivos estáticos com HTTPS (Netlify, Cloudflare Pages, Vercel, GitHub Pages ou a sua). Os caminhos são relativos, então funciona também em subpasta. Com HTTPS o Livros pode ser instalado como aplicativo e abre sem internet depois da primeira visita.

Nesse caso, troque o endereço em `og:image`, no `index.html`, pelo do seu site.

Ao publicar uma alteração, mude o número em `const V = 'livros-1'` no `sw.js`: quem já usa recebe o aviso "Há uma versão nova".

## Usar sem hospedar

Abra `index.html` com dois cliques. Tudo funciona, menos a instalação.

## Arquivos

| Arquivo | Função |
|---|---|
| `js/scene.js` | Cena 3D: cadernos, abertura, leque de folhas, virada com curvatura |
| `js/brushes.js` | Instrumentos. Cada um é registrado com `F.brush.add(id, {...})` |
| `js/render.js` | Composição da página: borracha, recorte, mistura, preenchimento, formas |
| `js/editor.js` | Gestos, seleção, zoom, histórico, salvamento automático |
| `js/theme.js` | Aparência clara, escura ou automática e cor de destaque da capa |
| `js/tray.js` | Barra e painel de instrumentos, propriedades, cores e paletas |
| `js/library.js` | Biblioteca, busca, capas, papéis, exportação |
| `js/web.js`, `sw.js`, `manifest.webmanifest` | Endereços, botão Voltar, instalação, uso sem internet, aviso de duas abas |
| `js/store.js` | IndexedDB, projeto `.json`, PDF |
| `js/papers.js`, `js/covers.js` | Papéis e estampas de capa |
| `js/demo.js` | Cadernos de exemplo do primeiro acesso |
| `vendor/` | Three.js 0.159 (MIT) e fonte Schibsted Grotesk e Inter (OFL), locais. Licenças em `vendor/LICENCAS.txt` |

## Criar um instrumento novo

Registre-o em `brushes.js` com `motor: 'tinta'` (vetorial) ou `motor: 'campo'` (simulação por pixel), `gap`, `stamp` e, no segundo caso, `shade`. Acrescente o desenho dele em `ART`, no `tray.js`. Os demais instrumentos não são afetados.
