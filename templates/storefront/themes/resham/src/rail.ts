// The rail on the home page (sections/rail.liquid): picking a product shows its name, price and button. The photos hang
// still in a row you swipe until scene.js, asked for only when it will be used, takes them over as moving fabric.
import type { mount as Mount } from './scene'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const saveData = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData

for (const rail of document.querySelectorAll<HTMLElement>('[data-rail]')) {
  const hang = rail.querySelector<HTMLElement>('.rail-hang')!
  const slides = [...hang.children] as HTMLElement[]
  const items = [...rail.querySelectorAll<HTMLElement>('[data-rail-item]')]
  const picks = [...rail.querySelectorAll<HTMLElement>('[data-rail-pick]')]
  let at = 0
  let scene: Awaited<ReturnType<typeof Mount>> = null

  const show = (i: number) => {
    at = i
    items.forEach((el, n) => el.classList.toggle('show', n === i))
    picks.forEach((el, n) => el.setAttribute('aria-pressed', String(n === i)))
  }
  const pick = (i: number) => {
    show(i)
    scene?.show(i)
    if (rail.hasAttribute('data-moving')) return
    // Only the row moves, not the page
    const box = hang.getBoundingClientRect()
    const slide = slides[i]!.getBoundingClientRect()
    hang.scrollBy({
      left: slide.left + slide.width / 2 - box.left - box.width / 2,
      behavior: calm.matches ? 'auto' : 'smooth',
    })
  }
  picks.forEach((el, i) => el.addEventListener('click', () => pick(i)))

  let settle: number
  hang.addEventListener(
    'scroll',
    () => {
      clearTimeout(settle)
      settle = window.setTimeout(() => {
        const box = hang.getBoundingClientRect()
        const off = (el: HTMLElement) => {
          const r = el.getBoundingClientRect()
          return Math.abs(r.left + r.width / 2 - box.left - box.width / 2)
        }
        const near = slides.reduce((best, el, i) => (off(el) < off(slides[best]!) ? i : best), 0)
        // On a wide screen the whole row can fit: then the chosen product stays chosen
        if (hang.scrollWidth > hang.clientWidth + 8 && !rail.hasAttribute('data-moving')) show(near)
      }, 120)
    },
    { passive: true },
  )

  const move = async () => {
    if (scene || calm.matches || saveData || !rail.dataset.scene) return
    try {
      const { mount } = (await import(rail.dataset.scene)) as { mount: typeof Mount }
      scene = await mount(rail.querySelector('canvas')!, [...rail.querySelectorAll<HTMLImageElement>('[data-cloth]')], {
        start: at,
        rtl: getComputedStyle(rail).direction === 'rtl',
        color: getComputedStyle(rail).getPropertyValue('--color-primary').trim(),
        show,
        open: (i) => slides[i]!.querySelector('a')?.click(),
        moving: (on) => rail.toggleAttribute('data-moving', on),
      })
    } catch {
      // No 3D: the still photos stay
    }
  }
  // After the page itself has loaded, and only once the rail is on the screen
  const watch = new IntersectionObserver((entries) => {
    if (!entries[0]!.isIntersecting) return
    watch.disconnect()
    if (document.readyState === 'complete') void move()
    else addEventListener('load', () => void move(), { once: true })
  })
  watch.observe(rail)
}
