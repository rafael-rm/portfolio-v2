import data from '../portfolio.json'
import { createProfile, resources } from './model.js'

export function createContext(win) {
  const { document, location, history } = win
  const params = new URLSearchParams(location.search)
  // Resolve the deployment directory once, before in-page navigation changes the URL.
  const prefix = document.documentElement.dataset.siteRoot
  const siteRoot = prefix === undefined ? null : new URL(prefix, location.href)
  const view = params.get('view')
  const embedded = win.parent !== win && params.has('embedded')
  const root = document.getElementById('portfolio')
  const modal = document.querySelector('dialog')
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')

  function preferredLanguage() {
    const fromURL = params.get('lang')
    if (fromURL === 'pt' || fromURL === 'en') return fromURL
    // Hosted routes must keep their language on Back, reload and shared links.
    if (siteRoot) return document.documentElement.lang === 'en' ? 'en' : 'pt'
    try {
      if (win.localStorage.getItem('portfolio.language') === 'en') return 'en'
    } catch {}
    return 'pt'
  }
  let initialNight = false
  try {
    initialNight = win.localStorage.getItem('camadas.theme') === 'dark'
  } catch {}
  const firstLanguage = preferredLanguage()
  let activeFilter = params.get('kind') || 'all'

  function setProjectFilter(kind) {
    activeFilter = kind
    if (location.protocol === 'file:') return
    const url = new URL(location.href)
    if (kind === 'all') url.searchParams.delete('kind')
    else url.searchParams.set('kind', kind)
    history.replaceState(history.state, '', url)
  }

  function changeLanguage(next) {
    if (!siteRoot) {
      try {
        win.localStorage.setItem('portfolio.language', next)
      } catch {}
    }
    const url = new URL(location.href)
    if (siteRoot) url.pathname = new URL(next === 'en' ? 'en/' : './', siteRoot).pathname
    url.searchParams.set('lang', next)
    const tech = root.querySelector('[data-tech][aria-pressed=true]')?.dataset.tech
    if (tech) url.searchParams.set('tech', tech)
    else url.searchParams.delete('tech')
    if (activeFilter && activeFilter !== 'all') url.searchParams.set('kind', activeFilter)
    else url.searchParams.delete('kind')
    if (view === 'api' || view === 'terminal') return location.assign(url)

    try {
      history.pushState({ language: next }, '', url)
    } catch (error) {
      // Some browsers restrict changes to the query string of a local HTML file.
      if (location.protocol !== 'file:' || error.name !== 'SecurityError') throw error
      history.pushState({ language: next }, '')
    }
    return localized(next)
  }

  function fromHistory(currentLanguage) {
    const query = new URLSearchParams(location.search)
    const lang = history.state?.language ?? query.get('lang')
    const language = lang === 'en' || lang === 'pt' ? lang : firstLanguage
    const kind = location.protocol === 'file:' ? activeFilter : query.get('kind') || 'all'
    // Fragment links can also trigger popstate. Leave the current sections in place.
    if (language === currentLanguage && kind === activeFilter) return
    activeFilter = kind
    return localized(language)
  }

  function localized(language) {
    const t = (pt, en) => (language === 'en' ? en : pt)
    const profile = createProfile(data, language)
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

    function viewURL(view) {
      const query = new URLSearchParams({ lang: language })
      if (view) query.set('view', view)
      return '?' + query.toString()
    }

    return {
      root,
      modal,
      t,
      profile,
      labels,
      language,
      initialNight,
      catalog: resources(profile, t, labels),
      viewURL,
      changeLanguage: () => changeLanguage(t('en', 'pt')),
      fromHistory: () => fromHistory(language),
      embedded,
      reduced,
      view,
      initialFilter: activeFilter,
      setProjectFilter,
    }
  }

  return localized(firstLanguage)
}
