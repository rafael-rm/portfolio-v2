import type { UI } from '../components/ui.ts'
import { required } from '../dom.ts'
import { wallpaper } from '../computer/wallpaper.ts'
export function terminal(ui: UI) {
  const {
    root,
    t,
    labels,
    profile,
    modal,
    viewURL,
    returnLink,
    link,
    lang,
    escapeText,
    socials,
    courses,
    mailTools,
    icon,
    embedded,
  } = ui
  const {
    name,
    initials,
    role,
    company,
    focus,
    stack,
    first,
    brand,
    skills,
    projects,
    jobs,
    contact: { email },
  } = profile
  const user = escapeText(first.toLowerCase())
  const commands = {
    whoami: t('Perfil e links', 'Profile and links'),
    about: labels.perfil,
    projects: t('Projetos e código', 'Projects and source'),
    experience: labels.experiencia,
    stack: labels.tecnologias,
    certificates: labels.certificados,
    contact: labels.contato,
    api: t('Abrir a API pessoal', 'Open the personal API'),
    history: t('Histórico da sessão', 'Session history'),
    clear: t('Limpar o terminal', 'Clear terminal'),
    help: t('Todos os comandos', 'All commands'),
  }
  const prompt = `<b class="user">${user}<span>@</span>dev</b> <b class="cwd">~</b> <b class="sign">❯</b>`
  const shortcuts: (keyof typeof commands)[] = [
    'projects',
    'experience',
    'stack',
    'certificates',
    'contact',
    'api',
    'help',
  ]
  const shortcut = (command: string, label = command) =>
    `<button data-command="${command}">${label}</button>`
  const expand = t('Expandir terminal', 'Expand terminal')
  const bar = embedded
    ? ''
    : `<header class="system-bar">
   <button class="system-home" data-command="whoami">${icon('terminal', 20)} ${escapeText(brand)}</button>${returnLink()}
   <time></time>${lang()}
 </header>`
  const expandControl = embedded
    ? ''
    : `<button class="expand" aria-label="${expand}" title="${expand}" aria-pressed="false">${icon('maximize', 17)}</button>`
  root.innerHTML = `${bar}
 <main class="desktop">
  <section class="console" aria-label="Terminal">
   <div class="titlebar">
    <span>${icon('terminal', 18)} ${user}@dev <i>~/portfolio</i></span>
    <button data-command="clear" title="${commands.clear}" aria-label="${t('clear — ', '')}${commands.clear}">${icon('close', 16)} <b>clear</b></button>
    ${expandControl}
   </div>
   <div class="output" role="log" aria-label="${t('Saída do terminal', 'Terminal output')}" tabindex="0"></div>
   <form class="prompt">
    <label for="command">${prompt}</label>
    <input spellcheck="false" autocapitalize="off" autocorrect="off" name="cmd" autocomplete="off" id="command" maxlength="100" aria-label="${t('Comando', 'Command')}" placeholder="${t('Digite um comando', 'Type a command')}">
    <button aria-label="${t('Executar', 'Run')}">↵</button>
   </form>
   <nav aria-label="${commands.help}">${shortcuts.map((cmd) => shortcut(cmd)).join('')}</nav>
  </section>
 </main>`
  if (!embedded) {
    const clock = required(root, 'time')
    const now = () =>
      (clock.textContent = new Date().toLocaleTimeString(t('pt-BR', 'en'), {
        hour: '2-digit',
        minute: '2-digit',
      }))
    now()
    setInterval(now, 15000)

    try {
      const wall = wallpaper(ui.initialNight)
      wall.className = 'wallpaper'
      wall.setAttribute('aria-hidden', 'true')
      root.prepend(wall)
    } catch (error) {
      console.warn('Wallpaper unavailable', error)
    }
  }
  const shell = required(root, '.console')
  const output = required(root, '.output')
  const field = required(root, 'input')
  const expandButton = root.querySelector<HTMLButtonElement>('.expand')
  const history: string[] = []
  let cursor = 0,
    draft = ''
  const logo =
    initials === 'RR'
      ? [
          '████████╗  ████████╗ ',
          '██╔═══██╗  ██╔═══██╗ ',
          '██║   ██║  ██║   ██║ ',
          '████████╔  ████████╔ ',
          '██╔══██╔╝  ██╔══██╔╝ ',
          '██║  ╚██╗  ██║  ╚██╗ ',
          '██║   ╚██╗ ██║   ╚██╗',
          '╚═╝    ╚═╝ ╚═╝    ╚═╝',
        ].join('\n')
      : escapeText(initials)
  const about = () => `<div class="fetch">
   <pre aria-hidden="true">${logo}</pre>
   <div><h1>${escapeText(name)}</h1><p>${escapeText(role)}${company ? ' @ ' + escapeText(company) : ''}</p>
   <p><span>stack</span> ${escapeText(stack.join(' / '))}</p>
   <p><span>${t('foco', 'focus')}</span> ${escapeText(focus)}</p>
   <div>${socials()}${link('mailto:' + email, t('E-mail', 'Email'))}</div></div>
  </div><p class="tip">${t('Experimente', 'Try')} ${shortcut('projects')} ${t('ou use', 'or use')} ${shortcut('help')} ${t('para ver os comandos.', 'for a list of commands.')}</p>`
  function response(command: string, args: string) {
    switch (command) {
      case 'whoami':
        return about()
      case 'about':
        return `<p>${escapeText(profile.intro)}</p><p>${escapeText(profile.about)}</p>`
      case 'projects': {
        if (!projects.length) return t('Nenhum projeto cadastrado.', 'No projects yet.')
        if (!args)
          return `<div class="cmd-list">${projects.map((p, i) => shortcut('projects ' + (i + 1), `<span>${i + 1}. ${escapeText(p.name)}</span> ${escapeText(p.summary)}`)).join('')}</div>`
        const item = projects.find((p, i) =>
          [String(i + 1), p.id, p.name.toLowerCase()].includes(args)
        )
        return item
          ? `<h3>${escapeText(item.name)}</h3><p>${escapeText(item.description)}</p><p>${escapeText(item.tech.join(' / '))}</p>${link(item.url, 'GitHub')}`
          : t(
              'Projeto não encontrado. Use projects para ver a lista.',
              'Project not found. Type projects for the list.'
            )
      }
      case 'experience':
        return jobs
          .map(
            (j) =>
              `<h3>${escapeText(j.company)} / ${escapeText(j.job)}</h3><small>${j.when}</small><p>${escapeText(j.description)}</p><small>${escapeText(j.tech.join(' / '))}</small>`
          )
          .join('')
      case 'stack':
        return escapeText(skills.join(' / '))
      case 'certificates':
        return courses()
      case 'contact':
        return mailTools() + socials()
      case 'api':
        return link(viewURL('api'), commands.api)
      case 'history':
        return history.map((line, i) => `<div>${i + 1}  ${escapeText(line)}</div>`).join('')
      case 'help':
        return `<div class="cmd-list">${Object.entries(commands)
          .map(([cmd, title]) => shortcut(cmd, `<span>${cmd}</span> ${title}`))
          .join('')}</div>
     <p>${t('Tab completa o comando. Use ↑ e ↓ para navegar pelo histórico.', 'Tab completes commands. Use ↑ and ↓ to browse history.')}</p>`
      default:
        return t('Comando desconhecido. Digite ', 'Unknown command. Type ') + shortcut('help') + '.'
    }
  }
  function execute(input: string) {
    const line = input.trim()
    if (!line) return
    const [cmd, ...args] = line.toLowerCase().split(/\s+/)
    history.push(line)
    if (history.length > 100) history.shift()
    cursor = history.length
    field.value = draft = ''
    if (cmd === 'clear') {
      output.replaceChildren()
      return
    }
    const item = document.createElement('section')
    item.innerHTML = `<div class="echo">${prompt} ${escapeText(line)}</div>${response(cmd, args.join(' '))}`
    output.append(item)
    if (output.childElementCount > 32) output.firstElementChild?.remove()
    output.scrollTop = item.offsetTop - 12
  }
  required(root, 'form').onsubmit = (e) => {
    e.preventDefault()
    execute(field.value)
  }
  root.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return
    const button = e.target.closest<HTMLButtonElement>('[data-command]')
    if (button?.dataset.command) {
      execute(button.dataset.command)
      if (matchMedia('(pointer:fine)').matches) field.focus({ preventScroll: true })
    } else if (e.target === output && !getSelection()?.toString()) field.focus()
  })
  if (expandButton)
    expandButton.onclick = () => {
      const expanded = shell.classList.toggle('wide')
      expandButton.setAttribute('aria-pressed', String(expanded))
      expandButton.title = expanded ? t('Restaurar', 'Restore') : expand
      expandButton.setAttribute('aria-label', expandButton.title)
    }
  field.onkeydown = (e) => {
    if (e.key === 'Tab' && field.value && !e.shiftKey) {
      const opts = Object.keys(commands).filter((c) => c.startsWith(field.value.toLowerCase()))
      if (opts.length === 1 && opts[0] !== field.value) {
        e.preventDefault()
        field.value = opts[0]
      }
    }
    if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      if (cursor === history.length) draft = field.value
      cursor = Math.max(0, Math.min(history.length, cursor + (e.key === 'ArrowUp' ? -1 : 1)))
      field.value = history[cursor] ?? draft
      field.setSelectionRange(field.value.length, field.value.length)
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault()
      execute('clear')
    }
  }
  execute('whoami')
  if (matchMedia('(pointer:fine)').matches && !modal.open) field.focus({ preventScroll: true })
}
