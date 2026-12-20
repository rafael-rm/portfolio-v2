<h1 align="center">Rafael Rodrigues · Portfolio</h1>

<p align="center"><a href="https://rafaelrm.dev/"><strong>rafaelrm.dev</strong></a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/en/home-dark.png">
    <img src="docs/screenshots/en/home-light.png" width="62.4%" alt="Homepage with the 3D computer and shortcuts to the API and Terminal">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/en/overview-dark.png">
    <img src="docs/screenshots/en/overview-light.png" width="35%" alt="Rest of the page showing projects, profile, work experience and contact links">
  </picture>
</p>

## Interactive desktop

Open the **Personal API** on the 3D monitor and run `GET /v1/profile`. In the **Terminal**, type `projects hyzen-auth` to see project details or `help` to list commands.

<p align="center">
  <img src="docs/screenshots/en/api.png" width="49%" alt="Personal API showing the profile as JSON">
  <img src="docs/screenshots/en/terminal.png" width="49%" alt="Terminal showing details for Hyzen Auth">
</p>

## Mobile

<p align="center">
  <img src="docs/screenshots/en/mobile-home.png" width="31%" alt="Homepage in dark mode">
  <img src="docs/screenshots/en/mobile-projects.png" width="31%" alt="Projects with category filters">
  <img src="docs/screenshots/en/mobile-contact.png" width="31%" alt="Work experience and contact information">
</p>

## Run locally

Requires Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev
```

Run `npm run typecheck` to check TypeScript types. `npm run build` checks types and builds the site. `npm run test:all` also runs the unit and browser tests.

After changing the monitor or wallpaper, run `npm run previews` to regenerate the previews for both themes and languages and rebuild the site.

---

[Ler em português](README.pt-BR.md)
