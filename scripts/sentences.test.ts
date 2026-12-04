import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  readCorpusIndex,
  readPageFile,
  resolveExample,
  resolvePage,
  storePageFile,
  toPointerPage,
  type PointerPage,
} from './sentences.ts'
import { checkCorpus } from './corpus.ts'
import type { PageFile } from './types.ts'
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

const pageWith = (sentences: unknown[]): PageFile =>
  ({
    id: 'ppppppp9',
    traditional: '過',
    partOfSpeech: 'verb',
    jyutping: 'gwo3',
    english: [{ word: 'had', meaning: 'past perfect auxiliary', exampleSentences: sentences }],
  }) as PageFile

const LUNA_SENTENCE = {
  id: 'dma35t3g',
  traditional: '我搬嚟香港之前去過日本。',
  jyutping: 'ngo5 bun1 lei4 hoeng1 gong2 zi1 cin4 heoi3 gwo3 jat6 bun2。',
  english: 'Before I moved to Hong Kong, I had been to Japan.',
  source: { by: 'gpt-5.6-luna' },
}

test('a written sentence already in the corpus becomes a pointer to its line, with nothing new', () => {
  assert.deepEqual(toPointerPage(pageWith([LUNA_SENTENCE]), index()), {
    page: pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }]),
    newLines: [],
    changes: [],
  })
})

test('a new written sentence becomes a cantohok line named by its id', () => {
  const sentence = {
    id: 'nnnnnnn1',
    traditional: '你可能有聽過。',
    jyutping: 'nei5 ho2 nang4 jau5 ting1 gwo3。',
    english: 'You might have heard of it.',
    source: { by: 'contributor' },
  }
  assert.deepEqual(toPointerPage(pageWith([sentence]), index()), {
    page: pageWith([{ id: 'nnnnnnn1', corpus: 'cantohok', line: 'nnnnnnn1' }]),
    newLines: [
      {
        by: 'contributor',
        english: [{ by: 'contributor', text: 'You might have heard of it.' }],
        id: 'nnnnnnn1',
        jyutping: 'nei5 ho2 nang4 jau5 ting1 gwo3。',
        jyutpingBy: 'writer',
        text: '你可能有聽過。',
      },
    ],
    changes: [],
  })
})

test('a copied sentence points at its line; a reading the line lacks is a change to that line', () => {
  const copied = {
    id: 'ccccccc1',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa1？',
    english: 'Where are my dragons?',
    source: { corpus: 'tatoeba', line: '1792543' },
  }
  assert.deepEqual(toPointerPage(pageWith([copied]), index()), {
    page: pageWith([{ id: 'ccccccc1', corpus: 'tatoeba', line: '1792543' }]),
    newLines: [],
    changes: [{ corpus: 'tatoeba', line: '1792543', jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa1？' }],
  })
})

test('a written sentence that is a corpus line word for word points at that line', () => {
  const written = {
    id: 'wwwwwww1',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
    english: 'Where are my dragons?',
    source: { by: 'gpt-5.6-luna' },
  }
  assert.deepEqual(
    toPointerPage(pageWith([written]), index()).page,
    pageWith([{ id: 'wwwwwww1', corpus: 'tatoeba', line: '1792543' }]),
  )
})

test('editing the English of a sentence a page already points at changes its line, wherever it is shown', () => {
  const previous = pageWith([{ id: 'yyyyyyy1', corpus: 'cantohok', line: 'dma35t3g' }]) as unknown as PointerPage
  const edited = {
    ...LUNA_SENTENCE,
    id: 'yyyyyyy1',
    english: 'I had been to Japan before I moved to Hong Kong.',
    source: { by: 'gpt-5.6-luna', englishBy: 'contributor' },
  }
  assert.deepEqual(toPointerPage(pageWith([edited]), index(), previous), {
    page: previous,
    newLines: [],
    changes: [
      {
        corpus: 'cantohok',
        line: 'dma35t3g',
        english: { by: 'contributor', text: 'I had been to Japan before I moved to Hong Kong.' },
      },
    ],
  })
})

test('a pointer already on the page is kept as it is', () => {
  const pointer = { id: 'aaaaaaa5', corpus: 'tatoeba', line: '1792543' }
  assert.deepEqual(toPointerPage(pageWith([pointer]), index()).page, pageWith([pointer]))
})

test("a written sentence that names no source is a contributor's, English included", () => {
  const sentence = {
    id: 'nnnnnnn2',
    traditional: '食咗飯未？',
    jyutping: 'sik6 zo2 faan6 mei6？',
    english: 'Have you eaten?',
  }
  assert.deepEqual(toPointerPage(pageWith([sentence]), index()).newLines, [
    {
      by: 'contributor',
      english: [{ by: 'contributor', text: 'Have you eaten?' }],
      id: 'nnnnnnn2',
      jyutping: 'sik6 zo2 faan6 mei6？',
      jyutpingBy: 'writer',
      text: '食咗飯未？',
    },
  ])
})

test('rewriting the Chinese of a written sentence makes a new line, leaving the old one for any page that shows it', () => {
  const previous = pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }]) as unknown as PointerPage
  const rewritten = { ...LUNA_SENTENCE, traditional: '我搬嚟香港之前去過台灣。', source: { by: 'contributor' } }
  const result = toPointerPage(pageWith([rewritten]), index(), previous, () => 'mmmmmmm1')
  assert.deepEqual(result.page, pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'mmmmmmm1' }]))
  assert.deepEqual(
    result.newLines.map(line => [line.id, line.text]),
    [['mmmmmmm1', '我搬嚟香港之前去過台灣。']],
  )
  assert.deepEqual(result.changes, [])
})

test('a new line whose id is taken, with no minter, refuses', () => {
  const rewritten = { ...LUNA_SENTENCE, traditional: '我搬嚟香港之前去過台灣。', source: { by: 'contributor' } }
  assert.throws(
    () => toPointerPage(pageWith([rewritten]), index()),
    /cantohok line dma35t3g already holds another sentence/,
  )
})

test('a page of the wrong shape is returned as it is, for the schema to report', () => {
  const malformed = { id: 'ppppppp9', english: 'not a list' } as unknown as PointerPage
  assert.deepEqual(resolvePage(malformed, index()), { page: malformed, missing: [] })
})

test('a written sentence with no id takes a minted one, and refuses without a minter', () => {
  const idless = { traditional: '食咗飯未？', jyutping: 'sik6 zo2 faan6 mei6？', english: 'Have you eaten?' }
  assert.deepEqual(
    toPointerPage(pageWith([idless]), index(), undefined, () => 'mmmmmmm2').page,
    pageWith([{ id: 'mmmmmmm2', corpus: 'cantohok', line: 'mmmmmmm2' }]),
  )
  assert.throws(() => toPointerPage(pageWith([idless]), index()), /a sentence with no id needs one minted/)
})

test('a page stored in a checkout reads back as written, its new sentence a line in its file', () => {
  const root = writeTree(validFixture())
  const written = pageWith([
    {
      id: 'nnnnnnn3',
      traditional: '飲咗茶未？',
      jyutping: 'jam2 zo2 caa4 mei6？',
      english: 'Had tea yet?',
      source: { by: 'contributor' },
    },
  ])
  const stored = storePageFile(root, 'cantonese/過_verb_ppppppp9.json', written)
  assert.deepEqual(stored, pageWith([{ id: 'nnnnnnn3', corpus: 'cantohok', line: 'nnnnnnn3' }]))
  assert.deepEqual(readPageFile(root, 'cantonese/過_verb_ppppppp9.json'), {
    ...written,
    english: [
      {
        ...written.english[0]!,
        exampleSentences: [{ ...written.english[0]!.exampleSentences[0]!, source: { by: 'contributor' } }],
      },
    ],
  })
  assert.deepEqual(checkCorpus(root), [])
})
