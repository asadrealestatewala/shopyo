import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('./site/', import.meta.url)
const open = process.env.OPEN_SIGNUP === 'true'
const button = '<a class="btn" href="/admin/signup">Open your shop</a>'
const html = readFileSync(new URL('index.html', dir), 'utf8')
  .replace('<!--NAVCTA-->', open ? button : '')
  .replace('<!--CTA-->', open ? button : '<a class="btn" href="#how">See how it works</a><p class="note">New shops open soon.</p>')
  .replace('<!--ENDCTA-->', open ? button : '<p>New shops open soon.</p>')
writeFileSync(new URL('home.html', dir), html)
