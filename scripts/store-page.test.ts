import { strict as assert } from 'node:assert'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { checkRepo } from './check.ts'
import { readPageFile } from './sentences.ts'
import { storePages } from './store-page.ts'
import { validFixture, writeTree } from './test-helpers.ts'

const CAB_PAGE = 'cantonese/的士_noun_ppppppp1.json'

test('a page pasted with its sentences written out is stored back as pointers, its new sentence a line', () => {
  const root = writeTree(validFixture())
  const page = readPageFile(root, CAB_PAGE)
  page.english[0]!.exampleSentences.push({
    english: 'The cab is late.',
    traditional: '架的士遲咗。',
    jyutping: 'gaa3 dik1 si2 ci4 zo2',
  })
  writeFileSync(join(root, CAB_PAGE), JSON.stringify(page, null, 2))
  storePages(root, [CAB_PAGE])
  const stored = JSON.parse(readFileSync(join(root, CAB_PAGE), 'utf8'))
  const [kept, added] = stored.english[0].exampleSentences
  assert.deepEqual(kept, { id: 'sssssss1', corpus: 'cantohok', line: 'sssssss1' })
  assert.deepEqual(added, { id: added.id, corpus: 'cantohok', line: added.id })
  assert.equal(readPageFile(root, CAB_PAGE).english[0]!.exampleSentences[1]!.traditional, '架的士遲咗。')
  assert.deepEqual(checkRepo(root), [])
})

test('a page already stored as pointers is left as it is', () => {
  const root = writeTree(validFixture())
  const before = readFileSync(join(root, CAB_PAGE), 'utf8')
  storePages(root, [CAB_PAGE])
  assert.deepEqual(JSON.parse(readFileSync(join(root, CAB_PAGE), 'utf8')), JSON.parse(before))
})
