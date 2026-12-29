// Resham's moving fabric (assets/scene.js, loaded by src/rail.ts): each product photo is a cloth hanging by rings from a
// brass rail. It sways in a light breeze, swings when the row slides, and can be swiped. The photo's own shape sets the cloth's.
import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  ShadowMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from 'three'
import { createStage, spring } from '../../../src/runtime/stage'

const HEIGHT = 3.7
const BETWEEN = 0.55
const COLUMNS = 44
const ROWS = 34

type Options = {
  start: number
  rtl: boolean
  color: string
  /** The product in front changed by swiping */
  show(index: number): void
  /** The cloth in front was tapped */
  open(index: number): void
  moving(on: boolean): void
}

/** The photo, loaded so that WebGL may read it. Fails for a photo on another site that doesn't allow that. */
async function photo(src: string) {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = src
  await image.decode()
  // A cut-out photo would leave holes in the fabric: white shows through it, as on the page
  const paper = document.createElement('canvas')
  paper.width = image.naturalWidth
  paper.height = image.naturalHeight
  const paint = paper.getContext('2d')!
  paint.fillStyle = '#fff'
  paint.fillRect(0, 0, paper.width, paper.height)
  paint.drawImage(image, 0, 0)
  return paper
}

export async function mount(canvas: HTMLCanvasElement, photos: HTMLImageElement[], options: Options) {
  if (!photos.length) return null
  const images = await Promise.all(photos.map((el) => photo(el.src)))
  const side = options.rtl ? -1 : 1
  const camera = new PerspectiveCamera(30, 1, 0.1, 60)
  const pivot = new Group()
  const row = { x: 0, v: 0 }
  let at = options.start
  let gust = 0
  let drag = 0
  let perPixel = 0.01
  let wide = false

  const widths = images.map((i) => HEIGHT * MathUtils.clamp(i.width / i.height, 0.62, 0.9))
  const centers: number[] = []
  widths.forEach((w, i) => centers.push(i ? centers[i - 1]! + (widths[i - 1]! + w) / 2 + BETWEEN : 0))
  const clothes: Mesh<PlaneGeometry, MeshPhysicalMaterial>[] = []
  const rests: Float32Array[] = []

  const stage = createStage(canvas, {
    camera,
    moving: options.moving,
    environment: 0.55,
    exposure: 1.05,
    resize(width, height) {
      wide = width >= 1024
      // Narrow screens step back until the widest cloth fits
      const fit = (Math.max(...widths) * 1.2) / (2 * Math.tan(MathUtils.degToRad(15)) * camera.aspect)
      camera.position.set(0, wide ? -0.1 : 0.05, wide ? 8.9 : Math.max(9.4, fit))
      camera.lookAt(0, wide ? -0.12 : -0.05, 0)
      pivot.position.x = wide ? side * Math.min(2.1, camera.aspect * 1.15) : 0
      pivot.rotation.y = wide ? side * -0.16 : 0
      perPixel = (2 * Math.tan(MathUtils.degToRad(15)) * camera.position.z) / height
    },
    frame(dt, time) {
      spring(row, -side * centers[at]! + drag, 26, 8.5, dt)
      gust *= Math.exp(-1.6 * dt)
      const swing = MathUtils.clamp(row.v * 0.13, -1.1, 1.1)
      const wind = 0.95 + gust * 1.3
      clothes.forEach((cloth, n) => {
        cloth.position.x = side * centers[n]! + row.x
        // On a wide screen the words stand where the row has passed: a cloth fades before it gets behind them
        const shown = wide ? 1 - MathUtils.smoothstep(-side * cloth.position.x, 0.35, 1.7) : 1
        cloth.visible = shown > 0.01 && Math.abs(cloth.position.x) < 9
        if (!cloth.visible) return
        cloth.material.transparent = shown < 1
        cloth.material.opacity = shown
        cloth.castShadow = shown > 0.6
        cloth.children.forEach((r) => (r.visible = shown > 0.6))
        const rest = rests[n]!
        const position = cloth.geometry.attributes.position!
        const to = position.array as Float32Array
        const phase = n * 1.7
        for (let k = 0; k < to.length; k += 3) {
          const u = rest[k]!
          const v = rest[k + 1]!
          const down = (HEIGHT / 2 - v) / HEIGHT
          const loose = down * down
          to[k] =
            u * (1 - 0.05 * Math.sin(down * 3.1)) - swing * loose * 1.15 + Math.sin(time * 0.8 + phase) * loose * 0.09
          to[k + 1] = v + Math.abs(swing) * loose * 0.25 - Math.cos(u * 7.5) * 0.018 * (1 - down)
          to[k + 2] =
            Math.cos(u * 7.5 + phase) * 0.085 * (1 - down * 0.45) +
            Math.sin(u * 2.1 - time * 1.5 + down * 3.4 + phase) * loose * 0.3 * wind +
            Math.sin(u * 4.3 + time * 2.1 + down * 5.5) * loose * 0.1 * wind +
            Math.sin(time * 0.9 + phase) * loose * 0.4
        }
        position.needsUpdate = true
        cloth.geometry.computeVertexNormals()
      })
    },
  })
  if (!stage) return null
  const { scene, renderer } = stage
  scene.add(pivot)

  const sun = new DirectionalLight('#fff3df', 2.15)
  sun.position.set(-4, 5, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 7
  sun.shadow.normalBias = 0.05
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 5, bottom: -5 })
  scene.add(sun)

  const wall = new Mesh(
    new PlaneGeometry(50, 30),
    new ShadowMaterial({ color: new Color(options.color), opacity: 0.2 }),
  )
  wall.position.z = -1.5
  wall.receiveShadow = true
  pivot.add(wall)

  const brass = new MeshStandardMaterial({ color: '#c9973f', metalness: 1, roughness: 0.25 })
  const rail = new Mesh(new CylinderGeometry(0.055, 0.055, 60, 20), brass)
  rail.rotation.z = Math.PI / 2
  rail.position.y = HEIGHT / 2 + 0.1
  pivot.add(rail)

  const ring = new TorusGeometry(0.105, 0.018, 10, 28)
  images.forEach((image, n) => {
    const width = widths[n]!
    const map = new CanvasTexture(image)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    // Cover: a photo wider or taller than the cloth is trimmed evenly
    const shape = image.width / image.height / (width / HEIGHT)
    map.repeat.set(Math.min(1, 1 / shape), Math.min(1, shape))
    map.offset.set((1 - map.repeat.x) / 2, (1 - map.repeat.y) / 2)
    const cloth = new Mesh(
      new PlaneGeometry(width, HEIGHT, COLUMNS, ROWS),
      new MeshPhysicalMaterial({
        map,
        side: DoubleSide,
        roughness: 0.62,
        sheen: 0.6,
        sheenRoughness: 0.5,
        sheenColor: '#ffffff',
      }),
    )
    cloth.castShadow = cloth.receiveShadow = true
    cloth.frustumCulled = false
    rests.push(new Float32Array(cloth.geometry.attributes.position!.array))
    for (let i = 0; i < 5; i++) {
      const r = new Mesh(ring, brass)
      r.position.set((i / 4 - 0.5) * (width - 0.24), HEIGHT / 2 + 0.07, 0)
      r.rotation.y = Math.PI / 2
      cloth.add(r)
    }
    clothes.push(cloth)
    pivot.add(cloth)
  })
  row.x = -side * centers[at]!

  // Swipe sideways to slide the row, tap a cloth to bring it forward or, in front, to open its product
  let from: number | null = null
  let far = 0
  const nearest = () => {
    const x = -side * row.x
    return centers.reduce((best, c, i) => (Math.abs(c - x) < Math.abs(centers[best]! - x) ? i : best), 0)
  }
  const choose = (i: number) => {
    if (i === at) return
    at = i
    options.show(i)
  }
  canvas.addEventListener('pointerdown', (e) => {
    from = e.clientX
    far = 0
  })
  canvas.addEventListener('pointermove', (e) => {
    const push = Math.abs(e.movementX || 0)
    if (from === null) {
      if (e.pointerType === 'mouse') gust = Math.min(0.7, gust + push * 0.003)
      return
    }
    far = e.clientX - from
    drag = far * perPixel
    gust = Math.min(1.3, gust + push * 0.012)
  })
  addEventListener('pointerup', (e) => {
    if (from === null) return
    from = null
    drag = 0
    if (Math.abs(far) > 30) {
      const next = nearest()
      return choose(next === at ? MathUtils.clamp(at - side * Math.sign(far), 0, clothes.length - 1) : next)
    }
    if (Math.abs(far) > 8) return
    const box = canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2),
      camera,
    )
    const hit = ray.intersectObjects(clothes, false)[0]
    if (!hit) return
    const n = clothes.indexOf(hit.object as (typeof clothes)[number])
    if (n === at) options.open(n)
    else choose(n)
  })
  addEventListener('pointercancel', () => {
    from = null
    drag = 0
  })

  stage.start()
  return {
    show(i: number) {
      at = i
    },
  }
}
