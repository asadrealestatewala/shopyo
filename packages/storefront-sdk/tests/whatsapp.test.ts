import assert from 'node:assert/strict'
import { test } from 'node:test'
import { displayWhatsappNumber, whatsappLink, whatsappNumber } from '../src/whatsapp'

test('every way a Pakistani mobile is typed is the same number', () => {
  for (const typed of [
    '03001234567',
    '0300 1234567',
    '0300-1234567',
    '3001234567',
    '923001234567',
    '+92 300 1234567',
    '+92 (0)300 1234567',
    '+9203001234567',
    '0092 300 1234567',
  ])
    assert.equal(whatsappNumber(typed), '923001234567', typed)
})

test('a number that is not complete, or not a number, is refused', () => {
  for (const typed of [
    '',
    '   ',
    '0300 12345',
    '030012345678',
    'call me',
    '0300 1234567 or 0301 1234567',
    '+92',
    '+',
    null,
  ])
    assert.equal(whatsappNumber(typed), null, String(typed))
})

test('other countries need their country code: a local number there is not guessed to be Pakistani', () => {
  assert.equal(whatsappNumber('+44 7700 900123'), '447700900123')
  assert.equal(whatsappNumber('0044 7700 900123', 'GB'), '447700900123')
  assert.equal(whatsappNumber('07700 900123', 'GB'), null)
  assert.equal(whatsappNumber('0300 1234567', 'AE'), null)
  assert.equal(whatsappNumber('+92 300 1234567', 'AE'), '923001234567')
})

test('links carry the text safely, with or without a number', () => {
  assert.equal(
    whatsappLink('923001234567', 'Kurta & shawl?\n50% #1'),
    'https://wa.me/923001234567?text=Kurta%20%26%20shawl%3F%0A50%25%20%231',
  )
  assert.equal(whatsappLink(null, 'Hi'), 'https://wa.me/?text=Hi')
})

test('a stored number reads like a phone number', () => {
  assert.equal(displayWhatsappNumber('923001234567'), '+92 300 1234567')
  assert.equal(displayWhatsappNumber('447700900123'), '+447700900123')
})
