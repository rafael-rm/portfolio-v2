import { apps, type App, type Context, type DesktopAction } from '../context.ts'
import type { Language } from '../data.ts'

type Surface = CanvasRenderingContext2D
type Random = () => number
type Point = [number, number]

export interface Shortcut {
  name: App
  x: number
  y: number
  w: number
  h: number
}

export interface Screen {
  canvas: HTMLCanvasElement
  targets: (Shortcut & { hover: HTMLCanvasElement })[]
}

export interface DesktopArt {
  wall: HTMLCanvasElement
  icons: { name: App; canvas: HTMLCanvasElement }[]
  screen: Screen
  initials: string
}

function gradient(c: Surface, y0: number, y1: number, colors: string[]) {
  const g = c.createLinearGradient(0, y0, 0, y1)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}
function fill(c: Surface, colors: string[]) {
  c.fillStyle = gradient(c, 0, 1050, colors)
  c.fillRect(0, 0, 1680, 1050)
}
function glow(c: Surface, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
// A continuous ridge with progressively stronger tree silhouettes in the foreground.
function ridge(
  c: Surface,
  random: Random,
  points: Point[],
  top: string,
  bottom: string,
  end: number,
  trees = 0
) {
  c.fillStyle = gradient(c, Math.min(...points.map((p) => p[1])), end, [top, bottom])
  c.beginPath()
  c.moveTo(0, end)
  let n = 1,
    jag = 0
  for (let x = 0; x <= 1680; x += 2) {
    if (x > points[n][0]) n++
    const [a, lo] = points[n - 1],
      [b, hi] = points[n]
    jag = jag * 0.934 + (random() - 0.5) * 6
    const t = (x - a) / (b - a)
    // Stop at the waterline even where two slopes meet below lake level.
    const y = Math.min(end, lo + (hi - lo) * t + jag)
    c.lineTo(x, y)
    if (trees && random() < 0.31) {
      const h = Math.min(trees * (0.24 + random() * 0.76), (end - y) * 1.54)
      if (h <= 0) continue
      c.lineTo(x - h * 0.144, Math.min(end, y + 1))
      c.lineTo(x - h * 0.066, y - h * 0.36)
      c.lineTo(x - h * 0.105, y - h * 0.34)
      c.lineTo(x - h * 0.026, y - h * 0.72)
      c.lineTo(x - h * 0.061, y - h * 0.69)
      c.lineTo(x, y - h)
      c.lineTo(x + h * 0.063, y - h * 0.67)
      c.lineTo(x + h * 0.029, y - h * 0.7)
      c.lineTo(x + h * 0.112, y - h * 0.32)
      c.lineTo(x + h * 0.065, y - h * 0.37)
      c.lineTo(x + h * 0.146, Math.min(end, y + 1))
    }
  }
  c.lineTo(1680, end)
  c.fill()
}
function disc(c: Surface, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fill()
}
function water(
  c: Surface,
  random: Random,
  top: number,
  colors: string[],
  xSun: number,
  tint: string
) {
  c.fillStyle = gradient(c, top, 1050, colors)
  c.fillRect(0, top, 1680, 1050 - top)
  for (let i = 0; i < 2440; i++) {
    const t = random(),
      y = top + (1050 - top) * t
    const bright = i % 3 === 0
    const x = bright ? xSun + (random() - 0.5) * (104 + 480 * t) : random() * 1680
    c.globalAlpha = (0.1 + random() * 0.58) * (bright ? 0.76 : 0.38)
    c.fillStyle = bright ? tint : '#f4ffff'
    c.fillRect(x, y, random() * (17 + 60 * t), 0.7 + t * 2.7)
  }
  c.globalAlpha = 1
}
function flock(c: Surface, x: number, y: number, tint: string) {
  c.strokeStyle = tint
  for (const [dx, dy, r] of [
    [-92, 59, 12],
    [-63, 18, 8],
    [0, 0, 13],
    [70, 41, 9],
    [104, 4, 6],
  ]) {
    c.lineWidth = r * 0.208
    c.beginPath()
    c.moveTo(x + dx - r, y + dy - r * 0.38)
    c.quadraticCurveTo(x + dx - r * 0.34, y + dy - r * 0.34, x + dx, y + dy)
    c.quadraticCurveTo(x + dx + r * 0.26, y + dy - r * 0.57, x + dx + r, y + dy - r * 0.64)
    c.stroke()
  }
}
function seededRandom(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

function stars(c: Surface) {
  // A separate sequence keeps every tree and ripple in place when night falls.
  const random = seededRandom(341)
  c.save()
  for (let i = 0; i < 630; i++) {
    const x = random() * 1680
    const y = random() * 560
    const distance = Math.hypot(x - 1148, y - 440)
    if (distance < 96) continue
    const scale = random() ** 4
    c.globalAlpha = (0.3 + scale * 0.7) * (1 - y / 730) * Math.min(1, distance / 380)
    if (scale > 0.84) glow(c, x, y, 7, '#a1c7ff75')
    disc(c, x, y, 0.55 + scale * 1.5, '#edf6ff')
  }
  c.restore()
}

function inlet(c: Surface, random: Random, night: boolean) {
  if (night) {
    fill(c, ['#080e29', '#1b2c65', '#565eaa', '#8985bd', '#293776'])
    glow(c, 1148, 440, 674, '#5164bdc9')
    glow(c, 1148, 440, 335, '#8cb9ffb5')
    glow(c, 1148, 440, 165, '#c9e4ffb8')
    stars(c)
    disc(c, 1148, 440, 89, '#e5f6ff')
  } else {
    fill(c, ['#17359f', '#7086ed', '#f2a6b2', '#ffd49b', '#6a70d5'])
    glow(c, 1148, 440, 674, '#ffba6fda')
    glow(c, 1148, 440, 238, '#ffdfacf7')
    disc(c, 1148, 440, 89, '#fff9d6')
  }
  flock(c, 815, 291, night ? '#101d4c' : '#3a366c')
  const layer = ridge.bind(null, c, random)
  layer(
    [
      [0, 306],
      [266, 468],
      [547, 369],
      [740, 512],
      [846, 461],
      [1070, 569],
      [1201, 577],
      [1392, 448],
      [1551, 531],
      [1680, 468],
    ],
    night ? '#464f94' : '#a57cca',
    night ? '#9592c5' : '#ffc8bd',
    658
  )
  layer(
    [
      [0, 281],
      [201, 375],
      [469, 554],
      [781, 497],
      [962, 604],
      [1256, 626],
      [1483, 453],
      [1680, 341],
    ],
    night ? '#263476' : '#5362b3',
    night ? '#6266ab' : '#bb99cf',
    660
  )
  layer(
    [
      [0, 499],
      [304, 424],
      [637, 594],
      [1002, 662],
      [1160, 670],
      [1331, 612],
      [1680, 499],
    ],
    night ? '#1b295f' : '#3b4a98',
    night ? '#424a91' : '#6b71c3',
    679,
    24
  )
  const lake = night
    ? ['#818fdf', '#4256af', '#24397e', '#0b1a4a']
    : ['#ffcca7', '#988ddb', '#3f52b5', '#192367']
  water(c, random, 679, lake, 1148, night ? '#cfeaff' : '#ffedc4')
  layer(
    [
      [0, 328],
      [340, 516],
      [460, 580],
      [646, 658],
      [940, 726],
      [1098, 790],
      [1466, 662],
      [1680, 533],
    ],
    night ? '#101946' : '#192266',
    night ? '#263777' : '#3949a1',
    742,
    40
  )
  layer(
    [
      [0, 569],
      [245, 643],
      [414, 773],
      [737, 790],
      [975, 905],
      [1390, 1032],
      [1680, 703],
    ],
    night ? '#0a1339' : '#122560',
    night ? '#172354' : '#243685',
    867,
    64
  )
  layer(
    [
      [0, 685],
      [220, 756],
      [421, 950],
      [838, 1028],
      [1277, 1180],
      [1464, 966],
      [1680, 727],
    ],
    night ? '#080d22' : '#0e1745',
    night ? '#090f26' : '#09153f',
    1160,
    99
  )
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D unavailable')
  return context
}
function iconGradient(c: Surface, x: number, y: number, x1: number, y1: number, stops: string[]) {
  const g = c.createLinearGradient(x, y, x1, y1)
  stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col))
  return g
}
function rect(
  c: Surface,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string | CanvasGradient
) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}

function drawIcon(c: Surface, name: App) {
  const api = name === 'api'
  rect(
    c,
    2,
    2,
    96,
    96,
    23,
    api
      ? iconGradient(c, 0, 0, 0, 100, ['#ffffff', '#d0e7ff'])
      : iconGradient(c, 0, 0, 0, 100, ['#50627b', '#0d182b'])
  )
  c.strokeStyle = '#ffffff70'
  c.lineWidth = 2
  c.stroke()
  c.lineCap = 'round'
  c.lineWidth = 7
  c.lineJoin = 'round'
  c.strokeStyle = api ? '#1954f5' : '#f2faff'
  c.stroke(
    new Path2D(
      api ? 'M33 35L17 51L33 66M67 35L83 51L67 66M56 29L44 74' : 'M25 34L43 51L25 68M53 68H76'
    )
  )
}
export function wallpaper(night: boolean) {
  const random = seededRandom(77)
  const c = surface(1680, 1050)
  c.save()
  inlet(c, random, night)
  c.restore()
  // Blend a small noise tile instead of reading the full 1.76 MP canvas back
  // from the GPU. Overlay preserves the darkest and brightest colors.
  const tile = surface(192, 192)
  const pixels = tile.createImageData(192, 192)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = random() * 255
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v
    pixels.data[i + 3] = 7
  }
  tile.putImageData(pixels, 0, 0)
  const grain = c.createPattern(tile.canvas, 'repeat')
  if (grain) {
    c.globalCompositeOperation = 'overlay'
    c.fillStyle = grain
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  }
  return c.canvas
}
function shortcut(c: Surface, icon: HTMLCanvasElement, caption: string, x: number, y: number) {
  const size = 110
  c.save()
  c.translate(x, y)
  c.shadowBlur = 23
  c.shadowOffsetY = 5
  c.shadowColor = '#07164899'
  c.drawImage(icon, -size / 2, -size / 2 - 22, size, size)
  c.textAlign = 'center'
  c.fillStyle = '#fff'
  c.font = 'bold 36px Arial'
  c.shadowColor = '#061442'
  c.shadowBlur = 8
  c.fillText(caption, 0, size / 2 + 18)
  c.restore()
}

function shortcutHover(background: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const c = surface(w, h)
  c.beginPath()
  c.roundRect(4, 11, w - 8, h - 22, 28)
  c.save()
  c.clip()
  c.filter = 'blur(10px)'
  c.drawImage(background, w / 2 - x, h / 2 - y)
  c.restore()
  c.fillStyle = gradient(c, 0, h, ['#ffffff32', '#14265c42'])
  c.fill()
  c.strokeStyle = '#ffffff70'
  c.lineWidth = 2
  c.stroke()
  return c
}

// Both renderers use normalized coordinates measured from the top left of the screen.
export function screenAction(targets: Shortcut[], x: number, y: number): DesktopAction {
  const app = targets.find((a) => Math.abs(x - a.x) < a.w / 2 && Math.abs(y - a.y) < a.h / 2)
  return app?.name ?? 'desk'
}

export function desktopArt({ profile }: Context, night: boolean) {
  const wall = wallpaper(night)
  const icons = apps.map((name) => {
    const c = surface(240, 240)
    c.scale(2.4, 2.4)
    drawIcon(c, name)
    return { name, canvas: c.canvas }
  })
  function paint(labels: Context['labels']): Screen {
    const W = 1440,
      H = 850
    const c = surface(W, H)
    const cut = Math.max(W / wall.width, H / wall.height)
    const w = wall.width * cut,
      h = wall.height * cut
    c.drawImage(wall, (W - w) * 0.62, (H - h) * 0.5, w, h)
    {
      rect(c, 0, 0, W, 48, 0, '#0d164740')
      c.fillStyle = '#fff'
      c.font = 'bold 26px Arial'
      c.fillText(profile.brand, 28, 33)
      for (let j = 0; j < 4; j++)
        rect(c, W - 138 + j * 10, 32 - 5 * (j + 1), 6, 5 * (j + 1), 1, '#fff')
      c.strokeStyle = 'white'
      c.lineWidth = 3
      c.beginPath()
      c.roundRect(W - 73, 10, 36, 22, 3)
      c.stroke()
      rect(c, W - 63, 36, 16, 3, 1, 'white')
    }
    const targetWidth = 272,
      targetHeight = 228
    const targets = icons.map(({ canvas, name }, i) => {
      const x = 169,
        y = 215 + i * 229
      // Cache only the small frosted region. The icon and its label stay crisp above it.
      const hover = shortcutHover(c.canvas, x, y, targetWidth, targetHeight)
      shortcut(hover, canvas, labels[name], targetWidth / 2, targetHeight / 2)
      shortcut(c, canvas, labels[name], x, y)
      return {
        name,
        x: x / W,
        y: y / H,
        w: targetWidth / W,
        h: targetHeight / H,
        hover: hover.canvas,
      }
    })
    return { canvas: c.canvas, targets }
  }
  // Only the shortcut captions and their hover textures depend on the locale.
  let language: Language | undefined
  let screen: Screen | undefined
  return {
    localize(ui: Context): DesktopArt {
      if (!screen || language !== ui.language) {
        screen = paint(ui.labels)
        language = ui.language
      }
      return { wall, icons, screen, initials: profile.initials }
    },
  }
}
