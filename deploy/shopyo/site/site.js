// The front pages' few moving parts. Every page can be read without this file (the pretend shop is hidden then).
const $ = (q, el = document) => el.querySelector(q)
const $$ = (q, el = document) => [...el.querySelectorAll(q)]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

// Menu on small screens
const menu = $('.menu')
const links = $('#menu')
const setMenu = (open) => {
  menu.setAttribute('aria-expanded', String(open))
  links.classList.toggle('open', open)
}
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'))
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || menu.getAttribute('aria-expanded') !== 'true') return
  setMenu(false)
  menu.focus()
})
links.addEventListener('focusout', (e) => {
  if (e.relatedTarget && !e.relatedTarget.closest('.top')) setMenu(false)
})
document.addEventListener('click', (e) => {
  if (!e.target.closest('.top')) setMenu(false)
})

// Open a shop on the page: the phone becomes the visitor's shop as they type
const live = $('.live')
if (live) {
  const G = '#0b7f4f',
    N = '#06281a',
    M = '#a8e6c5',
    Y = '#ffb81c',
    W = '#fff'
  const shops = {
    clothes: {
      name: 'Sana Fashion',
      items: [
        [
          'Cotton kurta',
          2400,
          `<path d="M42 17h26l17 11-7 15-8-4v41H40V39l-8 4-7-15z" fill="${G}"/><path d="M50 17h10l-3 17h-4z" fill="${Y}"/>`,
        ],
        [
          'Winter shawl',
          3200,
          `<path d="M26 20h58v48H26z" fill="${N}"/><path d="M26 30h58v5H26zM26 53h58v5H26z" fill="${Y}"/><path d="M30 68v9M40 68v9M50 68v9M60 68v9M70 68v9M80 68v9" stroke="${N}" stroke-width="3"/>`,
        ],
        [
          'Khussa',
          1900,
          `<path d="M18 36c4 10 16 12 26 13 14 2 26 4 34-4 6-6 4-15-3-15-5 0-7 6-3 9 6-1 2 0 0 0-8-1-8-16 4-17 13 0 19 17 9 29-6 8-14 12-26 12H28c-9 0-12-8-12-15 0-5 1-8 2-12z" fill="${G}"/><path d="M16 66h54c8 0 14-3 19-8-3 10-10 16-20 16H22c-4 0-6-4-6-8z" fill="${N}"/><circle cx="44" cy="56" r="3" fill="${Y}"/><circle cx="54" cy="57" r="3" fill="${Y}"/><circle cx="34" cy="55" r="3" fill="${Y}"/>`,
        ],
        [
          'Handbag',
          4500,
          `<path d="M41 40c0-28 28-28 28 0" fill="none" stroke="${N}" stroke-width="5"/><path d="M28 38h54l6 40H22z" fill="${G}"/><circle cx="55" cy="54" r="5" fill="${Y}"/>`,
        ],
      ],
    },
    jewellery: {
      name: 'Noor Jewels',
      items: [
        [
          'Jhumka set',
          850,
          `<circle cx="40" cy="26" r="6" fill="none" stroke="${Y}" stroke-width="4"/><circle cx="70" cy="26" r="6" fill="none" stroke="${Y}" stroke-width="4"/><path d="M26 56a14 14 0 0 1 28 0zM56 56a14 14 0 0 1 28 0z" fill="${G}"/><path d="M30 62v5M40 62v8M50 62v5M60 62v5M70 62v8M80 62v5" stroke="${Y}" stroke-width="4" stroke-linecap="round"/>`,
        ],
        [
          'Bangles',
          600,
          `<g fill="none" stroke-width="6"><ellipse cx="46" cy="50" rx="21" ry="26" stroke="${G}"/><ellipse cx="56" cy="50" rx="21" ry="26" stroke="${Y}"/><ellipse cx="66" cy="50" rx="21" ry="26" stroke="${N}"/></g>`,
        ],
        [
          'Ring',
          1200,
          `<circle cx="55" cy="58" r="20" fill="none" stroke="${Y}" stroke-width="7"/><path d="M43 24h24l7 9-19 16-19-16z" fill="${G}"/><path d="M36 33h38" stroke="${M}" stroke-width="3"/>`,
        ],
        [
          'Necklace',
          2750,
          `<path d="M28 18c0 60 54 60 54 0" fill="none" stroke="${N}" stroke-width="4"/><path d="M55 58l11 12-11 14-11-14z" fill="${G}"/><circle cx="36" cy="48" r="4" fill="${Y}"/><circle cx="74" cy="48" r="4" fill="${Y}"/>`,
        ],
      ],
    },
    food: {
      name: 'Ammi ka Achar',
      items: [
        [
          'Mango achar',
          550,
          `<path d="M36 18h38v10H36z" fill="${N}"/><rect x="31" y="28" width="48" height="52" rx="9" fill="${Y}"/><path d="M31 44h48v20H31z" fill="${W}"/><path d="M45 54c6-9 18-6 19 1-7 6-15 5-19-1z" fill="${G}"/>`,
        ],
        [
          'Mithai box',
          1400,
          `<path d="M20 36h70v40H20z" fill="${G}"/><g fill="${Y}"><circle cx="36" cy="38" r="10"/><circle cx="55" cy="38" r="10"/><circle cx="74" cy="38" r="10"/></g><path d="M20 44h70v32H20z" fill="${G}"/><path d="M20 56h70v5H20z" fill="${M}"/>`,
        ],
        [
          'Shehad',
          1100,
          `<path d="M40 18h30v9H40z" fill="${G}"/><path d="M36 27h38l5 12v34a8 8 0 0 1-8 8H39a8 8 0 0 1-8-8V39z" fill="${Y}"/><path d="M55 42l11 6v13l-11 6-11-6V48z" fill="${W}"/>`,
        ],
        [
          'Chai masala',
          380,
          `<path d="M32 22h46l5 58H27z" fill="${N}"/><path d="M32 22h46l1 10H31z" fill="${Y}"/><path d="M43 48h20v9a9 9 0 0 1-9 9h-2a9 9 0 0 1-9-9zM63 50h4a4 4 0 0 1 0 8h-4" fill="none" stroke="${M}" stroke-width="4"/>`,
        ],
      ],
    },
  }
  const phone = $('.live-phone', live),
    shelf = $('.shelf', live),
    sign = $$('.sign span, .mini strong'),
    addresses = [$('.bar span', live), ...$$('.your-link b')]
  const hints = $$('.your-link span')
  const toast = $('.toast', live),
    said = $('.toast b', live),
    detail = $('.toast div span', live)
  const form = $('.namer'),
    field = $('#shop-name')
  const people = ['Ayesha, Lahore', 'Usman, Karachi', 'Hira, Multan', 'Bilal, Peshawar', 'Maryam, Quetta']
  const rs = (n) => `Rs ${n.toLocaleString('en-US')}`
  const slug = (s) =>
    s
      .normalize('NFKD')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 40)
      .replace(/^-+|-+$/g, '')
  let kind = 'clothes',
    orders = 1000,
    timer = 0

  const name = () => {
    const typed = field.value.trim()
    for (const el of sign) el.textContent = typed || shops[kind].name
    // A name in Urdu letters, or a very short one, can't be a link by itself: they choose one at sign-up
    const link = slug(typed || shops[kind].name)
    const fits = link.length >= 3
    for (const el of addresses) el.textContent = `${fits ? link : 'your-shop'}.${live.dataset.domain}`
    for (const el of hints)
      el.textContent = fits ? 'Your link would be' : 'Next, choose a link in English letters, like'
  }
  const order = (item) => {
    clearTimeout(timer)
    toast.classList.add('away')
    timer = setTimeout(
      () => {
        said.textContent = `New order #${++orders}: ${item[0]}`
        detail.textContent = `${people[orders % people.length]}. Collect ${rs(item[1])} on delivery.`
        toast.classList.remove('away')
      },
      calm.matches ? 0 : 260,
    )
  }
  const stock = (animate) => {
    phone.dataset.kind = kind
    shelf.classList.remove('swap')
    shelf.replaceChildren(
      ...shops[kind].items.map((item) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.innerHTML = `<svg viewBox="0 0 110 95" aria-hidden="true">${item[2]}</svg><b>${item[0]}</b><span>${rs(item[1])}</span>`
        button.setAttribute('aria-label', `Pretend to order ${item[0]}, ${rs(item[1])}`)
        button.addEventListener('click', () => order(item))
        return button
      }),
    )
    if (animate) (void shelf.offsetWidth, shelf.classList.add('swap'))
    name()
  }
  stock(false)
  field.addEventListener('input', name)
  $$('[name=sells]', form).forEach((radio) =>
    radio.addEventListener('change', () => {
      kind = radio.value
      stock(true)
      order(shops[kind].items[0])
    }),
  )
  // The sign-up's "Name your shop" step starts with it (welcome-wizard.tsx)
  form.addEventListener('submit', () => {
    try {
      if (field.value.trim()) localStorage.setItem('shopyo:name', field.value.trim())
    } catch {
      // Private browsing: they type it again
    }
  })
  toast.classList.add('away')
  setTimeout(() => order(shops[kind].items[0]), 1200)
}

// One order, start to end: tabs that move on by themselves until someone touches them
const journey = $('.journey')
if (journey) {
  const tabs = $$('[role=tab]', journey),
    shots = $$('figure', journey),
    play = $('.play', journey)
  let at = 0,
    seen = false,
    wanted = !calm.matches
  journey.classList.add('ready')
  const show = (i, focus) => {
    at = (i + tabs.length) % tabs.length
    tabs.forEach((tab, n) => {
      tab.setAttribute('aria-selected', String(n === at))
      tab.tabIndex = n === at ? 0 : -1
      shots[n].classList.toggle('on', n === at)
    })
    if (focus) tabs[at].focus()
  }
  const run = () => {
    const on = wanted && seen
    journey.classList.toggle('playing', on)
    play.setAttribute('aria-label', wanted ? 'Pause' : 'Play')
  }
  const stop = () => ((wanted = false), run())
  // The bar on the current step is the clock: when it is full, the next step starts
  journey.addEventListener('animationend', (e) => {
    if (e.animationName === 'fill') show(at + 1)
  })
  tabs.forEach((tab, n) => tab.addEventListener('click', () => (stop(), show(n))))
  $('[role=tablist]', journey).addEventListener('keydown', (e) => {
    const to = {
      ArrowDown: at + 1,
      ArrowRight: at + 1,
      ArrowUp: at - 1,
      ArrowLeft: at - 1,
      Home: 0,
      End: tabs.length - 1,
    }[e.key]
    if (to === undefined) return
    e.preventDefault()
    stop()
    show(to, true)
  })
  play.addEventListener('click', () => ((wanted = !wanted), run()))
  new IntersectionObserver(([entry]) => ((seen = entry.isIntersecting), run()), { threshold: 0.35 }).observe(
    $('.stage', journey),
  )
  show(0)
  run()
}

// Contact form
const contact = $('#contact')
if (contact) {
  const state = $('.form-state', contact),
    button = $('button', contact),
    label = button.textContent
  const problems = {
    name: (v) => (v.trim() ? '' : 'Please add your name.'),
    email: (v) =>
      /^\S+@\S+\.\S+$/.test(v.trim()) ? '' : 'Please add an email like name@example.com, so we can answer.',
    message: (v) => (v.trim().length >= 5 ? '' : 'Please write your question.'),
  }
  const check = (input) => {
    const problem = problems[input.name](input.value)
    $(`#${input.id}-err`).textContent = problem
    input.setAttribute('aria-invalid', String(Boolean(problem)))
    return !problem
  }
  const inputs = Object.keys(problems).map((n) => contact.elements[n])
  inputs.forEach((input) => {
    input.addEventListener('blur', () => input.value && check(input))
    input.addEventListener('input', () => input.getAttribute('aria-invalid') === 'true' && check(input))
  })
  const say = (text, bad) => {
    state.textContent = text
    state.classList.toggle('bad', Boolean(bad))
  }
  contact.addEventListener('submit', async (e) => {
    e.preventDefault()
    const wrong = inputs.filter((input) => !check(input))
    if (wrong.length) return wrong[0].focus()
    button.disabled = true
    button.textContent = 'Sending…'
    say('')
    const answer = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(contact))),
    }).catch(() => null)
    button.disabled = false
    button.textContent = label
    if (answer?.ok) {
      contact.reset()
      say('Sent. We’ll answer by email.')
    } else if (answer?.status === 429)
      say('That’s a lot of messages in one hour. Please try again a little later.', true)
    else say('It didn’t send. Your message is still here, so please try again in a minute.', true)
  })
}
