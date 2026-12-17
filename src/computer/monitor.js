import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const half = Math.PI / 2
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
function finish(color, metalness = 0.17, roughness = 0.46) {
  return new T.MeshStandardMaterial({ color, roughness, metalness })
}
const steel = finish('#78869b', 0.62, 0.29),
  ink = finish('#171d2d', 0.15, 0.46),
  black = finish('#070c19', 0.18, 0.28)
function mesh(parent, geo, x, y, z, tint) {
  const m = new T.Mesh(geo, tint.isMaterial ? tint : finish(tint))
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function outline(w, h, r) {
  const s = new T.Shape(),
    x = w / 2,
    y = h / 2
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.quadraticCurveTo(x, -y, x, -y + r)
  s.lineTo(x, y - r)
  s.quadraticCurveTo(x, y, x - r, y)
  s.lineTo(-x + r, y)
  s.quadraticCurveTo(-x, y, -x, y - r)
  s.lineTo(-x, -y + r)
  s.quadraticCurveTo(-x, -y, -x + r, -y)
  return s
}
// Front faces are in XY. A horizontal plate keeps its rounded silhouette even when thin.
function plate(root, w, h, d, x, y, z, tint, r = 0.1, flat = false) {
  const b = Math.min(d * 0.33, 0.028, r * 0.44)
  const geo = new T.ExtrudeGeometry(outline(w - b * 2, h - b * 2, r - b), {
    depth: d - b * 2,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 3,
    curveSegments: 6,
  })
  geo.translate(0, 0, b - d / 2)
  const m = mesh(root, geo, x, y, z, tint)
  if (flat) m.rotation.x = -half
  return m
}
function box(root, w, h, d, x, y, z, tint, r = 0) {
  return mesh(
    root,
    r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
    x,
    y,
    z,
    tint
  )
}
function disc(root, r, h, x, y, z, tint, axis = 'z') {
  const m = mesh(root, new T.CylinderGeometry(r, r, h, 32), x, y, z, tint)
  if (axis === 'z') m.rotation.x = half
  if (axis === 'x') m.rotation.z = half
  return m
}
function wire(root, coords, width, tint) {
  const path = new T.CatmullRomCurve3(coords.map((p) => new T.Vector3(...p)))
  return mesh(root, new T.TubeGeometry(path, 48, width, 9), 0, 0, 0, tint)
}
function texture(canvas) {
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function sticker(root, canvas, w, h, x, y, z, flat = false) {
  const m = mesh(
    root,
    new T.PlaneGeometry(w, h),
    x,
    y,
    z,
    new T.MeshBasicMaterial({ map: texture(canvas), transparent: true, depthWrite: false })
  )
  if (flat) m.rotation.x = -half
  return m
}
function screen(root, w, h, x, y, z, r, art) {
  const geo = new T.ShapeGeometry(outline(w, h, r), 12)
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5)
  const image = art.paint()
  const map = texture(image.canvas)
  const glass = mesh(root, geo, x, y, z, new T.MeshBasicMaterial({ map }))
  glass.userData.targets = image.targets.map(({ hover, ...target }) => ({
    ...target,
    map: texture(hover),
  }))
  // A faint reflected strip of softbox light moves with the view, independent of the wallpaper.
  glass.material.onBeforeCompile = (shader) => {
    shader.fragmentShader =
      'varying vec3 viewPos;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float line = vMapUv.x + .44 * vMapUv.y + .83 * normalize(viewPos).x;
      float streak = smoothstep(.31,.72,line) * (1. - smoothstep(.719,.722,line));
      float edge = pow(abs(vMapUv.y - .45)*1.8,4.);
      outgoingLight += vec3(.017,.024,.036)*(streak + edge*.7);
      #include <opaque_fragment>`
      )
    shader.vertexShader =
      'varying vec3 viewPos;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nviewPos = -mvPosition.xyz;'
      )
  }
  return glass
}
function paint(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d')
}
function badge(root, initials, x, y, z, w, col) {
  const c = paint(400, 240)
  c.fillStyle = col
  c.font = 'italic 1000 206px Arial'
  c.textAlign = 'center'
  c.fillText(initials, 200, 194, 384)
  return sticker(root, c.canvas, w, 0.6 * w, x, y, z)
}
function shadow(root, w, d, x, y, z, alpha = 0.4) {
  const c = paint(192, 192)
  const fade = c.createRadialGradient(96, 96, 0, 96, 96, 96)
  for (const [p, a] of [
    [0, alpha],
    [0.54, alpha * 0.62],
    [0.8, alpha * 0.16],
    [1, 0],
  ])
    fade.addColorStop(p, `rgba(21,34,59,${a})`)
  c.fillStyle = fade
  c.fillRect(0, 0, 192, 192)
  const m = sticker(root, c.canvas, w, d, x, y, z, true)
  m.renderOrder = -1
  return m
}

const rows = [
  ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', '◉'],
  ['·', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '–', '=', '←'],
  ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
  ['caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'enter'],
  ['shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'shift'],
  ['ctrl', 'fn', 'alt', '◆', '', '◆', 'alt', '◀', '▼', '▶'],
]
function keys(root, width, depth, x, y, z) {
  const g = group(root, x, y, z)
  const height = 0.08
  const [regular, edge, special, legend] = ['#ecedf1', '#d6dbe5', '#3355eb', '#45516a']
  const c = paint(2048, 768)
  const rowHeight = depth / rows.length
  const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.105)
  {
    const coords = geo.attributes.position
    for (let i = 0; i < coords.count; i++) {
      const x = coords.getX(i),
        y = coords.getY(i),
        z = coords.getZ(i)
      const taper = 1 - (y + 0.5) * 0.134
      coords.setXYZ(i, x * taper, y, z * taper)
    }
  }
  const mesh = new T.InstancedMesh(
    geo,
    new T.MeshStandardMaterial({ roughness: 0.53 }),
    rows.flat().length
  )
  const matrix = new T.Matrix4()
  let index = 0
  rows.forEach((row, j) => {
    const weights = row.map(
      (label) =>
        ({ enter: 2.05, esc: 1.42, tab: 1.52, shift: 2.08, '←': 1.72, '': 5.85, caps: 1.68 })[
          label
        ] || 1
    )
    const step = width / weights.reduce((a, b) => a + b)
    let start = -width / 2
    row.forEach((label, i) => {
      const size = weights[i] * step
      const x = start + size / 2,
        z = (j - 2.5) * rowHeight
      const gap = 0.017
      matrix.makeScale(size - gap, height, rowHeight - gap)
      matrix.setPosition(x, 0, z)
      mesh.setMatrixAt(index, matrix)
      const accent = ['esc', 'enter'].includes(label)
      const modifier = j === 0 || label.length > 1 || (j === 5 && label !== '')
      const color = accent ? special : modifier ? edge : regular
      mesh.setColorAt(index++, new T.Color(color))
      c.fillStyle = accent ? '#fff' : legend
      c.font = '600 ' + (label.length > 1 ? 26 : 36) + 'px Arial'
      c.textAlign = 'center'
      c.fillText(label, (x / width + 0.5) * 2048, (j + 0.5) * 128 + 10)
      start += size
    })
  })
  g.add(mesh)
  sticker(g, c.canvas, width, depth, 0, height * 0.5 + 0.002, 0, true)
  return g
}

const bright = finish('#f1f5ff', 0.86, 0.18)
const light = (color) => new T.MeshBasicMaterial({ color })
function contact(parent, w, h, x, z, opacity = 0.56, blur = 0.16, y = 0.003) {
  const unit = 112,
    margin = blur * 2.6
  const c = paint(Math.ceil((w + 2 * margin) * unit), Math.ceil((h + 2 * margin) * unit))
  c.fillStyle = `rgba(13,22,43,${opacity})`
  c.filter = `blur(${unit * blur}px)`
  c.beginPath()
  c.roundRect(margin * unit, margin * unit, w * unit, h * unit, Math.min(h * 38, w * 36, 14))
  c.fill()
  const decal = sticker(parent, c.canvas, w + margin * 2, h + margin * 2, x, y, z, true)
  decal.renderOrder = -2
  return decal
}

function camera(parent, y, z) {
  disc(parent, 0.04, 0.006, 0, y, z, black)
  disc(parent, 0.024, 0.009, 0, y, z, steel)
  disc(parent, 0.018, 0.012, 0, y, z, light('#121931'))
  disc(parent, 0.009, 0.014, -0.005, y + 0.003, z, light('#70aaff'))
  disc(parent, 0.008, 0.009, 0.088, y, z, light('#7bfecc'))
}
// A palm shell with the high point behind the wheel, a waist and a separate bottom rim.
function mouse(parent, x, z, accent) {
  const shell = group(parent, x, 0, z)
  shell.rotation.y = -0.165
  shadow(shell, 1.09, 1.64, 0, 0.003, 0, 0.63)
  const points = []
  function profile(t, level) {
    const angle = t * Math.PI * 2,
      depth = Math.cos(angle)
    const radius = 0.994 - 0.026 * Math.cos(3 * angle)
    const slope = Math.cos(level * half)
    return [
      0.295 * radius * Math.sin(angle) * slope * (1 + 0.11 * depth),
      0.061 + 0.251 * Math.sin(level * half) * (1 + 0.22 * depth * slope),
      0.546 * depth * slope + 0.09 * level,
    ]
  }
  const geom = new T.BufferGeometry(),
    idx = []
  for (let j = 0; j <= 16; j++) {
    for (let i = 0; i <= 48; i++) {
      points.push(...profile(i / 48, j / 16))
      if (i < 48 && j < 16) {
        const k = j * 49 + i
        idx.push(k, k + 1, k + 49, k + 1, k + 50, k + 49)
      }
    }
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geom.setIndex(idx)
  geom.computeVertexNormals()
  const skin = new T.Mesh(geom, finish('#e2e5e9', 0.2, 0.36))
  shell.add(skin)
  disc(shell, 0.51, 0.073, 0, 0.045, 0.008, steel, 'y').scale.x = 0.556
  const seam = Array.from({ length: 13 }, (_, i) => profile(0.5, i / 22))
  wire(shell, seam, 0.005, steel)
  const wheel = disc(shell, 0.085, 0.061, 0, 0.218, -0.133, ink, 'x')
  wheel.rotation.y = 0.008
  disc(shell, 0.089, 0.028, 0, 0.218, -0.133, accent, 'x')
}

const frost = finish('#d3e0ef', 0.58, 0.28)
function display(
  parent,
  art,
  { width: w, height: h, shell, rim, radius: r, border: b, bezel = black }
) {
  const depth = 0.164
  // The optical surface is at z=.06, independent of how deep the rear cover is.
  plate(parent, w, h, depth, 0, 0, 0.024 - depth / 2, shell, r)
  plate(parent, w - 0.012, h - 0.012, 0.012, 0, 0, 0.026, rim, r - 0.005)
  plate(parent, w - 0.034, h - 0.034, 0.032, 0, 0, 0.043, bezel, r - 0.012)
  const glass = screen(
    parent,
    w - 2 * b,
    h - 2 * b,
    0,
    0,
    0.061,
    Math.max(0.036, r - b * 0.68),
    art
  )
  camera(parent, h / 2 - b * 0.55, 0.0615)
  const back = group(parent, 0, h * 0.28, 0.022 - depth)
  back.rotation.y = Math.PI
  {
    const side = group(parent, w / 2, -h * 0.355, -0.058)
    side.rotation.y = half
    for (const y of [0, 0.242]) {
      plate(side, 0.065, 0.174, 0.006, 0, y, 0, steel, 0.032)
      plate(side, 0.044, 0.15, 0.007, 0, y, 0.003, ink, 0.021)
    }
  }
  badge(back, art.initials, 0, 0, 0, w * 0.088, '#70849c')
  return glass
}

function accessories(root, { shell }) {
  const w = 3.52,
    d = w * 0.349
  const frame = group(root, -0.383, 0, 1.771)
  contact(frame, w, d, 0, 0, 0.59, 0.073)
  contact(frame, w + 0.089, d + 0.079, 0, 0, 0.24, 0.14)
  const r = 0.08
  plate(frame, w - 0.032, d - 0.032, 0.054, 0, 0.04, 0, steel, r, true)
  plate(frame, w, d, 0.097, 0, 0.099, 0, shell, r, true)
  plate(frame, w - 0.129, d - 0.128, 0.012, 0, 0.148, 0, steel, 0.058, true)
  const keyboard = keys(frame, w - 0.15, d - 0.15, 0, 0.177, 0)
  keyboard.scale.y = 0.76
  mouse(root, w / 2 + 0.286, 1.663, bright)
  return keyboard
}

function monitor(root, art, design) {
  shadow(root, 7.94, 3.98, 0, 0.001, -0.192, 0.22)
  const { width: w, height: h, shell } = design
  // The hinge axis passes through the support rather than through the glass.
  const axis = group(root, 0, design.center, -0.686)
  const panel = group(axis, 0, 0, 0.315)
  disc(panel, 0.222, 0.227, 0, 0, -0.251, shell)
  disc(axis, 0.129, 0.694, 0, 0, 0, design.rim, 'x')
  const glass = display(panel, art, design)
  disc(panel, 0.011, 0.008, w * 0.44, -h / 2 + design.border * 0.53, 0.06, light('#8befcc'))
  const keyboard = accessories(root, design)
  return {
    glass,
    keyboard,
    angle: -0.445,
    elevation: 0.318,
    pose(f) {
      axis.rotation.x = -0.073 - 0.29 * f
    },
  }
}

export function buildMonitor(root, art) {
  const center = 2.713
  // One flat rectangular foot and a thin, solid aluminium blade.
  contact(root, 2.11, 1.568, 0, -0.421, 0.57, 0.102)
  plate(root, 2.015, 1.51, 0.044, 0, 0.034, -0.421, steel, 0.093, true)
  plate(root, 2.102, 1.576, 0.091, 0, 0.085, -0.421, frost, 0.091, true)
  contact(root, 0.847, 0.334, 0, -0.711, 0.62, 0.105, 0.134)
  box(root, 0.743, center - 0.131, 0.204, 0, (center + 0.131) / 2, -0.724, frost, 0.053)
  return monitor(root, art, {
    width: 6.31,
    height: 3.574,
    center,
    shell: frost,
    rim: bright,
    radius: 0.122,
    border: 0.085,
  })
}
