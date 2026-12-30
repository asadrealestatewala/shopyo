// The home page section with a theme's 3D scene: picking a product shows its name, price and button. The photos stay still in
// a row you swipe until the theme's scene.js, asked for only when it will be used, takes them over and draws them in 3D.
//   <section data-show data-scene="…/scene.js">   data-moving is set while the scene is drawn
//     <ul data-show-row><li>… <img data-show-photo>      one <li> for each product
//     <canvas>
//     <div data-show-item>          its name, price and button; .show on the chosen one
//     <button data-show-pick>       shows its product: one for each, or
//     <button data-show-step="1">   the next one, -1 the one before

export type SceneOptions = {
  start: number
  rtl: boolean
  /** The theme's --color-primary */
  color: string
  /** The section's data-name, for a scene that prints the shop's name, and the theme's heading font */
  name: string
  font: string
  /** The product in front changed inside the scene */
  show(index: number): void
  /** The product in front was tapped */
  open(index: number): void
  moving(on: boolean): void
}
/** What a theme's src/scene.ts exports. Null when it can't be drawn: the still photos stay */
export type MountScene = (
  canvas: HTMLCanvasElement,
  photos: HTMLImageElement[],
  options: SceneOptions,
) => Promise<{ show(index: number): void } | null>

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const saveData = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

for (const root of document.querySelectorAll<HTMLElement>('[data-show]')) {
  const row = root.querySelector<HTMLElement>('[data-show-row]')!
  const slides = [...row.children] as HTMLElement[]
  const items = [...root.querySelectorAll<HTMLElement>('[data-show-item]')]
  const picks = [...root.querySelectorAll<HTMLElement>('[data-show-pick]')]
  let at = 0
  // Chosen with a button: the row moving there must not choose again
  let picked = false
  let scene: Awaited<ReturnType<MountScene>> = null

  const show = (i: number) => {
    at = i
    items.forEach((el, n) => el.classList.toggle('show', n === i))
    picks.forEach((el, n) => el.setAttribute('aria-pressed', String(n === i)))
  }
  const pick = (i: number) => {
    picked = true
    show(i)
    scene?.show(i)
    if (root.hasAttribute('data-moving')) return
    // Only the row moves, not the page
    const box = row.getBoundingClientRect()
    const slide = slides[i]!.getBoundingClientRect()
    row.scrollBy({
      left: slide.left + slide.width / 2 - box.left - box.width / 2,
      behavior: calm.matches ? 'auto' : 'smooth',
    })
  }
  picks.forEach((el, i) => el.addEventListener('click', () => pick(i)))
  for (const el of root.querySelectorAll<HTMLElement>('[data-show-step]')) {
    el.addEventListener('click', () => pick((at + Number(el.dataset.showStep) + slides.length) % slides.length))
  }

  for (const type of ['pointerdown', 'wheel']) row.addEventListener(type, () => (picked = false), { passive: true })
  let settle: number
  row.addEventListener(
    'scroll',
    () => {
      clearTimeout(settle)
      settle = window.setTimeout(() => {
        const box = row.getBoundingClientRect()
        const off = (el: HTMLElement) => {
          const r = el.getBoundingClientRect()
          return Math.abs(r.left + r.width / 2 - box.left - box.width / 2)
        }
        // The first and last can't always reach the middle
        const end = row.scrollWidth - row.clientWidth - Math.abs(row.scrollLeft)
        const near =
          Math.abs(row.scrollLeft) < 4
            ? 0
            : end < 4
              ? slides.length - 1
              : slides.reduce((best, el, i) => (off(el) < off(slides[best]!) ? i : best), 0)
        // On a wide screen the whole row can fit: then the chosen product stays chosen
        if (!picked && row.scrollWidth > row.clientWidth + 8 && !root.hasAttribute('data-moving')) show(near)
      }, 120)
    },
    { passive: true },
  )

  const move = async () => {
    if (scene || calm.matches || saveData || !root.dataset.scene) return
    try {
      const { mount } = (await import(root.dataset.scene)) as { mount: MountScene }
      scene = await mount(
        root.querySelector('canvas')!,
        [...root.querySelectorAll<HTMLImageElement>('[data-show-photo]')],
        {
          start: at,
          rtl: getComputedStyle(root).direction === 'rtl',
          color: getComputedStyle(root).getPropertyValue('--color-primary').trim(),
          name: root.dataset.name ?? '',
          font: getComputedStyle(root).getPropertyValue('--font-heading').trim(),
          show,
          open: (i) => slides[i]!.querySelector('a')?.click(),
          moving: (on) => root.toggleAttribute('data-moving', on),
        },
      )
    } catch {
      // No 3D: the still photos stay
    }
  }
  // After the page itself has loaded, and only once the section is on the screen
  const watch = new IntersectionObserver((entries) => {
    if (!entries[0]!.isIntersecting) return
    watch.disconnect()
    if (document.readyState === 'complete') void move()
    else addEventListener('load', () => void move(), { once: true })
  })
  watch.observe(root)
}
