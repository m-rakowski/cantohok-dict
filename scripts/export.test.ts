// Tests for export.ts: builds the fixture repo and checks the exact bytes of
// each exported file (CSV, JSONL, aliases CSV, Pleco text). Run with
// `pnpm run test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadValidRepo, toAliasesCsv, toCsv, toJsonl, toPleco } from './export.ts'
import { AI_WRITTEN_LINE } from './pleco-format.ts'
import { readResolvedPage, storeAllPages, storeResolvedPage, validFixture, writeTree } from './test-helpers.ts'

/** Changes the note on Thursday's page entry. */
function changeThursdayNote(files: Record<string, string>, from: string, to: string): void {
  const path = 'cantonese/星期四_noun_ppppppp3.json'
  files[path] = files[path].replace(from, to)
}

const repo = () => loadValidRepo(writeTree(storeAllPages(validFixture())))

test('loadValidRepo refuses an invalid repo', () => {
  const files = validFixture()
  files['cantonese/的士_noun_ppppppp1.json'] = '{ nope'
  assert.throws(() => loadValidRepo(writeTree(files)), /cantonese\/的士_noun_ppppppp1\.json: invalid JSON/)
})

test('toCsv: BOM, header, rank order, quoting', () => {
  assert.equal(
    toCsv(repo()),
    [
      '\u{FEFF}id,term,partOfSpeech,meaning,traditional,jyutping,register,note,exampleEnglish,exampleTraditional,exampleJyutping,exampleSource,basedOn,checked',
      'bbbbbbb1,Thursday,noun,day of the week,星期四,sing1 kei4 sei3,,This is the all-purpose word for Thursday.,,,,,,',
      'aaaaaaa1,cab,noun,taxi,的士,dik1 si2,,This is the all-purpose Cantonese noun for a taxi or cab.,We called a cab to the airport.,我哋叫咗部的士去機場。,ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 gei1 coeng4。,gpt-5.6-luna,,',
      'aaaaaaa2,cab,noun,taxi,車頭,ce1 tau4,slang,Use this colloquial term for the cab or front section of a truck.,,,,,,',
      '',
    ].join('\n'),
  )
})

// A page written from another dictionary credits it (CC BY-SA) in every download, so no copy loses the credit.
test('every export credits the dictionary a page was based on', () => {
  const files = validFixture()
  const path = 'cantonese/星期四_noun_ppppppp3.json'
  files[path] = files[path].replace(
    '"jyutping": "sing1 kei4 sei3"',
    '"jyutping": "sing1 kei4 sei3",\n  "basedOn": "cccanto"',
  )
  const based = loadValidRepo(writeTree(storeAllPages(files)))
  assert.equal(
    toCsv(based).split('\n')[1],
    'bbbbbbb1,Thursday,noun,day of the week,星期四,sing1 kei4 sei3,,This is the all-purpose word for Thursday.,,,,,cccanto,',
  )
  assert.equal(JSON.parse(toJsonl(based).split('\n')[0]).basedOn, 'cccanto')
  assert.equal(JSON.parse(toJsonl(repo()).split('\n')[0]).basedOn, undefined)
  assert.equal(
    toPleco(based).split('\n')[0],
    '\u{FEFF}Thursday\t\u{EAB2}星期四\u{EAB3}  sing¹ kei⁴ sei³  \u{EAB4}n.\u{EAB5}\u{EAB1}day of the week\u{EAB1}This is the all-purpose word for Thursday.\u{EAB1}' +
      AI_WRITTEN_LINE +
      '\u{EAB1}Adapted from CC-Canto',
  )
})

test('every export shows each reading of a page that has more than one, and Pleco still bolds the word in its sentence', () => {
  const files = storeAllPages(validFixture())
  const path = 'cantonese/的士_noun_ppppppp1.json'
  files[path] = files[path].replace(
    '"jyutping": "dik1 si2"',
    '"jyutping": "dik1 si2",\n  "otherReadings": ["dik1 si6"]',
  )
  const both = loadValidRepo(writeTree(files))
  const expected = [toCsv(repo()), toJsonl(repo()), toPleco(repo())]
  assert.deepEqual(
    [toCsv(both), toJsonl(both), toPleco(both)],
    [
      expected[0]!.replace(',的士,dik1 si2,', ',的士,dik1 si2 / dik1 si6,'),
      expected[1]!.replace('"jyutping":"dik1 si2"', '"jyutping":"dik1 si2 / dik1 si6"'),
      expected[2]!.replace('  dik¹ si²  ', '  dik¹ si² / dik¹ si⁶  '),
    ],
  )
})

test('toCsv quotes commas, quotes and newlines', () => {
  const files = validFixture()
  changeThursdayNote(files, '"This is the all-purpose word for Thursday."', '"Say \\"Thursday\\", then stop."')
  const csv = toCsv(loadValidRepo(writeTree(storeAllPages(files))))
  assert.match(csv, /,"Say ""Thursday"", then stop\.",/)
})

test('toCsv quotes a newline inside a note', () => {
  const files = validFixture()
  changeThursdayNote(files, '"This is the all-purpose word for Thursday."', '"Line one.\\nLine two."')
  const csv = toCsv(loadValidRepo(writeTree(storeAllPages(files))))
  assert.match(csv, /,"Line one\.\nLine two\.",/)
})

test('every export writes a note link as its words, not its code', () => {
  const files = validFixture()
  changeThursdayNote(
    files,
    '"This is the all-purpose word for Thursday."',
    '"The day after [的士 dik1 si2](ppppppp1) day."',
  )
  const loaded = loadValidRepo(writeTree(storeAllPages(files)))
  for (const text of [toCsv(loaded), toJsonl(loaded), toPleco(loaded)]) {
    assert.doesNotMatch(text, /ppppppp1\)/)
    assert.match(text, /The day after 的士 dik1 si2 day\./)
  }
})

test('toJsonl: one object per row with term, rank and shares', () => {
  const lines = toJsonl(repo())
    .trimEnd()
    .split('\n')
    .map(line => JSON.parse(line))
  assert.deepEqual(lines, [
    {
      id: 'bbbbbbb1',
      term: 'Thursday',
      rank: 900,
      partOfSpeech: 'noun',
      meaning: 'day of the week',
      meaningShare: 100,
      traditional: '星期四',
      jyutping: 'sing1 kei4 sei3',
      share: 100,
      note: 'This is the all-purpose word for Thursday.',
    },
    {
      id: 'aaaaaaa1',
      term: 'cab',
      rank: 2000,
      partOfSpeech: 'noun',
      meaning: 'taxi',
      meaningShare: 80,
      traditional: '的士',
      jyutping: 'dik1 si2',
      share: 70,
      note: 'This is the all-purpose Cantonese noun for a taxi or cab.',
      example: {
        english: 'We called a cab to the airport.',
        traditional: '我哋叫咗部的士去機場。',
        jyutping: 'ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 gei1 coeng4。',
        source: { by: 'gpt-5.6-luna' },
      },
    },
    {
      id: 'aaaaaaa2',
      term: 'cab',
      rank: 2000,
      partOfSpeech: 'noun',
      meaning: 'taxi',
      meaningShare: 80,
      traditional: '車頭',
      jyutping: 'ce1 tau4',
      share: 30,
      register: 'slang',
      note: 'Use this colloquial term for the cab or front section of a truck.',
    },
  ])
})

test('toAliasesCsv: BOM, header, one pair per line', () => {
  assert.equal(toAliasesCsv(repo()), '\u{FEFF}alias,term\nthursdays,Thursday\n')
})

// Our entries were written by AI; a word a person has checked says so (`checked`), and Pleco says it of every other word.
test('every export says which words a person has checked; Pleco marks the rest as written by AI', () => {
  const files = validFixture()
  const path = 'cantonese/星期四_noun_ppppppp3.json'
  const page = JSON.parse(files[path])
  page.checked = true
  files[path] = JSON.stringify(page, null, 2) + '\n'
  const checked = loadValidRepo(writeTree(storeAllPages(files)))
  const csv = toCsv(checked).split('\n')
  assert.equal(
    csv[0],
    '\u{FEFF}id,term,partOfSpeech,meaning,traditional,jyutping,register,note,exampleEnglish,exampleTraditional,exampleJyutping,exampleSource,basedOn,checked',
  )
  assert.equal(
    csv[1],
    'bbbbbbb1,Thursday,noun,day of the week,星期四,sing1 kei4 sei3,,This is the all-purpose word for Thursday.,,,,,,true',
  )
  assert.equal(
    csv[3],
    'aaaaaaa2,cab,noun,taxi,車頭,ce1 tau4,slang,Use this colloquial term for the cab or front section of a truck.,,,,,,',
  )
  const jsonl = toJsonl(checked).split('\n')
  assert.equal(JSON.parse(jsonl[0]).checked, true)
  assert.equal(Object.hasOwn(JSON.parse(jsonl[1]), 'checked'), false)
  const pleco = toPleco(checked).split('\n')
  assert.equal(
    pleco[0],
    '\u{FEFF}Thursday\t\u{EAB2}星期四\u{EAB3}  sing¹ kei⁴ sei³  \u{EAB4}n.\u{EAB5}\u{EAB1}day of the week\u{EAB1}This is the all-purpose word for Thursday.',
  )
  assert.equal(
    pleco[2],
    `cab\t\u{EAB2}車頭\u{EAB3}  ce¹ tau⁴  \u{EAB4}n., slang\u{EAB5}\u{EAB1}taxi\u{EAB1}Use this colloquial term for the cab or front section of a truck.\u{EAB1}${AI_WRITTEN_LINE}`,
  )
})

test('toPleco: BOM, one entry per row, Pleco line breaks and formatting', () => {
  const NL = '\u{EAB1}'
  const B = (s: string) => `\u{EAB2}${s}\u{EAB3}`
  const I = (s: string) => `\u{EAB4}${s}\u{EAB5}`
  assert.equal(
    toPleco(repo()),
    '\u{FEFF}' +
      [
        `Thursday\t${B('星期四')}  sing¹ kei⁴ sei³  ${I('n.')}${NL}day of the week${NL}This is the all-purpose word for Thursday.${NL}${AI_WRITTEN_LINE}`,
        `cab\t${B('的士')}  dik¹ si²  ${I('n.')}${NL}taxi${NL}This is the all-purpose Cantonese noun for a taxi or cab.${NL}${AI_WRITTEN_LINE}${NL}${NL}我哋叫咗部${B('的士')}去機場。${NL}ngo⁵ dei⁶ giu³ zo² bou⁶ ${B('dik¹ si²')} heoi³ gei¹ coeng⁴。${NL}${I('We called a cab to the airport.')}`,
        `cab\t${B('車頭')}  ce¹ tau⁴  ${I('n., slang')}${NL}taxi${NL}Use this colloquial term for the cab or front section of a truck.${NL}${AI_WRITTEN_LINE}`,
        '',
      ].join('\n'),
  )
})

test('toPleco flattens a tab inside a note to a space', () => {
  const files = validFixture()
  changeThursdayNote(
    files,
    '"This is the all-purpose word for Thursday."',
    '"This is the all-purpose\\tword for Thursday."',
  )
  const pleco = toPleco(loadValidRepo(writeTree(storeAllPages(files))))
  const thursdayLine = pleco.slice(1).split('\n')[0]
  assert.equal(thursdayLine.split('\t').length, 2, "the note's tab must not add a second tab to the line")
  assert.match(thursdayLine, /This is the all-purpose word for Thursday\./)
})

let sentenceCount = 0
/** A page sentence; each gets its own id (`ex00001`, …), which the exports must leave out. */
const ex = (english: string, traditional: string, jyutping: string) => ({
  id: `ex${String(++sentenceCount).padStart(6, '0')}`,
  english,
  traditional,
  jyutping,
  source: { by: 'gpt-5.6-luna' },
})
/** A sentence as the exports print it: its text, never its id. */
const shown = (english: string, traditional: string, jyutping: string) => ({
  english,
  traditional,
  jyutping,
  source: { by: 'gpt-5.6-luna' },
})

/**
 * A fixture whose pages hold entries an editor added (no id), a second page for the
 * same word, and a frequency `order` that disagrees with the order the page files
 * sort in. Only an export that follows the pages and their orders gets all of it right.
 */
function pagesFixture(): Record<string, string> {
  const files = validFixture()
  const write = (path: string, value: unknown) => (files[path] = JSON.stringify(value, null, 2) + '\n')
  const thursday = JSON.parse(files['cantonese/星期四_noun_ppppppp3.json'])
  thursday.exampleSentences = [ex('See you on Thursday.', '星期四見。', 'sing1 kei4 sei3 gin3。')]
  write('cantonese/星期四_noun_ppppppp3.json', thursday)
  write('cantonese/星期四_noun_ppppppp4.json', {
    id: 'ppppppp4',
    partOfSpeech: 'noun',
    traditional: '星期四',
    jyutping: 'sing1 kei4 sei3',
    meaning: 'weekday name',
    register: 'written',
    note: 'Short for Thursday.',
    english: [{ word: 'Thurs' }, { word: 'Thursday' }],
    exampleSentences: [
      ex('Thurs and Thursday are the same day.', '星期四就係週四。', 'sing1 kei4 sei3 zau6 hai6 zau1 sei3。'),
      ex('Thursday is busy.', '星期四好忙。', 'sing1 kei4 sei3 hou2 mong4。'),
    ],
  })
  write('cantonese/週四_noun_ppppppp0.json', {
    id: 'ppppppp0',
    partOfSpeech: 'noun',
    traditional: '週四',
    jyutping: 'zau1 sei3',
    meaning: 'fourth weekday',
    note: 'Used in writing.',
    english: [{ word: 'Thursday' }],
    exampleSentences: [],
  })
  const lookup = JSON.parse(files['pages-by-id.json'])
  lookup.ppppppp0 = 'ppppppp0'
  lookup.ppppppp4 = 'ppppppp4'
  write('pages-by-id.json', lookup)
  const freq = JSON.parse(files['frequency.json'])
  freq.rows.aaaaaaa1.order = 1
  freq.rows.aaaaaaa2.order = 0
  write('frequency.json', freq)
  return files
}

const pagesRepo = () => loadValidRepo(writeTree(storeAllPages(pagesFixture())))

test('toJsonl reads the pages: order, id-less entries, fallbacks and the page text on every word', () => {
  const lines = toJsonl(pagesRepo())
    .trimEnd()
    .split('\n')
    .map(line => JSON.parse(line))
  const thursday = { term: 'Thursday', rank: 900, partOfSpeech: 'noun' }
  assert.deepEqual(lines, [
    {
      // frequency order 0 comes before order 1, whatever the file order
      id: 'bbbbbbb1',
      ...thursday,
      meaning: 'day of the week',
      meaningShare: 100,
      traditional: '星期四',
      jyutping: 'sing1 kei4 sei3',
      share: 100,
      note: 'This is the all-purpose word for Thursday.',
      example: shown('See you on Thursday.', '星期四見。', 'sing1 kei4 sei3 gin3。'),
    },
    {
      // no order: sorted by page id (ppppppp0 before ppppppp3); composite id, zero shares
      id: 'ppppppp0:Thursday',
      ...thursday,
      meaning: 'fourth weekday',
      meaningShare: 0,
      traditional: '週四',
      jyutping: 'zau1 sei3',
      share: 0,
      note: 'Used in writing.',
    },
    {
      // the second word of a page: the page's register, note and first sentence, as its first word has them
      id: 'ppppppp4:Thursday',
      ...thursday,
      meaning: 'weekday name',
      meaningShare: 0,
      traditional: '星期四',
      jyutping: 'sing1 kei4 sei3',
      share: 0,
      register: 'written',
      note: 'Short for Thursday.',
      example: shown(
        'Thurs and Thursday are the same day.',
        '星期四就係週四。',
        'sing1 kei4 sei3 zau6 hai6 zau1 sei3。',
      ),
    },
    {
      id: 'aaaaaaa2',
      term: 'cab',
      rank: 2000,
      partOfSpeech: 'noun',
      meaning: 'taxi',
      meaningShare: 80,
      traditional: '車頭',
      jyutping: 'ce1 tau4',
      share: 30,
      register: 'slang',
      note: 'Use this colloquial term for the cab or front section of a truck.',
    },
    {
      id: 'aaaaaaa1',
      term: 'cab',
      rank: 2000,
      partOfSpeech: 'noun',
      meaning: 'taxi',
      meaningShare: 80,
      traditional: '的士',
      jyutping: 'dik1 si2',
      share: 70,
      note: 'This is the all-purpose Cantonese noun for a taxi or cab.',
      example: shown(
        'We called a cab to the airport.',
        '我哋叫咗部的士去機場。',
        'ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 gei1 coeng4。',
      ),
    },
    {
      // a word with no rank sorts after every ranked word, and has no rank field
      id: 'ppppppp4:Thurs',
      term: 'Thurs',
      partOfSpeech: 'noun',
      meaning: 'weekday name',
      meaningShare: 0,
      traditional: '星期四',
      jyutping: 'sing1 kei4 sei3',
      share: 0,
      register: 'written',
      note: 'Short for Thursday.',
      example: shown(
        'Thurs and Thursday are the same day.',
        '星期四就係週四。',
        'sing1 kei4 sei3 zau6 hai6 zau1 sei3。',
      ),
    },
  ])
})

test('toCsv: id-less entries get composite ids, and the rows come out in the same order', () => {
  const ids = toCsv(pagesRepo())
    .split('\n')
    .slice(1, -1)
    .map(line => line.split(',')[0])
  assert.deepEqual(ids, [
    'bbbbbbb1',
    'ppppppp0:Thursday',
    'ppppppp4:Thursday',
    'aaaaaaa2',
    'aaaaaaa1',
    'ppppppp4:Thurs',
  ])
})

test('toPleco: an id-less entry is a line like any other', () => {
  const lines = toPleco(pagesRepo()).split('\n')
  assert.equal(lines.length, 7)
  assert.match(
    lines[1],
    /^Thursday\t\u{EAB2}週四\u{EAB3}  zau¹ sei³  \u{EAB4}n\.\u{EAB5}\u{EAB1}fourth weekday\u{EAB1}Used in writing\.\u{EAB1}Written by AI\. Not checked by a person yet\.$/u,
  )
})

test('toPleco shows every sentence of the entry, bolding the word only where the sentence contains it', () => {
  const NL = '\u{EAB1}'
  const B = (s: string) => `\u{EAB2}${s}\u{EAB3}`
  const I = (s: string) => `\u{EAB4}${s}\u{EAB5}`
  const files = validFixture()
  const path = 'cantonese/的士_noun_ppppppp1.json'
  const page = JSON.parse(files[path])
  page.exampleSentences.push(
    // 的士 twice: only the first is bolded, in the text and in the reading. Nothing says which
    // copy is the word (in 呢套戲好好睇 only the first 好 means "very"), and the first usually is.
    ex('Cab after cab went by.', '的士一架架的士過。', 'dik1 si2 jat1 gaa3 gaa3 dik1 si2 gwo3。'),
    // The same sounds as 的士 but not the word: nothing is bolded.
    ex('He just died.', '佢啱啱的死咗。', 'keoi5 ngaam1 ngaam1 dik1 si2 zo2。'),
    // The same sounds come first, the word second: the reading is bolded where the word is.
    ex('After he died, a cab came.', '的死咗之後嚟咗架的士。', 'dik1 si2 zo2 zi1 hau6 lai4 zo2 gaa3 dik1 si2。'),
  )
  files[path] = JSON.stringify(page, null, 2) + '\n'
  const cab = toPleco(loadValidRepo(writeTree(storeAllPages(files))))
    .split('\n')
    .find(line => line.startsWith(`cab\t${B('的士')}`))
  assert.equal(
    cab,
    `cab\t${B('的士')}  dik¹ si²  ${I('n.')}${NL}taxi${NL}This is the all-purpose Cantonese noun for a taxi or cab.${NL}${AI_WRITTEN_LINE}` +
      `${NL}${NL}我哋叫咗部${B('的士')}去機場。${NL}ngo⁵ dei⁶ giu³ zo² bou⁶ ${B('dik¹ si²')} heoi³ gei¹ coeng⁴。${NL}${I('We called a cab to the airport.')}` +
      `${NL}${NL}${B('的士')}一架架的士過。${NL}${B('dik¹ si²')} jat¹ gaa³ gaa³ dik¹ si² gwo³。${NL}${I('Cab after cab went by.')}` +
      `${NL}${NL}佢啱啱的死咗。${NL}keoi⁵ ngaam¹ ngaam¹ dik¹ si² zo²。${NL}${I('He just died.')}` +
      `${NL}${NL}的死咗之後嚟咗架${B('的士')}。${NL}dik¹ si² zo² zi¹ hau⁶ lai⁴ zo² gaa³ ${B('dik¹ si²')}。${NL}${I('After he died, a cab came.')}`,
  )
})

test('toCsv shows the first sentence of the page on every row of the page', () => {
  const files = validFixture()
  const path = 'cantonese/的士_noun_ppppppp1.json'
  const page = JSON.parse(files[path])
  const [first] = page.exampleSentences
  const other = {
    id: 'sssssss2',
    english: 'The Cabbage was cheap.',
    traditional: '椰菜好平。',
    jyutping: 'je4 coi3 hou2 peng4',
    source: { by: 'contributor' },
  }
  page.exampleSentences = [first, other]
  page.english.push({ word: 'off' })
  files[path] = JSON.stringify(page, null, 2) + '\n'
  const rows = toCsv(loadValidRepo(writeTree(storeAllPages(files)))).split('\n')
  const cab = rows.find(line => line.startsWith('aaaaaaa1,'))
  assert.equal(
    cab,
    'aaaaaaa1,cab,noun,taxi,的士,dik1 si2,,This is the all-purpose Cantonese noun for a taxi or cab.,We called a cab to the airport.,我哋叫咗部的士去機場。,ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 gei1 coeng4。,gpt-5.6-luna,,',
  )
  const off = rows.find(line => line.startsWith('ppppppp1:off,'))
  // The page's second word: the same meaning, note and sentence, under its own id and word.
  assert.equal(off, cab!.replace('aaaaaaa1,cab,', 'ppppppp1:off,off,'))
})

test("the exports name a copied sentence's corpus line, and who wrote its English", () => {
  const files = validFixture()
  const path = 'cantonese/的士_noun_ppppppp1.json'
  const page = JSON.parse(files[path])
  page.exampleSentences[0] = { id: 'sssssss1', corpus: 'hkcancor', line: '5a5bd02187dbff6a' }
  files[path] = JSON.stringify(page, null, 2) + '\n'
  const copied = loadValidRepo(writeTree(storeAllPages(files)))
  const cab = toCsv(copied)
    .split('\n')
    .find(line => line.startsWith('aaaaaaa1,'))
  assert.ok(cab?.endsWith(',hkcancor 5a5bd02187dbff6a; English by gpt-5.6-luna,,'), cab)
  const row = toJsonl(copied)
    .split('\n')
    .map(line => (line ? JSON.parse(line) : null))
    .find(line => line?.id === 'aaaaaaa1')
  assert.deepEqual(row.example.source, { corpus: 'hkcancor', line: '5a5bd02187dbff6a', englishBy: 'gpt-5.6-luna' })
})

test("the csv names who rewrote a written sentence's English", () => {
  const files = validFixture()
  const path = 'cantonese/的士_noun_ppppppp1.json'
  const page = readResolvedPage(files, path)
  page.exampleSentences[0].source = { by: 'gpt-5.6-luna', englishBy: 'claude-opus-5.5' }
  storeResolvedPage(files, path, page)
  const cab = toCsv(loadValidRepo(writeTree(storeAllPages(files))))
    .split('\n')
    .find(line => line.startsWith('aaaaaaa1,'))
  assert.ok(cab?.endsWith(',gpt-5.6-luna; English by claude-opus-5.5,,'), cab)
})

test('the English exports leave out an entry with no English word', () => {
  const files = validFixture()
  files['cantonese/啊_ppppppp9.json'] =
    JSON.stringify(
      {
        id: 'ppppppp9',
        traditional: '啊',
        partOfSpeech: null,
        jyutping: 'aa3',
        meaning: 'softens a question',
        english: [{ word: null }],
        exampleSentences: [],
      },
      null,
      2,
    ) + '\n'
  const lookup = JSON.parse(files['pages-by-id.json'])
  lookup.ppppppp9 = 'ppppppp9'
  files['pages-by-id.json'] = JSON.stringify(lookup, null, 2) + '\n'
  const withPage = loadValidRepo(writeTree(storeAllPages(files)))
  assert.equal(toCsv(withPage), toCsv(repo()))
  assert.equal(toJsonl(withPage), toJsonl(repo()))
  assert.equal(toPleco(withPage), toPleco(repo()))
})

test('toPleco bolds the first run that sounds like the word when characters and syllables do not line up', () => {
  const B = (s: string) => `\u{EAB2}${s}\u{EAB3}`
  const files = validFixture()
  const path = 'cantonese/的士_noun_ppppppp1.json'
  const page = JSON.parse(files[path])
  // "Uber" is read as two syllables: 4 Chinese characters, 6 syllables, so positions cannot be lined up.
  page.exampleSentences = [ex('I took an Uber taxi.', '我搭Uber的士。', 'ngo5 daap3 jau1 baa4 dik1 si2。')]
  files[path] = JSON.stringify(page, null, 2) + '\n'
  const cab = toPleco(loadValidRepo(writeTree(storeAllPages(files))))
    .split('\n')
    .find(line => line.startsWith(`cab\t${B('的士')}`))
  assert.ok(cab?.includes(`我搭Uber${B('的士')}。\u{EAB1}ngo⁵ daap³ jau¹ baa⁴ ${B('dik¹ si²')}。\u{EAB1}`), cab)
})
