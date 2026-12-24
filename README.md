# Livros

**Abrir o aplicativo: https://eusaturnio.github.io/livros/**

Estante de leitura no navegador. Você adiciona seus arquivos, eles viram livros em 3D numa estante, que abrem direto na leitura em tela cheia, e dá para sublinhar, colar fitas e bilhetes e acompanhar metas.

![Estante do Livros](icons/capa.jpg)

Aplicativo web estático: não há servidor, conta nem etapa de compilação. Livros e anotações ficam no navegador de quem usa e, se a pessoa quiser, também no Google Drive dela.

## O que faz

- **Formatos:** EPUB, PDF, MOBI, AZW3, TXT, DOCX, FB2 e CBZ. Links, notas de rodapé e tabelas do EPUB funcionam na leitura. Arquivos com proteção contra cópia (DRM) não abrem.
- **Livro sem arquivo:** livros de papel ou que ainda vão ser comprados entram com nota, pastas e progresso.
- **Telas:** Início (lendo, recentes, meta diária, lidos no ano), Estante (3D ou grade, com filtros), Quero ler e pastas, Autores e Buscar.
- **Trechos:** segurar uma palavra abre cores, nota, consulta, cópia e voz. As marcações saem em texto ou PDF.
- **Voz alta:** a voz do aparelho lê o livro. **PDF como texto:** mostra só as palavras, com a letra escolhida.
- **Anotações:** o lápis marca o texto na própria leitura; na página de papel, caneta, lápis, marca-texto, fita adesiva, bilhete, borracha e fita de marcar página.
- **Tela cheia:** quatro fundos, brilho, quatro fontes, tamanho, espaçamento, margens, alinhamento, virar páginas ou rolar.
- **Aparência:** clara, escura ou automática.
- **Cópia de segurança:** em Ajustes, exporta e importa a biblioteca inteira em um arquivo `.livros`. Importar soma com o que já existe e não apaga nada.

## Rede

O aplicativo funciona sem internet depois da primeira visita. As consultas externas buscam nota, sinopse, gênero, ano e capa na Apple Livros (Brasil) e no [Open Library](https://openlibrary.org); são enviados o título e o autor. O Google Livros entra na busca quando se guarda uma chave própria em Ajustes e recebe também o ISBN. **Consultar**, na leitura, envia a palavra ou o nome escolhido ao Wikcionário e à Wikipédia. A voz alta usa a voz do aparelho ou do navegador. A busca automática pode ser desligada em Ajustes.

## Google Drive

Opcional, no botão da nuvem no Início ou em Ajustes. Salva os livros na pasta `Livros` do Drive da pessoa e mantém os aparelhos iguais. Usa a mesma credencial e a mesma página de volta do [Folha](https://github.com/eusaturnio/folha) (`/folha/google.html`): se o Folha sair do ar ou mudar de endereço, a entrada para de funcionar aqui. O acesso (`drive.file`) alcança só os arquivos criados por esses dois aplicativos e vale cerca de 1 hora por vez.

## Publicação

O GitHub Pages publica a branch `main` em https://eusaturnio.github.io/livros/: cada envio atualiza o site. Qualquer outra hospedagem de arquivos estáticos com HTTPS serve.

Ao publicar uma alteração, mude o número em `const V = 'livros-36'` no `sw.js`: quem já usa recebe o aviso de versão nova. Se mudar algo em `vendor/` ou `icons/`, mude também o número de `FIXO`.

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
| `js/audio.js` | Audiolivro: arquivos de áudio, links diretos e vídeos do YouTube |
| `js/voz.js` | Ouvir o livro |
| `js/exporta.js` | Marcações em texto e PDF |
| `js/editor.js`, `js/render.js`, `js/brushes.js`, `js/tray.js` | Anotações |
| `js/stats.js` | Metas e páginas lidas |
| `js/store.js` | Armazenamento (IndexedDB) e cópia de segurança |
| `js/drive.js`, `js/nuvem.js` | Entrada no Google, conversa com o Drive e sincronização dos livros |
| `testes/nuvem.cjs` | Testes da sincronização, com um Drive simulado e dois aparelhos |
| `js/theme.js`, `js/guia.js`, `js/web.js`, `sw.js` | Aparência, livro de boas-vindas, instalação e uso sem internet |
| `testes/` | Testes em celular simulado: `npm i playwright && node testes/testes.cjs` |
| `vendor/` | Three.js, PDF.js, foliate-js (Kindle), fflate e fontes. Licenças em `vendor/LICENCAS.txt` |
