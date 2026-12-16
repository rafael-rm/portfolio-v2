import data from '../../portfolio.json'
import { createProfile, resources } from '../model.js'

const params = new URLSearchParams(location.search)
export const embedded = window.parent !== window && params.has('embedded')

function preferredLanguage() {
  const fromURL = params.get('lang')
  if (fromURL === 'pt' || fromURL === 'en') return fromURL
  try {
    if (localStorage.getItem('portfolio.language') === 'en') return 'en'
  } catch {}
  return 'pt'
}
export const language = preferredLanguage()
export const t = (pt, en) => (language === 'en' ? en : pt)
export const profile = createProfile(data, language)
export const root = document.getElementById('portfolio')
export const modal = document.querySelector('dialog')
export const reduced = matchMedia('(prefers-reduced-motion: reduce)')
export const labels = {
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

export const catalog = resources(profile, t, labels)

export function viewURL(view) {
  const next = new URLSearchParams({ lang: language })
  if (view) next.set('view', view)
  return '?' + next.toString()
}
export function changeLanguage() {
  const next = t('en', 'pt')
  try {
    localStorage.setItem('portfolio.language', next)
  } catch {}
  const url = new URL(location.href)
  url.searchParams.set('lang', next)
  location.assign(url)
}

const paths = {
  pc: 'M3 3h18v13H3zM12 16v5M7 21h10',
  tilt: 'M6 17 3 4h13l3 13zM12 17v4M7 21h10',
  award: 'M5 9a7 7 0 1 0 14 0 7 7 0 0 0-14 0M7 14l-2 8 7-4 7 4-2-8M12 6v6m-3-3h6',
  terminal: 'M4 5l7 7-7 7m9 0h8',
  maximize: 'M3 9V3h6M15 3h6v6M21 15v6h-6M3 15v6h6',
  up: 'M12 21V3M4 11l8-8 8 8',
  save: 'M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5',
  upRight: 'M5 19 19 5 M5 5h14v14',
  left: 'M21 12H3m8-8-8 8 8 8',
  down: 'M12 3v18m-8-8 8 8 8-8',
  next: 'm9 5 7 7-7 7',
  close: 'M5 5 19 19M19 5 5 19',
  expand: 'm5 9 7 7 7-7',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  min: 'M5 12h14',
  menu: 'M2 7h20M2 17h20',
  plus: 'M3 12h18M12 3v18',
  copy: 'M8 8h13v13H8zM16 5V3H3v13h2',
  check: 'm3 12 6 6L21 6',
  code: 'm6 7-5 5 5 5m12-10 5 5-5 5M15 3 9 21',
  mail: 'M2 4h20v16H2zM2 5l10 8L22 5',
  layers: 'M2 7 12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  rotate: 'M6 8a10 5.5 0 1 0 6-1.5M8 3l4 3.5-4 4',
  search: 'M17 17l5 5M2 10a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  play: 'M6 3v18l14-9z',
  book: 'M4 19a2 2 0 0 1 2-2h14V2H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h14v-4',
  box: 'm12 1 10 6v10l-10 6-10-6V7zM2 7l10 6 10-6M12 13v10M7 4l10 6',
  person: 'M4 21a8 7 0 0 1 16 0M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  brief: 'M2 7h20v14H2zM8 7V3h8v4M2 13h20M10 12v3h4v-3',
  sun: 'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M21 14A9.5 9.5 0 0 1 10 3 9.5 9.5 0 1 0 21 14Z',
  globe: 'M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0M12 2a16 16 0 0 0 0 20 16 16 0 0 0 0-20M2 12h20',
}
export function icon(id, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${Object.hasOwn(paths, id) ? paths[id] : paths.box}"/></svg>`
}

const {
  jobs,
  projects,
  certificates,
  contact: { email, github, linkedin },
} = profile

export function escapeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function heading() {
  return `<h1>${escapeText(profile.first)}${profile.last ? '<br>' + escapeText(profile.last) : ''}</h1>`
}
export function returnLink() {
  return `<a class="return-link" href="${viewURL()}" title="${t('Voltar ao portfólio', 'Back to portfolio')}">${icon('left', 16)}${t('Portfólio', 'Portfolio')}</a>`
}
function link(url, title, cls = '') {
  return `<a class="${cls}" href="${escapeText(url)}" ${url.startsWith('https') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${title} ${icon('upRight', 16)}</a>`
}
function lang() {
  return `<button class="lang" data-lang aria-label="${t('Switch to English', 'Mudar para português')}">${icon('globe', 16)} ${t('EN', 'PT')}</button>`
}
function nav(items) {
  const links = items.map((id) => `<a href="#${id}">${labels[id]}</a>`).join('')
  return `<nav>${links}</nav>${lang()}<button class="menu" aria-label="Menu" data-menu>${icon('menu', 24)}</button>`
}
function tags(items) {
  return `<div class="tags">${items.map((item) => `<span>${escapeText(item)}</span>`).join('')}</div>`
}
function projectLink(project) {
  return link(project.url, t('Ver no GitHub', 'View on GitHub'), 'action')
}
function jobList() {
  return `<div class="jobs">${jobs
    .map(
      (j, i) => `<details ${i === 0 ? 'open' : ''}>
    <summary><span>${j.when}</span><strong>${escapeText(j.company)}</strong><b>${escapeText(j.job)}</b>${icon('plus')}</summary>
    <div><p>${escapeText(j.description)}</p>${tags(j.tech)}</div></details>`
    )
    .join('')}</div>`
}
function socials() {
  return `<div class="socials">${link(github, 'GitHub')}${link(linkedin, 'LinkedIn')}</div>`
}
function mailTools() {
  const hint = t('Copiar e-mail', 'Copy email')
  return `<div class="mail-tools">
 <a href="mailto:${escapeText(email)}">${icon('mail', 18)}${escapeText(email)}</a>
 <button data-email title="${hint}" aria-label="${hint}">${icon('copy', 15)}</button>
 <span role="status"></span></div>`
}
async function copyAddress(button) {
  const status = button.nextElementSibling
  const tools = button.parentElement
  try {
    await navigator.clipboard.writeText(email)
    button.innerHTML = icon('check', 16)
    status.textContent = t('E-mail copiado', 'Email copied')
  } catch {
    const range = document.createRange()
    range.selectNodeContents(tools.querySelector('a'))
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    status.textContent = t('Use Ctrl+C para copiar', 'Press Ctrl+C to copy')
  }
  clearTimeout(button.timeout)
  button.timeout = setTimeout(() => {
    status.textContent = ''
    button.innerHTML = icon('copy', 15)
  }, 2100)
}
function showDialog(content, cls = '') {
  modal.className = cls
  modal.innerHTML = `<button class="close" data-close aria-label="${t('Fechar', 'Close')}">${icon('close')}</button>${content}`
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
function openProject(i) {
  const p = projects[i]
  showDialog(
    `<div class="detail-body"><h2 id="dialog-title">${escapeText(p.name)}</h2>
    <p>${escapeText(p.description)}</p>${tags(p.tech)}${projectLink(p)}</div>`,
    'project-detail'
  )
}

function courses(items = certificates) {
  if (!items.length) return `<p>${t('Nenhum certificado cadastrado.', 'No certificates yet.')}</p>`
  return `<ul class="courses">${items.map((c) => `<li>${icon('award', 24)}<div><b>${escapeText(c.title)}</b><span>${escapeText(c.issuer)} / <time datetime="${c.issued}">${c.date}</time></span>${c.id ? `<small>${escapeText(c.id)}</small>` : ''}</div></li>`).join('')}</ul>`
}
export {
  link,
  lang,
  nav,
  tags,
  projectLink,
  jobList,
  socials,
  mailTools,
  copyAddress,
  showDialog,
  openProject,
  courses,
}
