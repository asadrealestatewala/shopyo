// Languages read from right to left: the page's direction and the styles every theme gets for them
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localizationObject } from '../src/core/localization'
import { rtlStyles } from '../src/core/rtl-styles'

test('Urdu is read from right to left, in its own font', () => {
  const l = localizationObject({ shipTo: [], shopLanguage: 'en', languages: ['ur'], language: 'ur' }, 'PKR')
  assert.deepEqual([l.language.iso_code, l.language.direction], ['ur', 'rtl'])
  assert.match(rtlStyles('ur')!, /noto-nastaliq-urdu\.woff2/)
})

test('another right-to-left language mirrors too, without the Urdu font; others get nothing', () => {
  assert.match(rtlStyles('ar')!, /dir=rtl/)
  assert.doesNotMatch(rtlStyles('ar')!, /nastaliq/)
  assert.equal(rtlStyles('en'), null)
  assert.equal(rtlStyles('fr-CA'), null)
})
