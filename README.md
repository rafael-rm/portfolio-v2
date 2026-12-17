# Portfólio de Rafael Rodrigues

Portfólio de [Rafael Rodrigues](https://rafaelrm.dev/), também disponível [em inglês](https://rafaelrm.dev/en/). O monitor 3D dá acesso à API pessoal e ao Terminal. O site, os programas e os metadados de busca e compartilhamento usam o mesmo [portfolio.json](portfolio.json).

## Desenvolvimento

Use Node.js 22.12 ou posterior e npm. Execute `npm ci` na primeira instalação e depois `npm run dev`. Abra [o portfólio em português](http://127.0.0.1:5177/?lang=pt) ou [em inglês](http://127.0.0.1:5177/en/). Recarregue a página para conferir mudanças.

| Comando | Resultado |
| --- | --- |
| `npm run dev` | Serve a versão modular em memória na porta 5177. |
| `npm test` | Executa os testes do modelo, dos dados e das traduções. |
| `npm run build` | Valida o JSON uma vez e gera o arquivo portátil e a versão para hospedagem. |
| `npm run test:browser` | Testa o último build no navegador. |
| `npm run test:all` | Executa os testes de dados, gera as duas versões e roda os testes de navegador. |

Os testes de navegador usam Playwright Core com o Edge, Chrome ou Chromium instalado. Para indicar um executável em outro local, defina a variável de ambiente `CHROMIUM_PATH`. O teste de recuperação gráfica é marcado como ignorado se o navegador não oferecer WebGL 2 ou a extensão de simulação da perda de contexto.

## Publicação

- Execute `npm run test:all` e publique **o conteúdo de `dist/`** na raiz do domínio. Inclua `assets/`, `en/`, `robots.txt` e `sitemap.xml`. O build gera nomes com hash para scripts, estilos e fontes e remove as versões antigas desses arquivos em `dist/assets/`. A pasta é ignorada pelo Git.
- Para o cache da hospedagem, permita revalidação do HTML e dos arquivos sem hash. Arquivos com hash podem ter cache longo. Prefira publicar o conjunto inteiro de uma vez.
- O HTML inicial contém o perfil, os links dos projetos e os contatos nos dois idiomas, mesmo sem JavaScript. A raiz abre em português e `/en/` em inglês. Um parâmetro `?lang=pt` ou `?lang=en` explícito tem prioridade. Em navegadores sem suporte gráfico, links diretos dão acesso aos programas.
- Para abrir diretamente pelo sistema de arquivos, use **`index.html` na raiz**. Ele incorpora scripts, fontes, licenças e estilos. O HTML inicial é em português e o JavaScript aplica a preferência de idioma. O pacote portátil inclui os módulos 3D para funcionar offline.
- Se configurar uma política de segurança de conteúdo no servidor, permita que a página seja aberta em iframe da mesma origem para os programas internos.

## Busca e compartilhamento

`siteUrl` em [portfolio.json](portfolio.json) define o endereço HTTPS público com barra final. O build usa esse valor nas URLs canônicas, nas alternativas de idioma (`pt-BR`, `en` e `x-default`), nos metadados Open Graph e Twitter, no JSON-LD de pessoa e nos arquivos dos buscadores. O domínio também aparece na barra do computador. O ícone de compartilhamento em `src/assets/site-icon.png` é uma versão de 512 × 512 do favicon.

As URLs de publicação são [robots.txt](https://rafaelrm.dev/robots.txt) e [sitemap.xml](https://rafaelrm.dev/sitemap.xml). O sitemap contém apenas as duas páginas principais. A API e o Terminal abertos separadamente recebem `noindex` após a inicialização.

## Onde editar

- [portfolio.json](portfolio.json) guarda o conteúdo profissional. Use os campos `pt` e `en` para tradução, `AAAA-MM` para datas e `issuedAt` nos certificados. Use `end: null` em no máximo um cargo.
- Com vínculo ativo, `profile.intro` aceita os marcadores `{role}`, `{stack}` e `{company}`. Sem vínculo, `profile.introWithoutCompany` usa a última função e as tecnologias mais recentes. O campo `company` da API passa a ser `null`. Os textos que podem aparecer sem vínculo aceitam `{role}` e `{stack}`.
- `profile.about` contém a parte fixa de “Sobre mim”. O campo opcional `about` de um cargo completa o texto enquanto `end` for `null` e aceita os mesmos marcadores de `profile.intro`.
- [src/model.js](src/model.js) monta o perfil e os recursos da API. [src/context.js](src/context.js) resolve o idioma, a tela e as preferências. [src/main.js](src/main.js) inicia a página e conecta os controles.
- [src/metadata.js](src/metadata.js) monta os metadados utilizados pelo build e pela troca de idioma no navegador.
- [src/components/](src/components/) contém a página e os componentes compartilhados. [src/styles/](src/styles/) reúne os estilos e [src/assets/](src/assets/) guarda o ícone e as fontes com suas licenças.
- [src/computer/](src/computer/) contém a cena, o monitor, o papel de parede e a área de trabalho. Na versão publicada, o navegador carrega o Three.js apenas na página do computador.
- [src/eggs/](src/eggs/) contém a API local, a busca e o Terminal. A API lê os dados do portfólio no navegador. Use `Ctrl+K` ou `Cmd+K` para pesquisar e `help` para listar os comandos no Terminal.
- [scripts/](scripts/) contém o build, o servidor e a validação. [tests/](tests/) contém as verificações de dados e os fluxos de navegador.

Os atalhos GET de Projetos, Sobre mim e Experiência abrem a consulta correspondente. Dentro do computador, percorrer recursos mantém o histórico da página principal. Na API aberta separadamente, Voltar percorre as consultas. Esc fecha primeiro a busca, depois minimiza o programa e, por fim, fecha o computador e devolve o foco ao controle de origem.

No modo 3D, arraste o monitor ou use as setas do teclado para girá-lo. O ícone à esquerda do tema inclina a tela. Acione-o novamente para restaurar a inclinação. Com o foco no monitor, a tecla Home restaura o ângulo e a inclinação iniciais.
