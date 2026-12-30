import { strict as assert } from 'node:assert'
import test from 'node:test'
import { canonicalLine, checkCorpus, lineFile, readingProblem } from './corpus.ts'
import { validFixture, writeTree } from './test-helpers.ts'

const TATOEBA = 'corpus/tatoeba/08.jsonl'
const HKCANCOR = 'corpus/hkcancor/49.jsonl'
const HAMBAANGLAANG = 'corpus/hambaanglaang/0a.jsonl'
const CANTOHOK = 'corpus/cantohok/dc.jsonl'
const COMMONVOICE = 'corpus/commonvoice/08.jsonl'
const WIKTIONARY = 'corpus/wiktionary/52.jsonl'
const WIKIPEDIA = 'corpus/wikipedia/51.jsonl'

const parse = (files: Record<string, string>, path: string) => JSON.parse(files[path] as string)
const line = (value: unknown) => `${JSON.stringify(value)}\n`

function checkWith(change: (files: Record<string, string>) => void): string[] {
  const files = validFixture()
  change(files)
  return checkCorpus(writeTree(files))
}

test('the fixture lines pass, a digit-and-Latin HKCanCor line and a Latin Hambaanglaang word included', () => {
  assert.deepEqual(
    checkWith(() => {}),
    [],
  )
})

test('a line in the wrong file', () => {
  assert.deepEqual(
    checkWith(files => {
      files['corpus/tatoeba/ff.jsonl'] = files[TATOEBA] as string
      delete files[TATOEBA]
    }),
    [`corpus/tatoeba/ff.jsonl:1: id 1792543 belongs in corpus/${lineFile('tatoeba', '1792543')}`],
  )
})

test('a line not written in canonical form', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = `${JSON.stringify(parse(files, TATOEBA), null, 1).replaceAll('\n', '')}\n`
    }),
    ['corpus/tatoeba/08.jsonl:1: not in canonical form (keys sorted, no spaces)'],
  )
})

test('a duplicate id, and ids out of order', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = `${files[TATOEBA]}${files[TATOEBA]}`
    }),
    [
      'corpus/tatoeba/08.jsonl:2: duplicate id 1792543',
      'corpus/tatoeba/08.jsonl:2: id 1792543 is out of order after 1792543',
    ],
  )
})

test('a Tatoeba line without its author key, and an unknown field', () => {
  assert.deepEqual(
    checkWith(files => {
      const { author: _author, ...rest } = parse(files, TATOEBA)
      files[TATOEBA] = line({ ...rest, audio: 'x.mp3' })
    }),
    [
      "corpus/tatoeba/08.jsonl:1: (root) must have required property 'author'",
      'corpus/tatoeba/08.jsonl:1: (root) must NOT have additional properties "audio"',
    ],
  )
})

test('a generated reading short of the Han characters', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = line({ ...parse(files, TATOEBA), jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6？' })
    }),
    [
      'corpus/tatoeba/08.jsonl:1: jyutping has 6 syllables for 7 (one per Han character, plus each toned Latin run in the text)',
    ],
  )
})

test('a toned Latin run the text itself contains counts once', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = line({ ...parse(files, TATOEBA), text: '我住c5。', jyutping: 'ngo5 zyu6 c5。' })
    }),
    [],
  )
})

test('a null reading is allowed', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = line({ ...parse(files, TATOEBA), jyutping: null })
    }),
    [],
  )
})

test("a corpus reading that is not its words' readings with the sentence's marks", () => {
  assert.deepEqual(
    checkWith(files => {
      const value = parse(files, HKCANCOR)
      files[HKCANCOR] = line({ ...value, jyutping: value.jyutping.replace('daan6 hai6', 'daan6 hai2') })
    }),
    [
      'corpus/hkcancor/49.jsonl:1: jyutping is not its words\' readings with the sentence\'s marks ("daan6 hai6 go3，nei5 go3 seon4 gou1 bei2 gaau3 cin2 sik1，sam1 et1 et1 siu2 siu2，ngo5 gok3 dak1 ho2 ji5。")',
    ],
  )
  assert.deepEqual(
    checkWith(files => {
      const value = parse(files, HAMBAANGLAANG)
      files[HAMBAANGLAANG] = line({ ...value, words: value.words.slice(1) })
    }),
    ["corpus/hambaanglaang/0a.jsonl:1: words do not cover the text's Han characters, in order"],
  )
})

test("a corpus reading without the sentence's marks, as the source wrote it, is refused", () => {
  assert.deepEqual(
    checkWith(files => {
      files[HAMBAANGLAANG] = line({
        ...parse(files, HAMBAANGLAANG),
        jyutping: 'sap6 ji6 dim2 zung1 cin4 cek1 au1 gaa3',
      })
    }),
    [
      'corpus/hambaanglaang/0a.jsonl:1: jyutping is not its words\' readings with the sentence\'s marks ("sap6 ji6 dim2 zung1 cin4 cek1 au1 gaa3。")',
    ],
  )
})

test('a mark between two words sits flush; a Latin run no word reads is copied as a word', () => {
  assert.deepEqual(
    checkWith(files => {
      const value = parse(files, HAMBAANGLAANG)
      files[HAMBAANGLAANG] = line({
        ...value,
        text: '（十二）點鐘BB前checkout㗎！',
        jyutping: '（sap6 ji6）dim2 zung1 BB cin4 cek1 au1 gaa3！',
      })
    }),
    [],
  )
})

test("marks at the edges of a word's own text are copied too; marks inside it are the word's reading", () => {
  assert.deepEqual(
    checkWith(files => {
      const value = parse(files, HAMBAANGLAANG)
      files[HAMBAANGLAANG] = line({
        ...value,
        text: '打波：「好7-11前。」',
        jyutping: 'daa2 bo1：「hou2 caat1 sap6 jat1 cin4。」',
        words: [
          { jyutping: 'daa2-bo1', text: '打波：' },
          { jyutping: 'hou2', text: '「好' },
          { jyutping: 'caat1-sap6-jat1', text: '7-11' },
          { jyutping: 'cin4', text: '前。」' },
        ],
      })
    }),
    [],
  )
})

test("a mark at a word's edge that its reading speaks is not copied again", () => {
  assert.deepEqual(
    checkWith(files => {
      const value = parse(files, HAMBAANGLAANG)
      files[HAMBAANGLAANG] = line({
        ...value,
        text: '放少15%嘅(An鴨)。',
        jyutping: 'fong3 siu2 sap6 ng5 percent ge3(en1 aap2)。',
        words: [
          { jyutping: 'fong3-siu2', text: '放少' },
          { jyutping: 'sap6-ng5-percent', text: '15%' },
          { jyutping: 'ge3', text: '嘅' },
          { jyutping: 'En1-aap2', text: '(An鴨)' },
        ],
      })
    }),
    [],
  )
})

test('a mark after whitespace in the sentence keeps a space before it, as Tatoeba readings do', () => {
  assert.deepEqual(
    checkWith(files => {
      const value = parse(files, HAMBAANGLAANG)
      files[HAMBAANGLAANG] = line({
        ...value,
        text: '張相 ──我。',
        jyutping: 'zoeng1 soeng2 ──ngo5。',
        words: [
          { jyutping: 'zoeng1-soeng2', text: '張相' },
          { jyutping: 'ngo5', text: '我' },
        ],
      })
    }),
    [],
  )
})

test('a missing LICENSE, a stray file, and a file without its last newline', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['corpus/hkcancor/LICENSE']
      files['corpus/hkcancor/notes.txt'] = 'x'
      files[TATOEBA] = (files[TATOEBA] as string).trimEnd()
    }),
    [
      'corpus/tatoeba/08.jsonl: does not end with a newline',
      'corpus/hkcancor/LICENSE: missing',
      'corpus/hkcancor/notes.txt: not a corpus file (expected <two hex digits>.jsonl)',
    ],
  )
})

test('keys out of order are refused even with no spaces', () => {
  assert.deepEqual(
    checkWith(files => {
      const { id, text, ...rest } = parse(files, TATOEBA)
      files[TATOEBA] = `${JSON.stringify({ text, id, ...rest })}\n`
    }),
    ['corpus/tatoeba/08.jsonl:1: not in canonical form (keys sorted, no spaces)'],
  )
})

test('Tatoeba ids sort numerically: 9 before 10 passes, 10 before 9 does not', () => {
  const two = (first: string, second: string) =>
    checkWith(files => {
      const value = parse(files, TATOEBA)
      delete files[TATOEBA]
      files['corpus/tatoeba/aa.jsonl'] = `${line({ ...value, id: first })}${line({ ...value, id: second })}`
    }).filter(error => !error.includes('belongs in'))
  assert.deepEqual(two('9', '10'), [])
  assert.deepEqual(two('10', '9'), ['corpus/tatoeba/aa.jsonl:2: id 9 is out of order after 10'])
})

test('a corpus reading cannot be emptied to null', () => {
  assert.deepEqual(
    checkWith(files => {
      files[HKCANCOR] = line({ ...parse(files, HKCANCOR), jyutping: null })
    }),
    ['corpus/hkcancor/49.jsonl:1: /jyutping must be string'],
  )
})

test('an uppercase syllable is not counted as one', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = line({ ...parse(files, TATOEBA), jyutping: 'NGO5 DI1 LUNG4 HAI2 BIN1 DOU6 AA3？' })
    }),
    [
      'corpus/tatoeba/08.jsonl:1: jyutping has 0 syllables for 7 (one per Han character, plus each toned Latin run in the text)',
    ],
  )
})

test('an unknown folder under corpus/, a folder inside a source, and an empty English list', () => {
  assert.deepEqual(
    checkWith(files => {
      files['corpus/wiki/00.jsonl'] = 'garbage\n'
      files['corpus/tatoeba/0b.jsonl/x'] = 'x'
      files[TATOEBA] = line({ ...parse(files, TATOEBA), english: [] })
    }),
    [
      'corpus/wiki: not a corpus source (expected README.md or one of tatoeba, hkcancor, hambaanglaang, commonvoice, cantohok, wiktionary, wikipedia)',
      'corpus/tatoeba/08.jsonl:1: /english must NOT have fewer than 1 items',
      'corpus/tatoeba/0b.jsonl: not a corpus file (expected <two hex digits>.jsonl)',
    ],
  )
})

test("a Hambaanglaang line holds at most one gloss and at most one English of ours, a machine's or a contributor's", () => {
  const withEnglish = (english: { by: string; text: string }[]) => (files: Record<string, string>) => {
    files[HAMBAANGLAANG] = line({ ...parse(files, HAMBAANGLAANG), english })
  }
  const gloss = { by: 'word by word', text: "twelve / o'clock / before / check / out / (particle)" }
  const machine = { by: 'machine', text: "Check out before twelve o'clock." }
  const contributor = { by: 'contributor', text: 'Check out by noon.' }
  assert.deepEqual(
    [
      checkWith(withEnglish([gloss, machine])),
      checkWith(withEnglish([gloss, contributor])),
      // A text fix removes the gloss: it described the words the sentence had.
      checkWith(withEnglish([contributor])),
      checkWith(withEnglish([machine])),
      checkWith(withEnglish([gloss, { by: 'sadhen', text: 'Check out by noon.' }])),
      checkWith(withEnglish([machine, contributor])),
      checkWith(withEnglish([gloss, gloss])),
      checkWith(withEnglish([gloss, machine, machine])),
    ],
    [
      [],
      [],
      [],
      [],
      [
        'corpus/hambaanglaang/0a.jsonl:1: /english/1/by must be equal to constant',
        'corpus/hambaanglaang/0a.jsonl:1: /english/1/by must be equal to constant',
        'corpus/hambaanglaang/0a.jsonl:1: /english/1/by must be equal to constant',
        'corpus/hambaanglaang/0a.jsonl:1: /english/1 must match exactly one schema in oneOf',
      ],
      ['corpus/hambaanglaang/0a.jsonl:1: /english must contain at least 0 and no more than 1 valid item(s)'],
      ['corpus/hambaanglaang/0a.jsonl:1: /english must contain at least 0 and no more than 1 valid item(s)'],
      [
        'corpus/hambaanglaang/0a.jsonl:1: /english/0/by must be equal to one of the allowed values: machine, contributor',
        'corpus/hambaanglaang/0a.jsonl:1: /english must contain at least 0 and no more than 1 valid item(s)',
        'corpus/hambaanglaang/0a.jsonl:1: /english must NOT have more than 2 items',
      ],
    ],
  )
})

test('a Tatoeba line may hold one English a contributor wrote: first, and with no Tatoeba id', () => {
  const withEnglish = (english: unknown[]) => (files: Record<string, string>) => {
    files[TATOEBA] = line({ ...parse(files, TATOEBA), english })
  }
  const tatoeba = { by: 'sadhen', id: 1787898, text: 'Where are my dragons?' }
  const contributor = { by: 'contributor', text: 'Where have my dragons gone?' }
  assert.deepEqual(
    [
      checkWith(withEnglish([contributor, tatoeba])),
      checkWith(withEnglish([contributor])),
      // A Tatoeba user may be called "contributor": Tatoeba's id is what makes the entry Tatoeba's.
      checkWith(withEnglish([tatoeba, { by: 'contributor', id: 5, text: 'Dragons?' }])),
      checkWith(withEnglish([tatoeba, contributor])),
      checkWith(withEnglish([contributor, contributor, tatoeba])),
    ],
    [
      [],
      [],
      [],
      ["corpus/tatoeba/08.jsonl:1: /english/1 must have required property 'id'"],
      ["corpus/tatoeba/08.jsonl:1: /english/1 must have required property 'id'"],
    ],
  )
})

test('a written reading may read Latin aloud: its syllables are not counted against the characters', () => {
  assert.deepEqual(
    checkWith(files => {
      files[CANTOHOK] = line({ ...parse(files, CANTOHOK), text: '我搭Uber。', jyutping: 'ngo5 daap3 jau1 baa4。' })
    }),
    [],
  )
})

test("a written reading carries the sentence's own punctuation, in order", () => {
  const read = (text: string, jyutping: string, jyutpingBy = 'writer', by = 'gpt-5.6-luna') =>
    readingProblem('cantohok', { id: 'x', text, jyutping, jyutpingBy, by, english: [] } as never)
  assert.equal(read('一齊去，好唔好？', 'jat1 cai4 heoi3，hou2 m4 hou2？'), null)
  assert.equal(read('OK，五點鐘。', 'ou1 kei1，ng5 dim2 zung1。'), null)
  assert.equal(
    read('一齊去，好唔好？', 'jat1 cai4 heoi3 hou2 m4 hou2'),
    'jyutping has the marks "" for the sentence\'s "，？"',
  )
  assert.equal(
    read('一齊去，好唔好？', 'jat1 cai4 heoi3, hou2 m4 hou2?'),
    'jyutping has the marks ",?" for the sentence\'s "，？"',
  )
  assert.equal(
    read('一齊去，好唔好？', 'jat1 cai4 heoi3？hou2 m4 hou2，'),
    'jyutping has the marks "？，" for the sentence\'s "，？"',
  )
  // A person's sentence or correction comes from a form that keeps what they typed.
  assert.equal(read('OK，五點鐘。', 'ou1 kei1 ng5 dim2 zung1', 'writer', 'contributor'), null)
  assert.equal(read('OK，五點鐘。', 'ou1 kei1 ng5 dim2 zung1', 'contributor'), null)
})

// A person who corrected a reading or an English is recorded as its writer, `contributor`, so the label stops calling
// it machine-made. A corrected reading of a copied line is still one syllable per Han character, so it is counted like a
// generated one; a corrected reading of our own sentence may read Latin aloud, like the writer's.
test('a reading a contributor corrected is counted against the characters, on a copied line', () => {
  assert.deepEqual(
    checkWith(files => {
      files[TATOEBA] = line({ ...parse(files, TATOEBA), jyutpingBy: 'contributor' })
      files[COMMONVOICE] = line({ ...parse(files, COMMONVOICE), jyutpingBy: 'contributor', jyutping: 'kei4 sat6' })
    }),
    [
      'corpus/commonvoice/08.jsonl:1: jyutping has 2 syllables for 14 (one per Han character, plus each toned Latin run in the text)',
    ],
  )
})

test('a reading a contributor corrected on our own sentence may read Latin aloud, as its writer could', () => {
  assert.deepEqual(
    checkWith(files => {
      files[CANTOHOK] = line({
        ...parse(files, CANTOHOK),
        text: '我搭Uber。',
        jyutping: 'ngo5 daap3 jau1 baa4。',
        jyutpingBy: 'contributor',
      })
    }),
    [],
  )
})

test('an English a contributor corrected is theirs, on an HKCanCor or Common Voice line', () => {
  assert.deepEqual(
    checkWith(files => {
      const hkcancor = parse(files, HKCANCOR)
      files[HKCANCOR] = line({ ...hkcancor, english: [{ by: 'contributor', text: 'A person wrote this.' }] })
      files[COMMONVOICE] = line({
        ...parse(files, COMMONVOICE),
        english: [{ by: 'contributor', text: 'A person wrote this.' }],
      })
    }),
    [],
  )
})

test("a word-read line's reading is the corpus's or a contributor's, and a corpus line keeps its words", () => {
  assert.deepEqual(
    [
      checkWith(files => {
        files[HKCANCOR] = line({ ...parse(files, HKCANCOR), jyutpingBy: 'tojyutping' })
      }),
      checkWith(files => {
        const { words: _words, ...rest } = parse(files, HKCANCOR)
        files[HKCANCOR] = line(rest)
      }),
    ],
    [
      ['corpus/hkcancor/49.jsonl:1: /jyutpingBy must be equal to one of the allowed values: corpus, contributor'],
      ["corpus/hkcancor/49.jsonl:1: (root) must have required property 'words'"],
    ],
  )
})

test("a contributor's reading of an HKCanCor line is its words' readings, like the corpus's own: the words are corrected with it", () => {
  const stored = (files: Record<string, string>) => ({ ...parse(files, HKCANCOR), jyutpingBy: 'contributor' })
  const notItsWords = `corpus/hkcancor/49.jsonl:1: jyutping is not its words' readings with the sentence's marks ("${parse(validFixture(), HKCANCOR).jyutping}")`
  assert.deepEqual(
    [
      checkWith(files => {
        files[HKCANCOR] = line(stored(files))
      }),
      // The first word said another way, in the word and in the sentence's reading; the new word needs no tag.
      checkWith(files => {
        const fixed = stored(files)
        files[HKCANCOR] = line({
          ...fixed,
          jyutping: fixed.jyutping.replace('daan6', 'daan2'),
          words: [{ jyutping: 'daan2 hai6', text: '但係' }, ...fixed.words.slice(1)],
        })
      }),
      checkWith(files => {
        const fixed = stored(files)
        files[HKCANCOR] = line({ ...fixed, jyutping: fixed.jyutping.replace('daan6', 'daan2') })
      }),
      checkWith(files => {
        const fixed = stored(files)
        files[HKCANCOR] = line({ ...fixed, words: [{ jyutping: 'maau1', text: '貓' }, ...fixed.words.slice(1)] })
      }),
    ],
    [[], [], [notItsWords], ["corpus/hkcancor/49.jsonl:1: words do not cover the text's Han characters, in order"]],
  )
})

test("a contributor's reading of a Hambaanglaang line may read Latin aloud, as its words do", () => {
  assert.deepEqual(
    checkWith(files => {
      const stored = parse(files, HAMBAANGLAANG)
      files[HAMBAANGLAANG] = line({
        ...stored,
        jyutping: stored.jyutping.replace('gaa3', 'gaa2'),
        jyutpingBy: 'contributor',
        words: [...stored.words.slice(0, -1), { jyutping: 'gaa2', text: '㗎' }],
      })
    }),
    [],
  )
})

test('a cantohok line names its writer from the list of writers', () => {
  assert.deepEqual(
    checkWith(files => {
      files[CANTOHOK] = line({ ...parse(files, CANTOHOK), by: 'someone' })
    }),
    [
      'corpus/cantohok/dc.jsonl:1: /by must be equal to one of the allowed values: gpt-5.6-luna, cantonesellm-v2.0-30b, claude-opus-5.5, claude, contributor',
    ],
  )
})

const CUT = [
  { w: '我', page: 'ppppppp1', asExample: 'great' },
  { w: '啲', page: null },
  { w: '龍', page: 'ppppppp2', asExample: 'ok' },
  { w: '喺邊度', page: null },
  { w: '呀', page: 'ppppppp3', asExample: 'poor' },
]
const withCut = (cut: unknown, change: (value: Record<string, unknown>) => void = () => {}) =>
  checkWith(files => {
    const value = { ...parse(files, TATOEBA), cut }
    change(value)
    files[TATOEBA] = `${canonicalLine(value)}\n`
  })

test('a cut whose words spell the sentence, each naming a page or none, passes', () => {
  assert.deepEqual(withCut(CUT), [])
})

test("a cut whose words don't spell the sentence", () => {
  assert.deepEqual(withCut(CUT.slice(0, 4)), [
    'corpus/tatoeba/08.jsonl:1: cut spells "我啲龍喺邊度", not the sentence\'s "我啲龍喺邊度呀"',
  ])
})

test('a cut naming a page the dictionary does not have', () => {
  assert.deepEqual(withCut([{ w: '我啲龍喺邊度呀', page: 'zzzzzzzz', asExample: 'ok' }]), [
    'corpus/tatoeba/08.jsonl:1: cut word "我啲龍喺邊度呀" names page zzzzzzzz, which pages-by-id.json does not have',
  ])
})

test('a page word without asExample, and a none word with one', () => {
  assert.deepEqual(
    withCut([
      { w: '我啲龍', page: 'ppppppp1' },
      { w: '喺邊度呀', page: null, asExample: 'ok' },
    ]),
    [
      'corpus/tatoeba/08.jsonl:1: cut word "我啲龍" names a page but no asExample',
      'corpus/tatoeba/08.jsonl:1: cut word "喺邊度呀" names no page but has an asExample',
    ],
  )
})

test('an asExample outside great, ok and poor', () => {
  assert.deepEqual(withCut([{ w: '我啲龍喺邊度呀', page: 'ppppppp1', asExample: 'fine' }]), [
    'corpus/tatoeba/08.jsonl:1: /cut/0/asExample must be equal to one of the allowed values: great, ok, poor',
  ])
})

test('a line over 30 characters carries no cut', () => {
  const text = '我'.repeat(31)
  assert.deepEqual(
    withCut([{ w: text, page: null }], value => {
      value.text = text
      value.jyutping = Array.from({ length: 31 }, () => 'ngo5').join(' ')
    }),
    ['corpus/tatoeba/08.jsonl:1: a line over 30 characters carries no cut'],
  )
})

// 瞓唔著 and 可唔可以: words whose characters are not side by side, or are in more than one word, carry their places.
const withPlaces = (text: string, cut: unknown, change: (value: Record<string, unknown>) => void = () => {}) =>
  withCut(cut, value => {
    value.text = text
    value.jyutping = [...text.matchAll(/\p{Script=Han}/gu)].map(() => 'ngo5').join(' ')
    value.cutBy = 'contributor'
    change(value)
  })
const at = (w: string, ...places: number[]) => ({ w, at: places, page: null })
const SLEEP = [at('我', 0), at('瞓著', 1, 3), at('唔', 2)]

test('a word whose characters are not side by side, and characters in more than one word, pass with their places', () => {
  assert.deepEqual(withPlaces('我瞓唔著。', SLEEP), [])
  assert.deepEqual(
    withPlaces('我，可唔可以𠮶', [
      at('我', 0),
      { ...at('可唔可以', 2, 3, 4, 5), page: 'ppppppp1' },
      at('可以', 2, 5),
      at('唔', 3),
      at('可以', 4, 5),
      at('𠮶', 6),
    ]),
    [],
  )
  // The same first place and the same length: place by place.
  assert.deepEqual(withPlaces('可唔以可', [at('可唔', 0, 1), at('可以', 0, 2), at('可', 3)]), [])
  // A place counts characters, so 𠮶 is one; an accent stays on its letter, and a run holds digits too.
  assert.deepEqual(withPlaces('𠮶CD，e\u030115我', [at('𠮶我', 0, 8), at('CD', 1, 2), at('e\u030115', 4, 5, 6, 7)]), [])
})

test('a cut whose places are wrong', () => {
  const problems = (cut: unknown, text = '我瞓唔著。') =>
    withPlaces(text, cut).map(problem => problem.replace('corpus/tatoeba/08.jsonl:1: ', ''))
  assert.deepEqual(problems([at('我', 0), at('瞓着', 1, 3), at('唔', 2), at('著', 3)]), [
    'cut word "瞓着" is not what the sentence has at 1, 3',
  ])
  assert.deepEqual(problems([at('我', 0), at('著瞓', 3, 1), at('唔', 2)]), [
    'cut word "著瞓" has places that do not rise: 3, 1',
  ])
  assert.deepEqual(problems([at('我', 0), at('瞓著', 1), at('唔', 2), at('著', 3)]), [
    'cut word "瞓著" is not what the sentence has at 1',
  ])
  assert.deepEqual(problems([at('我', 0, 99), at('瞓著', 1, 3), at('唔', 2)]), [
    'cut word "我" is not what the sentence has at 0, 99',
  ])
  assert.deepEqual(problems([at('我', 0), at('瞓瞓', 1, 1), at('唔', 2), at('著', 3)]), [
    'cut word "瞓瞓" has places that do not rise: 1, 1',
  ])
  assert.deepEqual(problems([...SLEEP, at('。', 4)]), ['cut word "。" takes a space, a punctuation mark or a symbol'])
  assert.deepEqual(problems([at('瞓著', 1, 3), at('唔', 2)]), ['the cut leaves out "我"'])
  assert.deepEqual(problems([at('我', 0), at('瞓著', 1, 3), at('瞓著', 1, 3), at('唔', 2)]), [
    'the cut has "瞓著" at 1, 3 twice',
  ])
  assert.deepEqual(problems([at('我', 0), at('唔', 2), at('瞓著', 1, 3)]), [
    'cut words are out of order: by first place, the longer first, then place by place',
  ])
  assert.deepEqual(problems([at('我', 0), at('瞓', 1), at('瞓著', 1, 3), at('唔', 2)]), [
    'cut words are out of order: by first place, the longer first, then place by place',
  ])
  assert.deepEqual(problems([at('可以', 0, 2), at('可唔', 0, 1), at('可', 3)], '可唔以可'), [
    'cut words are out of order: by first place, the longer first, then place by place',
  ])
  assert.deepEqual(problems([at('我', 0), { w: '瞓著', page: null }, at('唔', 2)]), [
    'a cut gives every word its places (at), or none',
  ])
  assert.deepEqual(problems([at('我', 0), at('瞓', 1), at('唔', 2), at('著', 3)]), [
    'a cut whose words stand side by side, each character in one, gives no places (at)',
  ])
  assert.deepEqual(problems([at('我C', 0, 1), at('我', 0), at('D', 2)], '我CD'), [
    'cut word "我C" takes only part of "CD"',
    'cut word "D" takes only part of "CD"',
  ])
})

test('a plain cut takes a run of letters or digits whole too, and an accent with its letter', () => {
  const problems = (text: string, words: string[]) =>
    withCut(
      words.map(w => ({ w, page: null })),
      value => {
        value.text = text
        value.jyutping = 'ngo5'
      },
    ).map(problem => problem.replace('corpus/tatoeba/08.jsonl:1: ', ''))
  assert.deepEqual(problems('我，CD', ['我', 'CD']), [])
  assert.deepEqual(problems('我CD', ['我C', 'D']), [
    'cut word "我C" takes only part of "CD"',
    'cut word "D" takes only part of "CD"',
  ])
  assert.deepEqual(problems('我15', ['我', '1', '5']), [
    'cut word "1" takes only part of "15"',
    'cut word "5" takes only part of "15"',
  ])
  assert.deepEqual(problems('我e\u0301', ['我', 'e', '\u0301']), [
    'cut word "e" takes only part of "e\u0301"',
    'cut word "\u0301" takes only part of "e\u0301"',
  ])
})

test('a cut a contributor corrected needs no asExample, and cutBy needs a cut', () => {
  const plain = [
    { w: '我啲龍', page: 'ppppppp1' },
    { w: '喺邊度呀', page: 'ppppppp2', asExample: 'ok' },
  ]
  assert.deepEqual(
    withCut(plain, value => {
      value.cutBy = 'contributor'
    }),
    [],
  )
  assert.deepEqual(
    withCut(plain, value => {
      delete value.cut
      value.cutBy = 'contributor'
    }),
    ['corpus/tatoeba/08.jsonl:1: cutBy says who corrected the cut, and the line has none'],
  )
  assert.deepEqual(
    withCut(plain, value => {
      value.cutBy = 'someone'
    }),
    ['corpus/tatoeba/08.jsonl:1: /cutBy must be equal to constant'],
  )
})

test('every source but Wiktionary can say that a contributor corrected its cut', () => {
  const withCutBy = (path: string) =>
    checkWith(files => {
      const [first, ...rest] = (files[path] as string).split('\n')
      const value = JSON.parse(first as string)
      const words = [...value.text.replace(/[\s\p{P}\p{S}]/gu, '')].join('')
      files[path] = [canonicalLine({ ...value, cut: [{ w: words, page: null }], cutBy: 'contributor' }), ...rest].join(
        '\n',
      )
    })
  for (const path of [TATOEBA, HKCANCOR, HAMBAANGLAANG, CANTOHOK, COMMONVOICE, WIKIPEDIA])
    assert.deepEqual(withCutBy(path), [], path)
  assert.deepEqual(withCutBy(WIKTIONARY), [`${WIKTIONARY}:1: (root) must NOT have additional properties "cutBy"`])
})

const sorted = (value: { id: string }) => `${canonicalLine(value)}\n`

test("a line may keep the source's own text beside a corrected one, on every source, our own sentences included", () => {
  assert.deepEqual(
    checkWith(files => {
      for (const path of [TATOEBA, HKCANCOR, COMMONVOICE, CANTOHOK]) {
        files[path] = sorted({ ...parse(files, path), sourceText: 'the text as the source wrote it' })
      }
      files[HAMBAANGLAANG] = sorted({
        ...parse(files, HAMBAANGLAANG),
        english: [{ by: 'machine', text: "Check out before twelve o'clock." }],
        sourceText: 'the text as the source wrote it',
      })
    }),
    [],
  )
})

test('a sourceText that is the text, or differs from it only by spaces around or doubled, is refused', () => {
  const withSourceText = (sourceText: (text: string) => string) => (files: Record<string, string>) => {
    const stored = parse(files, COMMONVOICE)
    files[COMMONVOICE] = sorted({
      ...stored,
      text: '其實 講多幾次',
      jyutping: 'kei4 sat6 gong2 do1 gei2 ci3',
      sourceText: sourceText('其實 講多幾次'),
    })
  }
  const refused = [
    "corpus/commonvoice/08.jsonl:1: sourceText is the line's own text; it is kept only when the text was changed here",
  ]
  assert.deepEqual(
    [
      checkWith(withSourceText(text => text)),
      checkWith(withSourceText(text => ` ${text} `)),
      checkWith(withSourceText(text => text.replace(' ', '  '))),
      // An inner space removed is a change, not the same text.
      checkWith(withSourceText(text => text.replace(' ', ''))),
    ],
    [refused, refused, refused, []],
  )
})

test('a sourceText of nothing but spaces is refused', () => {
  assert.deepEqual(
    checkWith(files => {
      files[COMMONVOICE] = sorted({ ...parse(files, COMMONVOICE), sourceText: '   ' })
    }),
    ['corpus/commonvoice/08.jsonl:1: sourceText is empty'],
  )
})

test('a Hambaanglaang line whose text was corrected carries no gloss: the gloss described the words it had', () => {
  assert.deepEqual(
    checkWith(files => {
      // The gloss second, after our own English: wherever it stands.
      files[HAMBAANGLAANG] = sorted({
        ...parse(files, HAMBAANGLAANG),
        english: [{ by: 'machine', text: "Check out before twelve o'clock." }, ...parse(files, HAMBAANGLAANG).english],
        sourceText: '十二點鐘前checkout喎。',
      })
    }),
    ['corpus/hambaanglaang/0a.jsonl:1: a line with a sourceText carries no word-by-word gloss'],
  )
})

test('a Private Use character HKCanCor writes for a fused particle is a character its words must cover', () => {
  const fused = (words: { jyutping: string; text: string }[]) => (files: Record<string, string>) => {
    files[HKCANCOR] = line({ ...parse(files, HKCANCOR), text: '我\uE000。', jyutping: 'ngo5 me1。', words })
  }
  assert.deepEqual(
    [
      checkWith(
        fused([
          { jyutping: 'ngo5', text: '我' },
          { jyutping: 'me1', text: '\uE000' },
        ]),
      ),
      checkWith(fused([{ jyutping: 'ngo5 me1', text: '我' }])),
    ],
    [[], ["corpus/hkcancor/49.jsonl:1: words do not cover the text's Han characters, in order"]],
  )
})

test("an empty sourceText is refused, and so is one that is our own sentence's text", () => {
  assert.deepEqual(
    [
      checkWith(files => {
        files[COMMONVOICE] = sorted({ ...parse(files, COMMONVOICE), sourceText: '' })
      }),
      checkWith(files => {
        const ours = parse(files, CANTOHOK)
        files[CANTOHOK] = sorted({ ...ours, sourceText: ` ${ours.text} ` })
      }),
    ],
    [
      ['corpus/commonvoice/08.jsonl:1: /sourceText must NOT have fewer than 1 characters'],
      ["corpus/cantohok/dc.jsonl:1: sourceText is the line's own text; it is kept only when the text was changed here"],
    ],
  )
})

// Wiktionary's sentences: one line per text, Wiktionary's own reading and English (or ours, by Opus), the pages
// that quote it, and a quotation's citation.
test('a Wiktionary line with an unknown field, a bad id or a reading of the wrong length is refused', () => {
  assert.deepEqual(
    checkWith(files => {
      files[WIKTIONARY] = line({ ...parse(files, WIKTIONARY), label: 'Cantonese' })
    }),
    ['corpus/wiktionary/52.jsonl:1: (root) must NOT have additional properties "label"'],
  )
  assert.deepEqual(
    checkWith(files => {
      files[WIKTIONARY] = line({ ...parse(files, WIKTIONARY), jyutping: 'daap3 dik1 si2' })
    }),
    [
      'corpus/wiktionary/52.jsonl:1: jyutping has 3 syllables for 6 (one per Han character, plus each toned Latin run in the text)',
    ],
  )
  assert.deepEqual(
    checkWith(files => {
      files[WIKTIONARY] = line({ ...parse(files, WIKTIONARY), english: [{ by: 'gpt-5.6-luna', text: 'x' }] })
    }),
    [
      'corpus/wiktionary/52.jsonl:1: /english/0/by must be equal to one of the allowed values: wiktionary, claude-opus-5.5, contributor',
    ],
  )
})

test('a Wiktionary quotation keeps its citation, and Opus may write its English', () => {
  assert.deepEqual(
    checkWith(files => {
      files[WIKTIONARY] =
        `${canonicalLine({ ...parse(files, WIKTIONARY), citation: 'From: 2023, a song', english: [{ by: 'claude-opus-5.5', text: 'Take a cab to the airport.' }] })}\n`
    }),
    [],
  )
})

// Cantonese Wikipedia's sentences: one line per text, the articles that hold it, an English translated here by the
// model the line names, and a reading built from the entries its words are tied to.
test('a Wikipedia line with an unknown field, another reading source, no pages or another English writer is refused', () => {
  assert.deepEqual(
    checkWith(files => {
      files[WIKIPEDIA] = line({ ...parse(files, WIKIPEDIA), citation: 'x' })
    }),
    ['corpus/wikipedia/51.jsonl:1: (root) must NOT have additional properties "citation"'],
  )
  assert.deepEqual(
    checkWith(files => {
      files[WIKIPEDIA] = line({ ...parse(files, WIKIPEDIA), jyutpingBy: 'corpus' })
    }),
    ['corpus/wikipedia/51.jsonl:1: /jyutpingBy must be equal to one of the allowed values: entries, contributor'],
  )
  assert.deepEqual(
    checkWith(files => {
      files[WIKIPEDIA] = line({ ...parse(files, WIKIPEDIA), pages: [] })
    }),
    ['corpus/wikipedia/51.jsonl:1: /pages must NOT have fewer than 1 items'],
  )
  assert.deepEqual(
    checkWith(files => {
      files[WIKIPEDIA] = line({ ...parse(files, WIKIPEDIA), english: [{ by: 'machine', text: 'x' }] })
    }),
    [
      'corpus/wikipedia/51.jsonl:1: /english/0/by must be equal to one of the allowed values: claude-sonnet-5.5, contributor',
    ],
  )
})

test('a Wikipedia reading has one syllable per Han character, like every reading made here', () => {
  assert.deepEqual(
    checkWith(files => {
      files[WIKIPEDIA] = line({ ...parse(files, WIKIPEDIA), jyutping: 'keoi5 jau5 go3。' })
    }),
    [
      'corpus/wikipedia/51.jsonl:1: jyutping has 3 syllables for 5 (one per Han character, plus each toned Latin run in the text)',
    ],
  )
})
