// This small inline entry runs before the network-dependent application module.
import { applyProjectFilter } from './components/portfolio.ts'
import { appStatus } from './components/app-status.ts'
import { preparePreview, showComputerLinks, type MonitorPreview } from './components/preview.ts'
import { connectApp } from './computer/desktop.ts'
import { required } from './dom.ts'

const html = document.documentElement
const root = required(document, '#portfolio')
const params = new URLSearchParams(location.search)
const view = html.dataset.view
const english = html.lang === 'en'

if (view === 'api' || view === 'terminal') {
  document.body.className = view
  if (parent !== window && params.has('embedded')) connectApp()
  appStatus(root, view, english)
} else {
  if (html.classList.contains('night-mode')) {
    required(root, '[data-light]').setAttribute('aria-label', english ? 'Light mode' : 'Modo claro')
  }
  applyProjectFilter(root, params.get('kind'))
  preparePreview(required(root, '.monitor-preview'), required(root, '.monitor-stage'))
}

// A missing entry point (including a failed static import) cannot handle its own error.
document.addEventListener('error', async (event) => {
  if (!(event.target instanceof HTMLScriptElement) || !event.target.hasAttribute('data-entry'))
    return
  if (view === 'api' || view === 'terminal') {
    appStatus(root, view, english, true)
    return
  }
  const figure = required(root, '.machine')
  const preview = required<MonitorPreview>(figure, '.monitor-preview')
  while (preview.pendingPress) await preview.pendingPress
  showComputerLinks(figure)
  const retry = document.createElement('button')
  retry.className = 'home-retry'
  retry.textContent = english
    ? 'Some controls failed to load. Try again'
    : 'Alguns controles não carregaram. Tentar novamente'
  retry.onclick = () => location.reload()
  required(root, '.topbar').after(retry)
}, true)
