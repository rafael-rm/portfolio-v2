import { isDrag, required } from '../dom.ts'

// The inline script and the async renderer share this DOM node, even when
// a visitor presses a shortcut before the renderer has loaded.
export interface MonitorPreview extends HTMLElement {
  pendingPress?: Promise<void>
  dragged?: boolean
}

function keepTargetStable(preview: MonitorPreview, stage: HTMLElement) {
  let release: (() => void) | undefined
  stage.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || !preview.isConnected) return
    if (event.button !== 0 && event.button !== 1) return
    const target = event.target
    if (!(target instanceof Element)) return
    release?.()
    if (target instanceof HTMLCanvasElement) {
      // After the first frame the 3D renderer handles its own pointer gestures.
      if (event.button !== 0 || target.hasAttribute('data-render')) return
    } else if (!target.closest('[data-preview]')) return

    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    preview.pendingPress = new Promise<void>((resolve) => {
      let timeout: number | undefined
      function finish() {
        if (controller.signal.aborted) return
        window.clearTimeout(timeout)
        controller.abort()
        delete preview.pendingPress
        delete preview.dragged
        release = undefined
        resolve()
      }
      function end(pointer: PointerEvent) {
        if (pointer.pointerId !== event.pointerId) return
        if (pointer.type === 'pointercancel') return finish()
        // A frame can run between touchend and the synthesized click. Wait for the
        // native event to reach the window, without intercepting link navigation.
        const activation = event.button === 1 ? 'auxclick' : 'click'
        window.addEventListener(activation, (click) => {
          if (click.button === event.button) finish()
        }, { signal: controller.signal })
        // A drag or a long press can end without a click.
        timeout = window.setTimeout(finish, 500)
      }
      release = finish
      if (target instanceof HTMLCanvasElement) {
        // A mouse drag can still produce a native click on the canvas.
        window.addEventListener('pointermove', (pointer) => {
          if (pointer.pointerId !== event.pointerId || !(pointer.buttons & 1)) return
          if (isDrag(pointer.clientX - event.clientX, pointer.clientY - event.clientY))
            preview.dragged = true
        }, options)
      }
      window.addEventListener('pointerup', end, options)
      window.addEventListener('pointercancel', end, options)
      window.addEventListener('blur', finish, { signal: controller.signal })
    })
  })
}

export function showComputerLinks(figure: HTMLElement) {
  figure.querySelector('.monitor-preview')?.remove()
  required(figure, 'canvas').hidden = true
  required(figure, 'figcaption').hidden = true
  figure.classList.remove('no-gl')
  figure.classList.add('links-only')
  required(figure, '.app-links').hidden = false
}

// Enable the clickable regions only when the matching poster is visible.
export function preparePreview(preview: MonitorPreview, stage: HTMLElement) {
  keepTargetStable(preview, stage)
  const image = new Image()
  const loading = required(stage, '.monitor-loading')
  let delay: number | undefined
  function stopLoading() {
    window.clearTimeout(delay)
    loading.hidden = true
  }
  const changes = new MutationObserver(refresh)
  function refresh() {
    if (!preview.isConnected) {
      stopLoading()
      changes.disconnect()
      return
    }
    // The browser serializes the single background as url("absolute URL").
    const background = getComputedStyle(preview).backgroundImage
    const src = background.slice(5, -2)
    if (image.src === src) return
    preview.removeAttribute('data-ready')
    stopLoading()
    delay = window.setTimeout(() => {
      required(loading, 'span').textContent =
        document.documentElement.lang === 'en' ? 'Starting up…' : 'Iniciando…'
      loading.hidden = false
    }, 300)
    if (src) image.src = src
  }
  image.onload = async () => {
    const src = image.src
    while (preview.pendingPress) await preview.pendingPress
    if (preview.isConnected && image.src === src && image.naturalWidth) {
      stopLoading()
      preview.setAttribute('data-ready', '')
    }
  }
  image.onerror = () => preview.removeAttribute('data-ready')
  changes.observe(document.documentElement, { attributeFilter: ['class', 'lang'] })
  changes.observe(stage, { childList: true })
  refresh()
}
