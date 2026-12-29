// The shop's social links (Settings → General → Social media) in whichever theme is on
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withSocialLinks } from '../src/core/social'

const theme = { instagram_url: 'https://www.instagram.com/old', x_url: 'https://x.com/old', footer_text: 'Hi' }

test('the shop’s link takes the place of the theme’s, off hides it, and one the shop never set keeps the theme’s', () => {
  assert.deepEqual(withSocialLinks(theme, { instagram: '', tiktok: 'https://www.tiktok.com/@new' }), {
    instagram_url: '',
    tiktok_url: 'https://www.tiktok.com/@new',
    x_url: 'https://x.com/old',
    footer_text: 'Hi',
  })
})
test('without links (or an older API that sends none), and for a network it does not know, nothing changes', () => {
  assert.deepEqual(withSocialLinks(theme, undefined), theme)
  assert.deepEqual(withSocialLinks(theme, { logo: 'https://evil.com' }), theme)
})
