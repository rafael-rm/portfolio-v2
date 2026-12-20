import type { Job, Project, SectionId } from '../model.ts'
import type { Markup, UI } from './ui.ts'
import { required } from '../dom.ts'

export function portfolioHTML(ui: Markup) {
  const { icon, labels, t } = ui
  const { header, hero, appLinks, projectList, career, contact } = portfolioSections(ui)
  const open = t('Abrir computador', 'Open computer')
  const tilt = t('Inclinar', 'Tilt')
  return `
    <header class="wrap topbar">${header}</header>
    <main id="inicio">
      <section class="wrap layer-hero">
        <div>${hero}</div>
        <figure class="machine" data-device="linha">
          <div class="monitor-stage">
            <canvas></canvas>
            <span class="monitor-loading" role="status" hidden>
              <svg width="52" height="42" viewBox="0 0 52 42" fill="none" aria-hidden="true">
                <rect x="2" y="2" width="48" height="31" rx="5" fill="var(--tint)" stroke="currentColor" stroke-width="2"/>
                <path d="M26 33v7M17 40h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                <g fill="currentColor">
                  <circle cx="17" cy="17.5" r="2.25"/>
                  <circle cx="26" cy="17.5" r="2.25"/>
                  <circle cx="35" cy="17.5" r="2.25"/>
                </g>
              </svg>
              <span></span>
            </span>
            <span class="monitor-preview" aria-hidden="true"></span>
            <div class="app-links">${appLinks}</div>
          </div>
          <figcaption>
            <button${ui.pending} data-wake aria-haspopup="dialog">${icon('pc', 18)}${open}</button>
            <button data-mechanism disabled aria-pressed="false" aria-label="${tilt}">${icon('tilt', 20)}</button>
          </figcaption>
        </figure>
      </section>
      <section id="projetos">${projectList}</section>
      <div class="wrap career-block percurso">${career}</div>
    </main>
    <footer id="contato" class="lake" aria-label="${labels.contato}">
      <canvas class="shore" aria-hidden="true"></canvas>
      <div class="wrap lake-layout">${contact}</div>
    </footer>`
}

function portfolioSections(ui: Markup, expanded: boolean[] = []) {
  const {
    t,
    labels,
    profile,
    viewURL,
    icon,
    nav,
    link,
    heading,
    escapeText,
    mailTools,
    socials,
    catalog,
  } = ui
  const { jobs, groups, about, certificates } = profile
  const { sections } = catalog
  const appLinks = `
    <a data-preview="api" href="${viewURL('api')}">${icon('code')}${labels.api}</a>
    <a data-preview="terminal" href="${viewURL('terminal')}">${icon('terminal')}${labels.terminal}</a>`
  function apiRoute(id: SectionId) {
    const section = sections.find((item) => item.id === id)
    if (!section) return ''
    const { path } = section
    return `<a class="route-link" href="${viewURL('api')}#${id}" title="${labels.api}"><b>GET</b> ${path}${icon('upRight', 15)}</a>`
  }

  function sectionHeading(id: SectionId, text: string) {
    const title = `<h2 id="${id}">${text}</h2>`
    return `<div class="section-head">${title}${apiRoute(id)}</div>`
  }
  const work = (j: Job) =>
    `<p>${escapeText(j.description)}</p><ul class="tools">${j.tech.map((s) => `<li>${escapeText(s)}</li>`).join('')}</ul>`
  function certificateLink() {
    if (!certificates.length) return ''
    const count = certificates.length
    return `<button${ui.pending} data-credentials aria-haspopup="dialog">
 <svg width="46" height="40" viewBox="0 0 46 40" fill="none" aria-hidden="true">
  <g transform="rotate(-11 20 20)"><rect x="3" y="7" width="32" height="24" rx="3" fill="currentColor" opacity=".23" stroke="currentColor"/></g>
  <g transform="rotate(6 23 18)" stroke="currentColor" stroke-width="1.6">
    <rect x="9" y="6" width="33" height="24" rx="3" fill="var(--surface)"/>
    <path d="M14 12h15m-15 5h10m-10 5h6M31 26l-2 10 5-3 4 3-1-10" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="34" cy="23" r="5" fill="var(--tint)"/>
   </g></svg>
 ${labels.certificados}<span>${count}</span>${icon('next', 16)}</button>`
  }

  function toolbox() {
    const categories: Record<string, [string, string]> = {
      languages: [t('Linguagens e frameworks', 'Languages and frameworks'), 'code'],
      storage: [t('Bancos de dados', 'Databases'), 'storage'],
      tools: [t('Infraestrutura e ferramentas', 'Infrastructure and tools'), 'box'],
    }
    const db = `<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/></svg>`
    return `<dl class="tool-groups">${Object.entries(groups)
      .map(([key, tools]) => {
        const [name, glyph] = categories[key] || [key, 'layers']
        return `<div><dt>${glyph === 'storage' ? db : icon(glyph, 19)}${escapeText(name)}</dt>
 <dd>${tools.map(escapeText).join(' · ')}</dd></div>`
      })
      .join('')}</dl>`
  }

  const biography = `<p class="biography">${escapeText(about)}</p>`
  const companyTitle = (j: Job) =>
    `<span class="company-name">${escapeText(j.company)}${j.end ? '' : `<small>${t('Atual', 'Current')}</small>`}</span>`
  function ending() {
    const title = sectionHeading('perfil', t('Sobre mim', 'About me'))
    const career = sectionHeading('experiencia', labels.experiencia)
    return `<div class="career-grid">
 <section>${title}${biography}${toolbox()}${certificateLink()}</section>
 <section>${career}
 <div class="career-path">${jobs
   .map(
     (j, i) => `<details ${(expanded[i] ?? i === 0) ? 'open' : ''}>
 <summary><span>${companyTitle(j)}<span class="job-title">${escapeText(j.job)}</span></span><span class="period">${j.when}</span>${icon('expand', 17)}</summary>
 <div>${work(j)}</div></details>`
   )
   .join('')}</div></section></div>`
  }

  function footer() {
    const up = t('Voltar ao início', 'Back to top')
    return `
    <div class="lake-mail"><h2>${t('Fale comigo', 'Get in touch')}</h2>${mailTools()}</div>
    ${socials()}
    <a class="to-top" href="#portfolio" aria-label="${up}" title="${up}">${icon('up', 19)}</a>`
  }

  const {
    name,
    role,
    projects,
    contact: { github },
    intro,
    initials,
  } = profile
  const row = (p: Project, i: number) =>
    `<li data-kind-row="${p.kind}"><a href="${escapeText(p.url)}" data-project="${i}">
        <span class="pict">${icon(p.icon, 25)}</span>
        <span class="repo-info"><b>${escapeText(p.name)}</b>${escapeText(p.summary)}</span>${icon('upRight', 19)}
      </a></li>`
  const header = `
      <a class="monogram" href="#portfolio" aria-label="${escapeText(name)}">
        ${initials === 'RR' ? `<svg width="60" height="41" viewBox="0 0 64 42" aria-hidden="true" fill="currentColor"><path d="M1 38 10 4h16c18 0 16 18 4 22l6 12H24l-7-16 6-1c6-1 8-8 2-8h-7l-6 25z"/><path d="M37 4h14c17 0 15 18 4 22l6 12H49l-8-17h6c6 0 8-8 2-8h-6q-1-6-6-9"/></svg>` : escapeText(initials)}
      </a>
      ${nav(['projetos', 'perfil', 'experiencia', 'contato'])}`
  const hero = `
          <p class="profession"><span aria-hidden="true">${icon('layers', 22)}</span>${escapeText(role)}</p>
          ${heading()}
          <p class="lead">${escapeText(intro)}</p>
          <div class="choices"><a class="action" href="#projetos">${t('Ver projetos', 'View projects')}${icon('down', 18)}</a>${link(github, 'GitHub')}</div>`
  const projectList = `<div class="wrap layer-work">
        <div class="section-head"><h2>${labels.projetos}</h2>${apiRoute('projetos')}</div>
          <div class="layer-filters">${[
            ['all', t('Todos', 'All')],
            ['app', t('Aplicações', 'Apps')],
            ['library', t('Bibliotecas', 'Libraries')],
          ]
            .filter(([kind]) => kind === 'all' || projects.some((p) => p.kind === kind))
            .map(
              ([kind, label]) =>
                `<button${ui.pending} aria-pressed="${kind === 'all'}" data-kind="${kind}">${label}</button>`
            )
            .join('')}</div>
        <ul class="layer-list">${projects.map(row).join('') || `<li>${t('Nenhum projeto cadastrado.', 'No projects yet.')}</li>`}</ul>
      </div>`
  return { header, hero, appLinks, projectList, career: ending(), contact: footer() }
}

export function renderPortfolio(ui: UI, openRoute: (hash: string) => boolean) {
  const { root, t, language, labels } = ui
  // On first load, bind to the published DOM. Keep both canvases on language changes.
  if (root.dataset.language !== language) {
    const expanded = Array.from(root.querySelectorAll('.career-path details'), (el) =>
      el.hasAttribute('open')
    )
    const parts = portfolioSections(ui, expanded)
    required(root, '.topbar').innerHTML = parts.header
    required(root, '.layer-hero > div').innerHTML = parts.hero
    required(root, '.app-links').innerHTML = parts.appLinks
    required(root, '#projetos').innerHTML = parts.projectList
    required(root, '.career-block').innerHTML = parts.career
    required(root, '#contato').setAttribute('aria-label', labels.contato)
    required(root, '.lake-layout').innerHTML = parts.contact
    root.dataset.language = language
  }

  for (const link of root.querySelectorAll<HTMLAnchorElement>('.route-link')) {
    if (root.querySelector('.machine.links-only')) continue
    link.setAttribute('aria-haspopup', 'dialog')
    link.title = t('Abrir no computador', 'Open on desktop')
    link.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0)
        return
      if (openRoute(link.hash)) event.preventDefault()
    }
  }
  for (const link of root.querySelectorAll('[data-project]')) link.setAttribute('aria-haspopup', 'dialog')
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-kind]'))
    button.onclick = () => {
      const kind = button.dataset.kind ?? 'all'
      applyProjectFilter(root, kind)
      ui.setProjectFilter(kind)
    }
  applyProjectFilter(root, ui.initialFilter)
}

export function applyProjectFilter(root: HTMLElement, requested: string | null) {
  const filters = [...root.querySelectorAll<HTMLButtonElement>('[data-kind]')]
  const kind = filters.some((button) => button.dataset.kind === requested) ? requested : 'all'
  for (const button of filters)
    button.setAttribute('aria-pressed', String(button.dataset.kind === kind))
  for (const row of root.querySelectorAll<HTMLElement>('[data-kind-row]'))
    row.hidden = kind !== 'all' && row.dataset.kindRow !== kind
}
