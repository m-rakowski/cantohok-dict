import { strict as assert } from 'node:assert'
import test from 'node:test'
import { readCorpusIndex, resolveExample, resolvePage, type PointerPage } from './sentences.ts'
import { validFixture, writeTree } from './test-helpers.ts'

const index = () => readCorpusIndex(writeTree(validFixture()))

test('a Tatoeba pointer resolves to the line, its own translation carrying no englishBy', () => {
  assert.deepEqual(resolveExample({ id: 'aaaaaaa1', corpus: 'tatoeba', line: '1792543' }, index()), {
    id: 'aaaaaaa1',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
    english: 'Where are my dragons?',
    source: { corpus: 'tatoeba', line: '1792543' },
  })
})

test("a machine translation is the dictionary's model's English", () => {
  assert.deepEqual(
    resolveExample({ id: 'aaaaaaa2', corpus: 'commonvoice', line: 'common_voice_yue_31865749' }, index()),
    {
      id: 'aaaaaaa2',
      traditional: '其實講多幾次，就會令到對方改變',
      jyutping: 'kei4 sat6 gong2 do1 gei2 ci3，zau6 wui5 ling6 dou3 deoi3 fong1 goi2 bin3',
      english: 'Actually, repeating it a few more times will make them change.',
      source: { corpus: 'commonvoice', line: 'common_voice_yue_31865749', englishBy: 'gpt-5.6-luna' },
    },
  )
})

test('a cantohok pointer resolves to a written sentence, sourced by its writer', () => {
  assert.deepEqual(resolveExample({ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }, index()), {
    id: 'dma35t3g',
    traditional: '我搬嚟香港之前去過日本。',
    jyutping: 'ngo5 bun1 lei4 hoeng1 gong2 zi1 cin4 heoi3 gwo3 jat6 bun2。',
    english: 'Before I moved to Hong Kong, I had been to Japan.',
    source: { by: 'gpt-5.6-luna' },
  })
})

test('a Hambaanglaang pointer takes a translation, never the word-by-word gloss', () => {
  const corpus = index()
  const line = corpus.byKey.get('hambaanglaang:00057#0000')!
  line.english.push({ by: 'machine', text: 'Check out before twelve.' })
  assert.equal(
    resolveExample({ id: 'aaaaaaa3', corpus: 'hambaanglaang', line: '00057#0000' }, corpus)?.english,
    'Check out before twelve.',
  )
})

test('a pointer to a missing line resolves to nothing, and the page names it', () => {
  const page: PointerPage = {
    id: 'ppppppp9',
    traditional: '過',
    partOfSpeech: 'verb',
    jyutping: 'gwo3',
    english: [
      {
        word: 'had',
        meaning: 'past perfect auxiliary',
        exampleSentences: [
          { id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' },
          { id: 'aaaaaaa4', corpus: 'tatoeba', line: '1' },
        ],
      },
    ],
  }
  const { page: resolved, missing } = resolvePage(page, index())
  assert.deepEqual(missing, [{ id: 'aaaaaaa4', corpus: 'tatoeba', line: '1' }])
  assert.deepEqual(
    resolved.english[0]!.exampleSentences.map(s => s.id),
    ['dma35t3g'],
  )
})

test('the index finds a line by its text', () => {
  assert.deepEqual(index().byText.get('我搬嚟香港之前去過日本。'), ['cantohok:dma35t3g'])
})
