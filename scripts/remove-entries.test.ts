import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkRepo } from './check.ts'
import { removeEntries } from './remove-entries.ts'
import { putLine, validFixture, writeTree } from './test-helpers.ts'

const CAB_LINE = {
  by: 'gpt-5.6-luna',
  english: [{ by: 'gpt-5.6-luna', text: 'We called a cab to the airport.' }],
  id: 'sssssss1',
  jyutping: 'ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 gei1 coeng4。',
  jyutpingBy: 'writer',
  text: '我哋叫咗部的士去機場。',
}
const cut = (page: string | null) => [
  { w: '我哋', page: null },
  { w: '叫', page: null },
  { w: '咗', page: null },
  { w: '部', page: null },
  page === null ? { w: '的士', page: null } : { w: '的士', page, asExample: 'great' },
  { w: '去', page: null },
  { w: '機場', page: null },
]

/** The fixture, with the cab sentence's 的士 naming the 的士 page (ppppppp1), as most real sentences name a page. */
function dictionary() {
  const files = validFixture()
  putLine(files, 'cantohok', { ...CAB_LINE, cut: cut('ppppppp1') } as { id: string })
  return files
}

const json = (root: string, name: string) => JSON.parse(readFileSync(join(root, name), 'utf8'))
const lookups = (root: string) =>
  Object.fromEntries(
    ['pages-by-id.json', 'frequency.json', 'aliases.json', 'pictures.json'].map(n => [n, json(root, n)]),
  )
const cabLine = (root: string) =>
  JSON.parse(
    readFileSync(join(root, 'corpus/cantohok/dc.jsonl'), 'utf8')
      .split('\n')
      .find(text => text.includes('"sssssss1"'))!,
  )

test('the fixture passes the check before anything is removed', () => {
  assert.deepStrictEqual(checkRepo(writeTree(dictionary())), [])
})

test('removing a page that a sentence names: every reference goes, and the check passes', () => {
  const root = writeTree(dictionary())
  const written: string[] = []
  const { report } = removeEntries(root, ['ppppppp1'], { beforeWrite: path => written.push(path) })

  assert.equal(existsSync(join(root, 'cantonese/的士_noun_ppppppp1.json')), false)
  assert.deepStrictEqual(lookups(root), {
    'pages-by-id.json': { aaaaaaa2: 'ppppppp2', bbbbbbb1: 'ppppppp3', ppppppp2: 'ppppppp2', ppppppp3: 'ppppppp3' },
    'frequency.json': {
      rows: {
        aaaaaaa2: { meaningShare: 80, share: 30, order: 1 },
        bbbbbbb1: { meaningShare: 100, share: 100, order: 0 },
      },
      // 車頭 still says "cab".
      words: { Thursday: 900, cab: 2000 },
    },
    'aliases.json': { Thursday: ['thursdays'] },
    'pictures.json': {},
  })
  assert.deepStrictEqual(cabLine(root), { ...CAB_LINE, cut: cut(null) })
  assert.deepStrictEqual(written.sort(), [
    'cantonese/的士_noun_ppppppp1.json',
    'corpus/cantohok/dc.jsonl',
    'frequency.json',
    'pages-by-id.json',
    'pictures.json',
  ])
  assert.deepStrictEqual(report, [
    'Deleted 的士 (page ppppppp1).',
    'Dropped 2 photos of 的士 (page ppppppp1): no page replaces it.',
    '1 sentence word named 的士 (page ppppppp1): it names no page now.',
  ])
  assert.deepStrictEqual(checkRepo(root), [])
})

test('with a replacing page, old links, photos and sentence words go to it', () => {
  const root = writeTree(dictionary())
  const { report } = removeEntries(root, ['ppppppp1'], { into: 'ppppppp2' })

  assert.deepStrictEqual(json(root, 'pages-by-id.json'), {
    aaaaaaa1: 'ppppppp2',
    aaaaaaa2: 'ppppppp2',
    bbbbbbb1: 'ppppppp3',
    ppppppp1: 'ppppppp2',
    ppppppp2: 'ppppppp2',
    ppppppp3: 'ppppppp3',
  })
  assert.deepStrictEqual(json(root, 'pictures.json'), {
    ppppppp2: [
      { author: 'Jane Doe', commons: 67890, license: 'CC BY-SA 4.0' },
      { commons: 12345, license: 'CC0' },
    ],
  })
  assert.deepStrictEqual(cabLine(root), { ...CAB_LINE, cut: cut('ppppppp2') })
  assert.deepStrictEqual(report, [
    'Deleted 的士 (page ppppppp1).',
    'Moved 2 photos of 的士 (page ppppppp1) to page ppppppp2.',
    '1 sentence word named 的士 (page ppppppp1): it names page ppppppp2 now.',
  ])
  assert.deepStrictEqual(checkRepo(root), [])
})

test("a replacing page that has photos keeps its own, and the removed page's are dropped", () => {
  const files = dictionary()
  files['pictures.json'] = JSON.stringify({
    ppppppp1: [{ commons: 12345, license: 'CC0' }],
    ppppppp2: [{ commons: 555, license: 'CC0' }],
  })
  const root = writeTree(files)
  const { report } = removeEntries(root, ['ppppppp1'], { into: 'ppppppp2' })
  assert.deepStrictEqual(json(root, 'pictures.json'), { ppppppp2: [{ commons: 555, license: 'CC0' }] })
  assert.equal(report[1], 'Dropped 1 photo of 的士 (page ppppppp1): page ppppppp2 has its own.')
})

test('removing one meaning of a page that keeps others: its frequency row goes, its old link still opens the page', () => {
  const files = dictionary()
  const page = JSON.parse(files['cantonese/星期四_noun_ppppppp3.json']!)
  page.english.push({ id: 'bbbbbbb2', word: 'Thurs' })
  files['cantonese/星期四_noun_ppppppp3.json'] = `${JSON.stringify(page, null, 2)}\n`
  const lookup = JSON.parse(files['pages-by-id.json']!)
  files['pages-by-id.json'] = JSON.stringify({ ...lookup, bbbbbbb2: 'ppppppp3' })
  const frequency = JSON.parse(files['frequency.json']!)
  frequency.rows.bbbbbbb2 = { meaningShare: 100, share: 100, order: 0 }
  frequency.words.Thurs = 5
  files['frequency.json'] = JSON.stringify(frequency)
  const root = writeTree(files)
  assert.deepStrictEqual(checkRepo(root), [])

  const { report } = removeEntries(root, ['bbbbbbb2'])

  assert.deepStrictEqual(
    json(root, 'cantonese/星期四_noun_ppppppp3.json').english.map((e: { id: string }) => e.id),
    ['bbbbbbb1'],
  )
  assert.equal(json(root, 'pages-by-id.json').bbbbbbb2, 'ppppppp3')
  assert.deepStrictEqual(json(root, 'frequency.json'), JSON.parse(validFixture()['frequency.json']!))
  assert.deepStrictEqual(report, ['Deleted "Thurs" (bbbbbbb2) from 星期四 (page ppppppp3).'])
  assert.deepStrictEqual(checkRepo(root), [])
})

test('removing the last word a page spells takes the word out of frequency and aliases', () => {
  const root = writeTree(dictionary())
  removeEntries(root, ['bbbbbbb1'])
  assert.deepStrictEqual(json(root, 'frequency.json').words, { cab: 2000 })
  assert.deepStrictEqual(json(root, 'aliases.json'), {})
  assert.deepStrictEqual(checkRepo(root), [])
})

test('refuses, and writes nothing, for an id no page has or a replacing page that is itself removed', () => {
  for (const [ids, options, message] of [
    [['zzzzzzz9'], {}, /no page or English word has the id zzzzzzz9/],
    [['ppppppp1', 'ppppppp2'], { into: 'ppppppp2' }, /page ppppppp2 replaces a removed page but is removed itself/],
    [['ppppppp1'], { into: 'zzzzzzz9' }, /no page has the id zzzzzzz9/],
  ] as const) {
    const files = dictionary()
    const root = writeTree(files)
    assert.throws(() => removeEntries(root, [...ids], options), message)
    assert.deepStrictEqual(cabLine(root), { ...CAB_LINE, cut: cut('ppppppp1') })
    assert.equal(existsSync(join(root, 'cantonese/的士_noun_ppppppp1.json')), true)
  }
})

test('a refusal sees every id that would stop existing, and nothing is written', () => {
  const files = dictionary()
  const root = writeTree(files)
  let seen: string[] = []
  assert.throws(
    () =>
      removeEntries(root, ['aaaaaaa2', 'ppppppp1'], {
        refuse: ids => {
          seen = ids
          return 'aaaaaaa1 is on a list'
        },
      }),
    /aaaaaaa1 is on a list/,
  )
  // 車頭 (ppppppp2) loses its only word, so the page goes too.
  assert.deepStrictEqual(seen, ['aaaaaaa1', 'aaaaaaa2', 'ppppppp1', 'ppppppp2'])
  assert.equal(existsSync(join(root, 'cantonese/的士_noun_ppppppp1.json')), true)
  assert.equal(existsSync(join(root, 'cantonese/車頭_noun_ppppppp2.json')), true)
  assert.deepStrictEqual(cabLine(root), { ...CAB_LINE, cut: cut('ppppppp1') })
})

test('with a replacing page, a meaning that leaves a page that stays sends its old link to the replacing page', () => {
  const files = dictionary()
  const page = JSON.parse(files['cantonese/星期四_noun_ppppppp3.json']!)
  page.english.push({ id: 'bbbbbbb2', word: 'Thurs' })
  files['cantonese/星期四_noun_ppppppp3.json'] = `${JSON.stringify(page, null, 2)}\n`
  files['pages-by-id.json'] = JSON.stringify({ ...JSON.parse(files['pages-by-id.json']!), bbbbbbb2: 'ppppppp3' })
  const root = writeTree(files)

  removeEntries(root, ['bbbbbbb2'], { into: 'ppppppp2' })

  assert.equal(json(root, 'pages-by-id.json').bbbbbbb2, 'ppppppp2')
  assert.deepStrictEqual(checkRepo(root), [])
})

// A note's link to a removed page (`[label](pageId)`, CONTRIBUTING.md, "What one page looks like"): with a replacing page of the
// same characters it opens that page; otherwise its words stay, unlinked. Either way the check passes.
const THURSDAY = 'cantonese/星期四_noun_ppppppp3.json'
function linkedDictionary() {
  const files = dictionary()
  files[THURSDAY] = files[THURSDAY].replace(
    '"This is the all-purpose word for Thursday."',
    '"Not [的士 dik1 si2](ppppppp1), a cab."',
  )
  // A second 的士 page, so one can replace the other.
  files['cantonese/的士_verb_ppppppp4.json'] = `{
  "id": "ppppppp4",
  "partOfSpeech": "verb",
  "meaning": "go by cab",
  "english": [{ "id": "ccccccc1", "word": "taxi" }],
  "traditional": "的士",
  "jyutping": "dik1 si2",
  "exampleSentences": []
}
`
  const byId = JSON.parse(files['pages-by-id.json']) as Record<string, string>
  files['pages-by-id.json'] = `${JSON.stringify({ ...byId, ccccccc1: 'ppppppp4', ppppppp4: 'ppppppp4' }, null, 2)}\n`
  return files
}
const thursdayNote = (root: string) => json(root, THURSDAY).note

test('a merge never leaves the replacing page linking to itself: its link becomes its words', () => {
  const files = linkedDictionary()
  const OTHER = 'cantonese/的士_verb_ppppppp4.json'
  files[OTHER] = files[OTHER].replace(
    '"meaning": "go by cab",',
    '"meaning": "go by cab", "note": "Also [的士 dik1 si2](ppppppp1).",',
  )
  const root = writeTree(files)
  assert.deepStrictEqual(checkRepo(root), [], 'before')
  removeEntries(root, ['ppppppp1'], { into: 'ppppppp4' })
  assert.equal(json(root, OTHER).note, 'Also 的士 dik1 si2.')
  assert.equal(thursdayNote(root), 'Not [的士 dik1 si2](ppppppp4), a cab.')
  assert.deepStrictEqual(checkRepo(root), [])
})

test('a note link to a removed page keeps its words, unlinked; with a page of the same characters it opens that', () => {
  for (const [into, note] of [
    [undefined, 'Not 的士 dik1 si2, a cab.'],
    ['ppppppp2', 'Not 的士 dik1 si2, a cab.'],
    ['ppppppp4', 'Not [的士 dik1 si2](ppppppp4), a cab.'],
  ] as const) {
    const root = writeTree(linkedDictionary())
    assert.deepStrictEqual(checkRepo(root), [], 'before')
    const { report } = removeEntries(root, ['ppppppp1'], into ? { into } : {})
    assert.equal(thursdayNote(root), note, into)
    assert.ok(
      report.includes(
        `1 note link to 的士 (page ppppppp1): ${into === 'ppppppp4' ? 'it opens page ppppppp4 now' : 'its words stay, unlinked'}.`,
      ),
      report.join('\n'),
    )
    assert.deepStrictEqual(checkRepo(root), [], into)
  }
})

test('a removed measure word leaves every noun that listed it; a measure word page that replaces it takes its place', () => {
  const nounPath = 'cantonese/車頭_noun_ppppppp2.json'
  const withClassifiers = (classifiers: string[]) => {
    const files = linkedDictionary()
    const edit = (path: string, fields: object) =>
      (files[path] = `${JSON.stringify({ ...JSON.parse(files[path]!), ...fields }, null, 2)}\n`)
    edit('cantonese/的士_verb_ppppppp4.json', { cantonesePartOfSpeech: 'measure word' })
    edit('cantonese/的士_noun_ppppppp1.json', { cantonesePartOfSpeech: 'measure word' })
    edit('cantonese/星期四_noun_ppppppp3.json', { cantonesePartOfSpeech: 'measure word' })
    edit(nounPath, { cantonesePartOfSpeech: 'noun', classifiers })
    return writeTree(files)
  }
  for (const [listed, into, left, said] of [
    [
      ['ppppppp1', 'ppppppp3'],
      undefined,
      ['ppppppp3'],
      '1 noun was counted with 的士 (page ppppppp1): it lists it no more.',
    ],
    [['ppppppp1'], undefined, undefined, '1 noun was counted with 的士 (page ppppppp1): it lists it no more.'],
    [
      ['ppppppp1'],
      'ppppppp3',
      ['ppppppp3'],
      '1 noun was counted with 的士 (page ppppppp1): it lists page ppppppp3 now.',
    ],
    [
      ['ppppppp1', 'ppppppp4'],
      'ppppppp3',
      ['ppppppp3', 'ppppppp4'],
      '1 noun was counted with 的士 (page ppppppp1): it lists page ppppppp3 now.',
    ],
    [
      ['ppppppp1', 'ppppppp3'],
      'ppppppp2',
      ['ppppppp3'],
      '1 noun was counted with 的士 (page ppppppp1): it lists it no more.',
    ],
    [
      ['ppppppp3', 'ppppppp1'],
      'ppppppp3',
      ['ppppppp3'],
      '1 noun was counted with 的士 (page ppppppp1): it lists page ppppppp3 now.',
    ],
  ] as const) {
    const root = withClassifiers([...listed])
    assert.deepStrictEqual(checkRepo(root), [], 'before')
    const written: string[] = []
    const { report } = removeEntries(root, ['ppppppp1'], {
      ...(into ? { into } : {}),
      beforeWrite: path => written.push(path),
    })
    assert.ok(written.includes(nounPath), written.join('\n'))
    assert.deepStrictEqual(json(root, nounPath).classifiers, left)
    assert.ok(report.includes(said), report.join('\n'))
    assert.deepStrictEqual(checkRepo(root), [], 'after')
  }
})

test("a classifier's English leaves with it, moves to the page that replaces it, and moves with a merged noun", () => {
  const nounPath = 'cantonese/車頭_noun_ppppppp2.json'
  const cab = 'cantonese/的士_noun_ppppppp1.json'
  const day = 'cantonese/星期四_noun_ppppppp3.json'
  const measure = { cantonesePartOfSpeech: 'measure word' }
  const both = { classifiers: ['ppppppp1', 'ppppppp3'], classifierEnglish: { ppppppp1: 'one', ppppppp3: 'three' } }
  for (const [name, edits, into, left] of [
    ['gone', { [cab]: measure, [day]: measure, [nounPath]: both }, undefined, { ppppppp3: 'three' }],
    [
      'last one gone',
      { [cab]: measure, [nounPath]: { classifiers: ['ppppppp1'], classifierEnglish: { ppppppp1: 'one' } } },
      undefined,
      undefined,
    ],
    [
      'replaced',
      {
        [cab]: measure,
        [day]: measure,
        [nounPath]: { classifiers: ['ppppppp1'], classifierEnglish: { ppppppp1: 'one' } },
      },
      'ppppppp3',
      { ppppppp3: 'one' },
    ],
    [
      'replaced by one listed already',
      { [cab]: measure, [day]: measure, [nounPath]: both },
      'ppppppp3',
      { ppppppp3: 'three' },
    ],
    [
      'noun merged',
      {
        [cab]: { cantonesePartOfSpeech: 'noun', classifiers: ['ppppppp3'], classifierEnglish: { ppppppp3: 'three' } },
        [day]: measure,
        [nounPath]: {},
      },
      'ppppppp2',
      { ppppppp3: 'three' },
    ],
  ] as [string, Record<string, object>, string | undefined, object | undefined][]) {
    const files = linkedDictionary()
    for (const [path, fields] of Object.entries(edits))
      files[path] =
        `${JSON.stringify({ ...JSON.parse(files[path]!), ...(path === nounPath ? { cantonesePartOfSpeech: 'noun' } : {}), ...fields }, null, 2)}\n`
    const root = writeTree(files)
    assert.deepStrictEqual(checkRepo(root), [], `${name}: before`)
    removeEntries(root, ['ppppppp1'], into ? { into } : {})
    assert.deepStrictEqual(json(root, nounPath).classifierEnglish, left, name)
    assert.deepStrictEqual(checkRepo(root), [], `${name}: after`)
  }
})

test('a noun merged into another gives it its classifiers when it has none, and the report says what became of them', () => {
  const nounPath = 'cantonese/車頭_noun_ppppppp2.json'
  for (const [type, own, left, said] of [
    ['noun', undefined, ['ppppppp3'], 'Moved the classifiers of 的士 (page ppppppp1) to page ppppppp2.'],
    ['noun', ['ppppppp4'], ['ppppppp4'], 'Dropped the classifiers of 的士 (page ppppppp1): page ppppppp2 has its own.'],
    ['verb', undefined, undefined, 'Dropped the classifiers of 的士 (page ppppppp1): page ppppppp2 is not a noun.'],
  ] as const) {
    const files = linkedDictionary()
    const edit = (path: string, fields: object) =>
      (files[path] = `${JSON.stringify({ ...JSON.parse(files[path]!), ...fields }, null, 2)}\n`)
    edit('cantonese/星期四_noun_ppppppp3.json', { cantonesePartOfSpeech: 'measure word' })
    edit('cantonese/的士_verb_ppppppp4.json', { cantonesePartOfSpeech: 'measure word' })
    edit('cantonese/的士_noun_ppppppp1.json', { cantonesePartOfSpeech: 'noun', classifiers: ['ppppppp3'] })
    edit(nounPath, { cantonesePartOfSpeech: type, ...(own ? { classifiers: own } : {}) })
    const root = writeTree(files)
    assert.deepStrictEqual(checkRepo(root), [], 'before')
    const written: string[] = []
    const { report } = removeEntries(root, ['ppppppp1'], {
      into: 'ppppppp2',
      beforeWrite: path => written.push(path),
    })
    assert.deepStrictEqual(json(root, nounPath).classifiers, left)
    assert.ok(report.includes(said), report.join('\n'))
    assert.equal(written.includes(nounPath), left !== own && type === 'noun' && !own)
    assert.deepStrictEqual(checkRepo(root), [], 'after')
  }
})

test('removing a page keeps the places of the word that named it', () => {
  const placed = (page: string | null) => [
    { at: [0], page: null, w: '我' },
    { at: [1, 3], page, w: '瞓著' },
    { at: [2], page: null, w: '唔' },
  ]
  const files = validFixture()
  const line = { ...CAB_LINE, text: '我瞓唔著。', jyutping: 'ngo5 fan3 m4 zoek6。', cutBy: 'contributor' }
  putLine(files, 'cantohok', { ...line, cut: placed('ppppppp1') } as { id: string })
  const root = writeTree(files)
  removeEntries(root, ['ppppppp1'], {})
  assert.deepStrictEqual(cabLine(root), { ...line, cut: placed(null) })
  assert.deepStrictEqual(checkRepo(root), [])
})
