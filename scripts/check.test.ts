// Tests for check.ts: takes the valid three-page fixture, breaks one thing at
// a time, and checks the exact error message check.ts reports. Run with
// `pnpm run test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { format } from 'prettier'
import { casePathDuplicates, checkRepo, unknownSyllables } from './check.ts'
import { pageNameProblem, pagePath } from './types.ts'
import { getLine, putLine, readResolvedPage, storeResolvedPage, validFixture, writeTree } from './test-helpers.ts'

const CAB_PAGE = 'cantonese/的士_noun_ppppppp1.json'
const THURSDAY_PAGE = 'cantonese/星期四_noun_ppppppp3.json'
const CAB_PAGE_2 = 'cantonese/車頭_noun_ppppppp2.json'

const repoRoot = join(import.meta.dirname, '..')
const prettierConfig = JSON.parse(readFileSync(join(repoRoot, '.prettierrc.json'), 'utf8'))

/** Runs the check on the valid fixture with `change` applied to a copy. */
function checkWith(change: (files: Record<string, string>) => void): string[] {
  const files = validFixture()
  change(files)
  return checkRepo(writeTree(files))
}

/**
 * Lets `edit` change the two cab pages as `{ rows }` (row 0 is the 的士 page, row 1 the 車頭 page; `example` is the
 * page's first sentence), then writes their meaning and note back.
 */
function editCab(edit: (cab: { rows: any[] }) => void): (files: Record<string, string>) => void {
  return files => {
    const pages = [CAB_PAGE, CAB_PAGE_2].map(path => readResolvedPage(files, path))
    const rows = pages.map(page => ({ meaning: page.meaning, note: page.note, example: page.exampleSentences[0] }))
    edit({ rows })
    pages.forEach((page, i) => {
      page.meaning = rows[i].meaning
      page.note = rows[i].note
      if (rows[i].example) page.exampleSentences[0] = rows[i].example
      storeResolvedPage(files, [CAB_PAGE, CAB_PAGE_2][i]!, page)
    })
  }
}

/** The text of the first cab page with its English entries' ids removed, for tests that make a second page like it. */
function cabPageCopy(files: Record<string, string>): string {
  const page = JSON.parse(files[CAB_PAGE])
  for (const entry of page.english) delete entry.id
  // A copy is a new sentence: it gets its own id (sentence ids are unique across the repo).
  for (const sentence of page.exampleSentences) sentence.id = 'copy' + sentence.id.slice(4)
  return JSON.stringify(page, null, 2) + '\n'
}

/** Parses the page file at `path`, lets `edit` mutate the object, writes it back. */
function editPage(path: string, edit: (page: any) => void): (files: Record<string, string>) => void {
  return files => {
    const page = JSON.parse(files[path])
    edit(page)
    files[path] = JSON.stringify(page, null, 2) + '\n'
  }
}

/** Lets `edit` change the page at `path` as it reads, sentences written out, and stores it as pointers. */
function editResolved(path: string, edit: (page: any) => void): (files: Record<string, string>) => void {
  return files => {
    const page = readResolvedPage(files, path)
    edit(page)
    storeResolvedPage(files, path, page)
  }
}

/** Parses pages-by-id.json, lets `edit` mutate the object, writes it back. */
function editLookup(edit: (lookup: any) => void): (files: Record<string, string>) => void {
  return files => {
    const lookup = JSON.parse(files['pages-by-id.json'])
    edit(lookup)
    files['pages-by-id.json'] = JSON.stringify(lookup, null, 2) + '\n'
  }
}

/** Adds a page holding one English entry for `term` (with `row`'s id, and the page's meaning, note and reading), mapped in the lookup. */
function addEntryPage(
  files: Record<string, string>,
  term: string,
  row: { id: string; partOfSpeech: string; meaning: string; traditional: string; jyutping: string; note: string },
): void {
  const page = {
    id: `q${row.id.slice(1)}`,
    partOfSpeech: row.partOfSpeech,
    traditional: row.traditional,
    jyutping: row.jyutping,
    meaning: row.meaning,
    note: row.note,
    english: [{ id: row.id, word: term }],
    exampleSentences: [],
  }
  files[pagePath(row.traditional, row.partOfSpeech, page.id)] = JSON.stringify(page, null, 2) + '\n'
  editLookup(lookup => {
    lookup[row.id] = page.id
    lookup[page.id] = page.id
  })(files)
}

/** Parses frequency.json, lets `edit` mutate the object, writes it back. */
function editFrequency(edit: (freq: any) => void): (files: Record<string, string>) => void {
  return files => {
    const freq = JSON.parse(files['frequency.json'])
    edit(freq)
    files['frequency.json'] = JSON.stringify(freq, null, 2) + '\n'
  }
}

test('the valid fixture passes', () => {
  assert.deepEqual(
    checkWith(() => {}),
    [],
  )
})

// The fixture files are hand-written literals; this proves they are already
// byte-for-byte what `pnpm run format` (Prettier + prettier-plugin-sort-json)
// would produce, so every test above is exercising the same layout the real
// repo is checked against, not one this file quietly drifted from.
test("every fixture file is already in Prettier's canonical layout", async () => {
  const files = validFixture()
  for (const [path, contents] of Object.entries(files)) {
    // Prettier reads neither a LICENSE, .jsonl nor .txt; scripts/corpus.ts and check.ts own those files' form.
    if (path.startsWith('corpus/') || path.endsWith('.txt')) continue
    const formatted = await format(contents, { ...prettierConfig, filepath: path })
    assert.equal(formatted, contents, path)
  }
})

test('frequency.json entry for an id in no page entry', () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.rows.zzzzzzz9 = { meaningShare: 1, share: 1, order: 0 }
      }),
    ),
    ['frequency.json: id "zzzzzzz9" is in no page entry'],
  )
})

test('unknown field on a frequency.json rows entry', () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.rows.aaaaaaa1.extra = 1
      }),
    ),
    ['frequency.json: /rows/aaaaaaa1 must NOT have additional properties "extra"'],
  )
})

test('bad share value', () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.rows.aaaaaaa1.share = 170
      }),
    ),
    ['frequency.json: /rows/aaaaaaa1/share must be <= 100'],
  )
})

test("frequency.json rank for a term that is no page entry's word", () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.words.bus = 5
      }),
    ),
    [`frequency.json: "bus" is no page entry's word`],
  )
})

test('entries for one meaning disagree on meaningShare', () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.rows.aaaaaaa2.meaningShare = 50
      }),
    ),
    [
      `frequency.json: "cab" (noun · taxi) has entries with different meaningShare (80 in ${CAB_PAGE}, 50 in ${CAB_PAGE_2})`,
    ],
  )
})

test('bad rank', () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.words.cab = 0
      }),
    ),
    ['frequency.json: /words/cab must be >= 1'],
  )
})

test('missing frequency.json', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['frequency.json']
    }),
    ['frequency.json: missing'],
  )
})

test('missing aliases.json', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['aliases.json']
    }),
    ['aliases.json: missing'],
  )
})

test("aliases.json key that is no page entry's word", () => {
  assert.deepEqual(
    checkWith(files => {
      const aliases = JSON.parse(files['aliases.json'])
      aliases.bus = ['taxi-like-thing']
      files['aliases.json'] = JSON.stringify(aliases, null, 2) + '\n'
    }),
    [`aliases.json: "bus" is no page entry's word`],
  )
})

test('empty aliases array', () => {
  assert.deepEqual(
    checkWith(files => {
      const aliases = JSON.parse(files['aliases.json'])
      aliases.cab = []
      files['aliases.json'] = JSON.stringify(aliases, null, 2) + '\n'
    }),
    ['aliases.json: /cab must NOT have fewer than 1 items'],
  )
})

/** Runs the check with `change` applied to the fixture's parsed pictures.json. */
function checkPictures(change: (pictures: Record<string, unknown[]>, files: Record<string, string>) => void): string[] {
  return checkWith(files => {
    const pictures = JSON.parse(files['pictures.json'])
    change(pictures, files)
    files['pictures.json'] = JSON.stringify(pictures, null, 2) + '\n'
  })
}

test('missing pictures.json', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['pictures.json']
    }),
    ['pictures.json: missing'],
  )
})

test('pictures.json key that is no page id', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.zzzzzzz9 = [{ commons: 1, license: 'CC0' }]
    }),
    ['pictures.json: "zzzzzzz9" is not a page id'],
  )
})

// pages-by-id.json keeps old ids pointing at the page they were merged into; photos belong to the page itself.
test('pictures.json key that is only an old id in pages-by-id.json', () => {
  assert.deepEqual(
    checkPictures((pictures, files) => {
      const lookup = JSON.parse(files['pages-by-id.json'])
      lookup.qqqqqqq1 = 'ppppppp1'
      files['pages-by-id.json'] = JSON.stringify(lookup, null, 2) + '\n'
      pictures.qqqqqqq1 = [{ commons: 1, license: 'CC0' }]
    }),
    ['pictures.json: "qqqqqqq1" is not a page id'],
  )
})

test('pictures.json key of the wrong shape', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.Bad = [{ commons: 1, license: 'CC0' }]
    }),
    ['pictures.json: (root) must match pattern "^[a-z0-9]{8}$"', 'pictures.json: (root) property name must be valid'],
  )
})

test('pictures.json photo with a license that is not on the free list', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ author: 'Jane Doe', commons: 1, license: 'CC BY-NC 4.0' }]
    }),
    [
      'pictures.json: /ppppppp1/0/license must be equal to one of the allowed values: CC0, Public domain, No restrictions, Copyrighted free use, CC BY 2.0, CC BY 2.5, CC BY 3.0, CC BY 4.0, CC BY-SA 2.0, CC BY-SA 2.5, CC BY-SA 3.0, CC BY-SA 4.0, CC BY-SA 2.0 de, CC BY 2.5 cn',
      'pictures.json: /ppppppp1/0 must match "then" schema',
    ],
  )
})

test('pictures.json "CC BY" photo with no author', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ commons: 1, license: 'CC BY 2.0' }]
    }),
    [
      "pictures.json: /ppppppp1/0 must have required property 'author'",
      'pictures.json: /ppppppp1/0 must match "then" schema',
      'pictures.json: /ppppppp1/0 must match "then" schema',
    ],
  )
})

test('pictures.json photo with a blank author', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ author: ' ', commons: 1, license: 'CC0' }]
    }),
    [
      'pictures.json: /ppppppp1/0/author must match pattern "\\S"',
      'pictures.json: /ppppppp1/0 must match "then" schema',
    ],
  )
})

test('pictures.json photo with an unknown field', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ commons: 1, license: 'CC0', url: 'https://example.com/a.jpg' }]
    }),
    [
      'pictures.json: /ppppppp1/0 must NOT have additional properties "url"',
      'pictures.json: /ppppppp1/0 must match "then" schema',
    ],
  )
})

test('pictures.json page with no photos', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = []
    }),
    ['pictures.json: /ppppppp1 must NOT have fewer than 1 items'],
  )
})

test('pictures.json page listing one Commons file twice', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [
        { commons: 12345, license: 'CC0' },
        { commons: 12345, license: 'CC0' },
      ]
    }),
    ['pictures.json: page "ppppppp1" lists Commons file 12345 twice'],
  )
})

test('pictures.json generated picture, beside a Commons and a Pexels photo with the same number', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [
        { generated: 3 },
        { commons: 3, license: 'CC0' },
        { author: 'A', file: 'a-3.jpeg', pexels: 3 },
      ]
    }),
    [],
  )
})

test('pictures.json generated picture with a number of 0', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ generated: 0 }]
    }),
    [
      'pictures.json: /ppppppp1/0/generated must be >= 1',
      'pictures.json: /ppppppp1/0 must match "then" schema',
      'pictures.json: /ppppppp1/0 must match "else" schema',
    ],
  )
})

test('pictures.json generated picture with an author', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ author: 'A', generated: 3 }]
    }),
    [
      'pictures.json: /ppppppp1/0 must NOT have additional properties "author"',
      'pictures.json: /ppppppp1/0 must match "then" schema',
      'pictures.json: /ppppppp1/0 must match "else" schema',
    ],
  )
})

test('pictures.json page listing one generated picture twice', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ generated: 3 }, { generated: 3 }]
    }),
    ['pictures.json: page "ppppppp1" lists generated picture 3 twice'],
  )
})

const PEXELS_PHOTO = { author: 'Pixabay', file: 'beer-ale-bitter-fermented-52994.jpeg', pexels: 52994 }

test('pictures.json Pexels photo, alone and beside a Commons photo with the same number', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [PEXELS_PHOTO, { commons: 52994, license: 'CC0' }]
    }),
    [],
  )
})

test('pictures.json Pexels photo with no author', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ file: PEXELS_PHOTO.file, pexels: PEXELS_PHOTO.pexels }]
    }),
    [
      "pictures.json: /ppppppp1/0 must have required property 'author'",
      'pictures.json: /ppppppp1/0 must match "else" schema',
      'pictures.json: /ppppppp1/0 must match "else" schema',
    ],
  )
})

test('pictures.json Pexels photo with no file', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ author: 'Pixabay', pexels: 52994 }]
    }),
    [
      "pictures.json: /ppppppp1/0 must have required property 'file'",
      'pictures.json: /ppppppp1/0 must match "else" schema',
      'pictures.json: /ppppppp1/0 must match "else" schema',
    ],
  )
})

test('pictures.json Pexels photo whose file is a path or not an image', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [
        { ...PEXELS_PHOTO, file: '../52994.jpeg' },
        { ...PEXELS_PHOTO, pexels: 7, file: 'a-7.gif' },
      ]
    }),
    [
      'pictures.json: /ppppppp1/0/file must match pattern "^[A-Za-z0-9][A-Za-z0-9._-]*\\.(jpeg|jpg|png)$"',
      'pictures.json: /ppppppp1/0 must match "else" schema',
      'pictures.json: /ppppppp1/0 must match "else" schema',
      'pictures.json: /ppppppp1/1/file must match pattern "^[A-Za-z0-9][A-Za-z0-9._-]*\\.(jpeg|jpg|png)$"',
      'pictures.json: /ppppppp1/1 must match "else" schema',
      'pictures.json: /ppppppp1/1 must match "else" schema',
    ],
  )
})

test('pictures.json photo naming both a Commons and a Pexels photo', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ ...PEXELS_PHOTO, commons: 1, license: 'CC0' }]
    }),
    [
      'pictures.json: /ppppppp1/0 must NOT have additional properties "file"',
      'pictures.json: /ppppppp1/0 must NOT have additional properties "pexels"',
      'pictures.json: /ppppppp1/0 must match "then" schema',
    ],
  )
})

test('pictures.json Pexels photo with a license', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [{ ...PEXELS_PHOTO, license: 'CC0' }]
    }),
    [
      'pictures.json: /ppppppp1/0 must NOT have additional properties "license"',
      'pictures.json: /ppppppp1/0 must match "else" schema',
      'pictures.json: /ppppppp1/0 must match "else" schema',
    ],
  )
})

test('pictures.json page listing one Pexels photo twice', () => {
  assert.deepEqual(
    checkPictures(pictures => {
      pictures.ppppppp1 = [PEXELS_PHOTO, PEXELS_PHOTO]
    }),
    ['pictures.json: page "ppppppp1" lists Pexels photo 52994 twice'],
  )
})

test('note that points at a numbered sense', () => {
  for (const [note, pointer] of [
    ['Use this for the formal side of sense 2.', 'sense 2'],
    ['Use this for the second sense of cab.', 'second sense'],
    ['Use this for senses 1 and 2.', 'senses 1'],
    ['Use this for sense #3.', 'sense #3'],
  ])
    assert.deepEqual(
      checkWith(
        editCab(cab => {
          cab.rows[0].note = note
        }),
      ),
      [`${CAB_PAGE}: note points at a numbered sense ("${pointer}")`],
      note,
    )
})

test('note that gives a sense number in brackets', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].note = 'Use this for a hired car (39) or a taxi ride (40).'
      }),
    ),
    [`${CAB_PAGE}: note points at a numbered sense ("(39)")`],
  )
})

test('note may put words or a long number in brackets', () => {
  for (const note of ['Use this for a cab (a taxi).', 'Use this when the fare is high (1,000 dollars or more).'])
    assert.deepEqual(
      checkWith(
        editCab(cab => {
          cab.rows[0].note = note
        }),
      ),
      [],
      note,
    )
})

test('note may mention "a sixth sense"', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].note = 'Use this when a driver seems to have a sixth sense for traffic.'
      }),
    ),
    [],
  )
})

test('note that says "slice" on a row not about slices', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].note = 'Use this for the colloquial slice of cab.'
      }),
    ),
    [`${CAB_PAGE}: note says "slice" on a row that is not about slices`],
  )
})

test('note may say "slice" on a row whose meaning is about slices', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].meaning = 'slice of bread'
        cab.rows[1].meaning = 'slice of bread'
        cab.rows[0].note = 'Use this for a thin slice of bread.'
      }),
    ),
    [],
  )
})

test('English example with a placeholder letter', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].example.english = 'We called a cab for A, not for B.'
      }),
    ),
    [`${CAB_PAGE}: sentence 1 english has a placeholder letter (A, B)`],
  )
})

test('English example letters that are not placeholders', () => {
  for (const english of [
    'I called a cab.',
    'A cab came. A driver waved.',
    '“A cab is here,” she said.',
    'The cab driver hosted a Q&A in a T-shirt after an X-ray in the U.S.',
  ])
    assert.deepEqual(
      checkWith(
        editCab(cab => {
          cab.rows[0].example.english = english
        }),
      ),
      [],
      english,
    )
})

test('note may say "slice" when the word itself is about slices', () => {
  assert.deepEqual(
    checkWith(files => {
      addEntryPage(files, 'slice', {
        id: 'ccccccc1',
        partOfSpeech: 'noun',
        meaning: 'thin piece',
        traditional: '片',
        jyutping: 'pin3',
        note: 'This is the all-purpose word for a thin slice of something.',
      })
      editFrequency(freq => {
        freq.rows.ccccccc1 = { meaningShare: 100, share: 100, order: 0 }
        freq.words.slice = 3000
      })(files)
    }),
    [],
  )
})

test('note that calls itself part of a meaning', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].note = 'Use this for the formal side of the meaning.'
      }),
    ),
    [`${CAB_PAGE}: note calls itself part of a meaning ("side of the meaning")`],
  )
})

test('note that calls itself part of a meaning, with a describing word in between', () => {
  for (const [note, part] of [
    ['Use this for the enthusiasm side of the figurative sense.', 'side of the figurative sense'],
    ['Use this for the sacred aspect of the religious sense.', 'aspect of the religious sense'],
    ['Use this for the weak part of the physical sense.', 'part of the physical sense'],
  ])
    assert.deepEqual(
      checkWith(
        editCab(cab => {
          cab.rows[0].note = note
        }),
      ),
      [`${CAB_PAGE}: note calls itself part of a meaning ("${part}")`],
      note,
    )
})

test('note that points at the generator’s example', () => {
  assert.deepEqual(
    checkWith(
      editCab(cab => {
        cab.rows[0].note = 'This is the standard choice for the default example “call a cab”.'
      }),
    ),
    [`${CAB_PAGE}: note points at the generator's example ("the default example")`],
  )
})

test('placeholder letters that look like part of a word', () => {
  for (const [english, letter] of [
    ["We took B's cab.", 'B'],
    ['We took B’s cab.', 'B'],
    ['Mr. A called a cab.', 'A'],
    // Only the article "A" may start a sentence, and only when a word follows it.
    ['B called a cab.', 'B'],
    ["A's cab came.", 'A'],
    ['A, call a cab.', 'A'],
  ])
    assert.deepEqual(
      checkWith(
        editCab(cab => {
          cab.rows[0].example.english = english
        }),
      ),
      [`${CAB_PAGE}: sentence 1 english has a placeholder letter (${letter})`],
      english,
    )
})

test('more English example letters that are not placeholders', () => {
  for (const english of [
    "'A cab is here,' she said.",
    'We waited — A cab came at last.',
    'A 10-minute cab ride took us there.',
    "Plan B was to call O'Brien's cab for a grade A driver with vitamin C.",
  ])
    assert.deepEqual(
      checkWith(
        editCab(cab => {
          cab.rows[0].example.english = english
        }),
      ),
      [],
      english,
    )
})

test('a page with a boxes key fails the schema', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.boxes = [{ meaning: 'taxi', english: [{ word: 'cab' }], examples: [] }]
      }),
    ),
    [`${CAB_PAGE}: (root) must NOT have additional properties "boxes"`],
  )
})

test('page with no English word', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.english = []
      }),
    ),
    [`${CAB_PAGE}: /english must NOT have fewer than 1 items`],
  )
})

test('page file under the wrong name', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/星期五_noun_ppppppp3.json'] = files[THURSDAY_PAGE]
      delete files[THURSDAY_PAGE]
    }),
    [
      'cantonese/星期五_noun_ppppppp3.json: file name does not match 星期四 noun ppppppp3 (expected cantonese/星期四_noun_ppppppp3.json)',
    ],
  )
})

test('page file named with another page id', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_noun_abcd1234.json'] = files[CAB_PAGE]
      delete files[CAB_PAGE]
    }),
    [
      'cantonese/的士_noun_abcd1234.json: file name does not match 的士 noun ppppppp1 (expected cantonese/的士_noun_ppppppp1.json)',
    ],
  )
})

test('page file with no id in its name', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_noun.json'] = files[CAB_PAGE]
      delete files[CAB_PAGE]
    }),
    [
      'cantonese/的士_noun.json: file name does not match 的士 noun ppppppp1 (expected cantonese/的士_noun_ppppppp1.json)',
    ],
  )
})

test('a page whose id is unusable reports the schema error and no file name error', () => {
  assert.deepEqual(
    checkWith(
      editPage(THURSDAY_PAGE, page => {
        page.id = 'BAD'
      }),
    ),
    [`${THURSDAY_PAGE}: /id must match pattern "^[a-z0-9]{8}$"`],
  )
})

test('a page with no jyutping is refused by the schema', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        delete page.jyutping
      }),
    ),
    [`${CAB_PAGE}: (root) must have required property 'jyutping'`],
  )
})

test('a page with a blank jyutping is refused by the schema', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.jyutping = ' '
      }),
    ),
    [`${CAB_PAGE}: /jyutping must match pattern "\\S"`],
  )
})

test('two pages with the same word, part of speech and reading but different English words pass', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_noun_wxyz5678.json'] = cabPageCopy(files)
        .replace('ppppppp1', 'wxyz5678')
        .replace('"word": "cab"', '"word": "taxi"')
      editLookup(lookup => {
        lookup.wxyz5678 = 'wxyz5678'
      })(files)
    }),
    [],
  )
})

test('a second sense that uses the same English word with another meaning passes', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_noun_wxyz5678.json'] = cabPageCopy(files)
        .replace('ppppppp1', 'wxyz5678')
        .replace('"meaning": "taxi"', '"meaning": "driver of a taxi"')
      editLookup(lookup => {
        lookup.wxyz5678 = 'wxyz5678'
      })(files)
    }),
    [],
  )
})

test('two pages with the same word, part of speech, reading, English words (in any order) and meaning', () => {
  const copy = 'cantonese/的士_noun_wxyz5678.json'
  assert.deepEqual(
    checkWith(files => {
      editPage(CAB_PAGE, page => {
        page.english.push({ word: 'taxi' })
      })(files)
      const copied = JSON.parse(cabPageCopy(files).replace('ppppppp1', 'wxyz5678'))
      copied.english.reverse()
      files[copy] = JSON.stringify(copied, null, 2) + '\n'
      editLookup(lookup => {
        lookup.wxyz5678 = 'wxyz5678'
      })(files)
    }),
    [
      `${copy}: same word, part of speech, reading, English words and meaning (的士 noun dik1 si2 cab, taxi: taxi) as ${CAB_PAGE}`,
    ],
  )
})

test('a page a person has checked says "checked": true, and no other value', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.checked = true
      }),
    ),
    [],
  )
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.checked = false
      }),
    ),
    [`${CAB_PAGE}: /checked must be equal to constant`],
  )
})

test('a page with no meaning is refused', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        delete page.meaning
      }),
    ),
    [`${CAB_PAGE}: (root) must have required property 'meaning'`],
  )
})

test('a page with no sentence list is refused', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE_2, page => {
        delete page.exampleSentences
      }),
    ),
    [`${CAB_PAGE_2}: (root) must have required property 'exampleSentences'`],
  )
})

for (const field of ['meaning', 'note', 'register', 'checked', 'exampleSentences'])
  test(`an English entry with a ${field} of its own is refused (the page carries it)`, () => {
    assert.deepEqual(
      checkWith(
        editPage(CAB_PAGE_2, page => {
          page.english[0][field] = field === 'exampleSentences' ? [] : field === 'checked' ? true : 'slang'
        }),
      ),
      [`${CAB_PAGE_2}: /english/0 must NOT have additional properties "${field}"`],
    )
  })

test('readings that differ only by a trailing space are not duplicates', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_noun_wxyz5678.json'] = cabPageCopy(files)
        .replace('ppppppp1', 'wxyz5678')
        .replace('"dik1 si2"', '"dik1 si2 "')
      editLookup(lookup => {
        lookup.wxyz5678 = 'wxyz5678'
      })(files)
    }),
    [],
  )
})

test('same word and part of speech with a different reading is a different page', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_noun_wxyz5678.json'] = cabPageCopy(files)
        .replace('ppppppp1', 'wxyz5678')
        .replace('"dik1 si2"', '"dik1 si6"')
      editLookup(lookup => {
        lookup.wxyz5678 = 'wxyz5678'
      })(files)
    }),
    [],
  )
})

test('different words with the same part of speech and reading are different pages', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的到_noun_wxyz5678.json'] = cabPageCopy(files)
        .replace('ppppppp1', 'wxyz5678')
        .replace('"traditional": "的士"', '"traditional": "的到"')
      editLookup(lookup => {
        lookup.wxyz5678 = 'wxyz5678'
      })(files)
    }),
    [],
  )
})

const SLASH_MESSAGE =
  'characters "a/b" contain "/", which cannot appear in a file name; write "／" (U+FF0F, fullwidth slash) instead'

test('characters that cannot be a file name', () => {
  const path = 'cantonese/x_noun.json'
  const problem = pageNameProblem('a/b', 'noun')
  assert.equal(problem, SLASH_MESSAGE)
  assert.deepEqual(
    checkWith(files => {
      files[path] = files[CAB_PAGE]
      delete files[CAB_PAGE]
      editPage(path, page => {
        page.traditional = 'a/b'
      })(files)
    }),
    [`${path}: ${problem}`],
  )
})

test('part of speech that cannot be a file name', () => {
  assert.equal(
    pageNameProblem('的士', 'no?un'),
    'part of speech "no?un" contains "?", which cannot appear in a file name',
  )
})

test('a name ending in a dot or a space is fine; a control character is not', () => {
  // The file name continues with _<id>.json after the part of speech, and with _<partOfSpeech>_<id>.json after the characters.
  assert.equal(pageNameProblem('的士', 'noun.'), null)
  assert.equal(pageNameProblem('的士', 'noun '), null)
  assert.equal(pageNameProblem('的士.', 'noun'), null)
  assert.equal(pageNameProblem('的士 ', 'noun'), null)
  assert.equal(pageNameProblem('啱啱 + V + 就...', 'phrase'), null)
  assert.equal(
    pageNameProblem('的\u0007士', 'noun'),
    'characters "的\u0007士" contain a control character, which cannot appear in a file name',
  )
  assert.equal(pageNameProblem('的士', 'noun'), null)
})

test('a page whose characters end in a dot is a valid file name', () => {
  // Was 啱啱 + V + 就..., until pattern.ts refused "+" and "..." in a headword: the dot is what this is about.
  const path = 'cantonese/的士._phrase_ppppppp4.json'
  assert.deepEqual(
    checkWith(files => {
      files[path] = cabPageCopy(files)
        .replace('ppppppp1', 'ppppppp4')
        .replace('"traditional": "的士"', '"traditional": "的士."')
        .replace('"noun"', '"phrase"')
      editLookup(lookup => {
        lookup.ppppppp4 = 'ppppppp4'
      })(files)
    }),
    [],
  )
})

test('invalid JSON in a page file', () => {
  assert.deepEqual(
    checkWith(files => {
      files[CAB_PAGE] = '{ nope'
    }),
    [`${CAB_PAGE}: invalid JSON`],
  )
})

test('two pages for one word, different part of speech', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的士_verb_ppppppp4.json'] = cabPageCopy(files)
        .replace('ppppppp1', 'ppppppp4')
        .replace('noun', 'verb')
      editLookup(lookup => {
        lookup.ppppppp4 = 'ppppppp4'
      })(files)
    }),
    [],
  )
})

test('a page file inside a subfolder of cantonese/', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/的/的士_noun_ppppppp1.json'] = files[CAB_PAGE]
    }),
    ['cantonese/的/的士_noun_ppppppp1.json: page files live directly in cantonese/'],
  )
})

test('a page with partOfSpeech "intj" passes', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/車頭_intj_ppppppp2.json'] = files[CAB_PAGE_2].replace('"noun"', '"intj"')
      delete files[CAB_PAGE_2]
    }),
    [],
  )
})

test('a page with partOfSpeech outside the allowed list', () => {
  assert.deepEqual(
    checkWith(files => {
      files[CAB_PAGE_2] = files[CAB_PAGE_2].replace('"noun"', '"particle"')
    }),
    [
      `${CAB_PAGE_2}: /partOfSpeech must be equal to one of the allowed values: noun, verb, adj, adv, prep, pron, det, conj, num, name, intj, phrase, postp, null`,
    ],
  )
})

/** True when the temp disk holds `a` and `A` as two files (false on default macOS and Windows). */
function diskIsCaseSensitive(): boolean {
  const dir = mkdtempSync(join(tmpdir(), 'case-'))
  writeFileSync(join(dir, 'a'), '')
  writeFileSync(join(dir, 'A'), '')
  return readdirSync(dir).length === 2
}

// Needs a disk that can hold both spellings, so it is skipped on macOS and Windows.
test('two page paths that differ only in letter case', { skip: !diskIsCaseSensitive() }, () => {
  assert.deepEqual(
    checkWith(files => {
      // Ids are lowercase and the part of speech must be one of the allowed lowercase values, so two paths can differ only in case in the characters, and only when the id is the same too. The first page is the cab page with "T恤" as its characters; the copy carries no entry ids, so the English entry rules stay quiet.
      const upper = JSON.parse(files[CAB_PAGE])
      upper.traditional = 'T恤'
      files['cantonese/T恤_noun_ppppppp1.json'] = JSON.stringify(upper, null, 2) + '\n'
      files['cantonese/t恤_noun_ppppppp1.json'] = cabPageCopy(files).replace('"的士"', '"t恤"')
      delete files[CAB_PAGE]
    }),
    // Paths are sorted, and "T" sorts before "t". The two files hold one id, so that is reported too.
    [
      'cantonese/t恤_noun_ppppppp1.json: duplicates cantonese/T恤_noun_ppppppp1.json when letter case is ignored',
      'duplicate page id "ppppppp1" in cantonese/T恤_noun_ppppppp1.json and cantonese/t恤_noun_ppppppp1.json',
    ],
  )
})

test('case-only path clash, on in-memory paths', () => {
  const upper = 'cantonese/的士_Noun_ppppppp1.json'
  const lower = 'cantonese/的士_noun_ppppppp1.json'
  assert.deepEqual(
    casePathDuplicates([
      { path: upper, nameOk: true },
      { path: lower, nameOk: true },
    ]),
    [`${lower}: duplicates ${upper} when letter case is ignored`],
  )
  assert.deepEqual(
    casePathDuplicates([
      { path: upper, nameOk: true },
      { path: lower, nameOk: false },
    ]),
    [],
  )
})

test('a page that names another page path reports the file name once', () => {
  assert.deepEqual(
    checkWith(
      editPage('cantonese/車頭_noun_ppppppp2.json', page => {
        page.traditional = '的士'
      }),
    ),
    [
      'cantonese/車頭_noun_ppppppp2.json: file name does not match 的士 noun ppppppp2 (expected cantonese/的士_noun_ppppppp2.json)',
    ],
  )
})

test('a page id of the wrong shape reports once', () => {
  assert.deepEqual(
    checkWith(
      editPage('cantonese/車頭_noun_ppppppp2.json', page => {
        page.id = 'BAD'
      }),
    ),
    ['cantonese/車頭_noun_ppppppp2.json: /id must match pattern "^[a-z0-9]{8}$"'],
  )
})

test('a schema-invalid page with a changed well-formed id still reports its lookup errors', () => {
  assert.deepEqual(
    checkWith(
      editPage('cantonese/車頭_noun_ppppppp2.json', page => {
        page.id = 'ppppppp9'
        page.english = []
      }),
    ),
    [
      'cantonese/車頭_noun_ppppppp2.json: /english must NOT have fewer than 1 items',
      'cantonese/車頭_noun_ppppppp2.json: file name does not match 車頭 noun ppppppp9 (expected cantonese/車頭_noun_ppppppp9.json)',
      'pages-by-id.json: "aaaaaaa2" points at "ppppppp2", which is not a page id',
      'pages-by-id.json: "ppppppp2" points at "ppppppp2", which is not a page id',
      'pages-by-id.json: page "ppppppp9" (cantonese/車頭_noun_ppppppp2.json) does not map to itself',
    ],
  )
})

test('two pages share an id', () => {
  assert.deepEqual(
    checkWith(files => {
      editPage('cantonese/車頭_noun_ppppppp2.json', page => {
        page.id = 'ppppppp1'
      })(files)
      editLookup(lookup => {
        delete lookup.ppppppp2
        lookup.aaaaaaa2 = 'ppppppp1'
      })(files)
    }),
    [
      'cantonese/車頭_noun_ppppppp2.json: file name does not match 車頭 noun ppppppp1 (expected cantonese/車頭_noun_ppppppp1.json)',
      'duplicate page id "ppppppp1" in cantonese/的士_noun_ppppppp1.json and cantonese/車頭_noun_ppppppp2.json',
    ],
  )
})

test('no lookup while pages exist', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['pages-by-id.json']
    }),
    ['pages-by-id.json: missing'],
  )
})

test('no pages and no lookup', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['pages-by-id.json']
      for (const path of [CAB_PAGE, 'cantonese/車頭_noun_ppppppp2.json', THURSDAY_PAGE]) delete files[path]
      // With no page, no sentence written for the dictionary is shown either.
      delete files['corpus/cantohok/dc.jsonl']
      files['pictures.json'] = '{}\n'
      files['frequency.json'] = '{ "rows": {}, "words": {} }\n'
      files['aliases.json'] = '{}\n'
    }),
    [],
  )
})

test('lookup that is not an object of 8-character ids', () => {
  assert.deepEqual(
    checkWith(
      editLookup(lookup => {
        lookup.aaaaaaa2 = 'nope'
      }),
    ),
    ['pages-by-id.json: /aaaaaaa2 must match pattern "^[a-z0-9]{8}$"'],
  )
})

test('lookup points at something that is not a page', () => {
  assert.deepEqual(
    checkWith(
      editLookup(lookup => {
        lookup.aaaaaaa2 = 'aaaaaaa1'
      }),
    ),
    [
      'pages-by-id.json: "aaaaaaa2" points at "aaaaaaa1", which is not a page id',
      `pages-by-id.json: English entry "aaaaaaa2" (${CAB_PAGE_2}) maps to "aaaaaaa1", not to its page "ppppppp2"`,
    ],
  )
})

test('page id missing from the lookup', () => {
  assert.deepEqual(
    checkWith(
      editLookup(lookup => {
        delete lookup.ppppppp3
      }),
    ),
    ['pages-by-id.json: page "ppppppp3" (cantonese/星期四_noun_ppppppp3.json) does not map to itself'],
  )
})

test('page id mapped elsewhere', () => {
  assert.deepEqual(
    checkWith(
      editLookup(lookup => {
        lookup.ppppppp3 = 'ppppppp1'
      }),
    ),
    ['pages-by-id.json: page "ppppppp3" (cantonese/星期四_noun_ppppppp3.json) does not map to itself'],
  )
})

test('a broken page file reports once', () => {
  assert.deepEqual(
    checkWith(files => {
      files['cantonese/車頭_noun_ppppppp2.json'] = '{ nope'
    }),
    ['cantonese/車頭_noun_ppppppp2.json: invalid JSON'],
  )
})

test('a page file that fails its schema reports once', () => {
  assert.deepEqual(
    checkWith(
      editPage('cantonese/車頭_noun_ppppppp2.json', page => {
        delete page.id
      }),
    ),
    ["cantonese/車頭_noun_ppppppp2.json: (root) must have required property 'id'"],
  )
})

test('a register other than written, vulgar or slang is refused', () => {
  assert.deepEqual(
    checkWith(
      editPage('cantonese/車頭_noun_ppppppp2.json', page => {
        page.register = 'colloquial'
      }),
    ),
    ['cantonese/車頭_noun_ppppppp2.json: /register must be equal to one of the allowed values: written, vulgar, slang'],
  )
})

test('placeholder letter in a page example', () => {
  assert.deepEqual(
    checkWith(
      editResolved(CAB_PAGE, page => {
        page.exampleSentences[0].english = 'A met B at the airport.'
      }),
    ),
    [`${CAB_PAGE}: sentence 1 english has a placeholder letter (B)`],
  )
})

// English entries: each English word on a page is an object, and its id (when it has one) is unique.
test('English entry ids are unique across pages', () => {
  const errors = checkWith(files => {
    editPage(CAB_PAGE, page => {
      page.english.push({ word: 'taxi', id: 'ddddddd1' })
    })(files)
    editPage(THURSDAY_PAGE, page => {
      page.english.push({ word: 'taxi', id: 'ddddddd1' })
    })(files)
    editLookup(lookup => {
      lookup.ddddddd1 = 'ppppppp1'
    })(files)
  })
  assert.deepEqual(errors, [
    `duplicate English entry id "ddddddd1" in ${THURSDAY_PAGE} and ${CAB_PAGE}`,
    `pages-by-id.json: English entry "ddddddd1" (${THURSDAY_PAGE}) maps to "ppppppp1", not to its page "ppppppp3"`,
  ])
})

test('English entry id equal to a page id', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.english.push({ word: 'taxi', id: 'ppppppp2' })
      }),
    ),
    [
      `${CAB_PAGE}: English entry id "ppppppp2" is also a page id`,
      `pages-by-id.json: English entry "ppppppp2" (${CAB_PAGE}) maps to "ppppppp2", not to its page "ppppppp1"`,
    ],
  )
})

test('English entry id missing from the lookup', () => {
  assert.deepEqual(
    checkWith(
      editLookup(lookup => {
        delete lookup.aaaaaaa1
      }),
    ),
    [`pages-by-id.json: English entry "aaaaaaa1" (${CAB_PAGE}) has no entry`],
  )
})

test('English entry id mapped to another page', () => {
  assert.deepEqual(
    checkWith(
      editLookup(lookup => {
        lookup.aaaaaaa1 = 'ppppppp2'
      }),
    ),
    [`pages-by-id.json: English entry "aaaaaaa1" (${CAB_PAGE}) maps to "ppppppp2", not to its page "ppppppp1"`],
  )
})

test('a second English word is one more entry holding its word', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.english.push({ word: 'taxi' })
      }),
    ),
    [],
  )
})

test('frequency.json row without an order, or with a negative one', () => {
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        delete freq.rows.bbbbbbb1.order
      }),
    ),
    ["frequency.json: /rows/bbbbbbb1 must have required property 'order'"],
  )
  assert.deepEqual(
    checkWith(
      editFrequency(freq => {
        freq.rows.bbbbbbb1.order = -1
      }),
    ),
    ['frequency.json: /rows/bbbbbbb1/order must be >= 0'],
  )
})

test('a page note is held to the note rules', () => {
  assert.deepEqual(
    checkWith(
      editPage(CAB_PAGE, page => {
        page.note = 'See sense 2.'
      }),
    ),
    [`${CAB_PAGE}: note points at a numbered sense ("sense 2")`],
  )
})

test('an English entry with an unknown field is refused by the schema', () => {
  assert.deepEqual(
    checkWith(
      editPage(THURSDAY_PAGE, page => {
        page.english.push({ word: 'Thu', color: 'red' })
      }),
    ),
    [`${THURSDAY_PAGE}: /english/1 must NOT have additional properties "color"`],
  )
})

test('an English word written as a bare string is refused by the schema', () => {
  assert.deepEqual(
    checkWith(
      editPage(THURSDAY_PAGE, page => {
        page.english.push('Thu')
      }),
    ),
    [`${THURSDAY_PAGE}: /english/1 must be object`],
  )
})

test('a word added on a page: its entry id, rank and alias are accepted', () => {
  assert.deepEqual(
    checkWith(files => {
      const page = JSON.parse(files['cantonese/星期四_noun_ppppppp3.json'])
      page.english.push({ id: 'ddddddd1', word: 'Friday' })
      files['cantonese/星期四_noun_ppppppp3.json'] = JSON.stringify(page, null, 2) + '\n'
      const lookup = JSON.parse(files['pages-by-id.json'])
      lookup.ddddddd1 = 'ppppppp3'
      files['pages-by-id.json'] = JSON.stringify(lookup, null, 2) + '\n'
      const freq = JSON.parse(files['frequency.json'])
      freq.rows.ddddddd1 = { meaningShare: 100, share: 100, order: 1 }
      freq.words.Friday = 950
      files['frequency.json'] = JSON.stringify(freq, null, 2) + '\n'
      files['aliases.json'] = JSON.stringify({ Thursday: ['thursdays'], Friday: ['fridays'] }, null, 2) + '\n'
    }),
    [],
  )
})

/** Parses the cab page, lets `edit` change its sentences, writes it back. */
function editCabPageSentences(edit: (sentences: any[]) => void): (files: Record<string, string>) => void {
  return files => {
    const page = JSON.parse(files[CAB_PAGE])
    edit(page.exampleSentences)
    files[CAB_PAGE] = JSON.stringify(page, null, 2) + '\n'
  }
}

test('an example sentence with no id', () => {
  const errors = checkWith(editCabPageSentences(sentences => delete sentences[0].id))
  assert.deepEqual(errors, [`${CAB_PAGE}: /exampleSentences/0 must have required property 'id'`])
})

test('an example sentence id of the wrong shape', () => {
  const errors = checkWith(editCabPageSentences(sentences => (sentences[0].id = 'BAD')))
  assert.deepEqual(errors, [`${CAB_PAGE}: /exampleSentences/0/id must match pattern "^[a-z0-9]{8}$"`])
})

test('two example sentences with one id on a page', () => {
  const errors = checkWith(
    editCabPageSentences(sentences => sentences.push({ id: 'sssssss1', corpus: 'tatoeba', line: '1792543' })),
  )
  assert.deepEqual(errors, [`${CAB_PAGE}: example sentence id "sssssss1" is already used in ${CAB_PAGE}`])
})

test('the same example sentence id on two pages', () => {
  const errors = checkWith(files => {
    const page = JSON.parse(files[THURSDAY_PAGE])
    page.exampleSentences.push({ id: 'sssssss1', corpus: 'tatoeba', line: '1792543' })
    files[THURSDAY_PAGE] = JSON.stringify(page, null, 2) + '\n'
  })
  // Pages are checked in path order, and 星期四 sorts before 的士.
  assert.deepEqual(errors, [`${CAB_PAGE}: example sentence id "sssssss1" is already used in ${THURSDAY_PAGE}`])
})

/** Parses CAB_PAGE_2, lets `edit` change it, and writes it back. */
function editPage2(edit: (page: any) => void): (files: Record<string, string>) => void {
  return files => {
    const page = JSON.parse(files[CAB_PAGE_2])
    edit(page)
    files[CAB_PAGE_2] = JSON.stringify(page, null, 2) + '\n'
  }
}

test('a page with a Cantonese part of speech and variants', () => {
  assert.deepEqual(
    checkWith(
      editPage2(page => {
        page.cantonesePartOfSpeech = 'noun'
        page.variants = ['車頭X']
      }),
    ),
    [],
  )
})

/** 車頭 as a noun counted with these page ids; 的士's page is made a measure word when `measure` is. */
const counted = (classifiers: string[], { measure = true, type = 'noun' } = {}) =>
  checkWith(files => {
    editPage2(page => Object.assign(page, { cantonesePartOfSpeech: type, classifiers }))(files)
    if (measure)
      files[CAB_PAGE] =
        JSON.stringify({ ...JSON.parse(files[CAB_PAGE]!), cantonesePartOfSpeech: 'measure word' }, null, 2) + '\n'
  })

test('a noun lists the pages of its measure words', () => {
  assert.deepEqual(counted(['ppppppp1']), [])
})

test('classifiers that are not measure word pages, or are on a page that is no noun', () => {
  assert.deepEqual(counted(['ppppppp1'], { measure: false }), [
    `${CAB_PAGE_2}: classifier ppppppp1 (的士) is not a measure word page`,
  ])
  assert.deepEqual(counted(['zzzzzzz9']), [`${CAB_PAGE_2}: classifier zzzzzzz9 is not a page id`])
  for (const type of ['verb', 'name', 'measure word'])
    assert.deepEqual(counted(['ppppppp1'], { type }), [
      `${CAB_PAGE_2}: only a noun (cantonesePartOfSpeech) has classifiers`,
    ])
})

test('the English of a noun with each classifier, for its own classifiers, in any order', () => {
  const english = (classifiers: string[] | undefined, classifierEnglish: object) =>
    checkWith(files => {
      editPage2(page =>
        Object.assign(page, {
          cantonesePartOfSpeech: 'noun',
          ...(classifiers ? { classifiers } : {}),
          classifierEnglish,
        }),
      )(files)
      const measure = JSON.parse(files[CAB_PAGE]!)
      files[CAB_PAGE] = JSON.stringify({ ...measure, cantonesePartOfSpeech: 'measure word' }, null, 2) + '\n'
    })
  assert.deepEqual(english(['ppppppp1'], { ppppppp1: 'a pair of shoes' }), [])
  assert.deepEqual(english(['ppppppp1'], { ppppppp9: 'one shoe' }), [
    `${CAB_PAGE_2}: classifierEnglish ppppppp9 is not one of the page's classifiers`,
  ])
  assert.deepEqual(english(undefined, { ppppppp1: 'one shoe' }), [
    `${CAB_PAGE_2}: classifierEnglish ppppppp1 is not one of the page's classifiers`,
  ])
  // The formatter sorts them by id, whatever the list's order. (No page has the other id, which is said of the list alone.)
  assert.deepEqual(english(['ppppppp9', 'ppppppp1'], { ppppppp1: 'one shoe', ppppppp9: 'a pair of shoes' }), [
    `${CAB_PAGE_2}: classifier ppppppp9 is not a page id`,
  ])
  assert.deepEqual(english(['ppppppp1'], {}), [
    `${CAB_PAGE_2}: /classifierEnglish must NOT have fewer than 1 properties`,
  ])
  assert.equal(english(['ppppppp1'], { ppppppp1: ' one shoe' }).length, 1)
})

test('an empty classifiers list, and one that repeats a page', () => {
  assert.deepEqual(counted([]), [`${CAB_PAGE_2}: /classifiers must NOT have fewer than 1 items`])
  const repeated = counted(['ppppppp1', 'ppppppp1'])
  assert.equal(repeated.length, 1)
  assert.match(repeated[0]!, /: \/classifiers must NOT have duplicate items/u)
})

test('a page with a Cantonese part of speech outside the allowed list', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.cantonesePartOfSpeech = 't'))), [
    `${CAB_PAGE_2}: /cantonesePartOfSpeech must be equal to one of the allowed values: noun, verb, adjective, adverb, pronoun, conjunction, preposition, measure word, particle, sentence-final particle, interjection, sound word, time word, place word, direction word, numeral, idiom, fixed expression, non-predicate adjective, descriptive word, prefix, suffix, abbreviation, name`,
  ])
})

test('a page with a repeated variant', () => {
  // Ajv names the two positions in an order that depends on how the schema is written, so only that is left open.
  const errors = checkWith(editPage2(page => (page.variants = ['車頭X', '車頭X'])))
  assert.equal(errors.length, 1)
  assert.match(
    errors[0]!,
    /^cantonese\/車頭_noun_ppppppp2\.json: \/variants must NOT have duplicate items \(items ## [01] and [01] are identical\)$/u,
  )
})

test('a page with an empty variants list', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.variants = []))), [
    `${CAB_PAGE_2}: /variants must NOT have fewer than 1 items`,
  ])
})

test('a page whose variant is its own word', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.variants = ['車頭']))), [
    `${CAB_PAGE_2}: variant "車頭" is the page's own word`,
  ])
})

test('a page whose variant has spaces around it', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.variants = [' 車頭']))), [
    `${CAB_PAGE_2}: /variants/0 must match pattern "^\\S(?:.*\\S)?$"`,
  ])
})

test('a page with another reading', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.otherReadings = ['ce1 tau2']))), [])
})

test('a page with an empty list of other readings', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.otherReadings = []))), [
    `${CAB_PAGE_2}: /otherReadings must NOT have fewer than 1 items`,
  ])
})

test('a page that lists one other reading twice', () => {
  const errors = checkWith(editPage2(page => (page.otherReadings = ['ce1 tau2', 'ce1 tau2'])))
  assert.equal(errors.length, 1)
  assert.match(errors[0]!, /\/otherReadings must NOT have duplicate items/u)
})

test('a page whose other reading is its own reading', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.otherReadings = ['ce1 tau4']))), [
    `${CAB_PAGE_2}: other reading "ce1 tau4" is the page's own reading`,
  ])
})

test('two readings in one string', () => {
  const errors = checkWith(editPage2(page => (page.otherReadings = ['ce1 tau2 / ce1 tau3'])))
  assert.equal(errors.length, 1)
  assert.match(errors[0]!, /\/otherReadings\/0 must match pattern/u)
})

test('another reading that is not Cantonese', () => {
  assert.deepEqual(checkWith(editPage2(page => (page.otherReadings = ['ce1 xxx9']))), [
    `${CAB_PAGE_2}: other reading "ce1 xxx9" has "xxx9", which is not a Cantonese syllable (syllables.txt) nor in "車頭"`,
  ])
})

test('another reading without the slot its pattern has', () => {
  const errors = checkWith(editPage2(page => Object.assign(page, { otherReadings: ['ce1 … tau2'] })))
  assert.deepEqual(errors, [
    `${CAB_PAGE_2}: other reading "ce1 … tau2": the reading has 1 "…" and the headword 0: put one in the reading where the headword has it`,
  ])
})

const AA_PAGE = 'cantonese/啊_ppppppp9.json'

/** The valid fixture plus a page with no English word (啊 aa3), with `edit` applied to it and its lookup line added. */
function withNoEnglishPage(
  edit: (page: any) => void = () => {},
  path = AA_PAGE,
): (files: Record<string, string>) => void {
  return files => {
    const page = {
      id: 'ppppppp9',
      traditional: '啊',
      partOfSpeech: null,
      jyutping: 'aa3',
      cantonesePartOfSpeech: 'sentence-final particle',
      meaning: 'softens a question',
      english: [{ word: null }],
      exampleSentences: [],
    }
    edit(page)
    files[path] = JSON.stringify(page, null, 2) + '\n'
    const lookup = JSON.parse(files['pages-by-id.json'])
    lookup.ppppppp9 = 'ppppppp9'
    files['pages-by-id.json'] = JSON.stringify(lookup, null, 2) + '\n'
  }
}

test('a page with no English word and no English part of speech, named without one', () => {
  assert.deepEqual(checkWith(withNoEnglishPage()), [])
})

test('a page with no English word but an English part of speech', () => {
  assert.deepEqual(
    checkWith(withNoEnglishPage(page => (page.partOfSpeech = 'intj'), 'cantonese/啊_intj_ppppppp9.json')),
    [
      `cantonese/啊_intj_ppppppp9.json: partOfSpeech is the English word's, so it must be null exactly when no English entry has a word`,
    ],
  )
})

test('a page with an English word but no English part of speech', () => {
  assert.deepEqual(checkWith(withNoEnglishPage(page => (page.english[0].word = 'ah'))), [
    `${AA_PAGE}: partOfSpeech is the English word's, so it must be null exactly when no English entry has a word`,
  ])
})

test('a page mixing an English word and an entry with none', () => {
  const mixed = withNoEnglishPage(page => {
    page.partOfSpeech = 'intj'
    page.english.push({ word: 'ah' })
  }, 'cantonese/啊_intj_ppppppp9.json')
  assert.deepEqual(checkWith(mixed), [
    `cantonese/啊_intj_ppppppp9.json: partOfSpeech is the English word's, so it must be null exactly when no English entry has a word`,
  ])
})

test('a page with no English part of speech named with one', () => {
  assert.deepEqual(checkWith(withNoEnglishPage(() => {}, 'cantonese/啊_null_ppppppp9.json')), [
    `cantonese/啊_null_ppppppp9.json: file name does not match 啊 ppppppp9 (expected ${AA_PAGE})`,
  ])
})

test('pagePath leaves the part of speech out of a page that has none', () => {
  assert.equal(pagePath('啊', null, 'ppppppp9'), AA_PAGE)
})

test('a page with no English word and two meanings', () => {
  assert.deepEqual(checkWith(withNoEnglishPage(page => page.english.push({ word: null }))), [
    `${AA_PAGE}: a page with no English word has one entry; give each other meaning a page of its own`,
  ])
})

test('unknownSyllables: words that are neither a known syllable nor in the text, each once', () => {
  const known = new Set(['bei2', 'cim1', 'gwo3', 'jeng4', 'ngaan5', 'seoi2', 'sik1'])
  assert.deepEqual(unknownSyllables('bei2 one2 cim1 one2', '俾One2Free簽', known), ['one2'])
  assert.deepEqual(unknownSyllables('jeng4 gwo3 b1', '贏過 B', known), ['b1'])
  // Another romanization, another case, a tone outside 1-6, a doubled tone, a dropped tone, an accent, glued words.
  for (const word of ['sui2', 'Sui2', 'Seoi2', 'B1', 'sik7', 'si12', 'seoi', 'ngó5', 'seoi2s', 'jeng4gwo3'])
    assert.deepEqual(unknownSyllables(`ngaan5 ${word}`, '眼水', known), [word], word)
  // English and numbers kept as written are in the text they read.
  assert.deepEqual(unknownSyllables('OK，call CD 839 ３ seoi2。', '好OK，call部CD 839號３個水。', known), [])
})

test('a page reading with a syllable that is not Cantonese', () => {
  assert.deepEqual(
    checkWith(
      editPage(THURSDAY_PAGE, page => {
        page.jyutping = 'sing1 kei4 sui2'
      }),
    ),
    [
      `${THURSDAY_PAGE}: reading "sing1 kei4 sui2" has "sui2", which is not a Cantonese syllable (syllables.txt) nor in "星期四"`,
    ],
  )
})

test('a sentence reading with a syllable that is not Cantonese', () => {
  assert.deepEqual(
    checkWith(
      editResolved(CAB_PAGE, page => {
        page.exampleSentences[0].jyutping = 'ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 geot3 coeng4。'
      }),
    ),
    [
      `${CAB_PAGE}: sentence reading "ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 geot3 coeng4。" has "geot3", which is not a Cantonese syllable (syllables.txt) nor in "我哋叫咗部的士去機場。"`,
    ],
  )
})

test('English kept as written in a sentence reading is not a syllable', () => {
  assert.deepEqual(
    checkWith(
      editResolved(CAB_PAGE, page => {
        const sentence = page.exampleSentences[0]
        sentence.english = 'We called a cab, OK?'
        sentence.traditional = '我哋叫咗部的士，OK？'
        sentence.jyutping = 'ngo5 dei6 giu3 zo2 bou6 dik1 si2，OK？'
      }),
    ),
    [],
  )
})

test('syllables.txt missing', () => {
  assert.deepEqual(
    checkWith(files => {
      delete files['syllables.txt']
    }),
    ['syllables.txt: missing'],
  )
})

test('syllables.txt with a line that is not a toned syllable, and one out of order', () => {
  assert.deepEqual(
    checkWith(files => {
      files['syllables.txt'] = 'Sui2\nzzz1\n' + files['syllables.txt'].replace('aa2\n', 'aa2\naa2\n')
      // While the list is broken, no reading is judged against it.
      editPage(THURSDAY_PAGE, page => {
        page.jyutping = 'sing1 kei4 sui2'
      })(files)
    }),
    [
      'syllables.txt:1: "Sui2" is not a lowercase syllable with a tone digit 1-6',
      'syllables.txt:3: "aa1" is out of order or repeated (sort the file)',
      'syllables.txt:5: "aa2" is out of order or repeated (sort the file)',
    ],
  )
})

test('a sentence pointing at a corpus line that does not exist is refused', () => {
  assert.deepEqual(
    checkWith(editCabPageSentences(sentences => sentences.push({ id: 'sssssss2', corpus: 'tatoeba', line: '1' }))),
    [
      `${CAB_PAGE}: sentence sssssss2 points at tatoeba:1, which is no sentence a page can show (no such line in corpus/, or one with no reading or no translation)`,
    ],
  )
})

test('a sentence pointing at a corpus line from another source is that line', () => {
  assert.deepEqual(
    checkWith(
      editCabPageSentences(sentences => sentences.push({ id: 'sssssss2', corpus: 'tatoeba', line: '1792543' })),
    ),
    [],
  )
})

test('a sentence pointing at a Wiktionary line is that line', () => {
  assert.deepEqual(
    checkWith(
      editCabPageSentences(sentences => sentences.push({ id: 'sssssss2', corpus: 'wiktionary', line: 'b652307dc074' })),
    ),
    [],
  )
})

test('a sentence pointing at a Wikipedia line is that line', () => {
  assert.deepEqual(
    checkWith(
      editCabPageSentences(sentences => sentences.push({ id: 'sssssss2', corpus: 'wikipedia', line: '4f9dec3c4057' })),
    ),
    [],
  )
})

test("a cantohok line that is a corrected line's old text word for word is refused: that sentence is the corrected line", () => {
  assert.deepEqual(
    checkWith(files => {
      const stored = JSON.parse(files['corpus/commonvoice/08.jsonl'] as string)
      putLine(files, 'commonvoice', {
        ...stored,
        text: `${stored.text}囉`,
        sourceText: stored.text,
        jyutping: `${stored.jyutping} lo1`,
        jyutpingBy: 'contributor',
      })
      putLine(files, 'cantohok', {
        by: 'gpt-5.6-luna',
        english: [{ by: 'gpt-5.6-luna', text: 'Say it a few more times and they will change.' }],
        id: 'xxxxxxx1',
        jyutping: stored.jyutping,
        jyutpingBy: 'writer',
        text: stored.text,
      } as { id: string })
    }),
    [
      'corpus/cantohok line xxxxxxx1 is corpus/commonvoice line common_voice_yue_31865749 word for word: point at that line instead',
    ],
  )
})

test('a cantohok line that is another corpus line word for word is refused', () => {
  assert.deepEqual(
    checkWith(files =>
      putLine(files, 'cantohok', {
        by: 'gpt-5.6-luna',
        english: [{ by: 'gpt-5.6-luna', text: 'Where are my dragons?' }],
        id: 'xxxxxxx1',
        jyutping: 'ngo5 di1 lung4 hai2 bin1 dou6 aa3？',
        jyutpingBy: 'writer',
        text: '我啲龍喺邊度呀？',
      } as { id: string }),
    ),
    ['corpus/cantohok line xxxxxxx1 is corpus/tatoeba line 1792543 word for word: point at that line instead'],
  )
})

test('a cantohok line no page points at is accepted: a written sentence may sit in no box', () => {
  assert.deepEqual(
    checkWith(files =>
      putLine(files, 'cantohok', {
        by: 'gpt-5.6-luna',
        english: [{ by: 'gpt-5.6-luna', text: 'Nobody shows me.' }],
        id: 'orphan01',
        jyutping: 'mou5 jan4',
        jyutpingBy: 'writer',
        text: '冇人',
      } as { id: string }),
    ),
    [],
  )
})

test('a pointer at a line with no reading names what is wrong with it', () => {
  assert.deepEqual(
    checkWith(
      editCabPageSentences(sentences =>
        sentences.push({ id: 'sssssss2', corpus: 'hambaanglaang', line: '00057#0000' }),
      ),
    ),
    [
      `${CAB_PAGE}: sentence sssssss2 points at hambaanglaang:00057#0000, which is no sentence a page can show (no such line in corpus/, or one with no reading or no translation)`,
    ],
  )
})

test('a corpus line a person has checked says "checked": true, and no other value', () => {
  const checked = (source: 'tatoeba' | 'cantohok', id: string, value: unknown) =>
    checkWith(files => {
      const line = { ...getLine(files, source, id), id, checked: value }
      putLine(files, source, line)
    })
  assert.deepEqual(
    [
      checked('tatoeba', '1792543', true),
      checked('cantohok', 'sssssss1', true),
      checked('tatoeba', '1792543', false),
      checked('cantohok', 'sssssss1', 'yes'),
    ],
    [
      [],
      [],
      ['corpus/tatoeba/08.jsonl:1: /checked must be equal to constant'],
      ['corpus/cantohok/dc.jsonl:1: /checked must be equal to constant'],
    ],
  )
})

// A note may link to another page: `[label](pageId)`, the label the words a reader sees (the characters, and the
// jyutping as written). A reader of the note that draws no links shows the label alone (`notePlainText`).
const withCabNote = (note: string) =>
  checkWith(
    editCab(cab => {
      cab.rows[0].note = note
    }),
  )

test('a note may link to another page', () => {
  assert.deepEqual(withCabNote('For the front of a truck, see [車頭 ce1 tau4](ppppppp2).'), [])
  assert.deepEqual(withCabNote('A lone [ or ] is text, as in 方括號 [ ].'), [])
})

test('a note link must open another page that exists, and its words start with that page’s characters', () => {
  assert.deepEqual(withCabNote('See [車頭](zzzzzzzz).'), [
    `${CAB_PAGE}: note links a page that does not exist: zzzzzzzz`,
  ])
  assert.deepEqual(withCabNote('See [的士](ppppppp1).'), [`${CAB_PAGE}: note links its own page`])
  assert.deepEqual(withCabNote('See [星期四](ppppppp2).'), [
    `${CAB_PAGE}: note link "星期四" does not start with its page's characters (車頭)`,
  ])
})

test('a note with link code that is not a link', () => {
  for (const code of ['[車頭](ppppppp2', '[車頭](short)', 'a stray ](']) {
    const [problem] = withCabNote(`See ${code} here.`)
    assert.match(problem ?? '', /^cantonese\/的士_noun_ppppppp1\.json: note has broken link code near /u, code)
  }
})

test('the note rules read a note’s words, not its link code', () => {
  assert.deepEqual(withCabNote('Use [車頭 ce1 tau4](ppppppp2) for sense 2.'), [
    `${CAB_PAGE}: note points at a numbered sense ("sense 2")`,
  ])
  // An id of digits alone would read as a bracketed sense number ("(12345678)") if the code were read.
  assert.deepEqual(withCabNote('See [車頭](12345678).'), [
    `${CAB_PAGE}: note links a page that does not exist: 12345678`,
  ])
})
