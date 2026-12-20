import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'

export function launchBrowser() {
  const executablePath =
    process.env.CHROMIUM_PATH ||
    [
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
    ].find((file) => existsSync(file))
  return chromium.launch({ headless: true, executablePath })
}

// Only for browser checks and preview generation. The live site can discard the buffer.
export function preserveWebGLBuffer() {
  HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
    apply(target, element, args) {
      if (args[0] === 'webgl2') args[1] = { ...args[1], preserveDrawingBuffer: true }
      return Reflect.apply(target, element, args)
    },
  })
}
