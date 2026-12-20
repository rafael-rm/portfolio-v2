import { test, before, after, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Browser, BrowserContextOptions, CDPSession, Locator, Page } from 'playwright-core'
import { launchBrowser, preserveWebGLBuffer } from '../scripts/browser.ts'
import { data } from './portfolio-data.ts'

const portable = new URL('../index.html', import.meta.url).href
const web = 'https://portfolio.test/'
let browser: Browser
before(async () => {
  browser = await launchBrowser()
})
after(async () => browser?.close())

async function openPage(t: TestContext, width = 1366, options: BrowserContextOptions = {}) {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    hasTouch: width < 600,
    reducedMotion: 'reduce',
    ...options,
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(10000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  return page
}

async function bounds(locator: Locator) {
  const rect = await locator.boundingBox()
  assert(rect, 'Expected visible element: ' + locator)
  return rect
}

async function noWebGL(page: Page) {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, canvas, args)
      },
    })
  })
}

// Serve the static output under a subpath, without opening a port or accessing the network.
async function serveSite(page: Page, blocked: (file: string) => boolean = () => false) {
  const requests: string[] = []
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
    if (blocked(file)) return route.abort()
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

test('Os ícones do monitor 2D abrem os programas por toque e por clique', async (t) => {
  for (const width of [360, 1440]) {
    const p = await openPage(t, width)
    await noWebGL(p)
    await serveSite(p)
    await p.goto(web + 'portfolio/')
    const screen = p.locator('.machine.no-gl canvas')
    await screen.waitFor()
    await p.evaluate(() => document.fonts.ready)
    // Aim at the icons and empty wallpaper in the perspective-transformed screen.
    for (const [x, y, app] of [
      [0.15, 0.24, 'api'],
      [0.14, 0.46, 'terminal'],
      [0.5, 0.55, 'desk'],
    ] as const) {
      await screen.scrollIntoViewIfNeeded()
      const box = await bounds(screen)
      const px = box.x + box.width * x
      const py = box.y + box.height * y
      if (width === 360) await p.touchscreen.tap(px, py)
      else await p.mouse.click(px, py)
      if (app === 'desk') await p.locator('.workspace[open] .shortcuts').waitFor()
      else {
        const frame = p.frameLocator(`iframe[src*="view=${app}"]`)
        await frame.locator(app === 'api' ? '.endpoint' : '#command').waitFor()
      }
      await p.locator('[data-control=exit]').click()
    }
  }
})

test('Reabrir por um atalho antes do evento de fechamento mantém o programa visível', async (t) => {
  const p = await openPage(t)
  await noWebGL(p)
  await serveSite(p)
  await p.goto(web + 'portfolio/')
  await p.locator('[data-wake]').click()
  await p.evaluate(async () => {
    const shell = document.querySelector<HTMLDialogElement>('.workspace')!
    const closed = new Promise((resolve) =>
      shell.addEventListener('close', resolve, { once: true })
    )
    shell.querySelector<HTMLButtonElement>('[data-control=exit]')!.click()
    document.querySelector<HTMLAnchorElement>('#projetos .route-link')!.click()
    await closed
  })
  assert(await p.locator('.workspace .application').isVisible())
})

test('O histórico cheio não comprime o campo de comando nem corta os atalhos', async (t) => {
  const p = await openPage(t, 1366)
  await noWebGL(p)
  // Resize the layout before any visualViewport notifications reach the app.
  await p.addInitScript(() => {
    window.visualViewport?.addEventListener('resize', (event) => event.stopImmediatePropagation())
  })
  await p.goto(portable + '?lang=pt')
  await p.locator('[data-wake]').click()
  await p.locator('.shortcuts [data-open=terminal]').click()
  const terminal = p.frameLocator('iframe[src*="view=terminal"]')
  const input = terminal.locator('#command')
  const nav = terminal.locator('.console nav')
  await input.evaluate(() => document.fonts.ready.then(() => true))
  const initialHeight = (await bounds(nav)).height
  for (const command of ['projects', 'stack', 'experience', 'help', 'experience']) {
    await input.fill(command)
    await input.press('Enter')
  }
  assert(await terminal.locator('.output').evaluate((el) => el.scrollHeight > el.clientHeight))
  assert.equal((await bounds(nav)).height, initialHeight)
  for (const [width, height] of [
    [1366, 850],
    [360, 680],
    [360, 440],
  ]) {
    await p.setViewportSize({ width, height })
    assert(await nav.evaluate((el) => el.scrollHeight === el.clientHeight))
    const bar = await bounds(nav)
    const field = await bounds(input)
    assert(field.y + field.height <= bar.y, `Campo sobre os atalhos em ${width}×${height}`)
    assert(bar.y + bar.height <= height, `Atalhos fora da tela em ${width}×${height}`)
  }
  await nav.locator('[data-command="help"]').click()
  assert.match(await terminal.locator('.echo').last().innerText(), /help$/)
})

test('O Terminal acompanha o teclado virtual mesmo sem redimensionar a página', async (t) => {
  const p = await openPage(t, 360)
  await p.setViewportSize({ width: 360, height: 800 })
  await noWebGL(p)
  await serveSite(p)
  await p.goto(web + 'portfolio/')
  const pageColor = () =>
    p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  const originalColor = await pageColor()
  await p.locator('[data-wake]').tap()
  await p.locator('.shortcuts [data-open=terminal]').tap()
  const shell = p.locator('.workspace')
  const terminal = p.frameLocator('iframe[src*="view=terminal"]')
  const field = terminal.locator('#command')
  await field.tap()
  await field.fill('projects')
  const original = await bounds(shell)
  const shortcuts = terminal.locator('.console nav')
  const barColor = await shortcuts.evaluate((el) => getComputedStyle(el).backgroundColor)

  // Some mobile keyboards shrink and then pan only the visual viewport.
  for (const [event, height, top] of [
    ['resize', 450, 0],
    ['scroll', 450, 125],
    ['resize', 305, 0],
    // The visible area can also grow before 100dvh catches up.
    ['resize', 830, 0],
    ['resize', 800, 0],
  ] as const) {
    await p.evaluate(
      ({ event, height, top }) => {
        Object.defineProperties(window.visualViewport, {
          height: { configurable: true, value: height },
          offsetTop: { configurable: true, value: top },
        })
        window.visualViewport!.dispatchEvent(new Event(event))
      },
      { event, height, top }
    )
    const input = await bounds(field)
    const bar = await bounds(shortcuts)
    assert(input.y >= top && input.y + input.height <= top + height, 'Campo fora da área visível')
    assert.equal(bar.y + bar.height, top + height, 'Atalhos fora da borda visível')
    assert.equal((await bounds(shell)).y, top)
    assert.equal(await pageColor(), barColor)
    assert.equal(
      await shell.evaluate((el) => getComputedStyle(el, '::backdrop').backgroundColor),
      barColor
    )
  }
  assert.deepEqual(await bounds(shell), original)
  assert.equal(await field.inputValue(), 'projects')
  assert(await field.evaluate((el) => el === document.activeElement))
  await shell.locator('[data-control=exit]').tap()
  assert.equal(await pageColor(), originalColor)
})

test('O tema fica ao lado do idioma e a barra mantém apenas abrir e inclinar', async (t) => {
  for (const width of [1366, 320]) {
    const page = await openPage(t, width)
    const mobile = width === 320
    await page.goto(portable + (mobile ? '?lang=en' : '?lang=pt'))
    const canvas = page.locator('.machine canvas')
    const bar = page.locator('.machine figcaption')
    const tilt = bar.locator('[data-mechanism]')
    const theme = page.locator('.topbar [data-light]')
    const language = page.locator('.topbar [data-lang]')
    assert.equal(await page.locator('[data-light]').count(), 1)
    assert.equal(await page.locator('.topbar [data-light] + [data-lang]').count(), 1)
    assert.equal(await theme.getAttribute('aria-label'), mobile ? 'Dark mode' : 'Modo escuro')
    assert.equal(await theme.innerText(), '')
    assert.equal(await theme.locator('svg:visible').count(), 1)
    const left = await bounds(theme)
    const right = await bounds(language)
    assert(left.x + left.width <= right.x && right.x + right.width <= width)
    assert.equal(left.y + left.height / 2, right.y + right.height / 2)
    assert.equal(await bar.locator('button').count(), 2)
    assert.equal(await bar.locator('[data-wake] + [data-mechanism]').count(), 1)
    await page.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
    if (!(await canvas.getAttribute('data-render'))) return t.skip('WebGL 2 indisponível')

    assert.equal(await page.locator('.machine [data-turn]').count(), 0)
    assert.equal(await tilt.innerText(), '')
    assert.equal(await tilt.getAttribute('aria-label'), mobile ? 'Tilt' : 'Inclinar')
    assert(await tilt.locator('svg').isVisible())

    if (mobile) await tilt.tap()
    else {
      await bar.locator('[data-wake]').press('Tab')
      assert(await tilt.evaluate((el) => document.activeElement === el))
      await tilt.press('Enter')
    }
    assert.equal(await tilt.getAttribute('aria-pressed'), 'true')
    await theme.click()
    assert(await page.locator('html.night-mode').count())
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
      const bar = await bounds(page.locator('.machine figcaption'))
      const projects = await bounds(page.locator('#projetos'))
      const bottom = bar.y + bar.height
      assert(Math.abs(projects.y - bottom - 24) < 1)
      if (height > width) assert(Math.abs(height - bottom - 24) < 1)
      else assert(bottom > height)
    }
  }
})

test('A barra do navegador pode recolher sem deslocar o topo ou redimensionar o computador', async (t) => {
  const p = await openPage(t, 360, { isMobile: true })
  await p.setViewportSize({ width: 360, height: 720 })
  await p.goto(portable)
  await p.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
  await p.evaluate(() => document.fonts.ready)
  const layout = () =>
    p.locator('.layer-hero h1, .machine canvas, .machine figcaption').evaluateAll((items) =>
      items.map((el) => {
        const { top, width, height } = el.getBoundingClientRect()
        return [top + scrollY, width, height]
      })
    )
  const initial = await layout()
  const session = await p.context().newCDPSession(p)
  await p.evaluate(() => scrollTo({ top: 120, behavior: 'instant' }))
  await p.setViewportSize({ width: 360, height: 800 })
  await session.send('Emulation.setSmallViewportHeightDifferenceOverride', { difference: 80 })
  assert.deepEqual(await layout(), initial)
})

test('O toque vertical sobre o computador rola a página e o horizontal gira o modelo', async (t) => {
  const p = await openPage(t, 360, { isMobile: true, deviceScaleFactor: 2 })
  // Read the rendered pixels directly: the compositor can round the shadow
  // differently after a scroll, even without a new WebGL draw call.
  await p.addInitScript(preserveWebGLBuffer)
  await p.goto(portable)
  const canvas = p.locator('.machine canvas')
  await p.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
  if (!(await canvas.getAttribute('data-render'))) return t.skip('WebGL 2 indisponível')
  await p.evaluate(() => document.fonts.ready)
  const session = await p.context().newCDPSession(p)
  async function swipe(dx: number, dy: number) {
    const rect = await bounds(canvas)
    const x = rect.x + rect.width / 2
    const y = rect.y + rect.height / 2
    for (const step of [0, 0.08, 0.25, 0.5, 1]) {
      await session.send('Input.dispatchTouchEvent', {
        type: step ? 'touchMove' : 'touchStart',
        touchPoints: [{ x: x + dx * step, y: y + dy * step }],
      })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const frame = () => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL())
  const position = await bounds(canvas)
  const initial = await frame()
  await p.evaluate(() => scrollTo({ top: 70, behavior: 'instant' }))
  await swipe(3, 120)
  await p.waitForFunction(() => scrollY === 0)
  assert.deepEqual(await bounds(canvas), position)
  assert.ok(initial === await frame(), 'O computador se moveu ao rolar')
  await swipe(-100, 3)
  await p.evaluate(() => new Promise(requestAnimationFrame))
  assert.ok(initial !== await frame(), 'O giro horizontal não respondeu')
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
    (el: HTMLCanvasElement) =>
      new Promise<string>((resolve) => {
        const gl = el.getContext('webgl2')
        const ext = gl?.getExtension('WEBGL_lose_context')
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
  const gl = await canvas.evaluateHandle((el: HTMLCanvasElement) => el.getContext('webgl2')!)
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
        (el: HTMLCanvasElement, ctx) => el.getContext('webgl2') === ctx && !ctx.isContextLost(),
        gl
      )
    )
    assert.equal(await tilt.getAttribute('aria-pressed'), 'true')
    assert(await p.locator('html.night-mode').count())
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
  async function checkIcons() {
    const icons = await p
      .locator('link[rel$="icon"]')
      .evaluateAll((links: HTMLLinkElement[]) => links.map((link) => link.href))
    assert.deepEqual(icons, [site + 'assets/favicon.svg', site + 'assets/site-icon.png'])
  }
  const response = await p.goto(site)
  assert(response)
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
  assert.match((await language.getAttribute('aria-label')) ?? '', /^EN\b/)
  await language.tap()
  await p.waitForURL(site + 'en/**')
  assert.match((await language.getAttribute('aria-label')) ?? '', /^PT\b/)
  const theme = p.locator('.topbar [data-light]')
  await theme.tap()
  assert.equal(await theme.getAttribute('aria-label'), 'Light mode')
  assert(await p.locator('html.night-mode').count())
  await checkIcons()
  assert.equal(await p.locator('html').getAttribute('lang'), 'en')
  assert.equal(await p.locator('[property="og:locale"]').getAttribute('content'), 'en_US')
  assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), data.siteUrl + 'en/')
  assert.equal(await p.locator('[property="og:url"]').getAttribute('content'), data.siteUrl + 'en/')
  assert.equal(
    JSON.parse((await p.locator('[type="application/ld+json"]').textContent()) ?? '').url,
    data.siteUrl + 'en/'
  )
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
  assert.equal(await theme.getAttribute('aria-label'), 'Modo claro')
  await theme.tap()
  assert.equal(await p.locator('html.night-mode').count(), 0)
  assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), data.siteUrl)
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
  assert(en)
  const html = await en.text()
  assert.match(html, /<html lang="en"/)
  assert.match(html, /property="og:locale" content="en_US"/)
  await language.tap()
  assert.equal(new URL(p.url()).pathname, '/portfolio/')
  await checkIcons()
})

test('API e Terminal publicados dispensam o Three.js e a API direta mantém Voltar', async (t) => {
  const p = await openPage(t)
  const requests = await serveSite(p)
  await p.goto(web + 'portfolio/en/?view=api#perfil')
  await p.locator('.api-side a[href="#projetos"]').click()
  assert(await p.getByRole('button', { name: /Search (Ctrl|⌘) K/ }).isVisible())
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
  assert(await p.getByRole('button', { name: /^clear\b/i }).isVisible())
  assert.ok(!requests.some((file) => file.includes('/scene-') || file.endsWith('.webp')))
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
      const c = document.querySelector<HTMLCanvasElement>('#contato canvas')!
      return c.width === innerWidth && c.height === c.clientHeight
    })
  }
  await p.evaluate(() => document.fonts.ready)
  await ready()
  const day = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL())
  await footer.locator('.to-top').click()
  await p.waitForFunction(() => scrollY === 0)
  await p.locator('[data-light]').click()
  await footer.scrollIntoViewIfNeeded()
  await p.waitForFunction(
    (before) =>
      document.querySelector<HTMLCanvasElement>('#contato canvas')!.toDataURL() !== before,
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
  const sky = (selector: string) =>
    p.locator(selector).evaluate((c: HTMLCanvasElement) => {
      const [r, g, b] = c.getContext('2d')!.getImageData(c.width / 2, c.height / 5, 1, 1).data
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

test('A página já chega no tema salvo e mantém o mesmo HTML até o 3D ficar pronto', async (t) => {
  for (const [lang, theme, width, height, background] of [
    ['pt', 'dark', 412, 914, 'rgb(16, 22, 34)'],
    ['en', 'light', 1366, 850, 'rgb(245, 247, 250)'],
  ] as const) {
    const page = await openPage(t, width, {
      viewport: { width, height },
      isMobile: width < 600,
      reducedMotion: 'no-preference',
    })
    await page.addInitScript((value) => localStorage.setItem('camadas.theme', value), theme)
    const requests = await serveSite(page)
    const main = Promise.withResolvers<void>()
    const scene = Promise.withResolvers<void>()
    for (const [pattern, gate] of [
      ['main-*.js', main],
      ['scene-*.js', scene],
    ] as const) {
      await page.route('**/assets/' + pattern, async (route) => {
        await gate.promise
        await route.fallback()
      })
    }
    const preview = page.locator('.monitor-preview')
    const canvas = page.locator('.machine canvas')
    const heading = page.locator('.layer-hero h1')
    try {
      await page.goto(web + 'portfolio/' + (lang === 'en' ? 'en/' : ''), { waitUntil: 'commit' })
      // Computed colors alone can pass while a blocking stylesheet leaves the viewport white.
      await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length)
      assert(!requests.some((file) => file.endsWith('.css')))
      const color = (selector: string) =>
        page.locator(selector).evaluate((el) => getComputedStyle(el).backgroundColor)
      assert.equal(await color('html'), background)
      await page.locator('.monitor-preview[data-ready]').waitFor()
      await heading.waitFor()
      await page.evaluate(() => document.fonts.ready)
      const title = await heading.elementHandle()
      assert.equal(
        await page.locator('#projetos h2').innerText(),
        lang === 'pt' ? 'Projetos' : 'Projects'
      )
      assert.equal(
        await page.locator('.career-path details').count(),
        data.experience.flatMap((job) => job.positions).length
      )
      assert.equal(await color('body'), background)
      assert.equal(await page.locator('#portfolio button:enabled').count(), 0)
      assert.equal(
        await page.locator('[data-light]').getAttribute('aria-label'),
        theme === 'dark' ? 'Modo claro' : 'Dark mode'
      )
      const rect = await bounds(canvas)
      assert.deepEqual(await bounds(preview), rect)
      const posters = [...new Set(requests.filter((name) => name.endsWith('.webp')))]
      assert.equal(posters.length, 1)
      assert.ok(posters[0].startsWith(`assets/monitor-${lang}-${theme}-`))

      main.resolve()
      await page.locator('[data-wake]:enabled').waitFor()
      assert(await heading.evaluate((el, original) => el === original, title))
      assert.deepEqual(await bounds(preview), rect)
      assert.equal(await page.evaluate(() => document.body.getAnimations().length), 0)
      assert.equal(await page.locator('[data-pending]').count(), 0)
      assert(await page.locator('[data-mechanism]').isDisabled())
      scene.resolve()
      await page.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
      await preview.waitFor({ state: 'detached' })
      if (await canvas.getAttribute('data-render')) assert.deepEqual(await bounds(canvas), rect)
    } finally {
      main.resolve()
      scene.resolve()
    }
  }
})

test('Sem acesso ao armazenamento, os links de projetos e o tema continuam funcionando', async (t) => {
  const page = await openPage(t)
  await serveSite(page)
  await noWebGL(page)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage blocked', 'SecurityError')
      },
    })
  })
  await page.goto(web + 'portfolio/')
  await page.locator('.machine.no-gl').waitFor()
  assert.equal(await page.locator('.monitor-preview').count(), 0)
  await page.locator('[data-light]').click()
  assert(await page.locator('html.night-mode').count())
  if (data.projects.length) {
    const link = page.locator('[data-project]').first()
    const address = await link.getAttribute('href')
    await link.click()
    assert.equal(await page.locator('dialog[open] .action').getAttribute('href'), address)
  }
})

test('O HTML publicado inclui o perfil, as duas traduções e as URLs do sitemap sem JavaScript', async (t) => {
  const p = await browser.newPage({ javaScriptEnabled: false })
  t.after(() => p.close())
  await serveSite(p)
  const file = (name: string) => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8')
  assert.ok(file('robots.txt').includes('Sitemap: ' + data.siteUrl + 'sitemap.xml'))
  const sitemap = file('sitemap.xml')
  const urls = { 'pt-BR': data.siteUrl, en: data.siteUrl + 'en/', 'x-default': data.siteUrl }
  for (const lang of ['pt-BR', 'en'] as const) {
    await p.goto(web + 'portfolio/' + (lang === 'en' ? 'en/' : ''))
    assert.ok(sitemap.includes('<loc>' + urls[lang] + '</loc>'))
    assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), urls[lang])
    for (const [code, url] of Object.entries(urls)) {
      assert.equal(await p.locator(`link[hreflang="${code}"]`).getAttribute('href'), url)
    }
    const person = JSON.parse((await p.locator('[type="application/ld+json"]').textContent()) ?? '')
    assert.equal(person['@type'], 'Person')
    assert.equal(person.url, urls[lang])
    assert.equal(person.name, data.profile.name)
    assert.equal(
      await p.locator('meta[name="twitter:title"]').getAttribute('content'),
      await p.title()
    )
    assert.equal(
      await p.locator('meta[property="og:image"]').getAttribute('content'),
      data.siteUrl + 'assets/site-icon.png'
    )
    assert.equal(await p.locator('main li a').count(), data.projects.length)
    assert(await p.locator('.layer-hero h1').isVisible())
    assert(await p.locator('.monitor-preview').isVisible())
    assert.equal(await p.locator('.monitor-preview').evaluate((el) => getComputedStyle(el).opacity), '1')
    assert.equal(await p.locator('.camadas button:visible').count(), 0)
    assert(await p.locator('.machine figcaption').isHidden())
  }
})

test('Voltar e recarregar a raiz mantém a página em português', async (t) => {
  const p = await openPage(t)
  await noWebGL(p)
  await serveSite(p)
  await p.goto(web + 'portfolio/')
  await p.locator('[data-lang]').click()
  await p.goBack()
  await p.reload()
  assert.equal(await p.locator('#projetos h2').innerText(), 'Projetos')
  assert.equal(await p.locator('html').getAttribute('lang'), 'pt-BR')
})

test('A tecnologia acompanha a URL ao compartilhar, traduzir, voltar e limpar filtros', async (t) => {
  if (!data.projects.length) return t.skip('Sem projetos')
  const p = await openPage(t)
  await serveSite(p)
  await p.goto(web + 'portfolio/?view=api&lang=pt#projetos')
  const filter = p.locator('.params button').nth(1)
  const tech = await filter.getAttribute('data-tech')
  await filter.click()
  assert.equal(new URL(p.url()).searchParams.get('tech'), tech)
  await p.locator('.api-bar [data-lang]').click()
  await p.waitForURL('**/en/**')
  assert.equal(await filter.getAttribute('aria-pressed'), 'true')
  await p.locator('pre code a').first().click()
  await p.locator('.params').waitFor({ state: 'detached' })
  await p.goBack()
  assert.equal(await filter.getAttribute('aria-pressed'), 'true')
  await p.locator('[data-tech=""]').click()
  assert.equal(new URL(p.url()).searchParams.has('tech'), false)
  await p.reload()
  await p.locator('.params').waitFor()
  assert.equal(await p.locator('pre code a').count(), data.projects.length)
})

test('Consulta pendente bloqueia filtros e o novo recurso recebe foco por teclado', async (t) => {
  const p = await openPage(t)
  await serveSite(p)
  await p.goto(web + 'portfolio/?view=api#projetos')
  const select = p.locator('.endpoint select')
  await select.selectOption('perfil')
  assert.equal(await p.locator('[data-tech]:enabled').count(), 0)
  assert.equal(await select.inputValue(), 'perfil')
  await p.locator('#run').press('Enter')
  await p.locator('main h1:focus').waitFor()
  assert.equal(await select.inputValue(), 'perfil')
  await p.keyboard.press('Tab')
  assert(await select.evaluate((el) => document.activeElement === el))
  await p.keyboard.press('Control+k')
  const term = p.getByRole('combobox', { name: 'Buscar' })
  await term.fill('/v1/projects')
  await term.press('Enter')
  await p.locator('main h1:focus').waitFor()
  assert.equal(await select.inputValue(), 'projetos')
  assert(await p.locator('[data-tech=""]').isEnabled())
})

test('GET e Executar ficam em uma linha mesmo em rotas longas', async (t) => {
  if (!data.projects.length) return t.skip('Sem projetos')
  const p = await openPage(t, 360)
  await serveSite(p)
  const longest = data.projects.reduce((a, b) => (a.id.length > b.id.length ? a : b))
  await p.goto(web + 'portfolio/?view=api#' + longest.id)
  const method = p.locator('.endpoint > span')
  await method.waitFor()
  await p.evaluate(() => document.fonts.ready)
  for (const width of [320, 360, 390, 430, 480, 620, 621, 630, 650]) {
    await p.setViewportSize({ width, height: 800 })
    assert(
      await method.evaluate((el) => el.clientHeight < 2 * parseFloat(getComputedStyle(el).fontSize))
    )
    const lines = await p.locator('#run').evaluate((button) => {
      const range = document.createRange()
      if (!button.lastChild) throw new Error('Missing button label')
      range.selectNodeContents(button.lastChild)
      return range.getClientRects().length
    })
    assert.equal(lines, 1, `Executar em ${width}px`)
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
})

test('Os atalhos da prévia respondem antes do 3D, que inicia automaticamente', async (t) => {
  for (const [width, height] of [[412, 914], [1366, 850]]) {
    const page = await openPage(t, width, { viewport: { width, height } })
    const requests = await serveSite(page)
    const gate = Promise.withResolvers<void>()
    await page.route('**/assets/scene-*.js', async (route) => {
      await gate.promise
      await route.fallback()
    })
    try {
      await page.goto(web + 'portfolio/')
      await page.evaluate(() => document.fonts.ready)
      await page.locator('.monitor-preview[data-ready]').waitFor()
      const poster = await bounds(page.locator('.monitor-preview'))
      const scale = Math.min(poster.width / 730, poster.height / 640)
      for (const [name, y, selector] of [
        ['api', 109, '.endpoint'],
        ['terminal', 202, '#command'],
      ] as const) {
        // Hit the icon in the baked image, independently of the link's bounding box.
        const x = poster.x + (poster.width - 730 * scale) / 2 + 155 * scale
        const top = poster.y + (poster.height - 640 * scale) / 2 + y * scale
        if (width < 600) await page.touchscreen.tap(x, top)
        else await page.mouse.click(x, top)
        await page.frameLocator('iframe[src*="view=' + name + '"]').locator(selector).waitFor()
        await page.locator('[data-control=exit]').click()
      }
      await page.locator('[data-light]').click()
      await page.locator('[data-lang]').click()
      await page.locator('.monitor-preview[data-ready]').waitFor()
      await page.locator('[data-preview=terminal]').press('Enter')
      await page.frameLocator('iframe[src*="view=terminal"]').locator('#command').waitFor()
      // Keep the dialog open until the launcher that opened it disappears.
      assert(requests.some((file) => file.endsWith('.webp') && file.includes('monitor-en-dark')))
    } finally {
      gate.resolve()
    }
    await page.locator('.machine.no-gl,.machine canvas[data-render="3d"]').first().waitFor()
    assert(await page.locator('.app-links').isHidden())
    await page.frameLocator('iframe[src*="view=terminal"]').locator('#command').press('Escape')
    await page.locator('.shortcuts [data-open=terminal]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('[data-wake]:focus').waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), 'en')
    assert(await page.locator('html.night-mode').count())
  }
})

async function holdAsset(page: Page, pattern: string) {
  const gate = Promise.withResolvers<void>()
  await page.route('**/assets/' + pattern, async (route) => {
    await gate.promise
    await route.fallback()
  })
  return gate
}

async function waitForFirstFrame(page: Page) {
  if (await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    const canvas = page.locator('.machine canvas[data-render="3d"]')
    await canvas.waitFor()
    assert.equal(await canvas.evaluate((el) => getComputedStyle(el).opacity), '0')
  }
}

async function pressPreview(target: Locator, session?: CDPSession) {
  const rect = await bounds(target)
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height / 2
  const { mouse } = target.page()
  if (session) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  } else {
    await mouse.move(x, y)
    await mouse.down()
  }
  return async () => {
    assert.deepEqual(await bounds(target), rect)
    if (session) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await mouse.up()
  }
}

test('O atalho pressionado continua no lugar até o clique ou o fim do toque', async (t) => {
  for (const touch of [false, true]) {
    const page = await openPage(t, touch ? 412 : 1366, { isMobile: touch })
    const session = touch ? await page.context().newCDPSession(page) : undefined
    await serveSite(page)
    const image = await holdAsset(page, '*.webp')
    const scene = await holdAsset(page, 'scene-*.js')
    try {
      await page.goto(web + 'portfolio/', { waitUntil: 'domcontentloaded' })
      await page.locator('[data-wake]:enabled').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const loading = page.locator('.monitor-loading')
      await loading.waitFor()
      assert.equal(await loading.innerText(), 'Iniciando…')
      assert.equal(await loading.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
      assert(await page.locator('.app-links').isHidden())
      assert(await page.locator('.machine canvas').isHidden())
      const stage = page.locator('.monitor-stage')
      const initial = await bounds(stage)
      image.resolve()
      await page.locator('.monitor-preview[data-ready]').waitFor()
      assert(await loading.isHidden())
      assert.deepEqual(await bounds(stage), initial)
      assert(await page.locator('.machine canvas').isVisible())
      const api = page.locator('[data-preview=api]')
      assert(await api.locator('svg').isHidden())
      const releaseAPI = await pressPreview(api, session)
      await releaseAPI()
      await page.frameLocator('iframe[src*="view=api"]').locator('.endpoint').waitFor()
      await page.locator('[data-control=exit]').click()

      // A cancelled gesture must not start an app or leave the preview locked.
      const terminal = page.locator('[data-preview=terminal]')
      if (session) {
        await pressPreview(terminal, session)
        await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
        assert(await page.locator('.workspace').isHidden())
      }
      const releaseTerminal = await pressPreview(terminal, session)
      scene.resolve()
      await waitForFirstFrame(page)
      await releaseTerminal()
      await page.frameLocator('iframe[src*="view=terminal"]').locator('#command').waitFor()
      await page.locator('.app-links').waitFor({ state: 'hidden' })
      assert.equal(await page.locator('.machine canvas').evaluate((el) => getComputedStyle(el).opacity), '1')
    } finally {
      image.resolve()
      scene.resolve()
    }
  }
})

test('A transição para o 3D mantém cliques e toques no monitor sem ativar arrastes', async (t) => {
  for (const gesture of ['click', 'touch', 'drag']) {
    const touch = gesture === 'touch'
    const page = await openPage(t, touch ? 390 : 1366, { isMobile: touch })
    const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
    if (!webgl) return t.skip('WebGL 2 indisponível')
    await serveSite(page)
    const scene = await holdAsset(page, 'scene-*.js')
    try {
      await page.goto(web + 'portfolio/', { waitUntil: 'domcontentloaded' })
      await page.locator('.monitor-preview[data-ready]').waitFor()
      await page.locator('[data-wake]:enabled').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const session = touch ? await page.context().newCDPSession(page) : undefined
      const canvas = page.locator('.machine canvas')
      const release = await pressPreview(canvas, session)
      scene.resolve()
      await page.locator('.machine canvas[data-render="3d"]').waitFor()
      if (gesture === 'drag') {
        const rect = await bounds(canvas)
        await page.mouse.move(rect.x + rect.width * 0.7, rect.y + rect.height / 2)
      }
      await release()
      await page.locator('.app-links').waitFor({ state: 'hidden' })
      if (gesture === 'drag') {
        assert(await page.locator('.workspace').isHidden())
        await canvas.click()
      }
      await page.locator('.workspace[open] .shortcuts').waitFor()
      await page.locator('[data-control=exit]').click()
    } finally {
      scene.resolve()
    }
  }
})

async function disableCanvas2D(page: Page) {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        if (args[0] !== '2d') return Reflect.apply(target, canvas, args)
        // The footer uses a mounted canvas. Wait for the desktop artwork to fail.
        if (!canvas.isConnected) document.documentElement.dataset.artFailed = ''
        return null
      },
    })
  })
}

test('A falha do Canvas 2D preserva o atalho pressionado até o toque abrir o Terminal', async (t) => {
  const page = await openPage(t, 390, { isMobile: true })
  const session = await page.context().newCDPSession(page)
  await serveSite(page)
  await disableCanvas2D(page)
  const scene = await holdAsset(page, 'scene-*.js')
  try {
    await page.goto(web + 'portfolio/', { waitUntil: 'domcontentloaded' })
    await page.locator('.monitor-preview[data-ready]').waitFor()
    await page.locator('[data-wake]:enabled').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const release = await pressPreview(page.locator('[data-preview=terminal]'), session)
    scene.resolve()
    await page.locator('html[data-art-failed]').waitFor()
    await release()
    await page.locator('#command').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('view'), 'terminal')
  } finally {
    scene.resolve()
  }
})

test('O alvo do toque permanece até o clique, mesmo com um quadro após pointerup', async (t) => {
  const page = await openPage(t, 412, { isMobile: true })
  await serveSite(page)
  const scene = await holdAsset(page, 'scene-*.js')
  try {
    await page.goto(web + 'portfolio/', { waitUntil: 'domcontentloaded' })
    await page.locator('.monitor-preview[data-ready]').waitFor()
    await page.locator('[data-wake]:enabled').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const link = page.locator('[data-preview=api]')
    const { x, y, width, height } = await bounds(link)
    const point = { clientX: x + width / 2, clientY: y + height / 2 }
    const touch = { ...point, pointerId: 2, pointerType: 'touch', button: 0, isPrimary: true }
    await link.dispatchEvent('pointerdown', touch)
    scene.resolve()
    await waitForFirstFrame(page)
    await link.dispatchEvent('pointerup', touch)
    // Force the order that intermittently occurs with native touch input.
    await page.evaluate(async () => {
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    })
    assert.deepEqual(await bounds(link), { x, y, width, height })
    await page.evaluate((point) => {
      const target = document.elementFromPoint(point.clientX, point.clientY)
      target?.dispatchEvent(new MouseEvent('click', { ...point, bubbles: true, cancelable: true }))
    }, point)
    await page.frameLocator('iframe[src*="view=api"]').locator('.endpoint').waitFor()
  } finally {
    scene.resolve()
  }
})

test('O botão do meio mantém a navegação nativa do Terminal quando o 3D chega', async (t) => {
  const page = await openPage(t)
  await serveSite(page)
  const scene = await holdAsset(page, 'scene-*.js')
  try {
    await page.goto(web + 'portfolio/', { waitUntil: 'domcontentloaded' })
    await page.locator('.monitor-preview[data-ready]').waitFor()
    await page.locator('[data-wake]:enabled').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const link = page.locator('[data-preview=terminal]')
    // Record the native target before suppressing navigation to the mock host.
    await page.evaluate(() => {
      window.addEventListener('auxclick', (event) => {
        if (event.button === 1 && !event.defaultPrevented && event.target instanceof Element)
          event.target.closest('a')?.setAttribute('data-aux-target', '')
        event.preventDefault()
      }, { once: true })
    })
    const rect = await bounds(link)
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await page.mouse.down({ button: 'middle' })
    scene.resolve()
    await waitForFirstFrame(page)
    assert.deepEqual(await bounds(link), rect)
    await page.mouse.up({ button: 'middle' })
    assert.equal(await link.getAttribute('data-aux-target'), '')
    assert(await page.locator('.workspace').isHidden())
    await page.locator('.app-links').waitFor({ state: 'hidden' })
  } finally {
    scene.resolve()
  }
})

test('Ao fechar a prévia em tela baixa, o foco retorna a um botão visível', async (t) => {
  for (const [width, height] of [[1280, 400], [768, 360], [320, 480]]) {
    const page = await openPage(t, width, { viewport: { width, height } })
    if (width === 768) await noWebGL(page)
    await serveSite(page)
    const scene = Promise.withResolvers<void>()
    await page.route('**/assets/scene-*.js', async (route) => {
      await scene.promise
      await route.fallback()
    })
    const wake = page.locator('[data-wake]')
    try {
      await page.goto(web + 'portfolio/')
      await page.locator('.monitor-preview[data-ready]').waitFor()
      await page.locator('[data-preview=api]').focus()
      await page.keyboard.press('Tab')
      await page.locator('[data-preview=terminal]:focus').waitFor()
      assert((await bounds(wake)).y > height, 'O botão deve começar fora da tela')
      await page.keyboard.press('Enter')
      await page.frameLocator('iframe').locator('#command').waitFor()
    } finally {
      scene.resolve()
    }
    await page.locator('.app-links').waitFor({ state: 'hidden' })
    await page.frameLocator('iframe').locator('#command').press('Escape')
    await page.locator('.shortcuts [data-open=terminal]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('[data-wake]:focus').waitFor()
    const button = await bounds(wake)
    assert(button.y >= 0 && button.y + button.height <= height, `Foco fora de ${width}×${height}`)
  }
})

test('A falha da imagem mantém o indicador até o monitor 2D ou 3D ficar pronto', async (t) => {
  for (const fallback of [false, true]) {
    const page = await openPage(t, 360, { isMobile: true, reducedMotion: 'no-preference' })
    if (fallback) await noWebGL(page)
    const requests = await serveSite(page, (file) => file.endsWith('.webp'))
    const scene = await holdAsset(page, 'scene-*.js')
    const loading = page.locator('.monitor-loading')
    try {
      await page.goto(web + 'portfolio/en/')
      assert(requests.some((file) => file.endsWith('.webp')))
      await loading.waitFor()
      assert.equal(await loading.innerText(), 'Starting up…')
      assert(await loading.evaluate((el) => el.getAnimations({ subtree: true }).length > 0))
      assert(await page.locator('.app-links').isHidden())
    } finally {
      scene.resolve()
    }
    await page.locator('.monitor-preview').waitFor({ state: 'detached' })
    assert(await loading.isHidden())
    assert(await page.locator('.app-links').isHidden())
    assert(await page.locator('.machine canvas').isVisible())
  }
})

test('A chegada do módulo ou da fonte não desfaz a rolagem depois de Projetos', async (t) => {
  for (const late of ['main-*.js', 'manrope-*.woff2']) {
    const page = await openPage(t)
    await noWebGL(page)
    await serveSite(page)
    const gate = Promise.withResolvers<void>()
    await page.route('**/assets/' + late, async (route) => {
      await gate.promise
      await route.fallback()
    })
    const initialHash = late.endsWith('.woff2') ? '#projetos' : ''
    try {
      await page.goto(web + 'portfolio/' + initialHash, { waitUntil: 'domcontentloaded' })
      if (!initialHash) await page.locator('.choices a[href="#projetos"]').click()
      await page.waitForFunction(() =>
        Math.abs(document.getElementById('projetos')!.getBoundingClientRect().top - 24) < 2
      )
      await page.mouse.wheel(0, 430)
      await page.waitForFunction(() => document.getElementById('projetos')!.getBoundingClientRect().top < -300)
    } finally {
      gate.resolve()
    }
    await page.locator('[data-wake]:enabled').waitFor()
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
    })
    assert((await bounds(page.locator('#projetos'))).y < -250, late)
  }
})

test('Esc minimiza o programa enquanto o módulo principal está pendente ou falhou', async (t) => {
  const page = await openPage(t)
  await noWebGL(page)
  await serveSite(page)
  await page.goto(web + 'portfolio/')
  const gate = Promise.withResolvers<void>()
  await page.route('**/assets/main-*.js', async (route) => {
    await gate.promise
    await route.abort()
  })
  const frame = page.frameLocator('iframe[src*="view=api"]')
  const trigger = page.locator('.shortcuts [data-open=api]')
  try {
    await page.locator('#projetos .route-link').click()
    await frame.locator('[data-back]').press('Escape')
    await trigger.waitFor()
  } finally {
    gate.resolve()
  }
  await trigger.click()
  await frame.locator('[data-retry]').press('Escape')
  await trigger.waitFor()
  assert(await page.locator('.application').isHidden())
})

test('O modo 2D preserva o título, a área do computador e a posição da barra', async (t) => {
  for (const [width, height] of [[412, 914], [1366, 850]]) {
    const page = await openPage(t, width, { viewport: { width, height } })
    await noWebGL(page)
    const requests = await serveSite(page)
    const gate = Promise.withResolvers<void>()
    await page.route('**/assets/scene-*.js', async (route) => {
      await gate.promise
      await route.fallback()
    })
    const layout = () =>
      page.locator('.layer-hero h1, .monitor-stage, .machine figcaption').evaluateAll((nodes) =>
        nodes.map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect()
          return [x, y, width, height]
        })
      )
    await page.goto(web + 'portfolio/')
    await page.evaluate(() => document.fonts.ready)
    const before = await layout()
    gate.resolve()
    await page.locator('.machine.no-gl').waitFor()
    assert.equal(before.length, 3)
    assert.deepEqual(await layout(), before)
    assert(!requests.some((file) => file.includes('jetbrains-mono')))
    const font = page.waitForRequest('**/assets/jetbrains-mono-*.woff2')
    await page.locator('.choices a[href="#projetos"]').click()
    await font
  }
})

test('Com o módulo principal indisponível, API e Terminal permitem voltar e tentar de novo', async (t) => {
  for (const [app, path, loading, retry, ready] of [
    ['api', '', 'Carregando API pessoal…', 'Tentar novamente', '.endpoint'],
    ['terminal', 'en/', 'Loading Terminal…', 'Try again', '#command'],
  ]) {
    const page = await openPage(t)
    const requests = await serveSite(page)
    const gate = Promise.withResolvers<void>()
    await page.route('**/assets/main-*.js', async (route) => {
      await gate.promise
      await route.abort()
    }, { times: 1 })

    try {
      await page.goto(web + 'portfolio/' + path + '?view=' + app, { waitUntil: 'commit' })
      const status = page.locator('.app-status [role=status]')
      await status.waitFor()
      assert.equal(await status.innerText(), loading)
      assert(await page.locator('.app-status .return-link').isVisible())
      assert(await page.locator('.layer-hero').isHidden())
    } finally {
      gate.resolve()
    }
    const button = page.getByRole('button', { name: retry })
    await button.waitFor()
    assert(await page.getByRole('alert').isVisible())
    assert(!requests.some((file) => file.includes('/scene-') || file.endsWith('.webp')))
    await button.click()
    await page.locator(ready).waitFor()
    assert.equal(await page.locator('.app-status').count(), 0)
  }
})

test('A entrada por idioma e filtro compartilhados exibe só os dados e a prévia corretos', async (t) => {
  if (!data.projects.length) return t.skip('Sem projetos')
  const kind = data.projects[0].kind
  for (const [from, to, lang] of [['', 'en/', 'en'], ['en/', '', 'pt']]) {
    const page = await openPage(t)
    const requests = await serveSite(page)
    const gate = Promise.withResolvers<void>()
    await page.route('**/assets/main-*.js', async (route) => {
      await gate.promise
      await route.fallback()
    })
    try {
      const suffix = '?kind=' + kind + '&ref=test#projetos'
      const base = web + 'portfolio/'
      await page.goto(base + from + suffix.replace('?', '?lang=' + lang + '&'), {
        waitUntil: 'commit',
      })
      await page.waitForURL(base + to + suffix, { waitUntil: 'commit' })
      await page.locator('.monitor-preview').waitFor()
      await page.locator('[data-kind="' + kind + '"][aria-pressed=true]').waitFor()
      assert.equal(await page.locator('#portfolio').getAttribute('data-language'), lang)
      assert.equal(
        await page.locator('[data-project]:visible').count(),
        data.projects.filter((item) => item.kind === kind).length
      )
      const posters = requests.filter((name) => name.endsWith('.webp'))
      assert(posters.length > 0 && posters.every((name) => name.includes('monitor-' + lang + '-')))
    } finally {
      gate.resolve()
    }
    await page.locator('[data-wake]:enabled').waitFor()
    assert.equal(await page.locator('[data-kind][aria-pressed=true]').getAttribute('data-kind'), kind)
  }
})

test('A home mantém os links e oferece recuperação se o módulo principal falhar', async (t) => {
  const page = await openPage(t, 412)
  await serveSite(page, (file) => file.startsWith('assets/main-') && file.endsWith('.js'))
  await page.goto(web + 'portfolio/')
  assert(await page.locator('.home-retry').isVisible())
  assert(await page.locator('.monitor-loading').isHidden())
  assert(await page.locator('.machine.links-only [data-preview=api] svg').isVisible())
  assert(await page.locator('.machine.links-only [data-preview=terminal] svg').isVisible())
  assert.equal(await page.locator('#portfolio button:enabled:not(.home-retry)').count(), 0)
  assert(await page.locator('.choices a[href="#projetos"]').isVisible())
  await page.locator('[data-preview=api]').click()
  await page.locator('.app-status [data-retry]').waitFor()
  await page.locator('.app-status .return-link').click()
  await page.locator('.layer-hero').waitFor()
})

test('API e Terminal mostram o carregamento localizado sem expor o perfil estático', async (t) => {
  for (const [app, path, message, ready] of [
    ['api', '', 'Carregando API pessoal…', '.endpoint'],
    ['terminal', 'en/', 'Loading Terminal…', '#command'],
  ]) {
    const p = await openPage(t)
    await serveSite(p)
    const gate = Promise.withResolvers<void>()
    await p.route(`**/assets/${app}-*.js`, async (route) => {
      await gate.promise
      await route.fallback()
    })
    try {
      await p.goto(web + 'portfolio/' + path + '?view=' + app, { waitUntil: 'domcontentloaded' })
      const loading = p.getByRole('status')
      await loading.waitFor()
      assert.equal(await loading.innerText(), message)
      assert.equal(await p.locator('.layer-hero:visible').count(), 0)
    } finally {
      gate.resolve()
    }
    await p.locator(ready).waitFor()
    assert.equal(await p.locator('.app-loading').count(), 0)
  }
})

test('O computador mantém Esc e permite repetir o carregamento de cada programa', async (t) => {
  const p = await openPage(t)
  await noWebGL(p)
  let blocked: string | null = null
  await serveSite(p, (file) => blocked !== null && file.startsWith('assets/' + blocked + '-'))
  await p.goto(web + 'portfolio/')
  for (const app of ['api', 'terminal']) {
    blocked = app
    const trigger = p.locator(`.shortcuts [data-open="${app}"]`)
    if (app === 'api') await p.locator('#projetos .route-link').click()
    else await trigger.click()
    const frame = p.frameLocator(`iframe[src*="view=${app}"]`)
    const retry = frame.locator('[data-retry]')
    await retry.press('Escape')
    await trigger.click()
    blocked = null
    await retry.click()
    await frame.locator(app === 'api' ? '.endpoint' : '#command').waitFor()
    await p.locator('[data-control=min]').click()
  }
})

test('Links diretos abrem API e Terminal mesmo sem desenho 2D', async (t) => {
  const p = await openPage(t, 360)
  await serveSite(p)
  await disableCanvas2D(p)
  const site = web + 'portfolio/en/'
  await p.goto(site)
  await p.locator('.machine.links-only .app-links a').first().waitFor()
  assert(await p.locator('.monitor-loading').isHidden())
  assert.equal(await p.locator('.app-links a:visible').count(), 2)
  assert(await p.locator('.machine figcaption').isHidden())
  await p.locator('.topbar [data-light]').tap()
  assert(await p.locator('html.night-mode').count())
  await p.locator('#projetos .route-link').click()
  assert.equal(await p.locator('.endpoint b').innerText(), '/v1/projects')
  await p.goto(site)
  await p.locator('.app-links a[href*="view=terminal"]').click()
  await p.locator('#command').fill('projects')
  await p.locator('#command').press('Enter')
  assert.match(await p.locator('.echo').last().innerText(), /projects$/)
})
