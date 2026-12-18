import { createContext } from './context.js'
import { metadata } from './metadata.js'
import { createUI } from './components/ui.js'
import { mountPortfolio, renderPortfolio } from './components/portfolio.js'
import { connectApp, desktop } from './computer/desktop.js'
import { desktopArt, screenAction } from './computer/wallpaper.js'
import './styles/base.css'
import './styles/api.css'
import './styles/portfolio.css'
import './styles/terminal.css'
import './styles/desktop.css'

function home(ui) {
  const { root, icon } = ui
  // Resolve both icons before language changes move the document between / and /en/.
  for (const link of document.head.querySelectorAll('link[rel$="icon"][href^="."]')) {
    link.setAttribute('href', link.href)
  }
  let night = ui.initialNight
  let workspace, scene, updateScreen
  let fallbackTargets = []
  const artwork = new Map()
  function getArt() {
    if (!artwork.has(night)) artwork.set(night, desktopArt(ui, night))
    return artwork.get(night).localize(ui)
  }
  function openDesktop(rect, action, hash) {
    if (canvas.hidden) return false
    try {
      workspace ??= desktop(ui, getArt)
      workspace.wake(rect, action, hash)
      return true
    } catch (error) {
      workspace?.destroy()
      workspace = undefined
      useLinks(error)
      return false
    }
  }
  const openRoute = (hash) => openDesktop(null, 'api', hash)
  mountPortfolio(ui)
  const figure = root.querySelector('.machine')
  const canvas = figure.querySelector('canvas')
  const btn = (q) => figure.querySelector(q)
  const mechanism = btn('[data-mechanism]')

  function useLinks(error) {
    console.warn('Desktop graphics unavailable', error)
    updateScreen = undefined
    canvas.hidden = btn('figcaption').hidden = true
    figure.classList.remove('no-gl')
    figure.classList.add('links-only')
    btn('.app-links').hidden = false
    for (const link of root.querySelectorAll('.route-link')) {
      link.removeAttribute('aria-haspopup')
      link.title = ui.labels.api
    }
  }

  function applyTheme(theme) {
    const { t } = ui
    document.body.classList.toggle('night-mode', night)
    theme.title = night ? t('Modo claro', 'Light mode') : t('Modo escuro', 'Dark mode')
    theme.setAttribute('aria-label', theme.title)
    theme.innerHTML = icon(night ? 'sun' : 'moon', 18)
    if (updateScreen) {
      try {
        updateScreen(getArt().screen)
      } catch (error) {
        useLinks(error)
      }
    }
  }

  function translate(next) {
    if (next.language !== ui.language) {
      workspace?.destroy()
      workspace = undefined
    }
    ui = next
    renderPortfolio(ui, openRoute)
    const { t, labels } = ui
    const name = t('Estúdio Linha', 'Line desktop')
    const open = t('Abrir computador', 'Open computer')
    const rotation = t(
      'Arraste ou use as setas para girar. Home restaura o ângulo.',
      'Drag or use the arrow keys to rotate. Home resets the angle.'
    )
    canvas.dataset.openLabel = open
    if (canvas.title) canvas.title = open
    canvas.setAttribute(
      'aria-label',
      figure.classList.contains('no-gl')
        ? open
        : `${name}. ${open}. ${labels.api}, Terminal. ${rotation}`
    )
    btn('[data-wake]').innerHTML = icon('pc', 18) + open
    mechanism.setAttribute('aria-label', t('Inclinar', 'Tilt'))
    const theme = root.querySelector('[data-light]')
    theme.onclick = toggleTheme
    applyTheme(theme)
  }
  translate(ui)

  function toggleTheme(event) {
    night = !night
    applyTheme(event.currentTarget)
    try {
      localStorage.setItem('camadas.theme', night ? 'dark' : 'light')
    } catch {}
  }
  function setTilt(tilted) {
    mechanism.setAttribute('aria-pressed', String(tilted))
    scene?.setState(tilted)
  }
  mechanism.onclick = () => setTilt(mechanism.getAttribute('aria-pressed') !== 'true')
  function activate(action) {
    scene?.press()
    openDesktop(scene?.screenRect() || figure.getBoundingClientRect(), action)
  }
  btn('[data-wake]').onclick = () => activate('desk')
  canvas.addEventListener('click', (e) => {
    if (e.detail === 0) return activate('desk')
    if (scene) return
    // Offsets are local to the canvas, even with the monitor's CSS perspective.
    const x = e.offsetX / canvas.clientWidth
    const y = e.offsetY / canvas.clientHeight
    activate(screenAction(fallbackTargets, x, y))
  })
  canvas.addEventListener('keydown', (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault()
      if (!e.repeat) activate('desk')
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) {
      e.preventDefault()
      if (e.key === 'Home') setTilt(false)
      scene?.move(e.key)
    }
  })
  // Give the content and controls a paint before drawing the wallpaper and starting WebGL.
  requestAnimationFrame(() => setTimeout(loadScene, 0))
  async function loadScene() {
    if (canvas.hidden) return
    const renderer = await import('./computer/scene.js').catch((error) => {
      console.warn('3D module unavailable', error)
    })
    if (canvas.hidden) return
    let art
    try {
      art = getArt()
      scene = renderer?.makeScene(canvas, art, activate, ui.reduced)
    } catch (error) {
      if (!art) return useLinks(error)
      console.warn('3D unavailable', error)
    }
    if (scene) {
      updateScreen = scene.setScreen
      mechanism.disabled = false
      return
    }
    mechanism.hidden = true
    figure.classList.add('no-gl')
    canvas.setAttribute('aria-label', canvas.dataset.openLabel)
    updateScreen = drawFallback
    try {
      drawFallback(art.screen)
    } catch (error) {
      useLinks(error)
    }
  }
  function drawFallback({ canvas: fallback, targets }) {
    fallbackTargets = targets
    canvas.width = fallback.width
    canvas.height = fallback.height
    const surface = canvas.getContext('2d')
    if (surface) surface.drawImage(fallback, 0, 0)
    else {
      // A canvas that already acquired WebGL cannot switch to a 2D context.
      canvas.style.backgroundImage = 'url(' + fallback.toDataURL() + ')'
      canvas.style.backgroundSize = 'cover'
    }
  }
  return translate
}

function updateMetadata({ language, profile, view, labels }) {
  const { lang, title, url, tags, person } = metadata(profile, language)
  document.documentElement.lang = lang
  const program = view === 'api' || view === 'terminal'
  document.title = program ? profile.name + ' · ' + labels[view] : title
  document.querySelector('link[rel=canonical]').href = url
  for (const [name, content] of Object.entries(tags)) {
    document.querySelector(`meta[name="${name}"],meta[property="${name}"]`).content = content
  }
  document.querySelector('script[type="application/ld+json"]').textContent = JSON.stringify(person)
  if (program) document.querySelector('meta[name=robots]').content = 'noindex,follow'
}

async function start() {
  let ui = createUI(createContext(window))
  const { root, modal, view } = ui
  const isApi = view === 'api'
  const isTerminal = view === 'terminal'
  document.body.className = isApi ? 'api' : isTerminal ? 'terminal' : 'camadas'
  updateMetadata(ui)
  let translate
  if (isApi || isTerminal) {
    connectApp(ui)
    const loading = ui.t('Carregando', 'Loading') + ' ' + ui.labels[view] + '…'
    root.innerHTML = `<main><h1 class="app-loading">
      ${ui.icon(isApi ? 'code' : 'terminal')}<span role="status">${loading}</span>
    </h1></main>`
    try {
      if (isApi) (await import('./eggs/api.js')).api(ui)
      else (await import('./eggs/terminal.js')).terminal(ui)
    } catch (error) {
      console.warn('Application unavailable', error)
      showAppError(ui)
      return
    }
  } else {
    translate = home(ui)
    window.addEventListener('popstate', () => switchLanguage(ui.fromHistory()))
  }

  function switchLanguage(context) {
    if (!context) return
    const focused = document.activeElement?.matches('[data-lang]')
    if (modal.open) modal.close()
    ui = createUI(context)
    updateMetadata(ui)
    translate(ui)
    if (focused) root.querySelector('[data-lang]').focus({ preventScroll: true })
  }

  document.addEventListener('click', (event) => {
    const el = event.target.closest('button,a')
    if (!el) return
    const data = el.dataset
    if ('lang' in data) return switchLanguage(ui.changeLanguage())
    const { labels, showDialog, socials, copyAddress, courses, openProject } = ui
    if ('project' in data) openProject(Number(data.project))
    if ('menu' in data)
      showDialog(
        `<h2 id="dialog-title">${labels.menu}</h2>${root.querySelector('nav').outerHTML}${socials()}`,
        'mobile-menu'
      )
    if ('email' in data) copyAddress(el)
    if ('credentials' in data)
      showDialog(`<h2 id="dialog-title">${labels.certificados}</h2>${courses()}`, 'credentials')
    if ('close' in data || el.matches('dialog a')) modal.close()
  })

  modal.addEventListener('click', (event) => {
    if (event.target !== modal) return
    const { left, right, top, bottom } = modal.getBoundingClientRect()
    if (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom
    )
      modal.close()
  })
  if (!isApi && !isTerminal && location.hash) {
    document.fonts.ready.then(() =>
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    )
  }
}

function showAppError({ root, t, embedded, returnLink, labels, view }) {
  root.innerHTML = `<main class="app-error">
    <h1>${labels[view]}</h1>
    <p role="alert">${t('Não foi possível carregar o programa.', 'The app could not be loaded.')}</p>
    <button class="action" data-retry>${t('Tentar novamente', 'Try again')}</button>
    ${embedded ? `<button data-back>${t('Voltar', 'Back')}</button>` : returnLink()}
  </main>`
  root.querySelector('[data-retry]').onclick = () => location.reload()
  if (embedded)
    root.querySelector('[data-back]').onclick = () => parent.postMessage('minimize', '*')
}

start()
