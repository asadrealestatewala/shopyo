// A 3D canvas for a theme's own scene ({theme}/src/scene.ts, built to assets/scene.js): renderer, light from a plain room,
// and a loop that is kind to phones. It draws only while the canvas is on the screen, draws fewer pixels when the phone is
// slow, and gives up (so the theme shows its still pictures again) when that isn't enough or motion is not wanted.
import {
  CanvasTexture,
  MathUtils,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type PerspectiveCamera,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export type Stage = { renderer: WebGLRenderer; scene: Scene; start(): void }

type Options = {
  camera: PerspectiveCamera
  /** Places the camera for the canvas's size in CSS pixels */
  resize(width: number, height: number): void
  /** Moves the scene on by `dt` seconds; `time` is the seconds drawn so far */
  frame(dt: number, time: number): void
  /** Told true when the scene is drawn on the canvas, false when it stops for good or for less motion */
  moving(on: boolean): void
  environment?: number
  exposure?: number
}

/** Null when the browser has no WebGL */
export function createStage(canvas: HTMLCanvasElement, options: Options): Stage | null {
  const { camera, resize, frame, moving, environment = 0.5, exposure = 1 } = options
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  } catch {
    return null
  }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  // Made for product pictures: keeps their colors
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = exposure
  const scene = new Scene()
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  scene.environmentIntensity = environment
  room.dispose()
  pmrem.dispose()

  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let ratio = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.75 : 2)
  let started = false
  let stopped = false
  let visible = false
  let request = 0
  let last = 0
  let time = 0
  let frames = 0
  let spent = 0

  const size = () => {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(ratio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    resize(width, height)
    camera.updateProjectionMatrix()
  }
  const stop = () => {
    stopped = true
    moving(false)
    cancelAnimationFrame(request)
    observer.disconnect()
    onScreen.disconnect()
    renderer.dispose()
  }
  /** Every 60 frames: a phone that can't keep up gets fewer pixels, then the still pictures */
  const pace = (gap: number) => {
    if (gap > 0.5 || ++frames <= 20) return
    spent += gap
    if (frames < 80) return
    const average = spent / 60
    frames = 20
    spent = 0
    if (average > 0.026 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.4)
      size()
    } else if (average > 0.05) stop()
  }
  const tick = (now: number) => {
    request = 0
    if (stopped || !visible || document.hidden || calm.matches) return
    const gap = (now - last) / 1000
    last = now
    const dt = MathUtils.clamp(gap, 0, 0.05)
    time += dt
    frame(dt, time)
    renderer.render(scene, camera)
    pace(gap)
    if (!stopped) request = requestAnimationFrame(tick)
  }
  const go = () => {
    if (!started || stopped || request) return
    last = performance.now()
    request = requestAnimationFrame(tick)
  }
  const observer = new ResizeObserver(size)
  const onScreen = new IntersectionObserver((entries) => {
    visible = entries[0]!.isIntersecting
    go()
  })
  document.addEventListener('visibilitychange', go)
  calm.addEventListener('change', () => {
    if (stopped) return
    moving(!calm.matches)
    go()
  })
  canvas.addEventListener('webglcontextlost', () => !stopped && stop())

  return {
    renderer,
    scene,
    start() {
      started = true
      // The canvas has a size only once it is shown
      moving(true)
      size()
      frame(0, 0)
      renderer.render(scene, camera)
      observer.observe(canvas)
      onScreen.observe(canvas)
    },
  }
}

/** A value that springs to where it is sent */
export function spring(value: { x: number; v: number }, to: number, stiffness: number, damping: number, dt: number) {
  value.v += ((to - value.x) * stiffness - value.v * damping) * dt
  value.x += value.v * dt
}

/** The photo, loaded so that WebGL may read it. Fails for a photo on another site that doesn't allow that.
    A cut-out photo would leave holes: `paper` shows through them, white as on the page, or null to keep them. */
export async function loadPhoto(src: string, paper: string | null = '#fff') {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = src
  await image.decode()
  const photo = document.createElement('canvas')
  photo.width = image.naturalWidth
  photo.height = image.naturalHeight
  const paint = photo.getContext('2d')!
  if (paper) {
    paint.fillStyle = paper
    paint.fillRect(0, 0, photo.width, photo.height)
  }
  paint.drawImage(image, 0, 0)
  return photo
}

/** The photo as a texture that covers a surface `shape` times as wide as it is high; what doesn't fit is trimmed evenly */
export function coverTexture(photo: HTMLCanvasElement, shape: number, renderer: WebGLRenderer) {
  const map = new CanvasTexture(photo)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const excess = photo.width / photo.height / shape
  map.repeat.set(Math.min(1, 1 / excess), Math.min(1, excess))
  map.offset.set((1 - map.repeat.x) / 2, (1 - map.repeat.y) / 2)
  return map
}
