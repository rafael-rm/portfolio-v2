export const profileTokens = ['company', 'role', 'stack']

export function createProfile(data, language) {
  const { profile, contact, experience } = data
  const locale = language === 'pt' ? 'pt-BR' : 'en'
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  function date(value) {
    if (!value) return language === 'pt' ? 'presente' : 'present'
    const text = month.format(new Date(value + '-01T00:00:00Z')).replace('.', '')
    return text[0].toUpperCase() + text.slice(1) + ' ' + value.slice(0, 4)
  }
  const positions = experience
    .flatMap(({ company, positions }) => positions.map((position) => ({ ...position, company })))
    .sort((a, b) => b.start.localeCompare(a.start))
  const current = positions.find((position) => !position.end)
  const latest = current ?? positions[0]
  const jobs = positions.map(({ start, end, tech, company, role, description }) => ({
    start,
    end,
    tech,
    company,
    job: role[language],
    description: description[language],
    when: date(start) + ' – ' + date(end),
  }))
  const company = current?.company ?? null
  const [first, ...rest] = profile.name.trim().split(/\s+/)
  const username = new URL(contact.github).pathname.split('/').filter(Boolean)[0]
  const values = {
    company,
    role: latest.role[language],
    stack: new Intl.ListFormat(locale).format(latest.tech.slice(0, 2)),
  }
  const translate = (field) =>
    field[language].replace(/\{([^{}]+)\}/g, (token, key) =>
      profileTokens.includes(key) ? (values[key] ?? '') : token
    )
  const projects = data.projects.map((project) => ({
    ...project,
    summary: project.summary[language],
    description: project.description[language],
    url: project.url || contact.github.replace(/\/$/, '') + '/' + project.id,
  }))
  const certificates = data.certificates
    .map((item) => ({
      ...item,
      title: item.title[language],
      issuedAtLabel: date(item.issuedAt),
    }))
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
  return {
    name: profile.name,
    first,
    last: rest.join(' '),
    initials: (first[0] + (rest.at(-1)?.[0] ?? '')).toUpperCase(),
    username,
    siteUrl: data.siteUrl,
    brand: new URL(data.siteUrl).hostname,
    role: values.role,
    company,
    intro: translate(current ? profile.intro : profile.introWithoutCompany),
    about: [profile.about, current?.about].filter(Boolean).map(translate).join(' '),
    focus: translate(profile.focus),
    stack: latest.tech,
    contact,
    jobs,
    projects,
    certificates,
    groups: data.skills,
    skills: [...new Set(Object.values(data.skills).flat())],
    technologies: [...new Set(projects.flatMap((p) => p.tech))],
  }
}

export function projectList(projects, tech = '') {
  return projects
    .filter((p) => !tech || p.tech.includes(tech))
    .map((p) => ({
      name: p.name,
      path: '/v1/projects/' + p.id,
      stack: p.tech,
    }))
}

export function resources(profile, t, labels) {
  const {
    name,
    role,
    company,
    intro,
    about,
    focus,
    stack,
    groups,
    contact,
    projects,
    jobs,
    certificates,
  } = profile
  const resource = (id, path, glyph, description, value, label = labels[id], heading = label) => ({
    id,
    path: '/v1/' + path,
    glyph,
    description,
    value,
    label,
    heading,
  })
  const issuers = [...new Set(certificates.map((c) => c.issuer))]
  const list = new Intl.ListFormat(t('pt-BR', 'en'))
  const sections = [
    resource(
      'perfil',
      'profile',
      'person',
      intro,
      { name, role, company, focus, stack, ...contact },
      t('Perfil', 'Profile'),
      name
    ),
    resource(
      'projetos',
      'projects',
      'box',
      t(
        'Explore os repositórios por tecnologia ou abra um caminho para ver os detalhes.',
        'Filter repositories by technology or open a path to see the details.'
      ),
      projectList(projects)
    ),
    resource(
      'experiencia',
      'experience',
      'brief',
      about,
      jobs.map((j) => ({
        company: j.company,
        role: j.job,
        period: j.when,
        work: j.description,
        stack: j.tech,
      }))
    ),
    resource(
      'tecnologias',
      'stack',
      'layers',
      t(
        'Linguagens, bancos de dados e ferramentas que uso nos meus projetos.',
        'Languages, databases and tools I use in my projects.'
      ),
      groups
    ),
    resource(
      'contato',
      'contact',
      'mail',
      t(
        'Para falar sobre uma oportunidade ou tirar uma dúvida, me envie um e-mail.',
        'Email me to discuss an opportunity or ask a question.'
      ),
      contact
    ),
    resource(
      'certificados',
      'certificates',
      'award',
      issuers.length
        ? t('Cursos de ', 'Courses from ') + list.format(issuers) + '.'
        : labels.certificados,
      certificates.map(({ title, issuer, issuedAt, id }) => ({
        title,
        issuer,
        issuedAt,
        ...(id ? { id } : {}),
      }))
    ),
  ]
  const repos = projects.map((p) =>
    resource(
      p.id,
      'projects/' + p.id,
      p.icon || 'box',
      p.description,
      {
        name: p.name,
        summary: p.summary,
        description: p.description,
        technologies: p.tech,
        source: p.url,
      },
      p.name
    )
  )
  return { sections, repos, entries: [...sections, ...repos] }
}
