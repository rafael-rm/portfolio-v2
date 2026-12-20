import * as T from 'three'
import { isDrag } from '../dom.ts'
import { buildMonitor } from './monitor.ts'
import { screenAction, type DesktopArt, type Screen } from './wallpaper.ts'
import type { DesktopAction } from '../context.ts'

interface Drag {
  x: number
  y: number
  angle: number
  tilt: number
  dragged: boolean
}

export type Scene = NonNullable<Awaited<ReturnType<typeof makeScene>>>

const clamp = T.MathUtils.clamp
function lighting(scene: T.Scene) {
  const sun = (x: number, y: number, z: number, color: T.ColorRepresentation, k: number) => {
    const light = new T.DirectionalLight(color, k)
    light.position.set(x, y, z)
    scene.add(light)
    return light
  }
  scene.add(new T.HemisphereLight(0xf1f5ff, 0x8995b5, 1.37))
  const key = sun(-5, 7, 4, 0xfffaf0, 1.92)
  {
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4, near: 0.5, far: 18 })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.radius = 4
    key.shadow.bias = -0.00028
    key.shadow.normalBias = 0.009
    sun(4, 1, -6, 0x99baff, 1.32)
  }
  sun(4, 2, 2, 0xb9d0ff, 0.64)
  sun(2, 5, -4, 0xd7e9ff, 1.21)
  // Softbox reflections on machined edges. The backdrop remains transparent.
  const sheet = document.createElement('canvas')
  sheet.width = 512
  sheet.height = 256
  const c = sheet.getContext('2d')
  if (!c) throw new Error('Canvas 2D unavailable')
  const gradient = c.createLinearGradient(0, 0, 0, 256)
  for (const [stop, value] of [
    [0, '#e8f1ff'],
    [0.46, '#7386a2'],
    [0.52, '#26314c'],
    [0.74, '#a8b6d0'],
    [1, '#7584a4'],
  ] as const)
    gradient.addColorStop(stop, value)
  c.fillStyle = gradient
  c.fillRect(0, 0, 512, 256)
  c.fillStyle = '#fff'
  c.fillRect(24, 33, 139, 92)
  c.fillRect(197, 24, 19, 113)
  c.fillRect(370, 52, 86, 61)
  const env = new T.CanvasTexture(sheet)
  env.mapping = T.EquirectangularReflectionMapping
  env.colorSpace = T.SRGBColorSpace
  scene.environment = env
  scene.environmentIntensity = 0.66
}
const ease = (x: number) => x * x * (3 - 2 * x)
// Give input and painting a turn between the CPU and GPU setup steps.
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

export async function makeScene(
  canvas: HTMLCanvasElement,
  art: DesktopArt,
  activate: (action: DesktopAction) => void,
  reduced: MediaQueryList
) {
  await nextTask()
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!context) return null
  await nextTask()
  const painter = new T.WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  const scene = new T.Scene()
  const maxYaw = 0.81,
    minTilt = 0.18,
    maxTilt = 0.59
  painter.shadowMap.enabled = true
  painter.shadowMap.type = T.PCFShadowMap
  const camera = new T.PerspectiveCamera(18, 1, 0.1, 80)
  const group = new T.Group()
  scene.add(group)
  lighting(scene)
  const model = buildMonitor(group, art)
  const { glass, keyboard } = model
  const keyPosition = keyboard.position.y
  const parts: T.Mesh[] = []
  // One press of the outside button should always zoom in from the main screen.
  group.traverse((m) => {
    if (!(m instanceof T.Mesh) || m.renderOrder < 0) return
    if (m.material instanceof T.MeshStandardMaterial) {
      m.receiveShadow = true
      m.castShadow = !(m instanceof T.InstancedMesh)
    }
    if (m instanceof T.InstancedMesh) return
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    parts.push(m)
  })
  await nextTask()
  const target = { angle: model.angle, tilt: model.elevation, state: 0 }
  const current = { ...target }
  const bounds = new T.Box3(),
    transform = new T.Matrix4()
  let frame = 0,
    last = 0,
    ready = false,
    down: Drag | null = null,
    animating = false
  const distance = 19
  const projected = new T.Vector3()

  function paint() {
    group.rotation.y = current.angle
    group.rotation.x = current.tilt
    model.pose(ease(current.state))
    scene.updateMatrixWorld()
    // Frame the solid geometry, ignoring the contact shadows and clear padding.
    bounds.makeEmpty()
    for (const m of parts) {
      // Fit the projected corners rather than padding an axis-aligned world box.
      const box = m.geometry.boundingBox
      if (!box) continue
      const { min, max } = box
      for (let n = 0; n < 8; n++) {
        projected
          .set(n & 1 ? max.x : min.x, n & 2 ? max.y : min.y, n & 4 ? max.z : min.z)
          .applyMatrix4(m.matrixWorld)
        const k = distance / (distance - projected.z)
        bounds.expandByPoint(projected.multiplyScalar(k))
      }
    }
    const ratio = canvas.clientWidth / canvas.clientHeight
    const midX = (bounds.min.x + bounds.max.x) / 2
    const midY = (bounds.min.y + bounds.max.y) / 2
    const ext = Math.max((bounds.max.x - bounds.min.x) / ratio, bounds.max.y - bounds.min.y) * 0.547
    {
      camera.position.set(0, 0, distance)
      camera.aspect = ratio
      camera.fov = T.MathUtils.radToDeg(2 * Math.atan(ext / distance))
      // An off-axis frustum keeps the base centered as the screen tilts.
      camera.setViewOffset(
        2 * ext * ratio,
        2 * ext,
        midX,
        -midY + ext * 0.025,
        2 * ext * ratio,
        2 * ext
      )
    }
    painter.render(scene, camera)
    if (!ready) {
      ready = true
      canvas.setAttribute('data-render', '3d')
    }
  }
  function tick(now: number) {
    frame = 0
    const dt = animating ? Math.min(48, Math.max(1, now - last)) : 12
    last = now
    let more = false
    for (const key of ['angle', 'tilt', 'state'] as const) {
      const delta = target[key] - current[key]
      if (reduced.matches || Math.abs(delta) < 0.0005) current[key] = target[key]
      else {
        const speed = key === 'state' ? 480 : 0
        current[key] += speed
          ? Math.sign(delta) * Math.min(Math.abs(delta), dt / speed)
          : delta * (1 - Math.exp(-dt / (down ? 34 : 93)))
        more = true
      }
    }
    paint()
    animating = more
    if (more) request()
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const scale = Math.min(2.25, 1660 / w, Math.max(1.5, devicePixelRatio))
    const width = Math.round(w * scale)
    const height = Math.round(h * scale)
    // ResizeObserver also fires on registration, just after our initial paint.
    if (ready && canvas.width === width && canvas.height === height) return
    painter.setSize(width, height, false)
    paint()
  }
  // Three.js restores GPU resources first. An idle scene still needs a fresh frame.
  canvas.addEventListener('webglcontextrestored', request)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()

  const ray = new T.Raycaster()
  const halo = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false })
  )
  halo.visible = false
  glass.add(halo)
  let hover: DesktopAction | null = null
  function highlight(action: DesktopAction | null) {
    if (action === hover) return
    hover = action
    const region = model.targets.find((a) => a.name === action)
    canvas.title = action === 'desk' ? (canvas.dataset.openLabel ?? '') : ''
    canvas.style.cursor = action ? 'pointer' : 'grab'
    halo.visible = Boolean(region)
    if (region) {
      const dimensions = model.screenBounds.getSize(new T.Vector3())
      const { x: w, y: h } = dimensions
      halo.material.map = region.map
      halo.position.set((region.x - 0.5) * w, (0.5 - region.y) * h, 0.006)
      halo.scale.set(region.w * w, region.h * h, 1)
    }
    request()
  }
  function hit(e: PointerEvent): DesktopAction | null {
    const rect = canvas.getBoundingClientRect()
    const pointer = new T.Vector2(
      ((e.clientX - rect.left) * 2) / rect.width - 1,
      1 - ((e.clientY - rect.top) * 2) / rect.height
    )
    ray.setFromCamera(pointer, camera)
    const [item] = ray.intersectObjects(parts, false)
    if (!item) return null
    if (item.object !== glass || !item.uv) return 'desk'
    return screenAction(model.targets, item.uv.x, 1 - item.uv.y)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return
    highlight(null)
    canvas.setPointerCapture(e.pointerId)
    down = { x: e.clientX, y: e.clientY, angle: current.angle, tilt: current.tilt, dragged: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return
    if (!down) {
      if (e.pointerType === 'mouse' && !animating) {
        highlight(hit(e))
      }
      return
    }
    const dx = e.clientX - down.x,
      dy = e.clientY - down.y
    if (!down.dragged) {
      if (!isDrag(dx, dy)) return
      // The first vertical moves arrive before the browser takes over scrolling.
      if (e.pointerType === 'touch' && Math.abs(dy) >= Math.abs(dx)) {
        down = null
        return
      }
      down.dragged = true
    }
    target.angle = clamp(down.angle + (dx * 3.9) / canvas.clientWidth, -maxYaw, maxYaw)
    target.tilt = clamp(down.tilt + (dy * 1.95) / canvas.clientHeight, minTilt, maxTilt)
    request()
  })
  canvas.addEventListener('pointerleave', () => highlight(null))
  canvas.addEventListener('pointercancel', () => {
    down = null
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !down) return
    const click = !down.dragged
    down = null
    if (click) {
      const action = hit(e)
      if (action) activate(action)
    }
  })
  const reset = () => {
    target.angle = model.angle
    target.tilt = model.elevation
    request()
  }
  return {
    setScreen({ canvas, targets }: Screen) {
      // Reuse the GPU textures so the pose, focus and any active highlight survive.
      model.map.image = canvas
      model.map.needsUpdate = true
      for (const { name, map } of model.targets) {
        const next = targets.find((target) => target.name === name)
        if (!next) continue
        map.image = next.hover
        map.needsUpdate = true
      }
      request()
    },
    setState(on: boolean) {
      highlight(null)
      target.state = on ? 1 : 0
      request()
    },
    move(key: string) {
      highlight(null)
      if (key === 'Home') return reset()
      const dx = Number(key === 'ArrowRight') - Number(key === 'ArrowLeft')
      const dy = Number(key === 'ArrowDown') - Number(key === 'ArrowUp')
      target.angle = clamp(target.angle + dx * 0.2, -maxYaw, maxYaw)
      target.tilt = clamp(target.tilt + dy * 0.11, minTilt, maxTilt)
      request()
    },
    screenRect() {
      const rect = canvas.getBoundingClientRect()
      const shape = model.screenBounds.clone()
      transform
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .multiply(glass.matrixWorld)
      shape.applyMatrix4(transform)
      return new DOMRect(
        rect.left + ((shape.min.x + 1) * rect.width) / 2,
        rect.top + ((1 - shape.max.y) * rect.height) / 2,
        ((shape.max.x - shape.min.x) * rect.width) / 2,
        ((shape.max.y - shape.min.y) * rect.height) / 2
      )
    },
    press() {
      if (reduced.matches) return
      keyboard.position.y = keyPosition - 0.025
      request()
      setTimeout(() => {
        keyboard.position.y = keyPosition
        request()
      }, 105)
    },
  }
}
