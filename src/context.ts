import type { Language, PortfolioData, Translate } from './data.ts'
import { required } from './dom.ts'
import { createProfile, resources, type Profile, type Catalog, type SectionId } from './model.ts'

export const apps = ['api', 'terminal'] as const
export type App = (typeof apps)[number]
export type DesktopAction = App | 'desk'
export interface Content {
  profile: Profile
  catalog: Catalog
  language: Language
  t: Translate
  labels: Record<SectionId | App | 'menu', string>
  viewURL(view?: App): string
}

export interface Context extends Content {
  root: HTMLElement
  modal: HTMLDialogElement
  view: App | null
  embedded: boolean
  reduced: MediaQueryList
  initialNight: boolean
  initialFilter: string
  changeLanguage(): Context | void
  fromHistory(): Context | undefined
  setProjectFilter(kind: string): void
}

// The static pages and in-place language switches share the same localized data.
export function createContent(data: PortfolioData, language: Language): Content {
  const t = <T extends string>(pt: T, en: T) => (language === 'en' ? en : pt)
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

  function viewURL(view?: App) {
    const query = new URLSearchParams({ lang: language })
    if (view) query.set('view', view)
    return '?' + query.toString()
  }

  return { language, t, profile, labels, catalog: resources(profile, t, labels), viewURL }
}

export function createContext(win: Window, data: PortfolioData) {
  const { document, location, history } = win
  const params = new URLSearchParams(location.search)
  // Resolve the deployment directory once, before in-page navigation changes the URL.
  const prefix = document.documentElement.dataset.siteRoot
  const siteRoot = prefix === undefined ? null : new URL(prefix, location.href)
  const view = apps.find((name) => name === params.get('view')) ?? null
  const embedded = win.parent !== win && params.has('embedded')
  const root = required(document, '#portfolio')
  const modal = required(document, 'dialog')
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')

  function preferredLanguage(): Language {
    const fromURL = params.get('lang')
    if (fromURL === 'pt' || fromURL === 'en') return fromURL
    // Hosted routes must keep their language on Back, reload and shared links.
    if (siteRoot) return document.documentElement.lang === 'en' ? 'en' : 'pt'
    try {
      if (win.localStorage.getItem('portfolio.language') === 'en') return 'en'
    } catch {}
    return 'pt'
  }
  const initialNight = document.documentElement.classList.contains('night-mode')
  const firstLanguage = preferredLanguage()
  let activeFilter = params.get('kind') || 'all'

  function setProjectFilter(kind: string) {
    activeFilter = kind
    if (location.protocol === 'file:') return
    const url = new URL(location.href)
    if (kind === 'all') url.searchParams.delete('kind')
    else url.searchParams.set('kind', kind)
    history.replaceState(history.state, '', url)
  }

  function changeLanguage(next: Language) {
    if (!siteRoot) {
      try {
        win.localStorage.setItem('portfolio.language', next)
      } catch {}
    }
    const url = new URL(location.href)
    if (siteRoot) url.pathname = new URL(next === 'en' ? 'en/' : './', siteRoot).pathname
    url.searchParams.set('lang', next)
    const tech = root.querySelector<HTMLElement>('[data-tech][aria-pressed=true]')?.dataset.tech
    if (tech) url.searchParams.set('tech', tech)
    else url.searchParams.delete('tech')
    if (activeFilter && activeFilter !== 'all') url.searchParams.set('kind', activeFilter)
    else url.searchParams.delete('kind')
    if (view) return location.assign(url)

    try {
      history.pushState({ language: next }, '', url)
    } catch (error) {
      // Some browsers restrict changes to the query string of a local HTML file.
      if (
        location.protocol !== 'file:' ||
        !(error instanceof DOMException) ||
        error.name !== 'SecurityError'
      )
        throw error
      history.pushState({ language: next }, '')
    }
    return localized(next)
  }

  function fromHistory(currentLanguage: Language) {
    const query = new URLSearchParams(location.search)
    const lang: unknown = history.state?.language ?? query.get('lang')
    const language = lang === 'en' || lang === 'pt' ? lang : firstLanguage
    const kind = location.protocol === 'file:' ? activeFilter : query.get('kind') || 'all'
    // Fragment links can also trigger popstate. Leave the current sections in place.
    if (language === currentLanguage && kind === activeFilter) return
    activeFilter = kind
    return localized(language)
  }

  function localized(language: Language): Context {
    return {
      ...createContent(data, language),
      root,
      modal,
      initialNight,
      changeLanguage: () => changeLanguage(language === 'pt' ? 'en' : 'pt'),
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
