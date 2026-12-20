// Draw only near the footer so the first paint is reserved for the interactive computer.
export function mountHorizon(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return

  let previousTheme: boolean | undefined
  const redraw = () => {
    const dark = document.documentElement.classList.contains('night-mode')
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const scale = Math.min(window.devicePixelRatio || 1, 2)
    const pixelsX = Math.round(width * scale)
    const pixelsY = Math.round(height * scale)
    if (canvas.width === pixelsX && canvas.height === pixelsY && dark === previousTheme) return

    canvas.width = pixelsX
    canvas.height = pixelsY
    context.scale(scale, scale)
    paint(context, width, height, dark)
    previousTheme = dark
  }

  const size = new ResizeObserver(redraw)
  const theme = new MutationObserver(redraw)
  const visibility = new IntersectionObserver(
    (entries) => {
      if (entries.at(-1)?.isIntersecting) {
        size.observe(canvas)
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
      } else {
        size.disconnect()
        theme.disconnect()
      }
    },
    { rootMargin: '320px 0px' }
  )
  visibility.observe(canvas)
}

const pineShape = [
  [-0.135, 0],
  [-0.069, 0.47],
  [-0.11, 0.42],
  [-0.034, 0.74],
  [-0.066, 0.7],
  [0, 1],
  [0.072, 0.68],
  [0.028, 0.72],
  [0.115, 0.38],
  [0.06, 0.43],
  [0.139, 0],
]

function paint(c: CanvasRenderingContext2D, w: number, h: number, dark: boolean) {
  const compact = w <= 980
  const sea = h - (compact ? 31 : 38)
  const x = w * 0.522
  const y = sea - (compact ? 54 : 77)
  const radius = compact ? 18 : 25
  // Keep the terrain and reflections stable across repaints.
  let seed = 145
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const gradient = (from: number, to: number, colors: string[]) => {
    const g = c.createLinearGradient(0, from, 0, to)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  const glow = (cx: number, cy: number, rw: number, rh: number, col: string) => {
    c.save()
    c.translate(cx, cy)
    c.scale(rw, rh)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, col)
    g.addColorStop(1, col.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  // Sky, sun or moon, and birds.
  c.fillStyle = gradient(
    sea - (compact ? 88 : 110),
    sea,
    dark ? ['#18254200', '#39488090', '#7374b8'] : ['#dde5ff00', '#c8d2feab', '#e2dcfe']
  )
  c.fillRect(0, 0, w, h)
  glow(x, sea - 4, w * (compact ? 0.5 : 0.35), sea, dark ? '#6562d9fa' : '#ffac88ff')
  glow(x, y + 11, Math.min(265, w * 0.3), 100, dark ? '#9ac6ffd4' : '#ffbd7bfb')
  glow(x, y, radius * 2, radius * 2, dark ? '#c9e4ffba' : '#ffe8a3ed')
  c.fillStyle = dark ? '#e5f6ff' : '#fffbe0'
  c.beginPath()
  c.arc(x, y, radius, 0, 2 * Math.PI)
  c.fill()
  if (dark) {
    for (let i = 0; i < w / 5; i++) {
      const sx = random() * w,
        sy = sea * (random() * 0.92 + 0.08)
      if (Math.hypot(x - sx, y - sy) < radius) continue
      c.globalAlpha = random() * 0.7
      c.beginPath()
      c.arc(sx, sy, random() * 0.76, 0, 2 * Math.PI)
      c.fill()
    }
    c.globalAlpha = 1
  }
  c.strokeStyle = dark ? '#18275c' : '#525680'
  for (const [dx, dy, scale] of [
    [-106, -4, 4],
    [-82, -18, 3.5],
    [-121, -20, 3.8],
    [-74, 1, 3.3],
    [-98, 10, 2.4],
  ]) {
    const bx = x + dx * (compact ? 0.73 : 1),
      by = y + dy * (compact ? 0.75 : 1)
    c.beginPath()
    c.moveTo(bx - scale, by)
    c.quadraticCurveTo(bx - 0.4, by + 0.3, bx, by + 1.9)
    c.quadraticCurveTo(bx + 0.9, by - 0.1, bx + scale, by - 0.75)
    c.stroke()
  }
  // Each ridge interpolates [fraction of canvas width, height above the shore].
  function hill(points: [number, number][], level: number, colors: string[], trees = 0) {
    c.fillStyle = gradient(sea - 57, level, colors)
    c.beginPath()
    let jitter = 0,
      segment = 1
    const start = points[0][0] * w,
      finish = points[points.length - 1][0] * w
    c.moveTo(start, level)
    for (let px = start; px < finish; px += 0.8) {
      const fraction = px / w
      while (fraction > points[segment][0]) segment++
      const [left, lower] = points[segment - 1],
        [right, upper] = points[segment]
      jitter = jitter * 0.93 + (random() - 0.5) * 1.65
      const slope = lower + ((upper - lower) * (fraction - left)) / (right - left)
      const altitude = Math.max(0, slope * (compact ? 0.68 : 1) + jitter)
      const py = level - altitude
      c.lineTo(px, py)
      if (trees && random() < 0.41) {
        const height = Math.min(trees * (0.21 + random() * 0.8), altitude * 1.6)
        for (const [dx, dy] of pineShape) c.lineTo(px + dx * height, py - dy * height)
      }
    }
    c.lineTo(finish, level)
    c.closePath()
    c.fill()
  }
  // prettier-ignore
  hill(
    [[0, 27], [0.12, 19], [0.24, 31], [0.31, 22], [0.374, 50], [0.393, 42], [0.413, 51], [0.46, 32],
    [0.48, 38], [0.53, 13], [0.565, 36], [0.61, 56], [0.637, 42], [0.68, 51], [0.757, 20],
    [0.835, 31], [0.87, 23], [0.955, 29], [1, 35]],
    sea, dark ? ['#474d8d', '#8d83b6'] : ['#9d9bde', '#efc5d1']
  )
  // prettier-ignore
  hill(
    [[0, 28], [0.16, 12], [0.255, 25], [0.32, 47], [0.39, 20], [0.405, 26], [0.448, 11], [0.477, 22],
    [0.52, 4], [0.562, 10], [0.579, 24], [0.594, 21], [0.66, 41], [0.72, 20], [0.79, 35], [0.88, 16],
    [1, 25]],
    sea, dark ? ['#272e70', '#6465a5'] : ['#838bd6', '#b7aded'], 4
  )
  // The lake sits between the distant mountains and the pine-covered banks.
  c.fillStyle = gradient(sea, h, dark ? ['#8e91d4', '#253a83'] : ['#f3c5c7', '#8c9bee', '#546bd3'])
  c.fillRect(0, sea, w, h - sea)
  glow(x, sea, 72, 62, dark ? '#a9c7ff' : '#ffe9ad')
  for (let i = 0; i < w * 1.2; i++) {
    const near = random() < 0.28,
      xx = near ? x + (random() - 0.5) * 76 : w * (0.2 + random() * 0.6)
    c.fillStyle = near && random() < 0.85 ? '#fffae8' : random() < 0.6 ? '#deeaff' : '#3362cf'
    c.globalAlpha = random() * (near ? 0.72 : 0.49)
    c.fillRect(xx, sea + random() * (h - sea), random() * 13 + 0.5, 0.8)
  }
  c.globalAlpha = 1
  const blue = dark ? ['#202959', '#333c7c'] : ['#586bc4', '#808fdf']
  // prettier-ignore
  hill(
    [[0, 47], [0.2, 27], [0.31, 32], [0.34, 18], [0.38, 21], [0.4, 12], [0.423, 11], [0.48, 0]],
    sea + 3, blue, 9
  )
  // prettier-ignore
  hill(
    [[0.565, 0], [0.59, 6], [0.62, 8], [0.68, 28], [0.7, 22], [0.73, 33], [0.815, 21], [0.9, 42],
    [1, 48]],
    sea + 4, blue, 10
  )
  const pine = dark ? ['#101638', '#171c47'] : ['#3b4693', '#495fc1']
  // prettier-ignore
  hill(
    [[0, 44], [0.093, 33], [0.20, 22], [0.253, 31], [0.3, 19], [0.32, 12], [0.37, 15], [0.435, 0]],
    sea + 12, pine, 13
  )
  // prettier-ignore
  hill(
    [[0.625, 0], [0.663, 12], [0.703, 10], [0.743, 22], [0.81, 27], [0.872, 18], [0.93, 36],
    [1, 32]],
    sea + 15, pine, 15
  )
  const ink = dark ? ['#080d22', '#090f26'] : ['#263376', '#192662']
  // prettier-ignore
  hill(
    [[0, 58], [0.076, 44], [0.123, 46], [0.19, 26], [0.264, 21], [0.308, 8], [0.353, 0]],
    h + 3, ink, 24
  )
  // prettier-ignore
  hill(
    [[0.716, 0], [0.757, 14], [0.79, 10], [0.85, 34], [0.897, 33], [0.952, 48], [1, 65]],
    h + 3, ink, 24
  )
}
