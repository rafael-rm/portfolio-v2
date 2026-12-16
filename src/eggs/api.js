import {
  profile,
  root,
  t,
  labels,
  modal,
  reduced,
  viewURL,
  icon,
  returnLink,
  link,
  lang,
  mailTools,
  socials,
  jobList,
  courses,
  escapeText,
  projectLink,
  showDialog,
  tags,
  catalog,
} from '../components/ui.js'
import { projectList } from '../model.js'

export function api() {
  const {
    projects,
    contact: { github, email, linkedin },
    role,
    brand,
    technologies,
  } = profile
  const { sections, repos, entries } = catalog
  const route = (entry) => entry.path
  const toTerminal = `<a class="api-shell-link" href="${viewURL('terminal')}" title="Terminal" aria-label="Terminal">${icon('terminal', 18)}<span>Terminal</span></a>`
  let reader = false
  const docs = t('Documentação', 'Documentation')
  const find = t('Buscar', 'Search')
  const shortcut = `<button data-search aria-label="${find}">${icon('search', 18)}<span>${find}</span><kbd>${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd></button>`
  const links = (items) =>
    items
      .map(({ id, label, glyph }) => `<a href="#${id}">${icon(glyph, 17)}${escapeText(label)}</a>`)
      .join('')
  root.innerHTML = `<aside class="api-side">
    <a class="brand-api" href="#perfil">${icon('layers', 29)}${escapeText(brand)}</a>
    ${shortcut}
    <nav><b>${t('Referência', 'Reference')}<span>v1</span></b>${links(sections)}
    <b>${t('Repositórios', 'Repositories')}<span>${repos.length}</span></b>${links(repos)}</nav>
    </aside>
    <div class="doc">
      <header class="api-bar"><a class="mobile-api" href="#perfil">${icon('layers', 24)}${escapeText(brand)}</a>
      <div>${icon('book', 18)}${docs}${icon('next', 14)}<b></b></div>
      ${returnLink()}${toTerminal}${link(github, 'GitHub')}${shortcut}${lang()}<button class="menu" data-menu aria-label="Menu">${icon('menu', 24)}</button></header>
      <main></main>
    </div>`
  function syntax(match) {
    const escaped = escapeText(match)
    if (match.endsWith(':')) return `<span class="key">${escaped}</span>`
    const text = JSON.parse(match)
    const repo = repos.find((item) => route(item) === text)
    const url = repo
      ? '#' + repo.id
      : text === email
        ? 'mailto:' + email
        : text === github || text === linkedin || projects.some((p) => p.url === text)
          ? text
          : null
    if (!url) return `<span class="str">${escaped}</span>`
    return `<span class="str">"<a href="${escapeText(url)}" ${url.startsWith('https:') ? 'target="_blank" rel="noopener noreferrer"' : ''}>${escapeText(text)}</a>"</span>`
  }
  function jsonLines(value) {
    return JSON.stringify(value, null, 2)
      .replace(
        /\[\s+("[^\[\]{}]+?")\s+\]/g,
        (_, items) => '[' + items.replace(/\s*\n\s*/g, ' ') + ']'
      )
      .replace(/"(?:[^"\\]|\\.)*"(?:\s*:)?/g, syntax)
      .split('\n')
      .map((line, i) => `<div><i>${i + 1}</i><code>${line}</code></div>`)
      .join('')
  }
  function showResource() {
    const entry = entries.find((item) => item.id === location.hash.slice(1)) || entries[0]
    const { id, label, heading, description, value } = entry
    const project = projects.find((p) => p.id === id)
    const main = root.querySelector('main')
    const action = t('Executar', 'Run')
    const runLabel = t('Executar consulta', 'Run query')
    const renderFilters = id === 'projetos'
    root.querySelector('.api-bar b').textContent = label
    root
      .querySelectorAll('nav a')
      .forEach((a) => a.setAttribute('aria-current', a.hash === '#' + id ? 'page' : 'false'))
    main.innerHTML = `
      <section class="api-hero"><div><h1>${escapeText(heading)}</h1><p>${escapeText(description)}</p></div>${apiArt()}</section>
      <form class="endpoint"><span>GET</span>
        <label><b>${route(entry)}</b>${icon('expand', 15)}<select aria-label="${t('Recurso', 'Resource')}">${entries.map((e) => `<option value="${e.id}" ${e === entry ? 'selected' : ''}>${route(e)}</option>`).join('')}</select></label>
        <button id="run" title="${runLabel}">${icon('play', 15)}${action}</button>
      </form>
      ${renderFilters ? `<div class="params">${['', ...technologies].map((f) => `<button data-tech="${escapeText(f)}">${escapeText(f) || t('Todos', 'All')}</button>`).join('')}</div>` : ''}
      <section class="response">
        <div><button data-mode="json">${icon('code', 16)} JSON</button><button data-mode="read">${icon('book', 16)} ${t('Leitura', 'Read')}</button>
        <span class="status">200 OK</span>
        <button data-save aria-label="${t('Baixar JSON', 'Download JSON')}" title="${t('Baixar JSON', 'Download JSON')}">${icon('save', 17)}</button><button data-copy title="${t('Copiar JSON', 'Copy JSON')}" aria-label="${t('Copiar JSON', 'Copy JSON')}"></button></div>
        <pre></pre><article class="read-view"></article>
      </section>
      <p class="offline" aria-live="polite"></p>
      <div class="related"></div>`
    let tech = '',
      json
    const view = main.querySelector('.read-view')
    const note = main.querySelector('.offline')
    const select = main.querySelector('select')
    const copy = main.querySelector('[data-copy]')
    const pre = main.querySelector('pre')
    const endpoint = main.querySelector('.endpoint')
    const run = main.querySelector('#run')
    function mode(read) {
      reader = read
      main.querySelector('[data-mode=json]').setAttribute('aria-pressed', !reader)
      main.querySelector('[data-mode=read]').setAttribute('aria-pressed', reader)
      pre.hidden = reader
      view.hidden = !reader
      main.querySelector('.related').hidden = renderFilters
    }
    main
      .querySelectorAll('[data-mode]')
      .forEach((b) => (b.onclick = () => mode(b.dataset.mode === 'read')))
    function update() {
      const list = renderFilters ? projects.filter((p) => !tech || p.tech.includes(tech)) : []
      json = renderFilters && tech ? projectList(list) : value
      pre.innerHTML = jsonLines(json)
      pre.scrollTop = 0
      view.scrollTop = 0
      copy.innerHTML = icon('copy', 16) + '<span>' + t('Copiar', 'Copy') + '</span>'
      let extra = ''
      if (id === 'perfil') {
        view.innerHTML = `<h2>${escapeText(role)} · ${escapeText(profile.company)}</h2><p>${escapeText(profile.about)}</p>${socials()}${tags(value.stack)}`
        if (repos.length)
          extra = `<h2>${t('Projetos em destaque', 'Featured projects')}</h2>${links(repos.slice(0, 3))}`
      } else if (renderFilters) {
        view.innerHTML = list
          .map(
            (p) =>
              `<a class="item" href="#${p.id}"><b>${escapeText(p.name)}</b>${escapeText(p.summary)}</a>`
          )
          .join('')
        if (!list.length) view.textContent = t('Nenhum projeto encontrado.', 'No projects found.')
      } else if (project) {
        view.innerHTML = `<p>${escapeText(project.summary)}</p>${tags(project.tech)}`
        extra = projectLink(project) + links(sections.filter((item) => item.id === 'projetos'))
      } else if (id === 'contato') {
        view.innerHTML = mailTools() + socials()
      } else {
        if (id === 'experiencia') view.innerHTML = jobList()
        if (id === 'certificados') view.innerHTML = courses()
        if (id === 'tecnologias') view.innerHTML = tags(profile.skills)
        extra = links(sections.filter((item) => ['projetos', 'contato'].includes(item.id)))
      }
      main.querySelector('.related').innerHTML = extra
      endpoint.querySelector('b').textContent =
        route(entry) + (tech ? '?tech=' + encodeURIComponent(tech) : '')
      main
        .querySelectorAll('[data-tech]')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.tech === tech))
      note.textContent =
        t('Consulta local', 'Local query') +
        ' / ' +
        (renderFilters
          ? list.length +
            ' ' +
            (list.length === 1 ? t('projeto', 'project') : labels.projetos.toLowerCase())
          : route(entry))
      mode(reader)
    }
    select.onchange = () => {
      endpoint.querySelector('b').textContent = route(entries.find((e) => e.id === select.value))
      if (select.value !== id)
        note.textContent = t(
          'Execute a consulta para atualizar a resposta.',
          'Run the query to update the response.'
        )
      else update()
    }
    main.querySelectorAll('[data-tech]').forEach(
      (b) =>
        (b.onclick = () => {
          tech = b.dataset.tech
          select.value = id
          update()
        })
    )
    endpoint.onsubmit = (e) => {
      e.preventDefault()
      if (select.value !== id) {
        location.hash = select.value
        return
      }
      update()
      run.innerHTML = icon('check', 16) + t('Pronto', 'Done')
      note.textContent =
        t('Consulta local concluída às ', 'Local query completed at ') +
        new Date().toLocaleTimeString()
      if (!reduced.matches)
        main
          .querySelector('.response')
          .animate([{ opacity: 0.65 }, { opacity: 1 }], { duration: 240 })
      setTimeout(() => (run.innerHTML = icon('play', 15) + action), 1200)
    }
    main.querySelector('[data-save]').onclick = () => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' })
      )
      const a = document.createElement('a')
      a.download = profile.username + '-' + route(entry).split('/').pop() + '.json'
      a.href = url
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    copy.onclick = async () => {
      const result = JSON.stringify(json, null, 2)
      try {
        await navigator.clipboard.writeText(result)
        copy.innerHTML = icon('check', 16) + '<span>' + t('Copiado', 'Copied') + '</span>'
      } catch {
        const area = document.createElement('textarea')
        area.value = result
        area.setAttribute('aria-label', 'JSON')
        note.textContent = t('Copie o texto selecionado.', 'Copy the selected text.')
        note.append(area)
        area.select()
      }
    }
    update()
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  window.addEventListener('hashchange', showResource)
  function search() {
    showDialog(
      `<h2 id="dialog-title">${find}</h2><input aria-label="${find}" placeholder="${t('Projeto ou recurso', 'Project or resource')}"><div id="matches"></div>`,
      'api-search'
    )
    const term = modal.querySelector('input')
    // Local HTML frames cannot request automatic focus. This follows an explicit search action.
    term.focus()
    const normalize = (s) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
    let selected = 0
    function highlight() {
      const items = modal.querySelectorAll('#matches a')
      items.forEach((a, i) => a.classList.toggle('highlight', i === selected))
      items[selected]?.scrollIntoView({ block: 'nearest' })
    }
    term.oninput = () => {
      const needle = normalize(term.value.trim())
      // Prefer a resource's own name to a reference from another record.
      const score = (e) =>
        [e.label, route(e), e.heading, JSON.stringify(e.value), e.description].findIndex((text) =>
          normalize(text).includes(needle)
        )
      const list = entries.filter((e) => score(e) >= 0).sort((a, b) => score(a) - score(b))
      modal.querySelector('#matches').innerHTML = list.length
        ? links(list)
        : t('Nenhum resultado. Tente outro termo.', 'No results. Try another search.')
      selected = 0
      highlight()
    }
    term.oninput()
    term.onkeydown = (e) => {
      const items = modal.querySelectorAll('#matches a')
      if (!items.length) return
      if (e.key === 'Enter') {
        // The dialog returns focus to the search button. Do not activate it again.
        e.preventDefault()
        items[selected].click()
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        selected = (selected + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
        highlight()
      }
    }
  }
  root.querySelectorAll('[data-search]').forEach((b) => (b.onclick = search))
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (!modal.open) search()
    }
  })
  showResource()
}

function apiArt() {
  const cube = (x, y, z, size, top, left, right) => {
    const X = 130 + 36 * (x - y),
      Y = 91 + 19 * (x + y) - 40 * z
    return `<g transform="translate(${X} ${Y}) scale(${size})" stroke="#1a1825" stroke-width="2.2" stroke-linejoin="round">
      <path d="M0-36 34-18 0 0-34-18Z" fill="${top}"/><path d="M0 0v38l-34-18v-38Z" fill="${left}"/><path d="M0 0v38l34-18v-38Z" fill="${right}"/></g>`
  }
  const purple = ['#decfff', '#ad8cf5', '#805ed2'],
    orange = ['#ffdcc3', '#ffa078', '#e56e61'],
    green = ['#a8fff0', '#56d6b3', '#27a78f']
  return `<svg class="api-art" viewBox="0 0 260 210" aria-hidden="true">
    <g stroke="#777092" stroke-dasharray="4 4" fill="none"><path d="M7 139 226 23M36 62l206 110M19 101l179 95M70 191l176-94M130 20v176"/></g>
    ${cube(0, 0, 0, 1, ...purple)}${cube(0, 1, 0, 1, ...purple)}${cube(1, 0, 0, 1, ...orange)}${cube(1, 1, 0, 1, ...purple)}
    ${cube(0, 0, 1, 1, ...purple)}${cube(1, 0, 1, 1, ...purple)}${cube(0, 1, 1, 1, ...purple)}
    ${cube(-0.4, 1.8, 0.3, 0.65, ...green)}${cube(1.5, -1.1, 1, 0.48, ...orange)}
    ${cube(2.6, 1.3, 0.5, 0.55, ...purple)}${cube(-1.5, 0, 0.1, 0.32, ...orange)}
  </svg>`
}
