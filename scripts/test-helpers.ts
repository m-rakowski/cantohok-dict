// Test-only helpers shared by check.test.ts, export.test.ts and
// new-id.test.ts: writeTree turns an in-memory set of files into a real
// temporary folder, and validFixture is a tiny three-page dictionary that
// passes every check, for tests to break one thing at a time. Nothing here
// runs on its own — `pnpm run test` runs it as part of the test files that
// import it.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { canonicalLine, lineFile, type CorpusSource } from './corpus.ts'
import { readCorpusIndex, resolvePage, toPointerPage, type PointerPage } from './sentences.ts'

const SYLLABLES = readFileSync(join(import.meta.dirname, '..', 'syllables.txt'), 'utf8')

/** Writes files (repo-relative path → contents) into a fresh temp dir; returns the dir. */
export function writeTree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'cantohok-dict-'))
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), contents)
  }
  return root
}

/** A three-page repo (two English words, cab and Thursday) with one corpus sentence per source, that passes every check. Tests change one thing each. */
export function validFixture(): Record<string, string> {
  return {
    'cantonese/的士_noun_ppppppp1.json': `{
  "id": "ppppppp1",
  "partOfSpeech": "noun",
  "meaning": "taxi",
  "english": [{ "id": "aaaaaaa1", "word": "cab" }],
  "traditional": "的士",
  "jyutping": "dik1 si2",
  "note": "This is the all-purpose Cantonese noun for a taxi or cab.",
  "exampleSentences": [{ "id": "sssssss1", "corpus": "cantohok", "line": "sssssss1" }]
}
`,
    'cantonese/車頭_noun_ppppppp2.json': `{
  "id": "ppppppp2",
  "partOfSpeech": "noun",
  "meaning": "taxi",
  "english": [{ "id": "aaaaaaa2", "word": "cab" }],
  "traditional": "車頭",
  "jyutping": "ce1 tau4",
  "register": "slang",
  "note": "Use this colloquial term for the cab or front section of a truck.",
  "exampleSentences": []
}
`,
    'cantonese/星期四_noun_ppppppp3.json': `{
  "id": "ppppppp3",
  "partOfSpeech": "noun",
  "meaning": "day of the week",
  "english": [{ "id": "bbbbbbb1", "word": "Thursday" }],
  "traditional": "星期四",
  "jyutping": "sing1 kei4 sei3",
  "note": "This is the all-purpose word for Thursday.",
  "exampleSentences": []
}
`,
    'pages-by-id.json': `{
  "aaaaaaa1": "ppppppp1",
  "aaaaaaa2": "ppppppp2",
  "bbbbbbb1": "ppppppp3",
  "ppppppp1": "ppppppp1",
  "ppppppp2": "ppppppp2",
  "ppppppp3": "ppppppp3"
}
`,
    'frequency.json': `{
  "rows": {
    "aaaaaaa1": { "meaningShare": 80, "share": 70, "order": 0 },
    "aaaaaaa2": { "meaningShare": 80, "share": 30, "order": 1 },
    "bbbbbbb1": { "meaningShare": 100, "share": 100, "order": 0 }
  },
  "words": { "Thursday": 900, "cab": 2000 }
}
`,
    'aliases.json': `{ "Thursday": ["thursdays"] }
`,
    // The repo's own list, so a test page may read any real syllable.
    'syllables.txt': SYLLABLES,
    // Two photos in display order, the larger id first, so a formatter that sorted arrays would show here.
    'pictures.json': `{
  "ppppppp1": [
    { "author": "Jane Doe", "commons": 67890, "license": "CC BY-SA 4.0" },
    { "commons": 12345, "license": "CC0" }
  ]
}
`,
    'corpus/tatoeba/LICENSE': 'license text\n',
    'corpus/tatoeba/08.jsonl':
      '{"author":null,"english":[{"by":"sadhen","id":1787898,"text":"Where are my dragons?"}],"id":"1792543","jyutping":"ngo5 di1 lung4 hai2 bin1 dou6 aa3？","jyutpingBy":"picker","text":"我啲龍喺邊度呀？"}\n',
    'corpus/hkcancor/LICENSE': 'license text\n',
    'corpus/hkcancor/49.jsonl':
      '{"english":[{"by":"machine","text":"But your lipstick is a bit light; slightly darker would be fine."}],"id":"5a5bd02187dbff6a","jyutping":"daan6 hai6 go3，nei5 go3 seon4 gou1 bei2 gaau3 cin2 sik1，sam1 et1 et1 siu2 siu2，ngo5 gok3 dak1 ho2 ji5。","jyutpingBy":"corpus","text":"但係個，你個唇膏比較淺色，深et1et1少少，我覺得可以。","words":[{"jyutping":"daan6 hai6","pos":"c","text":"但係"},{"jyutping":"go3","pos":"q","text":"個"},{"jyutping":"nei5","pos":"r","text":"你"},{"jyutping":"go3","pos":"q","text":"個"},{"jyutping":"seon4 gou1","pos":"n","text":"唇膏"},{"jyutping":"bei2 gaau3","pos":"v","text":"比較"},{"jyutping":"cin2 sik1","pos":"a","text":"淺色"},{"jyutping":"sam1","pos":"a","text":"深"},{"jyutping":"et1 et1","pos":"z","text":"et1et1"},{"jyutping":"siu2 siu2","pos":"m","text":"少少"},{"jyutping":"ngo5","pos":"r","text":"我"},{"jyutping":"gok3 dak1","pos":"v","text":"覺得"},{"jyutping":"ho2 ji5","pos":"vu","text":"可以"}]}\n',
    'corpus/hambaanglaang/LICENSE': 'license text\n',
    'corpus/hambaanglaang/0a.jsonl':
      '{"author":"939","english":[{"by":"word by word","text":"twelve / o\'clock / before / check / out / (particle)"}],"id":"00057#0000","jyutping":"sap6 ji6 dim2 zung1 cin4 cek1 au1 gaa3。","jyutpingBy":"corpus","text":"十二點鐘前checkout㗎。","title":"Lv1《生活謊言》","url":"https://hambaanglaang.hk/all-levels/","words":[{"jyutping":"sap6-ji6","text":"十二"},{"jyutping":"dim2-zung1","text":"點鐘"},{"jyutping":"cin4","text":"前"},{"jyutping":"cek1","text":"check"},{"jyutping":"au1","text":"out"},{"jyutping":"gaa3","text":"㗎"}]}\n',
    'corpus/cantohok/LICENSE': 'license text\n',
    'corpus/cantohok/dc.jsonl':
      '{"by":"gpt-5.6-luna","english":[{"by":"gpt-5.6-luna","text":"We called a cab to the airport."}],"id":"sssssss1","jyutping":"ngo5 dei6 giu3 zo2 bou6 dik1 si2 heoi3 gei1 coeng4。","jyutpingBy":"writer","text":"我哋叫咗部的士去機場。"}\n',
    'corpus/commonvoice/LICENSE': 'license text\n',
    'corpus/commonvoice/08.jsonl':
      '{"english":[{"by":"machine","text":"Actually, repeating it a few more times will make them change."}],"id":"common_voice_yue_31865749","jyutping":"kei4 sat6 gong2 do1 gei2 ci3，zau6 wui5 ling6 dou3 deoi3 fong1 goi2 bin3","jyutpingBy":"tojyutping","text":"其實講多幾次，就會令到對方改變"}\n',
    'corpus/wiktionary/LICENSE': 'license text\n',
    'corpus/wiktionary/52.jsonl':
      '{"english":[{"by":"wiktionary","text":"to take a taxi to the airport"}],"id":"b652307dc074","jyutping":"daap3 dik1 si2 heoi3 gei1 coeng4.","jyutpingBy":"corpus","pages":["的士"],"text":"搭的士去機場。"}\n',
    'corpus/wikipedia/LICENSE': 'license text\n',
    'corpus/wikipedia/51.jsonl':
      '{"english":[{"by":"claude-sonnet-5.5","text":"He has a younger brother."}],"id":"4f9dec3c4057","jyutping":"keoi5 jau5 go3 sai3 lou2。","jyutpingBy":"entries","pages":["拿破崙"],"text":"佢有個細佬。"}\n',
  }
}

/** Writes a corpus line into `files`, in its file, in id order, replacing a line with its id. */
export function putLine(files: Record<string, string>, source: CorpusSource, line: { id: string }): void {
  const path = `corpus/${lineFile(source, line.id)}`
  const lines = (files[path] ?? '')
    .split('\n')
    .filter(Boolean)
    .filter(json => JSON.parse(json).id !== line.id)
  lines.push(canonicalLine(line))
  lines.sort((a, b) => (JSON.parse(a).id < JSON.parse(b).id ? -1 : 1))
  files[path] = `${lines.join('\n')}\n`
}

/** A line in `files`, parsed. */
export function getLine(files: Record<string, string>, source: CorpusSource, id: string): Record<string, unknown> {
  const json = (files[`corpus/${lineFile(source, id)}`] ?? '')
    .split('\n')
    .find(text => text && JSON.parse(text).id === id)
  if (!json) throw new Error(`no ${source} line ${id}`)
  return JSON.parse(json)
}

/** A page as it reads, with its sentences written out. */
export function readResolvedPage(files: Record<string, string>, path: string): any {
  return resolvePage(JSON.parse(files[path] as string) as PointerPage, readCorpusIndex(writeTree(files))).page
}

/**
 * Stores a page whose sentences are written out the way the dictionary does: pointers, new cantohok lines, and
 * changes to the lines its sentences point at. A sentence that is already a pointer is kept as it is.
 */
export function storeResolvedPage(files: Record<string, string>, path: string, page: any): void {
  const stored = files[path] === undefined ? undefined : (JSON.parse(files[path] as string) as PointerPage)
  let minted = 0
  const result = toPointerPage(
    page,
    readCorpusIndex(writeTree(files)),
    stored,
    () => `minted${String(++minted).padStart(2, '0')}`,
  )
  for (const line of result.newLines) putLine(files, 'cantohok', line)
  for (const change of result.changes) {
    const line = getLine(files, change.corpus, change.line) as { english: { by: string; text: string }[] }
    if (change.jyutping !== undefined) (line as { jyutping?: string }).jyutping = change.jyutping
    if (change.english) line.english = [change.english, ...line.english.slice(1)]
    putLine(files, change.corpus, line as unknown as { id: string })
  }
  files[path] = `${JSON.stringify(result.page, null, 2)}\n`
  dropReplacedLines(files, result.replaced)
}

/** Stores every page file in `files` whose sentences are written out as pointers (see storeResolvedPage). */
export function storeAllPages(files: Record<string, string>): Record<string, string> {
  for (const path of Object.keys(files)
    .filter(name => name.startsWith('cantonese/'))
    .sort())
    storeResolvedPage(files, path, JSON.parse(files[path] as string))
  return files
}

/**
 * Removes the cantohok lines among `replaced` (a rewritten sentence's old lines) that no page in `files` points at, as
 * the dictionary does when it stores a page. A line that was never replaced stays, shown or not.
 */
function dropReplacedLines(files: Record<string, string>, replaced: string[]): void {
  const gone = new Set(replaced.filter(key => key.startsWith('cantohok:')))
  if (gone.size === 0) return
  const shown = new Set<string>()
  for (const [path, text] of Object.entries(files)) {
    if (!path.startsWith('cantonese/')) continue
    let page: PointerPage
    try {
      page = JSON.parse(text) as PointerPage
    } catch {
      continue
    }
    for (const pointer of Array.isArray(page?.exampleSentences) ? page.exampleSentences : [])
      shown.add(`${pointer.corpus}:${pointer.line}`)
  }
  for (const path of Object.keys(files).filter(
    name => name.startsWith('corpus/cantohok/') && name.endsWith('.jsonl'),
  )) {
    const kept = (files[path] as string)
      .split('\n')
      .filter(
        json => json && (!gone.has(`cantohok:${JSON.parse(json).id}`) || shown.has(`cantohok:${JSON.parse(json).id}`)),
      )
    if (kept.length) files[path] = kept.map(json => `${json}\n`).join('')
    else delete files[path]
  }
}
