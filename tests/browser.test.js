import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import data from '../portfolio.json' with { type: 'json' }

const portable = new URL('../index.html', import.meta.url).href
const web = 'https://portfolio.test/'
let browser
before(async () => {
  const executablePath =
    process.env.CHROMIUM_PATH ||
    [
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
    ].find((file) => existsSync(file))
  browser = await chromium.launch({ headless: true, executablePath })
})
after(async () => browser?.close())

async function openPage(t, width = 1366) {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    hasTouch: width < 600,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(10000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  return page
}

async function noWebGL(page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return kind === 'webgl2' ? null : get.call(this, kind, ...options)
    }
  })
}

// Serve the static output under a subpath, without opening a port or accessing the network.
async function serveSite(page) {
  const requests = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const file =
      url.pathname.replace(/^\/portfolio\//, '').replace(/\/$/, '/index.html') || 'index.html'
    if (
      url.origin !== 'https://portfolio.test' ||
      !/^((en\/)?index\.html|assets\/[\w.-]+)$/.test(file)
    )
      return route.abort()
    requests.push(file)
    return route.fulfill({ path: fileURLToPath(new URL('../dist/' + file, import.meta.url)) })
  })
  return requests
}

test('Os atalhos GET mantêm o histórico e o foco na página de origem', async (t) => {
  const p = await openPage(t)
  await noWebGL(p)
  await p.goto(portable + '?lang=pt#projetos')
  await p.locator('.machine.no-gl').waitFor()
  const historyLength = () => p.evaluate(() => history.length)
  const size = await historyLength()
  const frame = p.frameLocator('iframe[src*="view=api"]')
  const route = frame.locator('.endpoint b')
  for (const [id, path] of [
    ['projetos', 'projects'],
    ['perfil', 'profile'],
    ['experiencia', 'experience'],
  ]) {
    const trigger = p.locator('.route-link[href$="#' + id + '"]')
    await trigger.press('Enter')
    await frame.locator('.endpoint select').waitFor()
    assert.equal(await route.innerText(), '/v1/' + path)
    await frame.locator('.api-side nav a[href="#certificados"]').click()
    assert.equal(await route.innerText(), '/v1/certificates')
    await frame.locator('.endpoint select').selectOption('projetos')
    assert(await frame.locator('[data-save]').isDisabled())
    assert(await frame.locator('[data-copy]').isDisabled())
    await frame.locator('#run').click()
    assert(await frame.locator('[data-save]').isEnabled())
    if (data.projects.length) {
      await frame.locator('pre code a').first().click()
      assert.equal(await route.innerText(), '/v1/projects/' + data.projects[0].id)
    }
    await frame.locator('.api-side [data-search]').click()
    const search = frame.getByRole('dialog')
    const term = search.getByRole('combobox', { name: 'Buscar' })
    await term.fill('semresultado123')
    assert.equal(await term.getAttribute('aria-activedescendant'), null)
    await term.fill('/v1/')
    await term.press('ArrowDown')
    const active = await term.getAttribute('aria-activedescendant')
    assert.equal(active, await search.getByRole('option', { selected: true }).getAttribute('id'))
    await term.press('Enter')
    assert.equal(await route.innerText(), '/v1/projects')
    await frame.locator('.endpoint select').focus()
    await p.keyboard.press('Escape')
    await p.locator('.workspace[open]:not(.working)').waitFor()
    await p.keyboard.press('Escape')
    await p.locator('.workspace[open]').waitFor({ state: 'detached' })
    assert.equal(await historyLength(), size)
    assert(await trigger.evaluate((el) => el === document.activeElement))
  }
})

test('O modo 2D mantém a área de trabalho e o Terminal acessíveis no celular', async (t) => {
  const p = await openPage(t, 320)
  await noWebGL(p)
  await p.goto(portable + '?lang=en')
  await p.locator('.machine.no-gl').waitFor()
  assert(await p.locator('[data-mechanism]').isHidden())
  await p.locator('[data-wake]').tap()
  await p.locator('.shortcuts [data-open=terminal]').tap()
  const frame = p.frameLocator('iframe[src*="view=terminal"]')
  await frame.locator('#command').fill('certificates')
  await frame.locator('#command').press('Enter')
  assert.equal(await frame.locator('.courses time').count(), data.certificates.length)
  await p.locator('[data-control=exit]').tap()
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})

test('O histórico cheio não comprime o campo de comando nem corta os atalhos', async (t) => {
  const p = await openPage(t, 1366)
  await noWebGL(p)
  await p.goto(portable + '?lang=pt')
  await p.locator('[data-wake]').click()
  await p.locator('.shortcuts [data-open=terminal]').click()
  const terminal = p.frameLocator('iframe[src*="view=terminal"]')
  const input = terminal.locator('#command')
  const nav = terminal.locator('.console nav')
  await input.evaluate(() => document.fonts.ready.then(() => true))
  const initialHeight = (await nav.boundingBox()).height
  for (const command of ['projects', 'stack', 'experience', 'help', 'experience']) {
    await input.fill(command)
    await input.press('Enter')
  }
  assert(await terminal.locator('.output').evaluate((el) => el.scrollHeight > el.clientHeight))
  assert.equal((await nav.boundingBox()).height, initialHeight)
  for (const [width, height] of [[1366, 850], [360, 680], [360, 440]]) {
    await p.setViewportSize({ width, height })
    assert(await nav.evaluate((el) => el.scrollHeight === el.clientHeight))
    const bar = await nav.boundingBox()
    const field = await input.boundingBox()
    assert(field.y + field.height <= bar.y && bar.y + bar.height <= height)
  }
  await nav.locator('[data-command="help"]').click()
  assert.match(await terminal.locator('.echo').last().innerText(), /help$/)
})

test('A barra mostra apenas o ícone de inclinação antes do tema no desktop e no celular', async (t) => {
  for (const width of [1366, 320]) {
    const page = await openPage(t, width)
    const mobile = width === 320
    await page.goto(portable + (mobile ? '?lang=en' : '?lang=pt'))
    const canvas = page.locator('.machine canvas')
    const bar = page.locator('.machine figcaption')
    const tilt = bar.locator('[data-mechanism]')
    const theme = bar.locator('[data-light]')
    await page.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
    if (!(await canvas.getAttribute('data-render'))) return t.skip('WebGL 2 indisponível')

    assert.equal(await bar.locator('button').count(), 3)
    assert.equal(await bar.locator('[data-wake] + [data-mechanism] + [data-light]').count(), 1)
    assert.equal(await page.locator('.machine [data-turn]').count(), 0)
    assert.equal(await tilt.innerText(), '')
    assert.equal(await tilt.getAttribute('aria-label'), mobile ? 'Tilt' : 'Inclinar')
    assert(await tilt.locator('svg').isVisible())
    const left = await tilt.boundingBox()
    const right = await theme.boundingBox()
    assert(left.x + left.width <= right.x && right.x + right.width <= width)

    if (mobile) await tilt.tap()
    else {
      await bar.locator('[data-wake]').press('Tab')
      assert(await tilt.evaluate((el) => document.activeElement === el))
      await tilt.press('Enter')
    }
    assert.equal(await tilt.getAttribute('aria-pressed'), 'true')
    await theme.click()
    assert(await page.locator('body.night-mode').count())
    assert.equal(await tilt.getAttribute('aria-pressed'), 'true')
    if (mobile) await tilt.tap()
    else await tilt.press('Space')
    assert.equal(await tilt.getAttribute('aria-pressed'), 'false')
    await tilt.click()
    await canvas.press('Home')
    assert.equal(await tilt.getAttribute('aria-pressed'), 'false')
    assert.equal(await page.locator('.workspace[open]').count(), 0)
  }
})

test('A barra acompanha a altura da tela no celular e rola junto com o computador', async (t) => {
  for (const fallback of [false, true]) {
    const page = await openPage(t, 360)
    if (fallback) await noWebGL(page)
    await page.goto(portable + '?lang=en')
    await page.locator('.machine.no-gl,.machine canvas[data-render="3d"]').waitFor()
    await page.evaluate(() => document.fonts.ready)
    for (const [width, height] of [
      [360, 800],
      [360, 720],
      [440, 956],
      [320, 568],
      [568, 320],
    ]) {
      await page.setViewportSize({ width, height })
      const bar = await page.locator('.machine figcaption').boundingBox()
      const projects = await page.locator('#projetos').boundingBox()
      const bottom = bar.y + bar.height
      assert(Math.abs(projects.y - bottom - 24) < 1)
      if (height > width) assert(Math.abs(height - bottom - 24) < 1)
      else assert(bottom > height)
    }
  }
})

test('A recuperação do WebGL redesenha a cena ociosa sem clique', async (t) => {
  const p = await openPage(t)
  await p.goto(portable)
  const canvas = p.locator('.machine canvas')
  await p.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
  if (!(await canvas.getAttribute('data-render'))) return t.skip('WebGL 2 indisponível')
  await p.evaluate(() => document.fonts.ready)
  const beforeImage = await canvas.screenshot()
  const result = await canvas.evaluate(
    (el) =>
      new Promise((resolve) => {
        const gl = el.getContext('webgl2')
        const ext = gl.getExtension('WEBGL_lose_context')
        if (!ext) return resolve('unsupported')
        const timeout = setTimeout(() => resolve('timeout'), 6000)
        el.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 100), {
          once: true,
        })
        el.addEventListener(
          'webglcontextrestored',
          () => {
            clearTimeout(timeout)
            requestAnimationFrame(() => requestAnimationFrame(() => resolve('ok')))
          },
          { once: true }
        )
        ext.loseContext()
      })
  )
  if (result === 'unsupported') return t.skip('WEBGL_lose_context indisponível')
  assert.equal(result, 'ok')
  const restored = await canvas.screenshot()
  assert.ok(restored.length > beforeImage.length * 0.75, 'O monitor permaneceu em branco')
})

test('A troca PT/EN mantém o mesmo monitor 3D, a inclinação e o tema', async (t) => {
  const p = await openPage(t)
  await p.goto(portable + '?lang=pt#portfolio')
  await p.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
  const canvas = p.locator('.machine canvas')
  if (!(await canvas.getAttribute('data-render'))) return t.skip('WebGL 2 indisponível')

  const original = await canvas.elementHandle()
  const gl = await canvas.evaluateHandle((el) => el.getContext('webgl2'))
  const tilt = p.locator('[data-mechanism]')
  const language = p.locator('.topbar [data-lang]')
  await tilt.click()
  await canvas.press('ArrowRight')
  await p.locator('[data-light]').click()
  await p.locator('[data-wake]').click()
  await p.locator('[data-control=exit]').click()

  for (const [lang, open, shortcut] of [
    ['en', 'Open computer', 'Personal API'],
    ['pt-BR', 'Abrir computador', 'API pessoal'],
  ]) {
    await language.press('Enter')
    assert.equal(await p.locator('html').getAttribute('lang'), lang)
    assert(await language.evaluate((el) => el === document.activeElement))
    assert(await canvas.evaluate((el, ref) => el === ref, original))
    assert(
      await canvas.evaluate(
        (el, ctx) => el.getContext('webgl2') === ctx && !ctx.isContextLost(),
        gl
      )
    )
    assert.equal(await tilt.getAttribute('aria-pressed'), 'true')
    assert(await p.locator('body.night-mode').count())
    assert.equal(await p.locator('[data-wake]').innerText(), open)
    await p.locator('[data-wake]').click()
    assert.equal(await p.locator('.shortcuts [data-open=api] span').innerText(), shortcut)
    await p.locator('[data-control=exit]').click()
  }
})

test('A versão publicada troca de idioma sem navegar e preserva o filtro e os metadados', async (t) => {
  const p = await openPage(t, 390)
  await noWebGL(p)
  const requests = await serveSite(p)
  const site = web + 'portfolio/'
  const response = await p.goto(site)
  assert.match(await response.text(), /lang="pt-BR"/)
  const filter = p.locator('[data-kind]:not([data-kind=all])').first()
  if (data.projects.length) {
    const kind = await filter.getAttribute('data-kind')
    await filter.click()
    assert.equal(new URL(p.url()).searchParams.get('kind'), kind)
  }
  await p.locator('.machine.no-gl').waitFor()
  const original = await p.locator('.machine canvas').elementHandle()
  const language = p.locator('.topbar [data-lang]')
  await language.tap()
  await p.waitForURL(site + 'en/**')
  assert.equal(await p.locator('html').getAttribute('lang'), 'en')
  assert.equal(await p.locator('[property="og:locale"]').getAttribute('content'), 'en_US')
  assert.equal(await p.locator('#projetos h2').innerText(), 'Projects')
  assert.equal(await p.locator('#contato h2').innerText(), 'Get in touch')
  assert.equal(await p.locator('.machine canvas').getAttribute('aria-label'), 'Open computer')
  if (data.projects.length) {
    const kind = new URL(p.url()).searchParams.get('kind')
    assert.equal(await filter.getAttribute('aria-pressed'), 'true')
    assert.equal(
      await p.locator('[data-project]:visible').count(),
      data.projects.filter((proj) => proj.kind === kind).length
    )
  }
  await p.goBack()
  assert.equal(await p.locator('#projetos h2').innerText(), 'Projetos')
  await p.goForward()
  assert.equal(await p.locator('#projetos h2').innerText(), 'Projects')
  await language.tap()
  await p.waitForURL(
    (url) => url.pathname === '/portfolio/' && url.searchParams.get('lang') === 'pt'
  )
  assert(await p.locator('.machine canvas').evaluate((el, ref) => el === ref, original))
  assert.deepEqual(
    requests.filter((name) => name.endsWith('.html')),
    ['index.html']
  )

  // Direct entry must still serve the English HTML without relying on client-side translation.
  const en = await p.goto(site + 'en/')
  const html = await en.text()
  assert.match(html, /<html lang="en"/)
  assert.match(html, /property="og:locale" content="en_US"/)
  await language.tap()
  assert.equal(new URL(p.url()).pathname, '/portfolio/')
})

test('API e Terminal publicados dispensam o Three.js e a API direta mantém Voltar', async (t) => {
  const p = await openPage(t)
  const requests = await serveSite(p)
  await p.goto(web + 'portfolio/en/?view=api#perfil')
  await p.locator('.api-side a[href="#projetos"]').click()
  await p.waitForURL('**#projetos')
  await p.goBack()
  await p.waitForURL('**#perfil')
  assert.equal(await p.locator('.endpoint b').innerText(), '/v1/profile')
  if (data.projects.length) {
    await p.locator('.api-side nav a[href="#projetos"]').click()
    const tech = p.locator('[data-tech]:not([data-tech=""])').first()
    await tech.click()
    const value = await tech.getAttribute('data-tech')
    await p.locator('.api-bar [data-lang]').click()
    await p.waitForURL(
      (url) => url.pathname === '/portfolio/' && url.searchParams.get('tech') === value
    )
    assert.equal(await tech.getAttribute('aria-pressed'), 'true')
  }
  await p.goto(web + 'portfolio/?view=terminal')
  await p.locator('#command').waitFor()
  assert.ok(!requests.some((file) => file.includes('/scene-')))
  await p.goto(web + 'portfolio/')
  await p.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
  assert.ok(requests.some((file) => file.includes('/scene-')))
})

test('O horizonte acompanha o tema e a largura do rodapé ao voltar ao contato', async (t) => {
  const p = await openPage(t)
  await noWebGL(p)
  await p.goto(portable + '?lang=pt#contato')
  const footer = p.locator('#contato')
  const canvas = footer.locator('canvas')
  const ready = async () => {
    await footer.scrollIntoViewIfNeeded()
    await p.waitForFunction(() => {
      const c = document.querySelector('#contato canvas')
      return c.width === innerWidth && c.height === c.clientHeight
    })
  }
  await p.evaluate(() => document.fonts.ready)
  await ready()
  const day = await canvas.evaluate((c) => c.toDataURL())
  await footer.locator('.to-top').click()
  await p.waitForFunction(() => scrollY === 0)
  await p.locator('[data-light]').click()
  await footer.scrollIntoViewIfNeeded()
  await p.waitForFunction(
    (before) => document.querySelector('#contato canvas').toDataURL() !== before,
    day
  )

  await p.setViewportSize({ width: 360, height: 800 })
  await ready()
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert(await footer.locator('a[href^="mailto:"]').isVisible())
  assert.equal(await canvas.getAttribute('aria-hidden'), 'true')
})

test('O papel de parede acompanha o tema no monitor, na área de trabalho e no Terminal', async (t) => {
  const p = await openPage(t, 360)
  await noWebGL(p)
  await p.goto(portable)
  await p.locator('.machine.no-gl').waitFor()
  // Sample the open sky, away from the app shortcuts and the system bar.
  const sky = (selector) =>
    p.locator(selector).evaluate((c) => {
      const [r, g, b] = c.getContext('2d').getImageData(c.width / 2, c.height / 5, 1, 1).data
      return r + g + b
    })
  async function desktopSky() {
    await p.locator('[data-wake]').tap()
    const color = await sky('.workspace > canvas')
    await p.locator('[data-control=exit]').tap()
    return color
  }
  const screen = '.machine canvas'
  const day = await sky(screen)
  const desktopDay = await desktopSky()
  await p.locator('[data-light]').tap()
  const night = await sky(screen)
  const desktopNight = await desktopSky()
  assert(night < day)
  assert(desktopNight < desktopDay)

  await p.reload()
  await p.locator('.machine.no-gl').waitFor()
  assert.equal(await sky(screen), night)
  await p.goto(portable + '?view=terminal')
  assert.equal(await sky('.wallpaper'), desktopNight)

  await p.goto(portable)
  await p.locator('.machine.no-gl').waitFor()
  await p.locator('[data-light]').tap()
  assert.equal(await sky(screen), day)
  assert.equal(await desktopSky(), desktopDay)
})
