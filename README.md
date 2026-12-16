# Portfólio de Rafael Rodrigues

O portfólio abre diretamente no Estúdio Linha (E4). O monitor 3D dá acesso à API pessoal e ao Terminal. A aplicação funciona em português e inglês e usa JavaScript, Three.js e esbuild.

## Desenvolvimento

Use Node.js 22.12 ou posterior e npm. Na primeira instalação, rode `npm ci`. Para iniciar o servidor local, execute `npm run dev` e abra [o portfólio](http://127.0.0.1:5177/). Recarregue a página para conferir as alterações.

| Comando | Resultado |
| --- | --- |
| `npm run dev` | Compila o projeto a cada requisição local. |
| `npm test` | Verifica os dados, as traduções e os recursos da API. |
| `npm run build` | Valida os dados e gera `index.html` com estilos, fontes e scripts incorporados. |

## Onde editar

- [portfolio.json](portfolio.json) concentra o perfil, os projetos, a experiência, os certificados e os contatos. As chaves `pt` e `en` guardam as traduções. O site, o Terminal e a API leem os mesmos dados.
- [src/main.js](src/main.js) inicia o E4, seleciona a tela e conecta os controles do monitor.
- [src/model.js](src/model.js) transforma os dados no idioma escolhido e define as rotas locais da API.
- [src/components/](src/components/) contém a página em `portfolio.js` e os componentes e textos compartilhados em `ui.js`.
- [src/computer/](src/computer/) reúne o modelo 3D (`monitor.js`), a cena e os controles (`scene.js`), as janelas (`desktop.js`) e a arte da tela (`wallpaper.js`).
- [src/eggs/](src/eggs/) contém a API e o Terminal. Digite `help` no Terminal para listar os comandos.
- [src/styles/](src/styles/) reúne os estilos e [src/assets/](src/assets/) guarda o ícone e as fontes com suas licenças.
- [scripts/](scripts/) contém o servidor local, a compilação e a validação dos dados. Os testes ficam em [tests/](tests/).

Os atalhos GET de Projetos, Sobre mim e Experiência abrem a API no computador. Use **Voltar** para retornar à mesma seção. Para conferir os idiomas, abra [português](http://127.0.0.1:5177/?lang=pt) ou [inglês](http://127.0.0.1:5177/?lang=en).

## Publicação

Após editar os dados ou o código, rode `npm test` e `npm run build`. Publique o arquivo `index.html`. Ele também abre diretamente no navegador. Se configurar uma política de segurança de conteúdo no servidor, permita que a própria página seja exibida em um iframe para que os programas internos funcionem.
