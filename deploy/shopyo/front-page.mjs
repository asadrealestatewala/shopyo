// Builds shopyo.co's own pages (deploy/shopyo/pages) into site/out when the container starts, because what the buttons
// say depends on OPEN_SIGNUP. Each page starts with a comment holding its title, description and options as JSON.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'

const pages = new URL('./pages/', import.meta.url)
const site = new URL('./site/', import.meta.url)
const out = new URL('./out/', site)
const read = (name, from = pages) => readFileSync(new URL(name, from), 'utf8')

const open = process.env.OPEN_SIGNUP === 'true'
const domain = process.env.DOMAIN || 'shopyo.co'
const origin = `https://${domain}`
const version = createHash('sha256')
  .update(read('site.css', site))
  .update(read('site.js', site))
  .digest('hex')
  .slice(0, 10)

const menu = [
  ['/features', 'Features'],
  ['/themes', 'Designs'],
  ['/pricing', 'Pricing'],
  ['/help', 'Help'],
]
const cta = (kind) =>
  open ? `<a class="btn ${kind}" href="/admin/signup">Open your shop</a>` : `<p class="soon">New shops open soon.</p>`

// A scalloped shop awning, the brand's signature: two colours, one after the other
let awnings = 0
const awning = (a, b, height = 44) => {
  const id = `aw${++awnings}`
  const flat = height - 28
  return `<svg class="awning" width="100%" height="${height}" aria-hidden="true"><defs><pattern id="${id}" width="112" height="${height}" patternUnits="userSpaceOnUse"><path d="M0 0h56v${flat}a28 28 0 0 1-56 0z" fill="${a}"/><path d="M56 0h56v${flat}a28 28 0 0 1-56 0z" fill="${b}"/></pattern></defs><rect width="100%" height="${height}" fill="url(#${id})"/></svg>`
}
const phone = (name, alt, extra = '') =>
  `<span class="phone"><img src="/site/img/${name}.webp" alt="${alt}" width="560" height="1149" ${extra}></span>`
const screen = (name, alt) =>
  `<span class="window"><img src="/site/img/${name}.webp" alt="${alt}" width="1500" height="950" loading="lazy"></span>`

const blocks = {
  end: `<section class="end">${awning('#0b7f4f', '#a8e6c5')}<div class="wrap"><h2>Your shop. Open today.</h2>${cta('')}<p class="soft">Still deciding? <a href="/contact">Ask us anything</a>.</p></div></section>`,
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const layout = read('_layout.html')
const listed = []

for (const file of readdirSync(pages).filter((f) => f.endsWith('.html') && !f.startsWith('_'))) {
  const source = read(file)
  const head = /^<!--(\{[\s\S]*?\})-->\n/.exec(source)
  if (!head) throw new Error(`pages/${file} has no title`)
  const { title, description, body = '', hidden = false } = JSON.parse(head[1])
  const name = file.slice(0, -5)
  const path = name === 'index' ? '/' : `/${name}`
  const content = source
    .slice(head[0].length)
    .replace(/\{\{awning ([^\s}]+) ([^\s}]+)(?: (\d+))?\}\}/g, (_, a, b, h) => awning(a, b, h ? Number(h) : undefined))
    .replace(/\{\{phone (\S+) "([^"]*)"( now)?\}\}/g, (_, n, alt, now) => phone(n, alt, now ? '' : 'loading="lazy"'))
    .replace(/\{\{screen (\S+) "([^"]*)"\}\}/g, (_, n, alt) => screen(n, alt))
    .replace(/\{\{open\}\}/g, () => cta(''))
    .replace(/\{\{if-open\}\}([\s\S]*?)\{\{else\}\}([\s\S]*?)\{\{end-if\}\}/g, (_, yes, no) => (open ? yes : no))
    .replace(/\{\{domain\}\}/g, domain)
    .replace(/\{\{end\}\}/g, () => blocks.end)
  const values = {
    title,
    description,
    body: `p-${name} ${body}`.trim(),
    origin,
    path,
    version,
    robots: hidden ? '<meta name="robots" content="noindex">\n' : '',
    nav: menu.map(([to, label]) => `<a href="${to}"${to === path ? ' aria-current="page"' : ''}>${label}</a>`).join(''),
    'open-small': open ? '<a class="btn small" href="/admin/signup">Open your shop</a>' : '',
    content,
  }
  const html = layout.replace(/\{\{([a-z-]+)\}\}/g, (whole, key) => values[key] ?? whole)
  const left = /\{\{[^}]*\}\}/.exec(html)
  if (left) throw new Error(`pages/${file}: nothing fills ${left[0]}`)
  writeFileSync(new URL(file, out), html)
  if (!hidden) listed.push(path)
}

writeFileSync(
  new URL('sitemap.xml', out),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed
    .sort()
    .map((path) => `  <url><loc>${origin}${path}</loc></url>`)
    .join('\n')}\n</urlset>\n`,
)
writeFileSync(
  new URL('robots.txt', out),
  `User-agent: *\nDisallow: /admin\nDisallow: /api\nDisallow: /checkout\n\nSitemap: ${origin}/sitemap.xml\n`,
)
