function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function setupSearch(ui, navigate) {
  const {
    root,
    modal,
    t,
    showDialog,
    icon,
    escapeText,
    catalog: { entries },
  } = ui
  const find = t('Buscar', 'Search')
  const records = entries.map((entry) => ({
    entry,
    fields: [
      entry.label,
      entry.path,
      entry.heading,
      JSON.stringify(entry.value),
      entry.description,
    ].map(normalize),
  }))
  function search() {
    showDialog(
      `<h2 id="dialog-title">${find}</h2>
      <input role="combobox" aria-label="${find}" aria-expanded="true" aria-autocomplete="list" aria-controls="matches" autocomplete="off" placeholder="${t('Projeto ou recurso', 'Project or resource')}">
      <div role="status" class="match-count"></div>
      <div id="matches" role="listbox" aria-label="${t('Resultados', 'Results')}"></div>`,
      'api-search'
    )
    const term = modal.querySelector('input')
    const list = modal.querySelector('#matches')
    const status = modal.querySelector('[role=status]')
    let selected = 0
    function highlight(index) {
      const options = list.children
      if (!options.length) {
        term.removeAttribute('aria-activedescendant')
        return
      }
      selected = (index + options.length) % options.length
      for (const option of options)
        option.setAttribute('aria-selected', String(option === options[selected]))
      term.setAttribute('aria-activedescendant', options[selected].id)
      options[selected].scrollIntoView({ block: 'nearest' })
    }
    function update() {
      const needle = normalize(term.value.trim())
      const results = records
        .map(({ entry, fields }) => ({
          entry,
          score: fields.findIndex((text) => text.includes(needle)),
        }))
        .filter((item) => item.score >= 0)
        .sort((a, b) => a.score - b.score)
      list.innerHTML = results
        .map(
          ({ entry }) =>
            `<div role="option" id="match-${entry.id}" data-target="${entry.id}">${icon(entry.glyph, 17)}${escapeText(entry.label)}</div>`
        )
        .join('')
      const count = results.length
      status.textContent = count
        ? count + ' ' + (count === 1 ? t('resultado', 'result') : t('resultados', 'results'))
        : t('Nenhum resultado. Tente outro termo.', 'No results. Try another search.')
      status.classList.toggle('visually-hidden', count > 0)
      highlight(0)
    }
    function choose(option) {
      if (!option) return
      modal.close()
      navigate(option.dataset.target)
    }
    list.onclick = (e) => choose(e.target.closest('[role=option]'))
    term.oninput = update
    term.onkeydown = (e) => {
      if (e.isComposing) return
      if (e.key === 'Enter') {
        e.preventDefault()
        choose(list.children[selected])
      } else if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault()
        highlight(selected + (e.key === 'ArrowUp' ? -1 : 1))
      }
    }
    term.focus()
    update()
  }
  root.querySelectorAll('[data-search]').forEach((button) => (button.onclick = search))
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (!modal.open) search()
    }
  })
}
