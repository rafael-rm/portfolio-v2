import data from '../portfolio.json'
import { createProfile, resources } from './model.js'

export function createContext(win) {
  const { document, location } = win
  const params = new URLSearchParams(location.search)
  const siteRoot = document.documentElement.dataset.siteRoot
  const isSite = siteRoot !== undefined
  const inEnglish = isSite && document.documentElement.lang === 'en'
  const embedded = win.parent !== win && params.has('embedded')

  function preferredLanguage() {
    const fromURL = params.get('lang')
    if (fromURL === 'pt' || fromURL === 'en') return fromURL
    if (inEnglish) return 'en'
    try {
      if (win.localStorage.getItem('portfolio.language') === 'en') return 'en'
    } catch {}
    return 'pt'
  }
  let initialNight = false
  try {
    initialNight = win.localStorage.getItem('camadas.theme') === 'dark'
  } catch {}
  const language = preferredLanguage()
  const t = (pt, en) => (language === 'en' ? en : pt)
  const profile = createProfile(data, language)
  const root = document.getElementById('portfolio')
  const modal = document.querySelector('dialog')
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')
  const labels = {
    projetos: t('Projetos', 'Projects'),
    perfil: t('Sobre', 'About'),
    experiencia: t('Experiência', 'Experience'),
    contato: t('Contato', 'Contact'),
    certificados: t('Certificados', 'Certificates'),
    tecnologias: t('Tecnologias', 'Technologies'),
    api: t('API pessoal', 'Personal API'),
    menu: t('Menu', 'Menu'),
    terminal: 'Terminal',
  }

  const catalog = resources(profile, t, labels)

  function viewURL(view) {
    const query = new URLSearchParams({ lang: language })
    if (view) query.set('view', view)
    return '?' + query.toString()
  }
  function changeLanguage() {
    const next = t('en', 'pt')
    try {
      win.localStorage.setItem('portfolio.language', next)
    } catch {}
    const url = new URL(location.href)
    if (isSite)
      url.pathname = new URL(siteRoot + (next === 'en' ? 'en/' : ''), location.href).pathname
    url.searchParams.set('lang', next)
    const tech = root.querySelector('[data-tech][aria-pressed=true]')?.dataset.tech
    if (tech) url.searchParams.set('tech', tech)
    else url.searchParams.delete('tech')
    if (activeFilter && activeFilter !== 'all') url.searchParams.set('kind', activeFilter)
    else url.searchParams.delete('kind')
    location.assign(url)
  }
  let activeFilter = params.get('kind')
  function setProjectFilter(kind) {
    activeFilter = kind
    if (location.protocol === 'file:') return
    const url = new URL(location.href)
    if (kind === 'all') url.searchParams.delete('kind')
    else url.searchParams.set('kind', kind)
    win.history.replaceState(win.history.state, '', url)
  }
  return {
    root,
    modal,
    t,
    profile,
    labels,
    language,
    initialNight,
    catalog,
    viewURL,
    changeLanguage,
    embedded,
    reduced,
    view: params.get('view'),
    initialFilter: params.get('kind'),
    setProjectFilter,
  }
}
