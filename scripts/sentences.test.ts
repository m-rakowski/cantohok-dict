import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  namedLine,
  needsMint,
  readCorpusIndex,
  readPageFile,
  resolveExample,
  resolvePage,
  storePageFile,
  toPointerPage,
  type PointerPage,
} from './sentences.ts'
import { checkCorpus } from './corpus.ts'
import type { Example, PageFile } from './types.ts'
import { putLine, validFixture, writeTree } from './test-helpers.ts'
import { lineFile } from './lines.ts'

/** The fixture, plus a written sentence no fixture page shows (dma35t3g), for these tests to point at. */
const withLuna = () => ({
  ...validFixture(),
  'corpus/cantohok/c0.jsonl':
    '{"by":"gpt-5.6-luna","english":[{"by":"gpt-5.6-luna","text":"Before I moved to Hong Kong, I had been to Japan."}],"id":"dma35t3g","jyutping":"ngo5 bun1 lei4 hoeng1 gong2 zi1 cin4 heoi3 gwo3 jat6 bun2。","jyutpingBy":"writer","text":"我搬嚟香港之前去過日本。"}\n',
})
const index = () => readCorpusIndex(writeTree(withLuna()))

test('a Tatoeba pointer resolves to the line, its own translation carrying no englishBy', () => {
  assert.deepEqual(resolveExample({ id: 'aaaaaaa1', corpus: 'tatoeba', line: '1792543' }, index()), {
    id: 'aaaaaaa1',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
    english: 'Where are my dragons?',
    source: { corpus: 'tatoeba', line: '1792543' },
  })
})

test("a Tatoeba line's English a contributor wrote here is shown and credited to a contributor; a Tatoeba user of that name is not", () => {
  const withEnglish = (english: string) => {
    const files: Record<string, string> = withLuna()
    files['corpus/tatoeba/08.jsonl'] = (files['corpus/tatoeba/08.jsonl'] as string).replace(
      '"english":[',
      `"english":[${english},`,
    )
    return resolveExample({ id: 'aaaaaaa1', corpus: 'tatoeba', line: '1792543' }, readCorpusIndex(writeTree(files)))
  }
  const ours = withEnglish('{"by":"contributor","text":"Where have my dragons gone?"}')
  const theirs = withEnglish('{"by":"contributor","id":5,"text":"Dragons?"}')
  assert.deepEqual(
    [ours?.english, ours?.source, theirs?.english, theirs?.source],
    [
      'Where have my dragons gone?',
      { corpus: 'tatoeba', line: '1792543', englishBy: 'contributor' },
      'Dragons?',
      { corpus: 'tatoeba', line: '1792543' },
    ],
  )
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

test("a Wiktionary sentence's own English names nobody; one translated here names its model", () => {
  const files: Record<string, string> = withLuna()
  const resolve = () =>
    resolveExample({ id: 'aaaaaaa3', corpus: 'wiktionary', line: 'b652307dc074' }, readCorpusIndex(writeTree(files)))
  const own = resolve()
  files['corpus/wiktionary/52.jsonl'] = (files['corpus/wiktionary/52.jsonl'] as string).replace(
    '"by":"wiktionary"',
    '"by":"claude-opus-5.5"',
  )
  assert.deepEqual(
    [own?.source, resolve()?.source],
    [
      { corpus: 'wiktionary', line: 'b652307dc074' },
      { corpus: 'wiktionary', line: 'b652307dc074', englishBy: 'claude-opus-5.5' },
    ],
  )
})

test("a Wikipedia sentence's English names the model that translated it", () => {
  assert.deepEqual(
    resolveExample(
      { id: 'aaaaaaa4', corpus: 'wikipedia', line: '4f9dec3c4057' },
      readCorpusIndex(writeTree(withLuna())),
    ),
    {
      id: 'aaaaaaa4',
      traditional: '佢有個細佬。',
      jyutping: 'keoi5 jau5 go3 sai3 lou2。',
      english: 'He has a younger brother.',
      source: { corpus: 'wikipedia', line: '4f9dec3c4057', englishBy: 'claude-sonnet-5.5' },
    },
  )
})

test("an English a contributor corrected is the contributor's, not the model's", () => {
  const files: Record<string, string> = withLuna()
  files['corpus/commonvoice/08.jsonl'] = (files['corpus/commonvoice/08.jsonl'] as string).replace(
    '"by":"machine"',
    '"by":"contributor"',
  )
  assert.deepEqual(
    resolveExample(
      { id: 'aaaaaaa2', corpus: 'commonvoice', line: 'common_voice_yue_31865749' },
      readCorpusIndex(writeTree(files)),
    )?.source,
    { corpus: 'commonvoice', line: 'common_voice_yue_31865749', englishBy: 'contributor' },
  )
})

test('a cantohok pointer resolves to a written sentence, sourced by its writer and naming its line', () => {
  assert.deepEqual(resolveExample({ id: 'mzies3lp', corpus: 'cantohok', line: 'dma35t3g' }, index()), {
    id: 'mzies3lp',
    traditional: '我搬嚟香港之前去過日本。',
    jyutping: 'ngo5 bun1 lei4 hoeng1 gong2 zi1 cin4 heoi3 gwo3 jat6 bun2。',
    english: 'Before I moved to Hong Kong, I had been to Japan.',
    source: { by: 'gpt-5.6-luna', line: 'dma35t3g' },
  })
})

test('a written sentence that names its line points at it, whatever its own id', () => {
  const pasted = { ...LUNA_SENTENCE, id: 'mzies3lp', source: { by: 'gpt-5.6-luna', line: 'dma35t3g' } }
  assert.deepEqual(
    toPointerPage(pageWith([pasted]), index()).page,
    pageWith([{ id: 'mzies3lp', corpus: 'cantohok', line: 'dma35t3g' }]),
  )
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
    meaning: 'past perfect auxiliary',
    english: [{ word: 'had' }],
    exampleSentences: [
      { id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' },
      { id: 'aaaaaaa4', corpus: 'tatoeba', line: '1' },
    ],
  }
  const { page: resolved, missing } = resolvePage(page, index())
  assert.deepEqual(missing, [{ id: 'aaaaaaa4', corpus: 'tatoeba', line: '1' }])
  assert.deepEqual(
    resolved.exampleSentences.map(s => s.id),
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
    meaning: 'past perfect auxiliary',
    english: [{ word: 'had' }],
    exampleSentences: sentences,
  }) as PageFile

const LUNA_SENTENCE = {
  id: 'dma35t3g',
  traditional: '我搬嚟香港之前去過日本。',
  jyutping: 'ngo5 bun1 lei4 hoeng1 gong2 zi1 cin4 heoi3 gwo3 jat6 bun2。',
  english: 'Before I moved to Hong Kong, I had been to Japan.',
  source: { by: 'gpt-5.6-luna' },
}

test('a written sentence that names its line points at it when its English was reworded: the rewording is a change to that line', () => {
  const reworded = {
    ...LUNA_SENTENCE,
    id: 'mzies3lp',
    english: 'I had been to Japan before I moved to Hong Kong.',
    source: { by: 'gpt-5.6-luna', line: 'dma35t3g' },
  }
  assert.deepEqual(toPointerPage(pageWith([reworded]), index(), undefined, undefined, 'contributor'), {
    page: pageWith([{ id: 'mzies3lp', corpus: 'cantohok', line: 'dma35t3g' }]),
    newLines: [],
    changes: [
      {
        corpus: 'cantohok',
        line: 'dma35t3g',
        english: { by: 'contributor', text: 'I had been to Japan before I moved to Hong Kong.' },
      },
    ],
    replaced: [],
  })
})

test("a sentence that shows another of its line's own translations is no change to the line; other words are", () => {
  const files: Record<string, string> = withLuna()
  files['corpus/tatoeba/08.jsonl'] =
    '{"author":null,"english":[{"by":"sadhen","id":1787898,"text":"Where are my dragons?"},{"by":"CK","id":1234,"text":"Where did my dragons go?"}],"id":"1792543","jyutping":"ngo5 di1 lung4 hai2 bin1 dou6 aa3？","jyutpingBy":"picker","text":"我啲龍喺邊度呀？"}\n'
  const corpus = () => readCorpusIndex(writeTree(files))
  const copied = {
    id: 'ccccccc5',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
    source: { corpus: 'tatoeba', line: '1792543' },
  }
  const second = toPointerPage(
    pageWith([{ ...copied, english: 'Where did my dragons go?' }]),
    corpus(),
    undefined,
    undefined,
    'contributor',
  )
  assert.deepEqual(second.changes, [])
  const unsigned = toPointerPage(pageWith([{ ...copied, english: 'Where did my dragons go?' }]), corpus())
  assert.deepEqual(unsigned.changes, [])
  const other = toPointerPage(
    pageWith([{ ...copied, english: 'Dragons, where?' }]),
    corpus(),
    undefined,
    undefined,
    'contributor',
  )
  assert.deepEqual(other.changes, [
    { corpus: 'tatoeba', line: '1792543', english: { by: 'contributor', text: 'Dragons, where?' } },
  ])
})

test('a written sentence already in the corpus becomes a pointer to its line, with nothing new', () => {
  assert.deepEqual(toPointerPage(pageWith([LUNA_SENTENCE]), index()), {
    page: pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }]),
    newLines: [],
    changes: [],
    replaced: [],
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
    replaced: [],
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
    replaced: [],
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
    replaced: [],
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

// An edit can bring back a model's sentence whose reading a person had retyped. A model's own reading has the
// sentence's marks, so one without them is that person's, and the check leaves it as typed.
test("an edit's new line of a model's sentence, its reading without the marks, is a contributor's reading", () => {
  const typed = {
    id: 'nnnnnnn3',
    traditional: '呢個BB瞓緊覺。',
    jyutping: 'ni1 go3 bi4 bi1 fan3 gan2 gaau3',
    english: 'The baby is sleeping.',
    source: { by: 'gpt-5.6-luna' },
  }
  const by = (sentence: object, previous?: PointerPage) =>
    toPointerPage(pageWith([sentence]), index(), previous).newLines.map(line => line.jyutpingBy)
  const previous = pageWith([]) as unknown as PointerPage
  assert.deepEqual(by(typed, previous), ['contributor'])
  assert.deepEqual(by({ ...typed, jyutping: `${typed.jyutping}。` }, previous), ['writer'])
  // A new page has no edit behind it: its reading is the model's, and the check refuses it.
  assert.deepEqual(by(typed), ['writer'])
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
    exampleSentences: [{ ...written.exampleSentences[0]!, source: { by: 'contributor', line: 'nnnnnnn3' } }],
  })
  assert.deepEqual(checkCorpus(root), [])
})

test('storing a page that rewords a checked line drops its "checked": a person confirmed what it said before', () => {
  const files: Record<string, string> = withLuna()
  const path = 'corpus/cantohok/c0.jsonl'
  files[path] = `${JSON.stringify({ ...JSON.parse(files[path]!), checked: true })}\n`
  files['cantonese/過_verb_ppppppp9.json'] = JSON.stringify(
    pageWith([{ id: 'yyyyyyy1', corpus: 'cantohok', line: 'dma35t3g' }]),
  )
  const root = writeTree(files)
  const reworded = {
    ...LUNA_SENTENCE,
    id: 'yyyyyyy1',
    english: 'I had been to Japan before I moved to Hong Kong.',
    source: { by: 'gpt-5.6-luna', englishBy: 'contributor' },
  }
  storePageFile(root, 'cantonese/過_verb_ppppppp9.json', pageWith([reworded]))
  const line = readCorpusIndex(root).byKey.get('cantohok:dma35t3g')!
  assert.deepEqual(
    { checked: line.checked, english: line.english },
    { checked: undefined, english: [{ by: 'contributor', text: 'I had been to Japan before I moved to Hong Kong.' }] },
  )
  assert.deepEqual(checkCorpus(root), [])
})

test('a line with no reading, or with only a word-by-word gloss, is no sentence a page can show', () => {
  const corpus = index()
  corpus.byKey.get('tatoeba:1792543')!.jyutping = null
  assert.equal(resolveExample({ id: 'aaaaaaa6', corpus: 'tatoeba', line: '1792543' }, corpus), null)
  assert.equal(resolveExample({ id: 'aaaaaaa7', corpus: 'hambaanglaang', line: '00057#0000' }, index()), null)
})

test('a written sentence that is another corpus line in Chinese but not in English points at that line, and says so', () => {
  const written = {
    id: 'wwwwwww2',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
    english: 'Where did my dragons go?',
    source: { by: 'gpt-5.6-luna' },
  }
  const result = toPointerPage(pageWith([written]), index())
  assert.deepEqual(result.page, pageWith([{ id: 'wwwwwww2', corpus: 'tatoeba', line: '1792543' }]))
  assert.deepEqual(result.changes, [
    { corpus: 'tatoeba', line: '1792543', english: { by: 'machine', text: 'Where did my dragons go?' } },
  ])
})

test("given a writer, every new line and reworded English is that writer's, whatever source the sentence carries", () => {
  const previous = pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }]) as unknown as PointerPage
  const reworded = { ...LUNA_SENTENCE, english: 'I had been to Japan.' }
  const added = {
    id: 'nnnnnnn4',
    traditional: '食咗未？',
    jyutping: 'sik6 zo2 mei6？',
    english: 'Eaten yet?',
    source: { by: 'gpt-5.6-luna' },
  }
  const result = toPointerPage(pageWith([reworded, added]), index(), previous, undefined, 'contributor')
  assert.deepEqual(result.changes, [
    { corpus: 'cantohok', line: 'dma35t3g', english: { by: 'contributor', text: 'I had been to Japan.' } },
  ])
  assert.deepEqual(
    result.newLines.map(line => [line.by, line.english]),
    [['contributor', [{ by: 'contributor', text: 'Eaten yet?' }]]],
  )
})

test('rewriting a sentence names the line it replaced, so a line no page shows can go', () => {
  const previous = pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }]) as unknown as PointerPage
  const rewritten = { ...LUNA_SENTENCE, traditional: '我搬嚟香港之前去過台灣。' }
  assert.deepEqual(toPointerPage(pageWith([rewritten]), index(), previous, () => 'mmmmmmm3').replaced, [
    'cantohok:dma35t3g',
  ])
})

test('needsMint says when storing a page could need a new id', () => {
  assert.equal(needsMint(pageWith([LUNA_SENTENCE]), index()), false)
  assert.equal(needsMint(pageWith([{ ...LUNA_SENTENCE, traditional: '我搬嚟香港之前去過台灣。' }]), index()), true)
  assert.equal(
    needsMint(pageWith([{ traditional: '食咗未？', jyutping: 'sik6 zo2 mei6？', english: 'Eaten yet?' }]), index()),
    true,
  )
})

test("storing a page refuses to change another corpus's line: that goes through the app's fixer", () => {
  const root = writeTree(validFixture())
  const copied = {
    id: 'ccccccc2',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa1？',
    english: 'Where are my dragons?',
    source: { corpus: 'tatoeba', line: '1792543' },
  }
  assert.throws(
    () => storePageFile(root, 'cantonese/過_verb_ppppppp9.json', pageWith([copied])),
    /tatoeba:1792543 would change: store a page that agrees with its corpus lines/,
  )
})

test('given a writer, a sentence that says what its line says is no change', () => {
  const previous = pageWith([{ id: 'dma35t3g', corpus: 'cantohok', line: 'dma35t3g' }]) as unknown as PointerPage
  assert.deepEqual(toPointerPage(pageWith([LUNA_SENTENCE]), index(), previous, undefined, 'contributor').changes, [])
})

test('a reading that differs only in the Latin or punctuation laid in place is no change; another syllable is', () => {
  const corpus = index()
  const tatoeba = {
    id: 'ccccccc3',
    traditional: '我啲龍喺邊度呀？',
    english: 'Where are my dragons?',
    source: { corpus: 'tatoeba', line: '1792543' },
  }
  const same = toPointerPage(pageWith([{ ...tatoeba, jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3' }]), corpus)
  assert.deepEqual(same.changes, [])
  const other = toPointerPage(pageWith([{ ...tatoeba, jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa1？' }]), corpus)
  assert.deepEqual(other.changes, [
    { corpus: 'tatoeba', line: '1792543', jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa1？' },
  ])
})

test("the same English under another writer is no change to another corpus's line: its translator is its own", () => {
  const written = {
    id: 'wwwwwww3',
    traditional: '我啲龍喺邊度呀？',
    jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
    english: 'Where are my dragons?',
    source: { by: 'gpt-5.6-luna' },
  }
  assert.deepEqual(toPointerPage(pageWith([written]), index()).changes, [])
})

// The fixture's Common Voice line with its text corrected here: the line keeps the source's own text beside it.
const CV = 'common_voice_yue_31865749'
const OLD_TEXT = '其實講多幾次，就會令到對方改變'
const OLD_READING = 'kei4 sat6 gong2 do1 gei2 ci3，zau6 wui5 ling6 dou3 deoi3 fong1 goi2 bin3'
const withFixedLine = (extra: Record<string, string> = {}) => {
  const files: Record<string, string> = { ...withLuna(), ...extra }
  const stored = JSON.parse(files['corpus/commonvoice/08.jsonl'] as string)
  putLine(files, 'commonvoice', {
    ...stored,
    text: `${OLD_TEXT}囉`,
    sourceText: OLD_TEXT,
    jyutping: `${OLD_READING} lo1`,
    jyutpingBy: 'contributor',
  })
  return readCorpusIndex(writeTree(files))
}
// A box copy made before the fix: the old text and reading, and English the page reworded since.
const staleCopy = (source: object) => ({
  id: 'ccccccc1',
  traditional: OLD_TEXT,
  jyutping: OLD_READING,
  english: 'Say it a few more times and they will change.',
  source,
})
const stillThatLine = {
  page: pageWith([{ id: 'ccccccc1', corpus: 'commonvoice', line: CV }]),
  newLines: [],
  changes: [],
  replaced: [],
}

test("a box sentence holding a corrected line's old text is still that line: no new line, and nothing of the stale copy written back", () => {
  const previous = pageWith([{ id: 'ccccccc1', corpus: 'commonvoice', line: CV }]) as unknown as PointerPage
  assert.deepEqual(
    [
      // By the pointer the page had for its id.
      toPointerPage(pageWith([staleCopy({ by: 'gpt-5.6-luna' })]), withFixedLine(), previous),
      // By the line it says it was copied from.
      toPointerPage(pageWith([staleCopy({ corpus: 'commonvoice', line: CV })]), withFixedLine()),
      // By its text alone.
      toPointerPage(pageWith([staleCopy({ by: 'gpt-5.6-luna' })]), withFixedLine()),
    ],
    [stillThatLine, stillThatLine, stillThatLine],
  )
})

test('a line that holds the text today is found by text before one that held it; a sentence that names the corrected line stays on it', () => {
  const holder =
    '{"english":[{"by":"machine","text":"Say it again and they change."}],"id":"common_voice_yue_99","jyutping":"kei4 sat6 gong2 do1 gei2 ci3，zau6 wui5 ling6 dou3 deoi3 fong1 goi2 bin3","jyutpingBy":"tojyutping","text":"其實講多幾次，就會令到對方改變"}\n'
  // Filed after the corrected line, in the same source: only "holds it today" puts it first.
  const both = () => withFixedLine({ [`corpus/${lineFile('commonvoice', 'common_voice_yue_99')}`]: holder })
  const previous = pageWith([{ id: 'ccccccc1', corpus: 'commonvoice', line: CV }]) as unknown as PointerPage
  assert.deepEqual(
    [
      toPointerPage(pageWith([staleCopy({ by: 'gpt-5.6-luna' })]), both()).page,
      toPointerPage(pageWith([staleCopy({ by: 'gpt-5.6-luna' })]), both(), previous).page,
      toPointerPage(pageWith([staleCopy({ corpus: 'commonvoice', line: CV })]), both()).page,
    ],
    [
      pageWith([{ id: 'ccccccc1', corpus: 'commonvoice', line: 'common_voice_yue_99' }]),
      stillThatLine.page,
      stillThatLine.page,
    ],
  )
})

// A text the caller knows the line by and the checkout does not have yet: a correction made elsewhere, say.
const NEWER_TEXT = `${OLD_TEXT}囉喎`
const newerCopy = (source: object) => ({ ...staleCopy(source), traditional: NEWER_TEXT })
const knowsNewer = (key: string, text: string) => key === `commonvoice:${CV}` && text === NEWER_TEXT

test('a box holding a text the caller knows its line by is that line, by its pointer or its source, with nothing written back', () => {
  const previous = pageWith([{ id: 'ccccccc1', corpus: 'commonvoice', line: CV }]) as unknown as PointerPage
  assert.deepEqual(
    [
      toPointerPage(
        pageWith([newerCopy({ by: 'gpt-5.6-luna' })]),
        withFixedLine(),
        previous,
        undefined,
        undefined,
        knowsNewer,
      ),
      toPointerPage(
        pageWith([newerCopy({ corpus: 'commonvoice', line: CV })]),
        withFixedLine(),
        undefined,
        undefined,
        undefined,
        knowsNewer,
      ),
    ],
    [stillThatLine, stillThatLine],
  )
})

test('without the callback, the same box is a new line, and the line it named is replaced', () => {
  const previous = pageWith([{ id: 'ccccccc1', corpus: 'commonvoice', line: CV }]) as unknown as PointerPage
  const result = toPointerPage(pageWith([newerCopy({ by: 'gpt-5.6-luna' })]), withFixedLine(), previous)
  assert.deepEqual(
    { page: result.page, lines: result.newLines.map(line => line.text), replaced: result.replaced },
    {
      page: pageWith([{ id: 'ccccccc1', corpus: 'cantohok', line: 'ccccccc1' }]),
      lines: [NEWER_TEXT],
      replaced: [`commonvoice:${CV}`],
    },
  )
})

test('namedLine: the previous pointer first, then the source, each only while its line holds the text; never the text search', () => {
  const fixed = withFixedLine()
  const had = { id: 'ccccccc1', corpus: 'commonvoice' as const, line: CV }
  const elsewhere = { corpus: 'tatoeba', line: '1' }
  const box = (sentence: object) => sentence as Example
  assert.deepEqual(
    [
      namedLine(box(staleCopy({ by: 'gpt-5.6-luna' })), fixed, had),
      namedLine(box(staleCopy({ corpus: 'commonvoice', line: CV })), fixed),
      namedLine(box(newerCopy({ corpus: 'commonvoice', line: CV })), fixed),
      namedLine(box(newerCopy({ corpus: 'commonvoice', line: CV })), fixed, undefined, knowsNewer),
      namedLine(box(staleCopy(elsewhere)), fixed),
      namedLine(box(staleCopy({ by: 'gpt-5.6-luna' })), fixed),
    ],
    [
      { corpus: 'commonvoice', line: CV },
      { corpus: 'commonvoice', line: CV },
      undefined,
      { corpus: 'commonvoice', line: CV },
      undefined,
      undefined,
    ],
  )
})

test('namedLine: the previous pointer wins over the source while both hold the text; a pointer that no longer does falls to the source', () => {
  const holder =
    '{"english":[{"by":"machine","text":"Say it again and they change."}],"id":"common_voice_yue_99","jyutping":"kei4 sat6 gong2 do1 gei2 ci3，zau6 wui5 ling6 dou3 deoi3 fong1 goi2 bin3","jyutpingBy":"tojyutping","text":"其實講多幾次，就會令到對方改變"}\n'
  const both = withFixedLine({ [`corpus/${lineFile('commonvoice', 'common_voice_yue_99')}`]: holder })
  const box = (source: object) => staleCopy(source) as Example
  const pointer = (line: string) => ({ id: 'ccccccc1', corpus: 'commonvoice' as const, line })
  assert.deepEqual(
    [
      namedLine(box({ corpus: 'commonvoice', line: CV }), both, pointer('common_voice_yue_99')),
      namedLine(box({ corpus: 'commonvoice', line: 'common_voice_yue_99' }), both, pointer(CV)),
      namedLine(box({ corpus: 'commonvoice', line: CV }), both, pointer('common_voice_yue_404')),
    ],
    [
      { corpus: 'commonvoice', line: 'common_voice_yue_99' },
      { corpus: 'commonvoice', line: CV },
      { corpus: 'commonvoice', line: CV },
    ],
  )
})
