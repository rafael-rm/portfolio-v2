import { createContext } from './context.js'
import { createUI } from './components/ui.js'
import { mountPortfolio, renderPortfolio } from './components/portfolio.js'
import { connectApp, desktop } from './computer/desktop.js'
import { desktopArt } from './computer/wallpaper.js'
import './styles/base.css'
import './styles/api.css'
import './styles/portfolio.css'
import './styles/terminal.css'
import './styles/desktop.css'

function home(ui) {
  const { root, icon } = ui
  let night = ui.initialNight
  let workspace, scene, updateScreen
  const artwork = new Map()
  function getArt() {
    if (!artwork.has(night)) artwork.set(night, desktopArt(ui, night))
    return artwork.get(night).localize(ui)
  }
  function openDesktop(rect, action, hash) {
    workspace ??= desktop(ui, getArt)
    workspace.wake(rect, action, hash)
  }
  const openRoute = (hash) => openDesktop(null, 'api', hash)
  mountPortfolio(ui)
  const figure = root.querySelector('.machine')
  const canvas = figure.querySelector('canvas')
  const btn = (q) => figure.querySelector(q)
  const theme = btn('[data-light]')
  const mechanism = btn('[data-mechanism]')

  function applyTheme() {
    const { t } = ui
    document.body.classList.toggle('night-mode', night)
    theme.title = night ? t('Modo claro', 'Light mode') : t('Modo escuro', 'Dark mode')
    theme.setAttribute('aria-label', theme.title)
    theme.innerHTML = icon(night ? 'sun' : 'moon', 18)
    updateScreen?.(getArt().screen)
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
    applyTheme()
  }
  translate(ui)

  theme.onclick = () => {
    night = !night
    applyTheme()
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
    if (e.detail === 0 || !scene) activate('desk')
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
    try {
      const { makeScene } = await import('./computer/scene.js')
      scene = makeScene(canvas, getArt(), activate, ui.reduced)
    } catch (error) {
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
    drawFallback(getArt().screen)
  }
  function drawFallback({ canvas: fallback }) {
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
  document.documentElement.lang = language === 'en' ? 'en' : 'pt-BR'
  document.title =
    profile.name +
    ' · ' +
    (view === 'api' ? labels.api : view === 'terminal' ? labels.terminal : profile.role)
  document.querySelector('meta[name=description]').content = profile.intro
  document.querySelector('[property="og:title"]').content = document.title
  document.querySelector('[property="og:description"]').content = profile.intro
  document.querySelector('[property="og:locale"]').content = language === 'en' ? 'en_US' : 'pt_BR'
}

async function start() {
  let ui = createUI(createContext(window))
  const { root, modal, view } = ui
  const isApi = view === 'api'
  const isTerminal = view === 'terminal'
  document.body.className = isApi ? 'api' : isTerminal ? 'terminal' : 'camadas'
  updateMetadata(ui)
  let translate
  if (isApi) (await import('./eggs/api.js')).api(ui)
  else if (isTerminal) (await import('./eggs/terminal.js')).terminal(ui)
  else {
    translate = home(ui)
    window.addEventListener('popstate', () => switchLanguage(ui.fromHistory()))
  }
  connectApp(ui)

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

start()
