# Livros

**Abrir o aplicativo: https://eusaturnio.github.io/livros/**

Estante de leitura no navegador. Você adiciona seus arquivos, eles viram livros em 3D numa estante, que abrem direto na leitura em tela cheia, e dá para sublinhar, colar fitas e bilhetes e acompanhar metas.

![Estante do Livros](icons/capa.jpg)

Aplicativo web estático: não há servidor, conta nem etapa de compilação. Livros e anotações ficam no navegador de quem usa.

## O que faz

- **Formatos:** EPUB, PDF, MOBI, AZW3, TXT, DOCX, FB2 e CBZ. Arquivos com proteção contra cópia (DRM) não abrem.
- **Telas:** Início (lendo, recentes, meta diária, lidos no ano), Estante (3D ou grade, com filtros), Quero ler e pastas, Autores e Buscar.
- **Anotações:** o lápis marca o texto na própria leitura; na página de papel, caneta, lápis, marca-texto, fita adesiva, bilhete, borracha e fita de marcar página.
- **Tela cheia:** quatro fundos, brilho, quatro fontes, tamanho, espaçamento, margens, alinhamento, virar páginas ou rolar.
- **Aparência:** clara, escura ou automática.
- **Cópia de segurança:** em Ajustes, exporta e importa a biblioteca inteira em um arquivo `.livros`.

## Rede

O aplicativo funciona sem internet depois da primeira visita. As consultas externas buscam nota, sinopse, gênero, ano e capa na Apple Livros (Brasil) e no [Open Library](https://openlibrary.org); só o título e o autor são enviados. O Google Livros entra na busca quando se guarda uma chave própria em Ajustes. A busca automática pode ser desligada em Ajustes.

### Google Livros e Gemini

São opcionais e cada pessoa usa as próprias chaves, coladas em Ajustes. Elas ficam só no `localStorage` do navegador: não estão no código, no repositório nem na cópia de segurança. Quem usa o navegador destravado consegue lê-las; para tirá-las de lá, publique `servidor/worker.js` no Cloudflare Workers com os segredos `GEMINI_KEY`, `LIVROS_KEY`, `SENHA` e `ORIGEM` e informe o endereço em Ajustes.

O Gemini recebe título, autor, dados da edição e nomes encontrados no livro. Trechos do texto só vão se a opção for ligada naquele livro. O diário nunca é enviado.

## Publicação

O GitHub Pages publica a branch `main` em https://eusaturnio.github.io/livros/: cada envio atualiza o site. Qualquer outra hospedagem de arquivos estáticos com HTTPS serve.

Ao publicar uma alteração, mude o número em `const V = 'livros-29'` no `sw.js`: quem já usa recebe o aviso de versão nova.

Para testar no computador, sirva a pasta (`python3 -m http.server`) e abra `http://localhost:8000`. Abrir o `index.html` com dois cliques não basta para PDF e Kindle.

## Arquivos

| Arquivo | Função |
|---|---|
| `js/formats.js` | Leitura de cada formato: texto, capa, autor, descrição, gênero, sumário |
| `js/book.js` | Diagramação das páginas, desenho do papel, posição de leitura |
| `js/covers.js` | Capas, vinco da lombada e arte para livros sem capa |
| `js/scene.js` | Cena 3D: estante, abertura, folhas, virada com curvatura |
| `js/telas.js` | Início, Estante, Quero ler, Autores, Buscar, ficha, filtros, adicionar, ajustes |
| `js/main.js` | Estados, navegação, gestos e teclado |
| `js/reader.js` | Leitura em tela cheia |
| `js/conforto.js` | Conforto de leitura: recursos (com identificador e plano), preferências próprias, efeitos e painel |
| `js/consulta.js` | Consultar uma palavra: trechos do livro sem spoiler, Wikcionário e Wikipédia |
| `js/universo.js` | Universo do livro: personagens, lugares, conexões, linha do tempo, contexto, temas, easter eggs e controle de spoilers |
| `js/ia.js` | Pesquisa com o Gemini: fila por categoria, pausa, limites, registro por livro e conferência no texto |
| `js/diario.js` | Meu diário: registros, marcações e interpretação |
| `servidor/worker.js` | Opcional: servidor intermediário que guarda as chaves fora do navegador |
| `js/editor.js`, `js/render.js`, `js/brushes.js`, `js/tray.js` | Anotações |
| `js/stats.js` | Metas e páginas lidas |
| `js/store.js` | Armazenamento (IndexedDB) e cópia de segurança |
| `js/theme.js`, `js/guia.js`, `js/web.js`, `sw.js` | Aparência, livro de boas-vindas, instalação e uso sem internet |
| `vendor/` | Three.js, PDF.js, foliate-js (Kindle), fflate e fontes. Licenças em `vendor/LICENCAS.txt` |
