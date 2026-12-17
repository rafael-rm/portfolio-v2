# Portfólio de Rafael Rodrigues

O E4 abre no Estúdio Linha. O monitor 3D dá acesso à API pessoal e ao Terminal. O site, os programas e os dados para compartilhamento usam o mesmo [portfolio.json](portfolio.json), em português e inglês.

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

- Para hospedagem estática, publique **o conteúdo de `dist/`**. O diretório é gerado pelo build e ignorado pelo Git. Mantenha `assets/` e `en/` junto do HTML. Use o endereço `/en/` ao compartilhar o portfólio em inglês. Ele já contém o título e a descrição em inglês para serviços que não executam JavaScript. A pasta pode ser hospedada em um subdiretório.
- Para abrir diretamente pelo sistema de arquivos, use **`index.html` na raiz**. Ele incorpora scripts, fontes, licenças e estilos. O HTML inicial é em português e o JavaScript aplica a preferência de idioma. O pacote portátil inclui os módulos 3D para funcionar offline.
- Se configurar uma política de segurança de conteúdo no servidor, permita que a página seja aberta em iframe da mesma origem para os programas internos.

## Onde editar

- [portfolio.json](portfolio.json) guarda o conteúdo profissional. Use os campos `pt` e `en` para tradução, `AAAA-MM` para datas e `issuedAt` nos certificados. Use `end: null` em no máximo um cargo.
- Com vínculo ativo, `profile.intro` aceita os marcadores `{role}`, `{stack}` e `{company}`. Sem vínculo, `profile.introWithoutCompany` usa a última função e as tecnologias mais recentes. O campo `company` da API passa a ser `null`. Os textos que podem aparecer sem vínculo aceitam `{role}` e `{stack}`.
- `profile.about` contém a parte fixa de “Sobre mim”. O campo opcional `about` de um cargo completa o texto enquanto `end` for `null` e aceita os mesmos marcadores de `profile.intro`.
- [src/model.js](src/model.js) monta o perfil e os recursos da API. [src/context.js](src/context.js) resolve o idioma, a tela e as preferências. [src/main.js](src/main.js) inicia a página e conecta os controles.
- [src/components/](src/components/) contém a página e os componentes compartilhados. [src/styles/](src/styles/) reúne os estilos e [src/assets/](src/assets/) guarda o ícone e as fontes com suas licenças.
- [src/computer/](src/computer/) contém a cena, o monitor, o papel de parede e a área de trabalho. Na versão publicada, o navegador carrega o Three.js apenas na página do computador.
- [src/eggs/](src/eggs/) contém a API local, a busca e o Terminal. A API lê os dados do portfólio no navegador. Use `Ctrl+K` ou `Cmd+K` para pesquisar e `help` para listar os comandos no Terminal.
- [scripts/](scripts/) contém o build, o servidor e a validação. [tests/](tests/) contém as verificações de dados e os fluxos de navegador.

Os atalhos GET de Projetos, Sobre mim e Experiência abrem a consulta correspondente. Dentro do computador, percorrer recursos mantém o histórico da página principal. Na API aberta separadamente, Voltar percorre as consultas. Esc fecha primeiro a busca, depois minimiza o programa e, por fim, fecha o computador e devolve o foco ao controle de origem.

No modo 3D, arraste o monitor ou use as setas do teclado para girá-lo. O ícone à esquerda do tema inclina a tela. Acione-o novamente para restaurar a inclinação. Com o foco no monitor, a tecla Home restaura o ângulo e a inclinação iniciais.
