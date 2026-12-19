import type { Language, PortfolioData } from '../src/data.ts'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises'
import { join, basename, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate } from './validate.ts'
import { createProfile, type Profile } from '../src/model.ts'
import { metadata, pageUrls } from '../src/metadata.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const dev = process.argv.includes('--dev')
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

const entryPoint = 'src/main.ts'

async function compile(raw: PortfolioData, portable: boolean) {
  return build({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    outdir: 'dist/assets',
    bundle: true,
    write: false,
    metafile: true,
    minify: !dev,
    format: portable ? 'iife' : 'esm',
    splitting: !portable,
    entryNames: portable || dev ? '[name]' : '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    assetNames: dev ? '[name]' : '[name]-[hash]',
    target: 'es2022',
    loader: { '.woff2': portable ? 'dataurl' : 'file' },
    plugins: [
      {
        name: 'portfolio',
        setup(builder) {
          builder.onLoad({ filter: /portfolio\.json$/ }, () => ({
            contents: JSON.stringify(raw),
            loader: 'json',
          }))
        },
      },
    ],
  })
}

async function readPortfolio() {
  const raw: unknown = JSON.parse(await readFile(join(root, 'portfolio.json'), 'utf8'))
  validate(raw)
  return raw
}

function crawlerFiles(siteUrl: string) {
  const locations = Object.values(pageUrls(siteUrl))
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locations.map((url) => `  <url><loc>${escape(url)}</loc></url>`).join('\n')}
</urlset>
`
  return new Map([
    ['sitemap.xml', sitemap],
    ['robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', siteUrl)}\n`],
  ])
}

function staticProfile(profile: Profile, lang: Language) {
  const { name, role, intro, about, projects, contact } = profile
  const list = projects
    .map(
      (project) =>
        `<li><a href="${escape(project.url)}">${escape(project.name)}</a> — ${escape(project.summary)}</li>`
    )
    .join('')
  return `<main class="static-profile wrap">
  <h1>${escape(name)} · ${escape(role)}</h1>
  <p>${escape(intro)}</p><p>${escape(about)}</p>
  ${list ? `<h2>${lang === 'en' ? 'Projects' : 'Projetos'}</h2><ul>${list}</ul>` : ''}
  <a href="mailto:${escape(contact.email)}">${escape(contact.email)}</a>
  <a href="${escape(contact.github)}">GitHub</a>
  <a href="${escape(contact.linkedin)}">LinkedIn</a>
</main>`
}

async function render(raw: PortfolioData, portable = false) {
  const { outputFiles, metafile } = await compile(raw, portable)
  const assets = new Map<string, string | Uint8Array>(
    outputFiles.map((file) => [basename(file.path), file.contents])
  )
  const main = Object.entries(metafile.outputs).find(
    ([, output]) => output.entryPoint === entryPoint
  )
  if (!main || !main[1].cssBundle) throw new Error('Missing JavaScript or CSS entry point')
  const [entry] = main
  const cssBundle = main[1].cssBundle
  const favicon = await readFile(join(root, 'src/assets/favicon.svg'), 'utf8')
  if (!portable) {
    assets.set('favicon.svg', favicon)
    assets.set('site-icon.png', await readFile(join(root, 'src/assets/site-icon.png')))
  }
  function inline(name: string) {
    const content = assets.get(name)
    if (content === undefined) throw new Error('Missing asset: ' + name)
    return typeof content === 'string' ? content : Buffer.from(content).toString('utf8')
  }
  const fonts = Object.keys(metafile.inputs).filter((file) => file.endsWith('.woff2'))
  const licenses = await Promise.all(
    fonts.map((file) => readFile(join(root, file.replace(/\.woff2$/, '-LICENSE.txt')), 'utf8'))
  )
  licenses.push(await readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8'))
  function page(lang: Language, prefix = './') {
    const profile = createProfile(raw, lang)
    const seo = metadata(profile, lang)
    const alternate = { ...seo.urls, 'x-default': seo.urls['pt-BR'] }
    const meta = Object.entries(seo.tags).map(([key, value]) => {
      const attribute = /^(og|profile):/.test(key) ? 'property' : 'name'
      return `<meta ${attribute}="${key}" content="${escape(value)}">`
    })
    const links = Object.entries(alternate).map(
      ([code, url]) => `<link rel="alternate" hreflang="${code}" href="${escape(url)}">`
    )
    // Keep user-provided text from ending the inline JSON-LD script.
    const structured = JSON.stringify(seo.person).replaceAll('<', '\\u003c')
    const icons = portable
      ? `<link rel="icon" type="image/svg+xml" sizes="any" href="data:image/svg+xml,${encodeURIComponent(favicon)}">`
      : `<link rel="icon" type="image/svg+xml" sizes="any" href="${prefix}assets/favicon.svg">
<link rel="apple-touch-icon" href="${prefix}assets/site-icon.png">`
    const styles = portable
      ? `<style>${inline('main.css')}</style>`
      : `<link rel="stylesheet" href="${prefix}assets/${basename(cssBundle)}">`
    const script = portable
      ? `<script>${inline('main.js')}</script>`
      : `<script type="module" src="${prefix}assets/${basename(entry)}"></script>`
    return `<!doctype html>
<html lang="${seo.lang}"${portable ? '' : ' data-site-root="' + prefix + '"'}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>${escape(seo.title)}</title>
<meta name="robots" content="index,follow">
<link rel="canonical" href="${escape(seo.url)}">
${links.join('\n')}
${meta.join('\n')}
<script type="application/ld+json">${structured}</script>
${icons}
${styles}
</head>
<body>
<script>
  // Select the app background before the deferred module loads. With JS disabled the profile stays visible.
  {
    const view = new URLSearchParams(location.search).get('view')
    if (view === 'api' || view === 'terminal') document.body.className = view
  }
</script>
<div id="portfolio">${staticProfile(profile, lang)}</div>
<dialog aria-labelledby="dialog-title"></dialog>
${script}
<script type="text/plain" id="licenses">${licenses.join('\n')}</script>
</body>
</html>`
  }
  return { page, assets }
}

// Prune only obsolete compiler outputs after the new pages and assets are in place.
async function pruneAssets(directory: string, assets: ReadonlyMap<string, unknown>) {
  // Match current output basenames with or without a previous esbuild hash.
  const unversioned = (name: string) => name.replace(/-[A-Z0-9]{8}(?=\.(?:js|css|woff2)$)/, '')
  const generated = new Set(Array.from(assets.keys(), unversioned))
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isFile() && !assets.has(entry.name) && generated.has(unversioned(entry.name))) {
      await unlink(join(directory, entry.name))
    }
  }
}

if (dev) {
  const port = Number(process.argv.at(-1))
  const types: Record<string, string> = {
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
  }
  let assets = new Map<string, string | Uint8Array>()
  createServer(async (request, response) => {
    try {
      const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost')
      response.setHeader('Cache-Control', 'no-store')
      if (pathname === '/sitemap.xml' || pathname === '/robots.txt') {
        const files = crawlerFiles((await readPortfolio()).siteUrl)
        const type = pathname.endsWith('.xml') ? 'application/xml' : 'text/plain'
        response
          .writeHead(200, { 'Content-Type': type + '; charset=utf-8' })
          .end(files.get(pathname.slice(1)))
        return
      }
      if (pathname === '/en') {
        response
          .writeHead(302, {
            Location: '/en/' + new URL(request.url ?? '/', 'http://localhost').search,
          })
          .end()
        return
      }
      if (['/', '/index.html', '/en/', '/en/index.html'].includes(pathname)) {
        const site = await render(await readPortfolio())
        assets = site.assets
        const englishPath = pathname.startsWith('/en/')
        const lang = searchParams.get('lang') ?? (englishPath ? 'en' : 'pt')
        response
          .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(site.page(lang === 'en' ? 'en' : 'pt', englishPath ? '../' : './'))
        return
      }
      const name = pathname.slice('/assets/'.length)
      if (pathname.startsWith('/assets/') && assets.has(name)) {
        response.writeHead(200, { 'Content-Type': types[extname(name)] }).end(assets.get(name))
        return
      }
      response.writeHead(404).end()
    } catch (error) {
      console.error(error)
      response
        .writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end(error instanceof Error ? error.message : 'Build failed')
    }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
} else {
  const raw = await readPortfolio()
  const [portable, site] = await Promise.all([render(raw, true), render(raw)])
  const dist = join(root, 'dist')
  await mkdir(join(dist, 'assets'), { recursive: true })
  await mkdir(join(dist, 'en'), { recursive: true })
  await Promise.all(
    Array.from(site.assets, ([name, contents]) => writeFile(join(dist, 'assets', name), contents))
  )
  await Promise.all([
    writeFile(join(root, 'index.html'), portable.page('pt')),
    writeFile(join(dist, 'index.html'), site.page('pt')),
    writeFile(join(dist, 'en/index.html'), site.page('en', '../')),
    ...Array.from(crawlerFiles(raw.siteUrl), ([name, contents]) =>
      writeFile(join(dist, name), contents)
    ),
  ])
  await pruneAssets(join(dist, 'assets'), site.assets)
  console.log('OK', join(root, 'index.html'), dist)
}
