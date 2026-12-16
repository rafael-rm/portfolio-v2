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
function https(url, path) {
  check(/^https:\/\/[\w.-]+\/[^\s<>"']+$/.test(url), path)
}
function date(value, path) {
  check(/^\d{4}-(0[1-9]|1[012])$/.test(value), path + ' (AAAA-MM)')
}
function tags(list, path) {
  check(Array.isArray(list) && list.length, path)
  list.forEach((item) => text(item, path))
}
export function validate(data) {
  const { profile, contact, experience, skills, projects, certificates } = data
  text(profile?.name, 'profile.name')
  for (const key of ['focus', 'intro', 'about']) localized(profile[key], 'profile.' + key)
  check(/^[^<>"'\s@]+@[^<>"'\s@]+\.[^<>"'\s@]+$/.test(contact.email), 'contact.email')
  for (const key of ['github', 'linkedin']) https(contact[key], 'contact.' + key)
  check(new URL(contact.github).pathname.split('/').some(Boolean), 'contact.github')
  for (const [group, items] of Object.entries(skills)) tags(items, 'skills.' + group)
  check(Array.isArray(experience) && experience.length, 'experience')
  let active = 0
  for (const [i, employer] of experience.entries()) {
    const prefix = `experience[${i}]`
    text(employer.company, prefix + '.company')
    check(employer.positions?.length, prefix + '.positions')
    for (const [j, position] of employer.positions.entries()) {
      const path = `${prefix}.positions[${j}]`
      localized(position.role, path + '.role')
      localized(position.description, path + '.description')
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
    if (p.url) https(p.url, path + '.url')
    localized(p.summary, path + '.summary')
    localized(p.description, path + '.description')
    tags(p.tech, path + '.tech')
  }
  check(Array.isArray(certificates), 'certificates')
  for (const [i, c] of certificates.entries()) {
    const path = `certificates[${i}]`
    localized(c.title, path + '.title')
    text(c.issuer, path + '.issuer')
    date(c.issued, path + '.issued')
    if (c.id) text(c.id, path + '.id')
  }
}
