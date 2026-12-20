<h1 align="center">Rafael Rodrigues · Portfólio</h1>

<p align="center"><a href="https://rafaelrm.dev/"><strong>rafaelrm.dev</strong></a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png">
    <img src="docs/screenshots/home-light.png" width="62.4%" alt="Página inicial com o computador 3D e os atalhos da API e do Terminal">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png">
    <img src="docs/screenshots/overview-light.png" width="35%" alt="Continuação da página com projetos, perfil, experiência e contato">
  </picture>
</p>

## Computador interativo

No monitor 3D, abra a **API pessoal** e consulte `GET /v1/profile`. No **Terminal**, digite `projects hyzen-auth` para ver os detalhes do projeto ou `help` para listar os comandos.

<p align="center">
  <img src="docs/screenshots/api.png" width="49%" alt="Resposta da API pessoal em JSON">
  <img src="docs/screenshots/terminal.png" width="49%" alt="Terminal com os detalhes do Hyzen Auth">
</p>

## No celular

<p align="center">
  <img src="docs/screenshots/mobile-home.png" width="31%" alt="Tela inicial no tema escuro">
  <img src="docs/screenshots/mobile-projects.png" width="31%" alt="Projetos e filtros por categoria">
  <img src="docs/screenshots/mobile-contact.png" width="31%" alt="Experiência e contato">
</p>

## Executar localmente

Requer Node.js 22.12 ou superior e npm.

```sh
npm ci
npm run dev
```

Use `npm run typecheck` para verificar os tipos do TypeScript. O comando `npm run build` verifica os tipos e gera o site. O `npm run test:all` também executa os testes unitários e de navegador.

Depois de alterar o monitor ou o papel de parede, use `npm run previews` para atualizar as prévias nos dois temas e idiomas e recompilar o site.

---

[Read in English](README.md)
