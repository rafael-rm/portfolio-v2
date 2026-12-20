import type { App } from '../context.ts'
import { required } from '../dom.ts'

export function appStatus(root: HTMLElement, view: App, english: boolean, failed = false) {
  const embedded = window.parent !== window && new URLSearchParams(location.search).has('embedded')
  const app = view === 'terminal' ? 'Terminal' : english ? 'Personal API' : 'API pessoal'
  const back = english ? 'Back to portfolio' : 'Voltar ao portfólio'
  const loading = (english ? 'Loading ' : 'Carregando ') + app + '…'
  const error = english ? 'The app could not be loaded.' : 'Não foi possível carregar o programa.'
  const retry = english ? 'Try again' : 'Tentar novamente'
  root.innerHTML = `<main class="app-status">
    <h1 class="app-loading" role="${failed ? 'alert' : 'status'}">${failed ? error : loading}</h1>
    <div>${failed ? `<button class="action" data-retry>${retry}</button>` : ''}
    ${embedded
      ? `<button data-back>${english ? 'Back' : 'Voltar'}</button>`
      : `<a class="return-link" href="?lang=${english ? 'en' : 'pt'}">← ${back}</a>`}
    </div>
  </main>`
  if (failed) required(root, '[data-retry]').onclick = () => location.reload()
  if (embedded) required(root, '[data-back]').onclick = () => parent.postMessage('minimize', '*')
}
