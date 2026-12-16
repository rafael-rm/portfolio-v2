import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, basename, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validate } from './validate.js'
import { createProfile } from '../src/model.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const dev = process.argv.includes('--dev')
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

async function compile(raw, portable) {
  return build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    outdir: 'dist/assets',
    bundle: true,
    write: false,
    metafile: true,
    minify: !dev,
    format: portable ? 'iife' : 'esm',
    splitting: !portable,
    chunkNames: '[name]-[hash]',
    assetNames: '[name]',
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
  const raw = JSON.parse(await readFile(join(root, 'portfolio.json'), 'utf8'))
  validate(raw)
  return raw
}
async function render(raw, portable = false) {
  const { outputFiles, metafile } = await compile(raw, portable)
  const assets = new Map(outputFiles.map((file) => [basename(file.path), file.contents]))
  const inline = (name) => Buffer.from(assets.get(name)).toString('utf8')
  const fonts = Object.keys(metafile.inputs).filter((file) => file.endsWith('.woff2'))
  const licenses = await Promise.all(
    fonts.map((file) => readFile(join(root, file.replace(/\.woff2$/, '-LICENSE.txt')), 'utf8'))
  )
  licenses.push(await readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8'))
  const favicon = encodeURIComponent(await readFile(join(root, 'src/assets/favicon.svg'), 'utf8'))
  function page(lang, prefix = './') {
    const profile = createProfile(raw, lang)
    const title = escape(profile.name + ' · ' + profile.role)
    const description = escape(profile.intro)
    const email = escape(profile.contact.email)
    const styles = portable
      ? `<style>${inline('main.css')}</style>`
      : `<link rel="stylesheet" href="${prefix}assets/main.css">`
    const script = portable
      ? `<script>${inline('main.js')}</script>`
      : `<script type="module" src="${prefix}assets/main.js"></script>`
    return `<!doctype html>
<html lang="${lang === 'en' ? 'en' : 'pt-BR'}"${portable ? '' : ' data-site-root="' + prefix + '"'}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'pt_BR'}">
<link rel="icon" href="data:image/svg+xml,${favicon}">
${styles}
</head>
<body>
<div id="portfolio"><h1>${title}</h1><p>${description}</p><a href="mailto:${email}">${email}</a></div>
<dialog aria-labelledby="dialog-title"></dialog>
${script}
<script type="text/plain" id="licenses">${licenses.join('\n')}</script>
</body>
</html>`
  }
  return { page, assets }
}

if (dev) {
  const port = Number(process.argv.at(-1))
  const types = {
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
  }
  let assets = new Map()
  createServer(async (request, response) => {
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://localhost')
      response.setHeader('Cache-Control', 'no-store')
      if (pathname === '/en') {
        response
          .writeHead(302, { Location: '/en/' + new URL(request.url, 'http://localhost').search })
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
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(error.message)
    }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
} else {
  const raw = await readPortfolio()
  const [portable, site] = await Promise.all([render(raw, true), render(raw)])
  const dist = join(root, 'dist')
  await mkdir(join(dist, 'assets'), { recursive: true })
  await mkdir(join(dist, 'en'), { recursive: true })
  await Promise.all([
    writeFile(join(root, 'index.html'), portable.page('pt')),
    writeFile(join(dist, 'index.html'), site.page('pt')),
    writeFile(join(dist, 'en/index.html'), site.page('en', '../')),
    ...Array.from(site.assets, ([name, contents]) =>
      writeFile(join(dist, 'assets', name), contents)
    ),
  ])
  console.log('OK', join(root, 'index.html'), dist)
}
