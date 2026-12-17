import { profileTokens } from '../src/model.js'

const reserved = new Set([
  'projetos',
  'perfil',
  'certificados',
  'experiencia',
  'tecnologias',
  'contato',
])
function check(value, path) {
  if (!value) throw Error('portfolio.json — ' + path)
}
function text(value, path) {
  check(typeof value === 'string' && value.trim().length, path)
}
function localized(value, path) {
  for (const language of ['pt', 'en']) text(value?.[language], path + '.' + language)
}
function https(value, path) {
  text(value, path)
  check(URL.canParse(value), path)
  const url = new URL(value)
  check(url.protocol === 'https:' && url.hostname && !url.username && !url.password, path)
  return url
}
function date(value, path) {
  check(typeof value === 'string' && /^\d{4}-(0[1-9]|1[012])$/.test(value), path + ' (AAAA-MM)')
}
function template(field, path, tokens) {
  localized(field, path)
  for (const language of ['pt', 'en']) {
    const rest = field[language].replace(/\{([^{}]+)\}/g, (match, key) => {
      check(tokens.includes(key), path + '.' + language + ' — ' + match)
      return ''
    })
    check(!/[{}]/.test(rest), path + '.' + language + ' — marcador incompleto')
  }
}
function tags(list, path) {
  check(Array.isArray(list) && list.length, path)
  list.forEach((item) => text(item, path))
}
export function validate(data) {
  const { profile, contact, experience, skills, projects, certificates } = data
  const site = https(data.siteUrl, 'siteUrl')
  check(
    !site.search && !site.hash && site.href === data.siteUrl && site.pathname.endsWith('/'),
    'siteUrl'
  )
  text(profile?.name, 'profile.name')
  template(profile.intro, 'profile.intro', profileTokens)
  for (const key of ['introWithoutCompany', 'focus', 'about'])
    template(
      profile[key],
      'profile.' + key,
      profileTokens.filter((token) => token !== 'company')
    )
  check(/^[^<>"'\s@]+@[^<>"'\s@]+\.[^<>"'\s@]+$/.test(contact.email), 'contact.email')
  const github = https(contact.github, 'contact.github')
  check(
    github.pathname.split('/').some(Boolean) && !github.search && !github.hash,
    'contact.github'
  )
  https(contact.linkedin, 'contact.linkedin')
  check(
    skills && typeof skills === 'object' && !Array.isArray(skills) && Object.keys(skills).length,
    'skills'
  )
  for (const [group, items] of Object.entries(skills)) tags(items, 'skills.' + group)
  check(Array.isArray(experience) && experience.length, 'experience')
  let active = 0
  for (const [i, employer] of experience.entries()) {
    const prefix = `experience[${i}]`
    text(employer.company, prefix + '.company')
    check(Array.isArray(employer.positions) && employer.positions.length, prefix + '.positions')
    for (const [j, position] of employer.positions.entries()) {
      const path = `${prefix}.positions[${j}]`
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
  check(Array.isArray(projects), 'projects')
  for (const [i, p] of projects.entries()) {
    const path = `projects[${i}]`
    text(p.name, path + '.name')
    text(p.id, path + '.id')
    check(/^[a-z0-9][a-z0-9._-]*$/.test(p.id) && !seen.has(p.id), path + '.id')
    seen.add(p.id)
    check(['app', 'library'].includes(p.kind), path + '.kind')
    if (p.url != null) https(p.url, path + '.url')
    localized(p.summary, path + '.summary')
    localized(p.description, path + '.description')
    tags(p.tech, path + '.tech')
  }
  check(Array.isArray(certificates), 'certificates')
  for (const [i, c] of certificates.entries()) {
    const path = `certificates[${i}]`
    localized(c.title, path + '.title')
    text(c.issuer, path + '.issuer')
    date(c.issuedAt, path + '.issuedAt')
    if (c.id) text(c.id, path + '.id')
  }
}
