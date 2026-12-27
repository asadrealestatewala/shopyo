import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { addAdminTexts, asAdminLanguage, translate } from '../src/lib/tr'
import ur from '../src/lib/locales/ur.json'

addAdminTexts('ur', ur)

const SRC = join(import.meta.dirname, '../src')
const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
  (file) => /\.tsx?$/.test(file) && !file.endsWith('.test.ts') && !file.endsWith('.gen.ts'),
)

/** Every text handed straight to tr(), and where */
const translated = new Map<string, string>()
for (const file of sources) {
  const source = ts.createSourceFile(file, readFileSync(join(SRC, file), 'utf8'), ts.ScriptTarget.Latest, true)
  const pick = (node: ts.Expression) => {
    if (ts.isStringLiteralLike(node)) translated.set(node.text, file)
    else if (ts.isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(pick)
  }
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText() === 'tr' && node.arguments[0]) pick(node.arguments[0])
    ts.forEachChild(node, visit)
  }
  visit(source)
}
const names = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort()

describe('the seller’s screens in Urdu', () => {
  it('has Urdu for every text the screens translate', () => {
    assert.deepEqual(
      [...translated].filter(([text]) => !(text in ur)).map(([text, file]) => `${file}: ${text}`),
      [],
    )
  })

  it('keeps the same {names} in the Urdu', () => {
    assert.deepEqual(
      Object.entries(ur).filter(([en, urdu]) => names(en).join() !== names(urdu).join()),
      [],
    )
  })

  it('fills the names, and shows the English where there is no Urdu', () => {
    assert.equal(translate('ur', 'Sent to {email}', { email: 'a@b.test' }), 'a@b.test پر بھیج دی')
    assert.equal(translate('ur', 'No such text, {name}', { name: 'Sana' }), 'No such text, Sana')
    assert.equal(translate('en', 'Orders'), 'Orders')
  })

  it('opens in English unless Urdu was picked', () => {
    assert.deepEqual([undefined, 'xx', 'en', 'ur'].map(asAdminLanguage), ['en', 'en', 'en', 'ur'])
  })
})
