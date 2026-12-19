import type { Localized, PortfolioData } from '../src/data.ts'
import { profileTokens } from '../src/model.ts'

const reserved = new Set([
  'projetos',
  'perfil',
  'certificados',
  'experiencia',
  'tecnologias',
  'contato',
])
function record(value: unknown, path: string): asserts value is Record<string, unknown> {
  check(value !== null && typeof value === 'object' && !Array.isArray(value), path)
}

function list(value: unknown, path: string): asserts value is unknown[] {
  check(Array.isArray(value), path)
}

function check(value: unknown, path: string): asserts value {
  if (!value) throw Error('portfolio.json — ' + path)
}
function text(value: unknown, path: string): asserts value is string {
  check(typeof value === 'string' && value.trim().length, path)
}
function optionalText(value: unknown, path: string) {
  if (value != null && value !== '') text(value, path)
}
function localized(value: unknown, path: string): asserts value is Localized {
  record(value, path)
  for (const language of ['pt', 'en'] as const) text(value[language], path + '.' + language)
}
function https(value: unknown, path: string) {
  text(value, path)
  check(URL.canParse(value), path)
  const url = new URL(value)
  check(url.protocol === 'https:' && url.hostname && !url.username && !url.password, path)
  return url
}
function date(value: unknown, path: string): asserts value is string {
  check(typeof value === 'string' && /^\d{4}-(0[1-9]|1[012])$/.test(value), path + ' (AAAA-MM)')
}
function template(field: unknown, path: string, tokens: readonly string[]) {
  localized(field, path)
  for (const language of ['pt', 'en'] as const) {
    const rest = field[language].replace(/\{([^{}]+)\}/g, (match, key) => {
      check(tokens.includes(key), path + '.' + language + ' — ' + match)
      return ''
    })
    check(!/[{}]/.test(rest), path + '.' + language + ' — marcador incompleto')
  }
}
function tags(items: unknown, path: string) {
  list(items, path)
  check(items.length, path)
  items.forEach((item) => text(item, path))
}
export function validate(data: unknown): asserts data is PortfolioData {
  record(data, 'root')
  const { profile, contact, experience, skills, projects, certificates } = data
  const site = https(data.siteUrl, 'siteUrl')
  check(
    !site.search && !site.hash && site.href === data.siteUrl && site.pathname.endsWith('/'),
    'siteUrl'
  )
  record(profile, 'profile')
  text(profile.name, 'profile.name')
  template(profile.intro, 'profile.intro', profileTokens)
  for (const key of ['introWithoutCompany', 'focus', 'about'])
    template(
      profile[key],
      'profile.' + key,
      profileTokens.filter((token) => token !== 'company')
    )
  record(contact, 'contact')
  text(contact.email, 'contact.email')
  check(/^[^<>"'\s@]+@[^<>"'\s@]+\.[^<>"'\s@]+$/.test(contact.email), 'contact.email')
  const github = https(contact.github, 'contact.github')
  check(
    github.pathname.split('/').some(Boolean) && !github.search && !github.hash,
    'contact.github'
  )
  https(contact.linkedin, 'contact.linkedin')
  record(skills, 'skills')
  check(Object.keys(skills).length, 'skills')
  for (const [group, items] of Object.entries(skills)) tags(items, 'skills.' + group)
  list(experience, 'experience')
  check(experience.length, 'experience')
  let active = 0
  for (const [i, employer] of experience.entries()) {
    const prefix = `experience[${i}]`
    record(employer, prefix)
    text(employer.company, prefix + '.company')
    list(employer.positions, prefix + '.positions')
    check(employer.positions.length, prefix + '.positions')
    for (const [j, position] of employer.positions.entries()) {
      const path = `${prefix}.positions[${j}]`
      record(position, path)
      localized(position.role, path + '.role')
      localized(position.description, path + '.description')
      if (position.about !== undefined) template(position.about, path + '.about', profileTokens)
      date(position.start, path + '.start')
      if (position.end === null) active++
      else {
        date(position.end, path + '.end')
        check(position.end >= position.start, path + '.end')
      }
      tags(position.tech, path + '.tech')
    }
  }
  check(active <= 1, 'experience — mais de um cargo com end = null')
  const seen = new Set(reserved)
  list(projects, 'projects')
  for (const [i, p] of projects.entries()) {
    const path = `projects[${i}]`
    record(p, path)
    text(p.name, path + '.name')
    text(p.id, path + '.id')
    check(/^[a-z0-9][a-z0-9._-]*$/.test(p.id) && !seen.has(p.id), path + '.id')
    seen.add(p.id)
    check(p.kind === 'app' || p.kind === 'library', path + '.kind')
    optionalText(p.icon, path + '.icon')
    if (p.url != null) https(p.url, path + '.url')
    localized(p.summary, path + '.summary')
    localized(p.description, path + '.description')
    tags(p.tech, path + '.tech')
  }
  list(certificates, 'certificates')
  for (const [i, c] of certificates.entries()) {
    const path = `certificates[${i}]`
    record(c, path)
    localized(c.title, path + '.title')
    text(c.issuer, path + '.issuer')
    date(c.issuedAt, path + '.issuedAt')
    optionalText(c.id, path + '.id')
  }
}
