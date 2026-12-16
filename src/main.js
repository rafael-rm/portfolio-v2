import { createContext } from './context.js'
import { createUI } from './components/ui.js'
import { renderPortfolio } from './components/portfolio.js'
import { connectApp, desktop } from './computer/desktop.js'
import { desktopArt } from './computer/wallpaper.js'
import './styles/base.css'
import './styles/api.css'
import './styles/portfolio.css'
import './styles/terminal.css'
import './styles/desktop.css'

function home(ui) {
  const { root, t, labels, icon } = ui
  const name = t('Estúdio Linha', 'Line desktop')
  const on = t('Inclinar', 'Tilt')
  const off = t('Restaurar', 'Restore')

  let night = false
  try {
    night = localStorage.getItem('camadas.theme') === 'dark'
  } catch {}
  const open = t('Abrir computador', 'Open computer')
  const spin = t('Girar', 'Rotate')
  const rotation = t(
    'Arraste ou use as setas para girar. Home restaura o ângulo.',
    'Drag or use the arrow keys to rotate. Home resets the angle.'
  )
  let art, wake, scene
  function getArt() {
    return (art ??= desktopArt(ui))
  }
  function openDesktop(rect, action, hash) {
    wake ??= desktop(ui, getArt())
    wake(rect, action, hash)
  }
  const openRoute = (hash) => openDesktop(null, 'api', hash)
  renderPortfolio(
    ui,
    `<figure class="machine" data-device="linha">
   <canvas tabindex="0" role="button" aria-haspopup="dialog" aria-label="${name}. ${open}. ${labels.api}, Terminal. ${rotation}"></canvas>
   <figcaption>
     <button data-wake aria-haspopup="dialog">${icon('pc', 18)}${open}</button>
     <button data-mechanism aria-pressed="false"></button>
     <button data-turn title="${spin}. ${rotation}" aria-label="${spin}">${icon('rotate', 19)}</button>
     <button data-light></button>
   </figcaption>
 </figure>`,
    openRoute
  )
  const figure = root.querySelector('.machine')
  const canvas = figure.querySelector('canvas')
  const btn = (q) => figure.querySelector(q)
  const theme = btn('[data-light]')
  function applyTheme() {
    document.body.classList.toggle('night-mode', night)
    theme.title = night ? t('Modo claro', 'Light mode') : t('Modo escuro', 'Dark mode')
    theme.setAttribute('aria-label', theme.title)
    theme.innerHTML = icon(night ? 'sun' : 'moon', 18)
  }
  applyTheme()
  theme.onclick = () => {
    night = !night
    applyTheme()
    try {
      localStorage.setItem('camadas.theme', night ? 'dark' : 'light')
    } catch {}
  }
  let changed = false
  const mechanism = btn('[data-mechanism]')
  function switchState() {
    changed = !changed
    mechanism.setAttribute('aria-pressed', String(changed))
    mechanism.innerHTML = icon('tilt', 18) + (changed ? off : on)
    scene?.setState(changed)
  }
  function activate(action) {
    scene?.press()
    openDesktop(scene?.screenRect() || figure.getBoundingClientRect(), action)
  }
  mechanism.innerHTML = icon('tilt', 18) + on
  mechanism.onclick = switchState
  btn('[data-wake]').onclick = () => activate('desk')
  let turned = false
  btn('[data-turn]').onclick = () => {
    if (scene) scene.spin()
    else turned = !turned
  }
  canvas.addEventListener('click', (e) => {
    if (e.detail === 0 || !scene) activate('desk')
  })
  canvas.addEventListener('keydown', (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault()
      if (!e.repeat) activate('desk')
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) {
      e.preventDefault()
      scene?.move(e.key)
    }
  })
  // Give the content and controls a paint before drawing the wallpaper and starting WebGL.
  requestAnimationFrame(() => setTimeout(loadScene, 0))
  async function loadScene() {
    try {
      const { makeScene } = await import('./computer/scene.js')
      scene = makeScene(canvas, getArt(), activate, ui)
    } catch (error) {
      console.warn('3D unavailable', error)
    }
    if (scene) {
      if (changed) scene.setState(true)
      if (turned) scene.spin()
      return
    }
    const fallback = getArt().paint().canvas
    canvas.width = fallback.width
    canvas.height = fallback.height
    const surface = canvas.getContext('2d')
    if (surface) surface.drawImage(fallback, 0, 0)
    else {
      // A canvas that already acquired WebGL cannot switch to a 2D context.
      canvas.style.backgroundImage = 'url(' + fallback.toDataURL() + ')'
      canvas.style.backgroundSize = 'cover'
    }
    figure.classList.add('no-gl')
    canvas.setAttribute('aria-label', open)
    btn('[data-turn]').hidden = mechanism.hidden = true
  }
}

async function start() {
  const ui = createUI(createContext(window))
  const {
    root,
    labels,
    language,
    profile,
    modal,
    changeLanguage,
    showDialog,
    openProject,
    copyAddress,
    socials,
    courses,
    view,
  } = ui
  const isApi = view === 'api'
  const isTerminal = view === 'terminal'
  document.documentElement.lang = language === 'en' ? 'en' : 'pt-BR'
  document.body.className = isApi ? 'api' : isTerminal ? 'terminal' : 'camadas'
  document.title =
    profile.name + ' · ' + (isApi ? labels.api : isTerminal ? labels.terminal : profile.role)
  document.querySelector('meta[name=description]').content = profile.intro
  document.querySelector('[property="og:title"]').content = document.title
  document.querySelector('[property="og:description"]').content = profile.intro
  if (isApi) (await import('./eggs/api.js')).api(ui)
  else if (isTerminal) (await import('./eggs/terminal.js')).terminal(ui)
  else home(ui)
  connectApp(ui)

  document.addEventListener('click', (event) => {
    const el = event.target.closest('button,a')
    if (!el) return
    const data = el.dataset
    if ('lang' in data) changeLanguage()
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
