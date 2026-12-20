import type { Language, PortfolioData } from '../src/data.ts'
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises'
import { join, basename, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate } from './validate.ts'
import { createContent } from '../src/context.ts'
import { createMarkup, escapeText as escape } from '../src/components/ui.ts'
import { portfolioHTML } from '../src/components/portfolio.ts'
import { metadata, pageUrls } from '../src/metadata.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const dev = process.argv.includes('--dev')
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
    loader: {
      '.woff2': portable ? 'dataurl' : 'file',
      '.webp': portable ? 'dataurl' : 'file',
    },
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

async function render(raw: PortfolioData, portable = false) {
  const [{ outputFiles, metafile }, startup] = await Promise.all([
    compile(raw, portable),
    build({
      absWorkingDir: root,
      entryPoints: ['src/startup.ts'],
      bundle: true,
      format: 'iife',
      write: false,
      minify: !dev,
      target: 'es2022',
    }),
  ])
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
  // Keep the first paint independent of a second request, including on slow connections.
  const stylesheet = inline(basename(cssBundle))
  assets.delete(basename(cssBundle))
  const fonts = Object.keys(metafile.inputs).filter((file) => file.endsWith('.woff2'))
  const licenses = await Promise.all(
    fonts.map((file) => readFile(join(root, file.replace(/\.woff2$/, '-LICENSE.txt')), 'utf8'))
  )
  licenses.push(await readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8'))
  function preloadHero(lang: Language, prefix: string) {
    if (portable) return ''
    function asset(source: string) {
      const match = Object.entries(metafile.outputs).find(([, output]) => source in output.inputs)
      if (!match) throw new Error('Missing preview asset: ' + source)
      return JSON.stringify(prefix + 'assets/' + basename(match[0]))
    }
    const light = asset(`src/assets/monitor-${lang}-light.webp`)
    const dark = asset(`src/assets/monitor-${lang}-dark.webp`)
    const font = asset('src/assets/fonts/manrope.woff2')
    return `
    if (!root.dataset.view && !root.hasAttribute('data-redirect')) {
      const preload = (as, href) => {
        const link = document.createElement('link')
        link.rel = 'preload'
        link.as = as
        link.href = new URL(href, document.baseURI).href
        if (as === 'font') link.crossOrigin = 'anonymous'
        document.head.append(link)
      }
      preload('font', ${font})
      preload('image', root.classList.contains('night-mode') ? ${dark} : ${light})
    }`
  }
  function page(lang: Language, prefix = './') {
    const content = createContent(raw, lang)
    const seo = metadata(content.profile, lang)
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
    // esbuild emits URLs relative to dist/assets. The pages live one or two levels above.
    const styles = portable
      ? stylesheet
      : stylesheet.replaceAll('url("./', 'url("' + prefix + 'assets/')
    // The markup is complete here. Let native fragment navigation finish even on slow networks.
    const script = portable
      ? `<script>${inline('main.js')}</script>`
      : `<script type="module" async data-entry src="${prefix}assets/${basename(entry)}"></script>`
    return `<!doctype html>
<html lang="${seo.lang}"${portable ? '' : ' data-site-root="' + prefix + '"'}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<script>
  // Apply the saved theme before the stylesheet and the first paint.
  {
    const root = document.documentElement
    const url = new URL(location.href)
    const view = url.searchParams.get('view')
    const language = url.searchParams.get('lang')
    // Older shared URLs can specify a language different from their static page.
    if (root.dataset.siteRoot && (language === 'pt' || language === 'en') &&
        language !== (root.lang === 'en' ? 'en' : 'pt')) {
      root.dataset.redirect = ''
      const base = new URL(root.dataset.siteRoot, url)
      url.pathname = new URL(language === 'en' ? 'en/' : './', base).pathname
      url.searchParams.delete('lang')
      location.replace(url)
    }
    if (view === 'api' || view === 'terminal') root.dataset.view = view
    try {
      if (localStorage.getItem('camadas.theme') === 'dark') root.classList.add('night-mode')
    } catch {}${preloadHero(lang, prefix)}
  }
</script>
<style>
  html { --home-bg: #f5f7fa }
  html.night-mode { --home-bg: #101622 }
  html:not([data-view]) { background: var(--home-bg) }
  html.night-mode:not([data-view]) { color-scheme: dark }
  html[data-redirect] body, html[data-view] .camadas { display: none }
  html[data-view="api"]:has(.camadas) { background: #191822 }
  html[data-view="terminal"]:has(.camadas) { background: #10262c }
</style>
<noscript><style>
  #portfolio :is(button, .route-link, .app-links, .machine figcaption, .layer-filters) { display: none }
  .machine canvas { pointer-events: none }
  #portfolio .monitor-preview { opacity: 1 }
</style></noscript>
<title>${escape(seo.title)}</title>
<meta name="robots" content="index,follow">
<link rel="canonical" href="${escape(seo.url)}">
${links.join('\n')}
${meta.join('\n')}
<script type="application/ld+json">${structured}</script>
${icons}
<style>${styles}</style>
</head>
<body class="camadas">
<div id="portfolio" data-language="${lang}">${portfolioHTML(createMarkup(content, true))}</div>
<dialog aria-labelledby="dialog-title"></dialog>
<script>${startup.outputFiles[0].text}</script>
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
  const unversioned = (name: string) => name.replace(/-[A-Z0-9]{8}(?=\.(?:js|css|woff2|webp)$)/, '')
  const generated = new Set(Array.from(assets.keys(), unversioned))
  generated.add('main.css') // Retire external bundles from earlier builds.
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
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
  }
  let assets = new Map<string, string | Uint8Array>()
  createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost')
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
        response
          .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(site.page(englishPath ? 'en' : 'pt', englishPath ? '../' : './'))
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
