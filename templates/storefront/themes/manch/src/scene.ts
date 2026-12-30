// Manch's turning stage (assets/scene.js, loaded by src/runtime/showcase.ts): velvet curtains open on products standing on a
// round stage. Swiping turns it. A photo with its background removed stands by itself; any other photo gets a gold frame.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Raycaster,
  ShaderMaterial,
  SpotLight,
  TorusGeometry,
  Vector2,
  Vector3,
  type BufferGeometry as Geometry,
  type Material,
  type Object3D,
} from 'three'
import type { MountScene } from '../../../src/runtime/showcase'
import { coverTexture, createStage, loadPhoto, spring } from '../../../src/runtime/stage'

/** How far the products stand from the middle, and where the front curtains hang */
const RING = 2.75
const FRONT = 4.4

/** A photo whose corners are see-through, trimmed to what is in it; null for a photo with a background */
function cutOut(photo: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  const k = Math.min(1, 160 / Math.max(photo.width, photo.height))
  const w = (small.width = Math.max(1, Math.round(photo.width * k)))
  const h = (small.height = Math.max(1, Math.round(photo.height * k)))
  const paint = small.getContext('2d', { willReadFrequently: true })!
  paint.drawImage(photo, 0, 0, w, h)
  const { data } = paint.getImageData(0, 0, w, h)
  const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3]! > 20
  if (solid(0, 0) || solid(w - 1, 0) || solid(0, h - 1) || solid(w - 1, h - 1)) return null
  let left = w
  let right = -1
  let top = h
  let bottom = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) return null
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round((right - left + 1) / k))
  out.height = Math.max(1, Math.round((bottom - top + 1) / k))
  out.getContext('2d')!.drawImage(photo, -left / k, -top / k)
  return out
}

export const mount: MountScene = async (canvas, photos, options) => {
  if (!photos.length) return null
  const images = await Promise.all(photos.map((el) => loadPhoto(el.src, null)))
  const count = images.length
  const side = options.rtl ? -1 : 1
  const color = (name: string) => new Color(getComputedStyle(canvas).getPropertyValue(name).trim() || '#8c1019')
  const velvetColor = color('--color-panel')
  const brassColor = color('--color-accent')
  const dark = velvetColor.clone().multiplyScalar(0.16)

  const camera = new PerspectiveCamera(30, 1, 0.1, 80)
  const table = new Group()
  const stands: { product: Group; angle: number }[] = []
  const drapes: { mesh: Mesh; edge: number; rest: Float32Array }[] = []

  // How far the stage has turned, in products; `goal` keeps counting past the last one, so it never spins back
  let goal = options.start
  let at = options.start
  let drag = 0
  let age = 0
  let half = 4
  const turn = { x: goal, v: 0 }

  const beam = new Mesh(
    new ConeGeometry(2.1, 11, 64, 1, true),
    new ShaderMaterial({
      uniforms: { k: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      vertexShader:
        'varying vec2 u;varying float e;void main(){u=uv;vec3 n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);e=abs(dot(n,normalize(p.xyz)));gl_Position=projectionMatrix*p;}',
      fragmentShader:
        'uniform float k;varying vec2 u;varying float e;void main(){gl_FragColor=vec4(1.,.85,.58,k*pow(e,2.2)*.13*smoothstep(0.,.35,u.y));}',
    }),
  )

  const stage = createStage(canvas, {
    camera,
    moving: options.moving,
    environment: 0.16,
    exposure: 1.25,
    resize(width) {
      const wide = width > 800
      camera.position.set(0, wide ? 3 : 3.3, wide ? 13 : 15)
      camera.lookAt(0, wide ? 1.75 : 1.7, 0)
      half = Math.tan(MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - FRONT) * camera.aspect
    },
    frame(dt, time) {
      age += dt
      spring(turn, goal + drag, 18, 7.5, dt)
      table.rotation.y = side * ((-turn.x * Math.PI * 2) / count + Math.sin(time * 0.5) * 0.035)
      stands.forEach(({ product, angle }) => {
        // Products always face the customer; the one in front is the biggest
        product.rotation.y = -table.rotation.y
        product.scale.setScalar(0.86 + 0.3 * Math.max(0, Math.cos(angle - (turn.x * Math.PI * 2) / count)))
      })
      const open = MathUtils.smootherstep(age, 0.25, 2.7)
      beam.material.uniforms.k!.value = MathUtils.smoothstep(open, 0.35, 1)
      const cloth = MathUtils.lerp(half * 1.12, Math.max(half * 0.24, 0.3), open)
      for (const { mesh, edge, rest } of drapes) {
        const place = mesh.geometry.attributes.position!
        const to = place.array as Float32Array
        for (let k = 0; k < to.length; k += 3) {
          const u = rest[k]!
          const v = rest[k + 1]!
          to[k] = edge * (half * 1.1 - (1 - u) * cloth * (1 + 0.1 * Math.sin(v * 2.6) * open))
          to[k + 1] = v * 8.4 - 0.6
          to[k + 2] =
            Math.sin(u * 46 + Math.sin(v * 3 + time * 0.6) * 0.35) * (0.1 + 0.13 * open) +
            Math.sin(v * 5 - time * 1.1 + u * 4) * 0.05 * (1 - v) +
            (1 - v) * Math.sin(age * 3) * 0.2 * Math.sin(open * Math.PI)
        }
        place.needsUpdate = true
        mesh.geometry.computeVertexNormals()
      }
    },
  })
  if (!stage) return null
  const { scene, renderer } = stage
  scene.fog = new Fog(dark, 14, 27)

  const add = <M extends Material>(geometry: Geometry, material: M, parent: Object3D = scene) => {
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const brass = new MeshStandardMaterial({ color: brassColor, metalness: 1, roughness: 0.28, envMapIntensity: 4 })
  const velvet = new MeshPhysicalMaterial({
    color: velvetColor,
    roughness: 0.9,
    sheen: 1,
    sheenRoughness: 0.4,
    sheenColor: velvetColor.clone().lerp(new Color('#ffa040'), 0.3),
    side: DoubleSide,
  })

  const floor = add(
    new PlaneGeometry(60, 40),
    new MeshStandardMaterial({ color: '#6d2a18', roughness: 0.34, envMapIntensity: 1.4 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.castShadow = false
  // The curtain at the back, already hanging in folds
  const folds = new PlaneGeometry(26, 9, 260, 1)
  const fold = folds.attributes.position!
  for (let i = 0; i < fold.count; i++) {
    fold.setZ(i, Math.sin(fold.getX(i) * 5.2) * 0.2 + Math.sin(fold.getX(i) * 2.1) * 0.1)
  }
  folds.computeVertexNormals()
  const back = add(folds, velvet)
  back.position.set(0, 4.4, -4.6)
  back.castShadow = false

  scene.add(table)
  const disc = add(
    new CylinderGeometry(3.75, 3.85, 0.3, 96),
    new MeshStandardMaterial({
      color: velvetColor.clone().multiplyScalar(0.35),
      roughness: 0.3,
      envMapIntensity: 2,
    }),
    table,
  )
  disc.position.y = 0.15
  for (const [radius, y] of [
    [3.8, 0.3],
    [3.86, 0.03],
  ] as const) {
    const ring = add(new TorusGeometry(radius, 0.035, 10, 120), brass, table)
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
  }

  const ivory = new MeshStandardMaterial({ color: '#f0dcb4', roughness: 0.45, envMapIntensity: 2 })
  const drum = new CylinderGeometry(0.82, 0.88, 0.62, 64)
  const rim = new TorusGeometry(0.83, 0.03, 10, 80)
  images.forEach((image, i) => {
    const angle = (i * Math.PI * 2) / count
    const stand = new Group()
    stand.position.set(side * Math.sin(angle) * RING, 0.3, Math.cos(angle) * RING)
    table.add(stand)
    add(drum, ivory, stand).position.y = 0.31
    const edge = add(rim, brass, stand)
    edge.rotation.x = Math.PI / 2
    edge.position.y = 0.61
    const product = new Group()
    product.position.y = 0.62
    stand.add(product)
    // The photo keeps its own colors: no light falls on it
    const cut = cutOut(image)
    if (cut) {
      const shape = cut.width / cut.height
      const height = Math.min(1.95, 1.75 / shape)
      const face = add(
        new PlaneGeometry(height * shape, height),
        new MeshBasicMaterial({
          map: coverTexture(cut, shape, renderer),
          transparent: true,
          alphaTest: 0.35,
          toneMapped: false,
          side: DoubleSide,
        }),
        product,
      )
      face.receiveShadow = false
      face.position.y = height / 2 - 0.02
    } else {
      // A see-through hole that isn't a cut-out product still needs paper behind it
      const paint = image.getContext('2d')!
      paint.globalCompositeOperation = 'destination-over'
      paint.fillStyle = '#fff'
      paint.fillRect(0, 0, image.width, image.height)
      // The frame takes the photo's own shape, up to a point
      const shape = MathUtils.clamp(image.width / image.height, 0.72, 1.35)
      const width = 1.6 * Math.min(1, shape)
      const height = 1.6 / Math.max(1, shape)
      add(new BoxGeometry(width + 0.16, height + 0.16, 0.1), brass, product).position.y = height / 2 + 0.08
      const face = add(
        new PlaneGeometry(width, height),
        new MeshBasicMaterial({ map: coverTexture(image, shape, renderer), toneMapped: false }),
        product,
      )
      face.castShadow = false
      face.position.set(0, height / 2 + 0.08, 0.055)
    }
    product.traverse((part) => (part.userData.product = i))
    stands.push({ product, angle })
  })

  const spot = new SpotLight('#ffe7bd', 420, 0, 0.25, 0.65, 2)
  spot.position.set(-3.5, 10, 8.5)
  spot.target.position.set(0, 1.2, 2.4)
  spot.castShadow = true
  spot.shadow.mapSize.set(1024, 1024)
  spot.shadow.radius = 6
  spot.shadow.normalBias = 0.04
  const wash = new SpotLight('#ff9d5c', 260, 0, 0.7, 1, 2)
  wash.position.set(5, 9, 7)
  wash.target.position.set(0, 2, -3)
  scene.add(spot, spot.target, wash, wash.target, new HemisphereLight('#ffd9b0', dark, 0.75))

  const lamp = new Vector3(-2.2, 10.5, 1)
  const lit = new Vector3(0, 0.9, RING)
  beam.position.copy(lamp).add(lit).multiplyScalar(0.5)
  beam.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), lamp.clone().sub(lit).normalize())
  scene.add(beam)
  // Dust in the light
  const dust = new Float32Array(70 * 3)
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = (Math.random() - 0.5) * 5
    dust[i + 1] = Math.random() * 5 + 1
    dust[i + 2] = Math.random() * 3 + 1.5
  }
  const specks = new BufferGeometry()
  specks.setAttribute('position', new BufferAttribute(dust, 3))
  scene.add(new Points(specks, new PointsMaterial({ color: '#ffdf9e', size: 0.035, transparent: true, opacity: 0.5 })))

  for (const edge of [-1, 1]) {
    const geometry = new PlaneGeometry(1, 1, 90, 16)
    geometry.translate(0.5, 0.5, 0)
    const mesh = add(geometry, velvet)
    mesh.position.z = FRONT
    mesh.frustumCulled = false
    mesh.castShadow = false
    drapes.push({ mesh, edge, rest: Float32Array.from(geometry.attributes.position!.array) })
  }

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

  // Swipe sideways to turn the stage, tap a product to bring it forward or, in front, to open it
  let from: number | null = null
  let far = 0
  canvas.addEventListener('pointerdown', (e) => {
    from = e.clientX
    far = 0
  })
  canvas.addEventListener('pointermove', (e) => {
    if (from === null || count < 2) return
    far = e.clientX - from
    drag = MathUtils.clamp((-side * far) / (canvas.clientWidth > 800 ? 320 : 190), -1.4, 1.4)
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
    const hit = ray.intersectObjects(stands.map((s) => s.product))[0]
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
