// After a visual change, npm run previews builds the site, captures all four
// resting poses here, and rebuilds the portable and hosted pages with the new files.
import { writeFile } from 'node:fs/promises'
import { launchBrowser, preserveWebGLBuffer } from './browser.ts'

const browser = await launchBrowser()
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, deviceScaleFactor: 2 })
  await page.addInitScript(preserveWebGLBuffer)
  await page.addInitScript(() => {
    localStorage.setItem('camadas.theme', 'light')
  })
  const site = new URL('../index.html', import.meta.url)
  for (const language of ['pt', 'en']) {
    for (const theme of ['light', 'dark']) {
      site.searchParams.set('lang', language)
      await page.goto(site.href)
      await page.addStyleTag({
        // Match the projected width/height of the resting computer. CSS uses contain.
        content: '.machine canvas { width: 365px; height: 320px }',
      })
      const canvas = page.locator('.machine canvas[data-render="3d"]')
      await canvas.waitFor()
      if (theme === 'dark') await page.locator('[data-light]').click()
      const url = await canvas.evaluate(async (el: HTMLCanvasElement) => {
        await new Promise(requestAnimationFrame)
        return el.toDataURL('image/webp', 0.72)
      })
      const file = new URL(`../src/assets/monitor-${language}-${theme}.webp`, import.meta.url)
      const bytes = Buffer.from(url.split(',')[1], 'base64')
      await writeFile(file, bytes)
      console.log(file.pathname, bytes.length)
    }
  }
} finally {
  await browser.close()
}
