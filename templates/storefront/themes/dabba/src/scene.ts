// Dabba's opening parcel (assets/scene.js, loaded by src/runtime/showcase.ts): a cardboard box with the shop's name opens, and
// the product photos float out as cards that turn around it. Swiping turns the ring.
import {
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  ShadowMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { MountScene } from '../../../src/runtime/showcase'
import { coverTexture, createStage, loadPhoto, spring } from '../../../src/runtime/stage'

const SIDE = 2.3
const HIGH = 1.5
const CARD = 1.8
const EDGE = 0.065
const INK = '#5a3110'

/** One printed side of the box: the shop's name, or "this side up" arrows */
function cardboard(name: string | null, font: string) {
  const sheet = document.createElement('canvas')
  sheet.width = 768
  sheet.height = 500
  const x = sheet.getContext('2d')!
  x.fillStyle = '#c98d4f'
  x.fillRect(0, 0, 768, 500)
  for (let i = 0; i < 900; i++) {
    x.fillStyle = i % 2 ? 'rgba(90,50,15,.09)' : 'rgba(255,225,180,.09)'
    x.fillRect(Math.random() * 768, Math.random() * 500, 18 + Math.random() * 50, 1.5)
  }
  x.fillStyle = INK
  if (name) {
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    // A long name goes on two lines, then gets smaller until it fits
    const words = name.trim().split(/\s+/)
    const half = Math.ceil(words.length / 2)
    const lines = name.length > 9 && words.length > 1 ? [words.slice(0, half), words.slice(half)] : [words]
    const texts = lines.map((l) => l.join(' '))
    let size = texts.length > 1 ? 130 : 160
    const set = () => (x.font = `900 ${String(size)}px ${font}`)
    set()
    while (size > 30 && Math.max(...texts.map((t) => x.measureText(t).width)) > 660) {
      size -= 4
      set()
    }
    texts.forEach((t, i) => x.fillText(t, 384, 260 + (i - (texts.length - 1) / 2) * size * 1.1))
  } else {
    for (const left of [0, 150]) {
      x.fillRect(294 + left, 190, 30, 130)
      x.beginPath()
      x.moveTo(309 + left, 120)
      x.lineTo(359 + left, 200)
      x.lineTo(259 + left, 200)
      x.fill()
    }
    x.fillRect(259, 345, 250, 16)
  }
  const map = new CanvasTexture(sheet)
  map.colorSpace = SRGBColorSpace
  return map
}

/** A flat rectangle with round corners whose picture fills it */
function roundedFace(width: number, height: number, r: number) {
  const w = width / 2
  const h = height / 2
  const shape = new Shape()
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  const face = new ShapeGeometry(shape, 10)
  const at = face.attributes.position!
  for (let i = 0; i < at.count; i++) {
    face.attributes.uv!.setXY(i, at.getX(i) / width + 0.5, at.getY(i) / height + 0.5)
  }
  return face
}

export const mount: MountScene = async (canvas, photos, options) => {
  if (!photos.length) return null
  const images = await Promise.all(photos.map((el) => loadPhoto(el.src)))
  await document.fonts.load(`900 40px ${options.font}`, options.name).catch(() => [])
  const count = images.length
  const side = options.rtl ? -1 : 1
  const camera = new PerspectiveCamera(32, 1, 0.1, 60)
  const all = new Group()
  const box = new Group()
  const flaps: { pivot: Group; axis: 'x' | 'z'; sign: number; open: number }[] = []
  const cards: Group[] = []
  const place = new Vector3()
  const inside = new Vector3()

  // How far the ring has turned, in products; `goal` keeps counting past the last one, so it never spins back
  let goal = options.start
  let at = options.start
  let drag = 0
  let wide = false
  let age = 0
  const turn = { x: goal, v: 0 }
  const lid = { x: 0, v: 0 }

  const stage = createStage(canvas, {
    camera,
    moving: options.moving,
    environment: 0.6,
    exposure: 1.12,
    resize(width) {
      wide = width >= 1024
      camera.position.set(0, wide ? 3.1 : 3, wide ? 12.5 : 10.9)
      camera.lookAt(0, wide ? 1.75 : 2.1, 0)
      all.position.x = wide ? side * Math.min(3.1, camera.aspect * 1.6) : 0
      all.scale.setScalar(wide ? 1 : Math.min(1, camera.aspect * 1.06))
    },
    frame(dt, time) {
      age += dt
      spring(lid, age > 0.35 ? 1 : 0, 38, 6.5, dt)
      spring(turn, goal + drag, 34, 9.5, dt)
      flaps.forEach((f, i) => (f.pivot.rotation[f.axis] = f.sign * (lid.x * f.open + Math.sin(time * 1.3 + i) * 0.025)))
      cards.forEach((card, i) => {
        const angle = ((i - turn.x) / count) * Math.PI * 2
        const out = MathUtils.smoothstep(age - 0.55 - i * 0.07, 0, 0.9)
        const front = (Math.cos(angle) + 1) / 2
        place.set(
          side * Math.sin(angle) * (wide ? 2.5 : 1.95),
          3.2 + (1 - front) * 1.2 + Math.sin(time * 1.1 + i * 1.9) * 0.09,
          Math.cos(angle) * 1.55 + 0.35,
        )
        const scale = (0.62 + front * 0.52) * out * (1 + Math.sin(out * Math.PI) * 0.18)
        place.lerpVectors(inside.set(0, 0.7, 0), place, out)
        card.position.copy(place)
        card.scale.setScalar(Math.max(0.001, scale))
        card.rotation.set(
          -0.05 + Math.sin(time * 0.9 + i) * 0.05,
          side * (Math.sin(angle) * 0.5 + turn.v * 0.05) + Math.sin(time * 0.7 + i * 2) * 0.07,
          Math.sin(time * 0.8 + i * 1.3) * 0.035 - side * Math.sin(angle) * 0.08,
        )
      })
    },
  })
  if (!stage) return null
  const { scene, renderer } = stage
  scene.add(all)
  all.add(box)

  const sun = new DirectionalLight('#fff', 2.1)
  sun.position.set(-5, 9, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 8
  sun.shadow.normalBias = 0.04
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -5 })
  scene.add(sun)
  const table = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ color: options.color, opacity: 0.24 }))
  table.rotation.x = -Math.PI / 2
  table.receiveShadow = true
  scene.add(table)

  const solid = (mesh: Mesh) => {
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  const plain = new MeshStandardMaterial({ color: '#c98d4f', roughness: 0.85 })
  const dark = new MeshStandardMaterial({ color: '#9c6430', roughness: 0.95 })
  const printed = (name: string | null) =>
    new MeshStandardMaterial({ map: cardboard(name, options.font), roughness: 0.85 })
  const wall = (face: Material, x: number, z: number, turned: number) => {
    const mesh = solid(new Mesh(new BoxGeometry(SIDE, HIGH, 0.05), [plain, plain, plain, plain, face, dark]))
    mesh.position.set(x, HIGH / 2, z)
    mesh.rotation.y = turned
    box.add(mesh)
  }
  const arrows = printed(null)
  wall(printed(options.name || null), 0, SIDE / 2, 0)
  wall(plain, 0, -SIDE / 2, Math.PI)
  wall(arrows, SIDE / 2, 0, Math.PI / 2)
  wall(arrows, -SIDE / 2, 0, -Math.PI / 2)
  const bottom = new Mesh(new BoxGeometry(SIDE, 0.05, SIDE), dark)
  bottom.position.y = 0.03
  box.add(bottom)
  box.rotation.y = side * -0.42

  const flap = (axis: 'x' | 'z', sign: number, x: number, z: number) => {
    const deep = SIDE * 0.47
    const pivot = new Group()
    pivot.position.set(x, HIGH, z)
    const size: [number, number, number] = axis === 'x' ? [SIDE - 0.04, 0.045, deep] : [deep, 0.045, SIDE - 0.04]
    const mesh = solid(new Mesh(new BoxGeometry(...size), plain))
    if (axis === 'x') mesh.position.z = (-sign * deep) / 2
    else mesh.position.x = (sign * deep) / 2
    pivot.add(mesh)
    box.add(pivot)
    // The front and back ones fold right down, so they don't hide the products
    flaps.push({ pivot, axis, sign, open: axis === 'x' ? 2.95 : 2.6 })
  }
  flap('x', 1, 0, SIDE / 2)
  flap('x', -1, 0, -SIDE / 2)
  flap('z', -1, SIDE / 2, 0)
  flap('z', 1, -SIDE / 2, 0)

  const paper = new MeshStandardMaterial({ color: '#fff', roughness: 0.35 })
  images.forEach((image, i) => {
    // The card takes the photo's own shape, up to a point
    const shape = MathUtils.clamp(image.width / image.height, 0.72, 1.35)
    const width = CARD * Math.min(1, shape)
    const height = CARD / Math.max(1, shape)
    const card = new Group()
    const back = new Mesh(new RoundedBoxGeometry(width, height, 0.16, 4, 0.08), paper)
    back.castShadow = true
    // The photo keeps its own colors: no light falls on it
    const front = new Mesh(
      roundedFace(width - EDGE * 2, height - EDGE * 2, 0.14),
      new MeshBasicMaterial({ map: coverTexture(image, shape, renderer), toneMapped: false }),
    )
    front.position.z = 0.086
    front.userData.product = back.userData.product = i
    card.add(back, front)
    cards.push(card)
    all.add(card)
  })

  const wrap = (i: number) => ((i % count) + count) % count
  /** Turns to a product the short way round */
  const turnTo = (i: number) => {
    let steps = wrap(i - at)
    if (steps > count / 2) steps -= count
    goal += steps
    at = wrap(i)
  }
  const choose = (i: number) => {
    turnTo(i)
    options.show(at)
  }

  // Swipe sideways to turn the ring, tap a card to bring it forward or, in front, to open its product
  let from: number | null = null
  let far = 0
  canvas.addEventListener('pointerdown', (e) => {
    from = e.clientX
    far = 0
  })
  canvas.addEventListener('pointermove', (e) => {
    if (from === null || count < 2) return
    far = e.clientX - from
    drag = MathUtils.clamp((-side * far) / (wide ? 320 : 190), -1.4, 1.4)
  })
  addEventListener('pointerup', (e) => {
    if (from === null) return
    from = null
    const steps = Math.round(drag) || (Math.abs(far) > 30 ? -side * Math.sign(far) : 0)
    drag = 0
    if (Math.abs(far) > 8) {
      if (steps && count > 1) choose(at + steps)
      return
    }
    const area = canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(((e.clientX - area.left) / area.width) * 2 - 1, 1 - ((e.clientY - area.top) / area.height) * 2),
      camera,
    )
    const hit = ray.intersectObjects(cards)[0]
    if (!hit) return
    const i = hit.object.userData.product as number
    if (i === at) options.open(i)
    else choose(i)
  })
  addEventListener('pointercancel', () => {
    from = null
    drag = 0
  })

  stage.start()
  return { show: turnTo }
}
