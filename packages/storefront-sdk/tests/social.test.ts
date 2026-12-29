import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SOCIAL_NETWORKS, socialLink, type SocialNetwork } from '../src/social'

const good: [SocialNetwork, string, string][] = [
  ['instagram', '@sana.fashion', 'https://www.instagram.com/sana.fashion'],
  ['instagram', ' sana_fashion ', 'https://www.instagram.com/sana_fashion'],
  ['instagram', 'instagram.com/sana', 'https://instagram.com/sana'],
  ['instagram', 'https://www.instagram.com/sana?igsh=abc&utm_source=qr', 'https://www.instagram.com/sana'],
  ['facebook', 'https://www.facebook.com/profile.php?id=615&mibextid=z', 'https://www.facebook.com/profile.php?id=615'],
  ['facebook', 'http://m.facebook.com/sana', 'https://m.facebook.com/sana'],
  ['tiktok', 'sana', 'https://www.tiktok.com/@sana'],
  ['tiktok', 'https://vm.tiktok.com/ZM123/', 'https://vm.tiktok.com/ZM123/'],
  ['youtube', '@sana', 'https://www.youtube.com/@sana'],
  ['youtube', 'https://youtube.com/channel/UC1?si=x', 'https://youtube.com/channel/UC1'],
  ['pinterest', 'https://www.pinterest.co.uk/sana', 'https://www.pinterest.co.uk/sana'],
  ['x', 'https://twitter.com/sana', 'https://twitter.com/sana'],
]
test('a link, a name and an @name all become the page’s full address', () => {
  for (const [network, typed, link] of good) assert.equal(socialLink(network, typed), link, typed)
})

test('anything that is not a page on that network is refused', () => {
  for (const typed of [
    '',
    '  ',
    '@',
    '..',
    'Sana Fashion',
    'javascript:alert(1)',
    'https://evil.com/instagram.com',
    null,
  ])
    for (const network of SOCIAL_NETWORKS) assert.equal(socialLink(network, typed), null, `${network} ${String(typed)}`)
  for (const typed of [
    'instagram.com',
    'https://www.instagram.com/',
    'https://facebook.com/sana',
    'https://notinstagram.com/sana',
    'https://instagram.com.evil.com/sana',
    'https://instagram.com@evil.com/sana',
    'https://a:b@instagram.com/sana',
  ])
    assert.equal(socialLink('instagram', typed), null, typed)
})
test('what comes out can never break out of an HTML attribute', () => {
  assert.doesNotMatch(socialLink('x', 'https://x.com/a"><script>') ?? '', /["<>]/)
})
