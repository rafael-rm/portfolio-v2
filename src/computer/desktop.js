const apps = ['api', 'terminal']
export function desktop(ui, getArt) {
  const { t, labels, profile, viewURL, reduced, escapeText, icon } = ui
  const menu = t('Área de trabalho', 'Desktop')
  const back = t('Voltar ao portfólio', 'Back to portfolio')
  const { icons } = getArt()
  function button(key, label, glyph) {
    return `<button data-control="${key}" aria-label="${label}" title="${label}">${icon(glyph, 18)}</button>`
  }

  const shell = document.createElement('dialog')
  shell.className = 'workspace'
  shell.setAttribute('aria-label', menu)
  shell.innerHTML = `<header>
  <b>${escapeText(profile.brand)}</b>
  <div class="running" hidden>${button('home', menu, 'grid')}</div>
  <time></time>
  <button data-control="exit" title="${back}" aria-label="${back}">${icon('left', 18)}${t('Voltar', 'Back')}</button>
 </header>
 <div class="shortcuts"></div>
 <section class="application" hidden>
   <div class="window-bar">
   <strong></strong>
   ${button('min', t('Minimizar', 'Minimize'), 'min')}
   ${button('size', t('Maximizar', 'Maximize'), 'maximize')}
   ${button('close', t('Fechar programa', 'Close program'), 'close')}
   </div>
 </section>`
  const el = (q) => shell.querySelector(q)
  const launch = el('.shortcuts'),
    tabs = el('.running'),
    pane = el('.application')
  const openFrames = new Map()
  let active = null,
    timer
  for (const { name, canvas } of icons) {
    for (const section of [launch, tabs]) {
      const trigger = document.createElement('button')
      trigger.dataset.open = name
      if (section === tabs) trigger.title = labels[name]
      trigger.setAttribute('aria-label', labels[name])
      const logo = document.createElement('img')
      logo.width = logo.height = 64
      logo.alt = ''
      logo.src = canvas.toDataURL()
      const title = document.createElement('span')
      title.textContent = labels[name]
      trigger.append(logo, title)
      section.append(trigger)
    }
  }
  function refresh() {
    const working = Boolean(active)
    shell.classList.toggle('working', working)
    pane.hidden = tabs.hidden = working === false
    launch.hidden = el('header b').hidden = working
    for (const name of apps) {
      const frame = openFrames.get(name)
      if (frame) frame.hidden = name !== active
      tabs
        .querySelector(`[data-open="${name}"]`)
        .setAttribute('aria-pressed', String(active === name))
      launch.querySelector(`[data-open="${name}"]`).classList.toggle('loaded', Boolean(frame))
    }
  }
  function open(name, hash = '') {
    if (!apps.includes(name)) return
    // A section link starts a fresh query. Switching tabs still resumes the current session.
    if (hash && openFrames.has(name)) {
      openFrames.get(name).remove()
      openFrames.delete(name)
    }
    if (!openFrames.has(name)) {
      const frame = document.createElement('iframe')
      frame.title = labels[name]
      frame.src = viewURL(name) + '&embedded=1' + hash
      openFrames.set(name, frame)
      pane.append(frame)
    }
    active = name
    refresh()
    el('.window-bar strong').innerHTML =
      icon(name === 'api' ? 'code' : 'terminal', 17) + labels[name]
    const frame = openFrames.get(name)
    frame.focus({ preventScroll: true })
    frame.contentWindow.postMessage('resume', '*')
    if (!reduced.matches)
      pane.animate(
        [
          { transform: 'translateY(8px) scale(.985)', opacity: 0.6 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 168 }
      )
  }
  function maximize(on) {
    shell.classList.toggle('maxed', on)
    const toggle = el('[data-control=size]')
    toggle.title = on ? t('Restaurar', 'Restore') : t('Maximizar', 'Maximize')
    toggle.setAttribute('aria-label', toggle.title)
    toggle.setAttribute('aria-pressed', String(on))
  }
  function minimize() {
    const previous = active
    active = null
    refresh()
    if (shell.open)
      launch.querySelector(`[data-open="${previous || 'api'}"]`).focus({ preventScroll: true })
  }
  function clock() {
    el('time').textContent = new Date().toTimeString().slice(0, 5)
  }
  const viewport = window.visualViewport
  function fit() {
    if (!viewport?.height) return
    shell.style.setProperty('--available', viewport.height + 'px')
    shell.style.setProperty('--viewport-top', viewport.offsetTop + 'px')
  }
  function stopFitting() {
    viewport?.removeEventListener('resize', fit)
    viewport?.removeEventListener('scroll', fit)
  }
  shell.addEventListener('click', (e) => {
    if (e.target === shell) {
      const r = shell.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        shell.close()
    }
    const key = e.target.closest('button')?.dataset
    if (!key) return
    if (key.open) return key.open === active ? minimize() : open(key.open)
    switch (key.control) {
      case 'min':
      case 'home':
        minimize()
        break
      case 'size':
        maximize(!shell.classList.contains('maxed'))
        break
      case 'close':
        openFrames.get(active).remove()
        openFrames.delete(active)
        minimize()
        break
      case 'exit':
        shell.close()
        break
    }
  })
  shell.addEventListener('cancel', (e) => {
    if (active) {
      e.preventDefault()
      minimize()
    }
  })
  shell.addEventListener('close', () => {
    // A shortcut can reopen the dialog before the previous close event is dispatched.
    if (shell.open) return
    clearInterval(timer)
    timer = undefined
    stopFitting()
    minimize()
  })
  function onMessage(e) {
    if (!shell.open || !active || e.source !== openFrames.get(active).contentWindow) return
    if (e.data === 'minimize') minimize()
    else if (apps.includes(e.data)) open(e.data)
  }
  document.body.append(shell)
  window.addEventListener('message', onMessage)
  function wake(rect, name, hash) {
    if (shell.open) return
    const { wall } = getArt()
    if (wall.parentNode !== shell) {
      el('canvas')?.remove()
      shell.prepend(wall)
    }
    maximize(false)
    fit()
    clock()
    timer ??= setInterval(clock, 15000)
    viewport?.addEventListener('resize', fit)
    viewport?.addEventListener('scroll', fit)
    shell.showModal()
    if (apps.includes(name)) open(name, hash)
    else minimize()
    if (reduced.matches) return
    if (!rect) {
      // The physical monitor may be far outside the viewport when a section is selected.
      shell.animate(
        [
          { transform: 'translateY(10px) scale(.97)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 200, easing: 'ease-out' }
      )
      return
    }
    const r = shell.getBoundingClientRect()
    const x = rect.left + rect.width / 2 - r.left - r.width / 2
    const y = rect.top + rect.height / 2 - r.top - r.height / 2
    shell.animate(
      [
        {
          transform: `translate(${x}px,${y}px) scale(${rect.width / r.width},${rect.height / r.height})`,
          opacity: 0.84,
        },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 335, easing: 'cubic-bezier(.18,.78,.26,1)' }
    )
  }
  function destroy() {
    clearInterval(timer)
    stopFitting()
    window.removeEventListener('message', onMessage)
    el('canvas')?.remove()
    shell.remove()
  }
  return { wake, destroy }
}

export function connectApp({ embedded, modal }) {
  if (!embedded) return
  document.body.classList.add('embedded')
  document.addEventListener(
    'click',
    (e) => {
      const link = e.target.closest('a')
      if (!link?.getAttribute('href')?.startsWith('?')) return
      const name = new URL(link.href).searchParams.get('view')
      if (!apps.includes(name)) return
      e.preventDefault()
      parent.postMessage(name, '*')
    },
    true
  )
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || modal.open) return
    e.preventDefault()
    parent.postMessage('minimize', '*')
  })
  window.addEventListener('message', (e) => {
    if (e.source === parent && e.data === 'resume' && matchMedia('(pointer:fine)').matches)
      document.getElementById('command')?.focus({ preventScroll: true })
  })
}
