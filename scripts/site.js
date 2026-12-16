import { build } from 'esbuild'
import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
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

async function render() {
  const raw = JSON.parse(await readFile(join(root, 'portfolio.json'), 'utf8'))
  validate(raw)
  const profile = createProfile(raw, 'pt')
  const { outputFiles, metafile } = await build({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    outdir: '.',
    bundle: true,
    write: false,
    metafile: true,
    minify: !dev,
    format: 'iife',

    target: 'es2022',
    loader: { '.woff2': 'dataurl' },
    plugins: [
      {
        name: 'portfolio',
        setup(builder) {
          // Use exactly the validated snapshot, including for the document metadata.
          builder.onLoad({ filter: /portfolio\.json$/ }, () => ({
            contents: JSON.stringify(raw),
            loader: 'json',
          }))
        },
      },
    ],
  })
  const output = (extension) => outputFiles.find((file) => file.path.endsWith(extension)).text
  const fonts = Object.keys(metafile.inputs).filter((file) => file.endsWith('.woff2'))
  const licenses = await Promise.all(
    fonts.map((file) => readFile(join(root, file.replace(/\.woff2$/, '-LICENSE.txt')), 'utf8'))
  )
  licenses.push(await readFile(new URL('../LICENSE', import.meta.resolve('three')), 'utf8'))
  const title = escape(profile.name + ' · ' + profile.role)
  const description = escape(profile.intro)
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(await readFile(join(root, 'src/assets/favicon.svg'), 'utf8'))}">
<style>${output('.css')}</style>
</head>
<body>
<div id="portfolio"><h1>${title}</h1><p>${description}</p><a href="mailto:${escape(profile.contact.email)}">${escape(profile.contact.email)}</a></div>
<dialog aria-labelledby="dialog-title"></dialog>
<script>${output('.js')}</script>
<script type="text/plain" id="licenses">${licenses.join('\n')}</script>
</body>
</html>`
}

if (dev) {
  const port = Number(process.argv.at(-1))
  createServer(async (request, response) => {
    try {
      const html = await render()
      response
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(html)
    } catch (error) {
      console.error(error)
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(error.message)
    }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
} else {
  const page = await render()

  await writeFile(join(root, 'index.html'), page)
  console.log('OK', join(root, 'index.html'))
}
