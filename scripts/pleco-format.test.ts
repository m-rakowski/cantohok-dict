// Tests for pleco-format.ts, the Pleco text format. Run with `pnpm run test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plecoHeader } from './pleco-format.ts'

const B = (text: string) => `\u{EAB2}${text}\u{EAB3}`
const I = (text: string) => `\u{EAB4}${text}\u{EAB5}`

test('plecoHeader names a register after the part of speech, and nothing for a word without one', () => {
  assert.deepEqual(
    [
      plecoHeader('不', 'bat1', 'adv', 'written'),
      plecoHeader('A貨', 'A fo3', 'noun', 'slang'),
      plecoHeader('的士', 'dik1 si2', 'noun'),
    ],
    [
      `${B('不')}  bat¹  ${I('adv., written')}`,
      `${B('A貨')}  A fo³  ${I('n., slang')}`,
      `${B('的士')}  dik¹ si²  ${I('n.')}`,
    ],
  )
})
