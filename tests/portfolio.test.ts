import type { PortfolioData } from '../src/data.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { data } from './portfolio-data.ts'
import { createProfile, projectList, resources } from '../src/model.ts'
import { validate } from '../scripts/validate.ts'
import { metadata } from '../src/metadata.ts'

test('A URL pública precisa ser uma base HTTPS sem consulta ou fragmento', () => {
  for (const siteUrl of [
    'http://example.com/',
    'https://example.com/en',
    'https://example.com/?a=1',
    'https://example.com/#x',
  ]) {
    assert.throws(() => validate({ ...data, siteUrl }), /siteUrl/)
  }
})

test('A identidade, o idioma e os dados de SEO vêm do mesmo perfil', () => {
  const raw = structuredClone(data)
  raw.siteUrl = 'https://example.org/site/'
  raw.profile.name = 'Ana Silva'
  for (const e of raw.experience) for (const p of e.positions) if (!p.end) p.end = p.start
  validate(raw)
  const profile = createProfile(raw, 'en')
  const { person, tags, url } = metadata(profile, 'en')
  assert.equal(profile.brand, 'example.org')
  assert.equal(url, raw.siteUrl + 'en/')
  assert.equal(person.name, raw.profile.name)
  assert.equal(person.worksFor, undefined)
  assert.equal(tags['twitter:description'], profile.intro)
  assert.equal(tags['og:image'], raw.siteUrl + 'assets/site-icon.png')
})

test('O conteúdo publicado é válido em ambos os idiomas', () => {
  validate(data)
  for (const lang of ['pt', 'en'] as const) {
    const profile = createProfile(data, lang)
    assert.equal(profile.projects.length, data.projects.length)
    assert.equal(profile.jobs.length, data.experience.flatMap((e) => e.positions).length)
    assert.deepEqual(profile.skills, [...new Set(Object.values(data.skills).flat())])
    assert.ok(!profile.intro.includes('{company}'))
    for (const course of data.certificates)
      assert(profile.certificates.some((c) => c.title === course.title[lang]))
  }
})

test('Um novo cargo alimenta o perfil e a resposta da API sem depender da ordem de cadastro', () => {
  const changed = structuredClone(data)
  for (const e of changed.experience)
    for (const p of e.positions) if (p.end === null) p.end = p.start
  changed.experience.push({
    company: 'Exemplo',
    positions: [
      {
        role: { pt: 'Engenheira', en: 'Engineer' },
        description: { pt: 'Serviços', en: 'Services' },
        about: { pt: 'Trabalho na {company}.', en: 'I work at {company}.' },
        tech: ['Go', 'SQL'],
        start: '2031-02',
        end: null,
      },
    ],
  })
  changed.profile.intro = { pt: '{role} na {company}.', en: '{role} at {company}.' }
  changed.profile.name = 'Maria Araújo'
  changed.contact.email = 'maria@example.org'
  validate(changed)
  const pt = createProfile(changed, 'pt')
  const en = createProfile(changed, 'en')
  assert.equal(pt.intro, 'Engenheira na Exemplo.')
  assert.equal(en.intro, 'Engineer at Exemplo.')
  assert.equal(pt.about, changed.profile.about.pt + ' Trabalho na Exemplo.')
  assert.equal(en.about, changed.profile.about.en + ' I work at Exemplo.')
  assert.equal(pt.initials, 'MA')
  assert.equal(pt.jobs[0].when, 'Fev 2031 – presente')
  assert.equal(en.jobs[0].when, 'Feb 2031 – present')
  const api = resources(en, (_, eng) => eng, {})
  const entry = api.sections.find((e) => e.id === 'perfil')
  assert(entry)
  assert.equal(entry.path, '/v1/profile')
  assert.deepEqual(api.entries.find((item) => item.path === '/v1/profile'), entry)
  const response = entry.value
  assert.equal(response.email, changed.contact.email)
  assert.equal(response.name, changed.profile.name)
  assert.equal(response.company, 'Exemplo')
  assert.equal(response.role, en.role)
  assert.deepEqual(response.stack, ['Go', 'SQL'])
})

test('Um projeto no JSON gera filtro, rota, repositório e conteúdo bilíngue', () => {
  const changed = structuredClone(data)
  const project: PortfolioData['projects'][number] = {
    id: 'example-new',
    name: 'New',
    kind: 'library',
    summary: { pt: 'Resumo', en: 'Summary' },
    description: { pt: 'Texto', en: 'Copy' },
    tech: ['NewTech'],
  }
  changed.projects.push(project)
  validate(changed)
  for (const lang of ['pt', 'en'] as const) {
    const profile = createProfile(changed, lang)
    assert(profile.technologies.includes('NewTech'))
    const list = projectList(profile.projects, 'NewTech')
    assert.equal(list.length, 1)
    const { repos } = resources(profile, (pt, en) => (lang === 'pt' ? pt : en), {})
    const repo = repos.find((r) => r.path === list[0].path)
    assert(repo)
    assert.equal(repo.label, project.name)
    assert.equal(repo.description, project.description[lang])
    assert.equal(repo.value.source, changed.contact.github.replace(/\/$/, '') + '/' + project.id)
    assert.equal(repo.value.summary, project.summary[lang])
  }
})

test('A API mantém as rotas de perfil e projetos quando a lista de projetos está vazia', () => {
  const empty = { ...data, projects: [] }
  validate(empty)
  const profile = createProfile(empty, 'pt')
  const { entries, repos } = resources(profile, (pt) => pt, {})
  assert.deepEqual(profile.technologies, [])
  assert.deepEqual(repos, [])
  assert.deepEqual(entries.find((item) => item.path === '/v1/projects')?.value, [])
  assert(entries.some((item) => item.path === '/v1/profile'))
})

test('Ícone e código de credencial podem ser omitidos, nulos ou vazios', () => {
  const title = { pt: 'Exemplo', en: 'Example' }
  const project = {
    id: 'example',
    name: 'Example',
    kind: 'app',
    summary: title,
    description: title,
    tech: ['TS'],
  }
  const course = { title, issuer: 'School', issuedAt: '2025-01' }
  for (const value of [undefined, null, '']) {
    const input = {
      ...data,
      projects: [value === undefined ? project : { ...project, icon: value }],
      certificates: [value === undefined ? course : { ...course, id: value }],
    }
    validate(input)
    const profile = createProfile(input, 'pt')
    const { repos, sections } = resources(profile, (pt) => pt, {})
    assert.equal(profile.projects[0].icon, 'box')
    assert.equal(repos[0].glyph, 'box')
    const certificates = sections.find((item) => item.id === 'certificados')
    assert.deepEqual(certificates?.value, [{ ...course, title: title.pt }])
  }
  assert.throws(() => validate({ ...data, projects: [{ ...project, icon: 12 }] }), /projects\[0\]\.icon/)
  assert.throws(
    () => validate({ ...data, certificates: [{ ...course, id: 12 }] }),
    /certificates\[0\]\.id/
  )
})

test('A data e o título do certificado são localizados', () => {
  const changed = structuredClone(data)
  changed.certificates = [
    { issuer: 'School', title: { pt: 'Curso', en: 'Course' }, issuedAt: '2026-10' },
  ]
  validate(changed)
  const pt = createProfile(changed, 'pt')
  const en = createProfile(changed, 'en')
  assert.equal(pt.certificates[0].issuedAtLabel, 'Out 2026')
  assert.equal(en.certificates[0].issuedAtLabel, 'Oct 2026')
  assert.equal(en.certificates[0].title, 'Course')
})

test('A API mantém issuedAt no formato AAAA-MM, em ordem decrescente', () => {
  const changed = structuredClone(data)
  const course = { issuer: 'School', title: { pt: 'Curso', en: 'Course' } }
  changed.certificates = [
    { ...course, issuedAt: '2023-06' },
    { ...course, issuedAt: '2025-01' },
  ]
  validate(changed)
  const profile = createProfile(changed, 'en')
  const { sections } = resources(profile, (_, en) => en, {})
  const certificates = sections.find((entry) => entry.path === '/v1/certificates')
  assert(certificates)
  assert.deepEqual(certificates.value, [
    { title: 'Course', issuer: 'School', issuedAt: '2025-01' },
    { title: 'Course', issuer: 'School', issuedAt: '2023-06' },
  ])
  changed.certificates[0].issuedAt = '2025-13'
  assert.throws(() => validate(changed), /certificates\[0\]\.issuedAt/)
})

test('Conteúdo incompleto, link inseguro e rota duplicada impedem a publicação', () => {
  const changed = structuredClone(data)
  changed.projects = [
    {
      id: 'new',
      name: 'Test',
      kind: 'app',
      summary: { pt: 'Teste', en: 'Test' },
      description: { pt: 'Texto', en: 'Text' },
      tech: ['Tool'],
    },
  ]
  const incomplete = { ...changed.projects[0], summary: { pt: 'Teste' } }
  assert.throws(() => validate({ ...changed, projects: [incomplete] }), /summary\.en/)
  changed.projects.push(changed.projects[0])
  assert.throws(() => validate(changed), /\.id/)
  changed.projects = []
  changed.contact.github = 'javascript:void(0)'
  assert.throws(() => validate(changed), /contact\.github/)
})

test('Os atalhos do portfólio apontam para os dados do perfil nos dois idiomas', () => {
  for (const lang of ['pt', 'en'] as const) {
    const profile = createProfile(data, lang)
    const { sections } = resources(profile, (pt, en) => (lang === 'pt' ? pt : en), {})
    const about = sections.find((section) => section.id === 'perfil')
    const projects = sections.find((section) => section.id === 'projetos')
    const experience = sections.find((section) => section.id === 'experiencia')
    assert(about && projects && experience)
    assert.equal(about.path, '/v1/profile')
    assert.equal(about.value.name, profile.name)
    assert.equal(projects.path, '/v1/projects')
    assert.deepEqual(projects.value, projectList(profile.projects))
    assert.equal(experience.path, '/v1/experience')
    assert.deepEqual(
      experience.value.map((job) => job.work),
      profile.jobs.map((job) => job.description)
    )
  }
})

test('Sem vínculo ativo, a apresentação e a API não atribuem um empregador atual', () => {
  const changed = structuredClone(data)
  for (const company of changed.experience) {
    for (const job of company.positions) if (job.end === null) job.end = job.start
  }
  validate(changed)
  for (const lang of ['pt', 'en'] as const) {
    const profile = createProfile(changed, lang)
    assert.equal(profile.company, null)
    assert.equal(profile.about, changed.profile.about[lang])
    assert.ok(profile.jobs.every((job) => job.end))
    assert.ok(!profile.intro.includes(profile.jobs[0].company))
    assert.ok(!profile.intro.includes('{'))
    assert.ok(!profile.intro.includes('null'))
    const { sections } = resources(profile, (pt, en) => (lang === 'pt' ? pt : en), {})
    const api = sections.find((entry) => entry.id === 'perfil')
    assert(api)
    assert.equal(api.value.company, null)
    assert.equal(api.description, profile.intro)
    assert.deepEqual(profile.stack, profile.jobs[0].tech)
  }
})

test('A validação rejeita meses de tipo incorreto antes de ordenar os dados', () => {
  const certificates = [
    { title: { pt: 'Curso', en: 'Course' }, issuer: 'School', issuedAt: ['2025-01'] },
  ]
  assert.throws(() => validate({ ...data, certificates }), /certificates\[0\]\.issuedAt/)
  const employer = data.experience[0]
  const positions = [{ ...employer.positions[0], start: ['2020-01'] }]
  const experience = [{ ...employer, positions }]
  assert.throws(() => validate({ ...data, experience }), /positions\[0\]\.start/)
})

test('Os campos traduzidos só aceitam marcadores conhecidos e completos', () => {
  const changed = structuredClone(data)
  changed.profile.intro.en = 'Work at {employer}'
  assert.throws(() => validate(changed), /profile\.intro\.en.*employer/)
  changed.profile.intro.en = 'I use {stack}'
  changed.profile.introWithoutCompany.pt = 'Trabalho na {company}'
  assert.throws(() => validate(changed), /introWithoutCompany\.pt/)
  changed.profile.introWithoutCompany.pt = 'Crio {stack'
  assert.throws(() => validate(changed), /introWithoutCompany\.pt/)
})

test('Links HTTPS podem apontar à raiz, mas o perfil do GitHub exige o usuário', () => {
  const changed = structuredClone(data)
  changed.projects = [
    {
      id: 'example',
      kind: 'app',
      name: 'Example',
      summary: { pt: 'Breve', en: 'Brief' },
      description: { pt: 'Algo', en: 'Something' },
      tech: ['JS'],
      url: 'https://example.com/',
    },
  ]
  validate(changed)
  assert.equal(createProfile(changed, 'pt').projects[0].url, 'https://example.com/')
  for (const url of ['http://example.com', 'https://', 'invalid', '']) {
    changed.projects[0].url = url
    assert.throws(() => validate(changed), /projects\[0\]\.url/)
  }
  changed.projects = []
  changed.contact.github = 'https://github.com/'
  assert.throws(() => validate(changed), /contact\.github/)
})
