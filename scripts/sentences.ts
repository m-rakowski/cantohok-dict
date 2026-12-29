// No dependency beyond Node: the app that ships this dictionary imports this file without installing ours.
// A page shows a sentence by pointing at its corpus line: { id, corpus, line }. Every sentence is
// stored once, in corpus/<source>/; this file turns a pointer back into the sentence it names, for
// the scripts that need its text (check, export) and for anyone reading the dictionary whole.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { canonicalLine, compareIds, lineFile } from './lines.ts'
import { marksOf } from './sentence-text.ts'
import { CORPUS_SOURCES, type CorpusLine, type CorpusSource, type Example, type PageFile } from './types.ts'
export type { CorpusLine }

/** A page sentence as the page file stores it. `id` names it on the page; the line holds everything else. */
export interface Pointer {
  id: string
  corpus: CorpusSource
  line: string
}

export interface CorpusIndex {
  /** `<corpus>:<line id>` → the line. */
  byKey: Map<string, CorpusLine>
  /** A line's text → every `<corpus>:<line id>` holding it, in source order. */
  byText: Map<string, string[]>
  /** The text a line had before it was corrected here (`sourceText`) → every `<corpus>:<line id>` that had it. */
  bySourceText: Map<string, string[]>
}

/** A page file whose sentences are pointers. */
export type PointerPage = Omit<PageFile, 'exampleSentences'> & { exampleSentences: Pointer[] }

/** The writer of English this dictionary added by machine (`"by": "machine"` in a corpus line). */
const MACHINE_ENGLISH_WRITER = 'gpt-5.6-luna'
/** Who corrected a line's reading or English (`jyutpingBy`, `english[].by`): a person, not a model. */
const CONTRIBUTOR = 'contributor'

export const lineKey = (corpus: string, line: string): string => `${corpus}:${line}`

/** The index of lines a caller already read: `[source, line]` pairs. */
export function indexCorpusLines(lines: Iterable<[CorpusSource, CorpusLine]>): CorpusIndex {
  const byKey = new Map<string, CorpusLine>()
  const byText = new Map<string, string[]>()
  const bySourceText = new Map<string, string[]>()
  for (const [corpus, line] of lines) {
    const key = lineKey(corpus, line.id)
    byKey.set(key, line)
    byText.set(line.text, [...(byText.get(line.text) ?? []), key])
    if (line.sourceText !== undefined)
      bySourceText.set(line.sourceText, [...(bySourceText.get(line.sourceText) ?? []), key])
  }
  return { byKey, byText, bySourceText }
}

/** Each line of one corpus file; a line that is not JSON is left to checkCorpus to report. */
function* fileLines(path: string): Generator<CorpusLine> {
  for (const json of readFileSync(path, 'utf8').split('\n')) {
    if (!json) continue
    let value: CorpusLine
    try {
      value = JSON.parse(json)
    } catch {
      continue
    }
    yield { ...value, english: value.english ?? [] }
  }
}

function* corpusLines(root: string): Generator<[CorpusSource, CorpusLine]> {
  for (const corpus of CORPUS_SOURCES) {
    const dir = join(root, 'corpus', corpus)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir).sort())
      if (name.endsWith('.jsonl')) for (const line of fileLines(join(dir, name))) yield [corpus, line]
  }
}

/** Every corpus line under `root`. */
export function readCorpusIndex(root: string): CorpusIndex {
  return indexCorpusLines(corpusLines(root))
}

/** The model that translated a source's sentences here: a Wiktionary sentence that came with no English, every Wikipedia one. */
const ENGLISH_WRITER: Partial<Record<string, string>> = {
  wiktionary: 'claude-opus-5.5',
  wikipedia: 'claude-sonnet-5.5',
}

/** The sentence a pointer names, as a page shows it; null when its line is not in the corpus. */
export function resolveExample(pointer: Pointer, index: CorpusIndex): Example | null {
  const line = index.byKey.get(lineKey(pointer.corpus, pointer.line))
  if (!line || line.jyutping === null) return null
  const english = line.english.find(translation => translation.by !== 'word by word')
  if (!english) return null
  const base = { id: pointer.id, traditional: line.text, jyutping: line.jyutping, english: english.text }
  if (pointer.corpus === 'cantohok') {
    // A written sentence names its writer, and its line: two pages may show one line under their own ids.
    const by = line.by as string
    return {
      ...base,
      source:
        english.by === by ? { by, line: pointer.line } : { by, englishBy: english.by as string, line: pointer.line },
    }
  }
  const source = { corpus: pointer.corpus, line: pointer.line }
  // Our English is the model's, or a contributor's who corrected it. A Tatoeba translation (it carries Tatoeba's id)
  // names a Tatoeba user, never ours; one a contributor wrote here carries no id.
  // A Wiktionary sentence that came with no English, and every Wikipedia sentence, was translated here, by the model
  // its line names.
  const englishBy =
    english.by === 'machine'
      ? MACHINE_ENGLISH_WRITER
      : english.by === CONTRIBUTOR && (pointer.corpus !== 'tatoeba' || english.id === undefined)
        ? CONTRIBUTOR
        : english.by === ENGLISH_WRITER[pointer.corpus]
          ? ENGLISH_WRITER[pointer.corpus]
          : undefined
  return { ...base, source: englishBy ? { ...source, englishBy } : source }
}

/** The page with every pointer resolved, and the pointers that name no line. A page of another shape is returned as is. */
export function resolvePage(page: PointerPage, index: CorpusIndex): { page: PageFile; missing: Pointer[] } {
  // A page of another shape is left as it is: the schema check, or the app's own parser, says what is wrong with it.
  const resolvable = page !== null && typeof page === 'object' && Array.isArray(page.exampleSentences)
  if (!resolvable) return { page: page as unknown as PageFile, missing: [] }
  const missing: Pointer[] = []
  const exampleSentences = page.exampleSentences.flatMap(pointer => {
    const example = resolveExample(pointer, index)
    if (!example) missing.push(pointer)
    return example ? [example] : []
  })
  return { page: { ...page, exampleSentences }, missing }
}

/** A fix to a corpus line that a page's sentence carries: a reading, or an English, that the line lacks. */
export interface LineChange {
  corpus: CorpusSource
  line: string
  jyutping?: string
  english?: { by: string; text: string }
}

type PageInput = Omit<PageFile, 'exampleSentences'> & { exampleSentences: (Example | Pointer)[] }

const isPointer = (sentence: Example | Pointer): sentence is Pointer => 'corpus' in sentence && 'line' in sentence

/** Who wrote a sentence's English, as its line stores it. */
function englishWriter(sentence: Example, corpus: CorpusSource): string {
  const source = sentence.source
  if (!source) return CONTRIBUTOR
  const writer = 'by' in source ? (source.englishBy ?? source.by) : (source.englishBy ?? 'machine')
  return corpus !== 'cantohok' && writer === MACHINE_ENGLISH_WRITER ? 'machine' : writer
}

/** The change that brings a line to what the sentence says, or null when they agree. */
function changeFor(
  sentence: Example,
  corpus: CorpusSource,
  lineId: string,
  index: CorpusIndex,
  writer?: string,
): LineChange | null {
  const resolved = resolveExample({ id: sentence.id ?? '', corpus, line: lineId }, index)
  if (!resolved) return null
  const change: LineChange = { corpus, line: lineId }
  // Only the syllables are the reading: Latin and punctuation laid in place are how a page or a corpus writes it.
  const syllables = (reading: string) => (reading.match(/[a-z]+[1-6]/gu) ?? []).join(' ')
  if (syllables(resolved.jyutping) !== syllables(sentence.jyutping)) change.jyutping = sentence.jyutping
  const line = index.byKey.get(lineKey(corpus, lineId))
  const lineWriter = line?.english.find(english => english.text === resolved.english)?.by as string | undefined
  // A line may hold several translations (Tatoeba's do): showing any one of them is not a rewording.
  const reworded = !line?.english.some(english => english.by !== 'word by word' && english.text === sentence.english)
  // A copied sentence that names no englishBy keeps its line's own English, whoever wrote it.
  const source = sentence.source
  const ownEnglish = source !== undefined && 'corpus' in source && source.englishBy === undefined
  // A suggestion's writer labels English it changed; the same words under another writer are no change.
  if (writer !== undefined) {
    if (reworded)
      change.english = { by: englishWriter({ ...sentence, source: { by: writer } }, corpus), text: sentence.english }
    return change.jyutping === undefined && change.english === undefined ? null : change
  }
  const ownWriter = ownEnglish && lineWriter !== undefined ? lineWriter : englishWriter(sentence, corpus)
  // A new writer of the same words is news only on a line of ours; another corpus's translator stays its own.
  if (reworded || (corpus === 'cantohok' && lineWriter !== ownWriter))
    change.english = { by: ownWriter, text: sentence.english }
  return change.jyutping === undefined && change.english === undefined ? null : change
}

const sameSentence = (sentence: Example, key: string, index: CorpusIndex): boolean => {
  const [corpus, ...rest] = key.split(':')
  const resolved = resolveExample({ id: '', corpus: corpus as CorpusSource, line: rest.join(':') }, index)
  return resolved?.jyutping === sentence.jyutping && resolved?.english === sentence.english
}

/**
 * Whether a line is also known by a text it does not hold: the caller's own record of texts a line has had or will
 * have (a correction made elsewhere and not yet written here, say). `key` is `lineKey(corpus, line)`.
 */
export type AlsoHolds = (key: string, text: string) => boolean

/** Whether the line at `key` is this text's sentence: it holds the text, held it before it was corrected here, or the
 *  caller knows it by that text (`alsoHolds`). */
function lineHolds(index: CorpusIndex, key: string, text: string, alsoHolds?: AlsoHolds): boolean {
  const line = index.byKey.get(key)
  return line !== undefined && (line.text === text || line.sourceText === text || alsoHolds?.(key, text) === true)
}

/**
 * The line a written sentence names and is: the line the page's previous pointer under its id (`had`) named, else the
 * line its `source` says it was copied from, each only while that line holds its text (`lineHolds`). Undefined when
 * neither does; `toPointerPage` then looks the text up. The one lookup for "which line is this box".
 */
export function namedLine(
  sentence: Example,
  index: CorpusIndex,
  had?: Pointer,
  alsoHolds?: AlsoHolds,
): { corpus: CorpusSource; line: string } | undefined {
  if (had && lineHolds(index, lineKey(had.corpus, had.line), sentence.traditional, alsoHolds))
    return { corpus: had.corpus, line: had.line }
  const source = sentence.source
  if (
    source &&
    'corpus' in source &&
    lineHolds(index, lineKey(source.corpus, source.line), sentence.traditional, alsoHolds)
  )
    return { corpus: source.corpus as CorpusSource, line: source.line }
  return undefined
}

/**
 * A page whose sentences are written out, as pointers: each sentence that is already a corpus line (by the pointer
 * the page had for its id, by the line it says it was copied from, or by its text) points there, and any other
 * becomes a new cantohok line named by its id. A sentence that says something its line does not is a change to that
 * line, returned for the caller to apply (a line is one sentence everywhere it is shown). `previous` is the page as
 * stored, for the pointers its sentence ids had. New lines are added to `index`, so a later page can point at them.
 * `alsoHolds` names texts the caller knows a line by besides its own (`lineHolds`): a sentence that names that line,
 * by its previous pointer or its source (`namedLine`), and holds one is that line; like a copy of a line's text from
 * before a correction, nothing it says is news. The text search does not consult it.
 */
export function toPointerPage(
  page: PageInput,
  index: CorpusIndex,
  previous?: PointerPage,
  mintId?: () => string,
  writer?: string,
  alsoHolds?: AlsoHolds,
): {
  page: PointerPage
  newLines: (CorpusLine & { jyutpingBy: 'writer' | 'contributor' })[]
  changes: LineChange[]
  replaced: string[]
} {
  const before = new Map(previous?.exampleSentences.map(p => [p.id, p] as const) ?? [])
  const newLines: (CorpusLine & { jyutpingBy: 'writer' | 'contributor' })[] = []
  const changes: LineChange[] = []
  const replaced: string[] = []
  // With a writer (a suggestion's), every new line and every reworded English is theirs, whatever the sentence says.
  const attributed = (sentence: Example): Example =>
    writer === undefined ? sentence : { ...sentence, source: { by: writer } }
  const point = (sentence: Example, corpus: CorpusSource, line: string): Pointer => {
    // A sentence with the text its line had before the correction is a copy made before it: nothing it says is news.
    const stale = index.byKey.get(lineKey(corpus, line))?.text !== sentence.traditional
    const change = stale ? null : changeFor(sentence, corpus, line, index, writer)
    if (change) changes.push(change)
    return { id: sentence.id as string, corpus, line }
  }
  const pointerFor = (written: Example | Pointer): Pointer => {
    if (isPointer(written)) return written
    let sentence = written
    if (sentence.id === undefined) {
      if (!mintId) throw new Error(`"${sentence.traditional}": a sentence with no id needs one minted`)
      sentence = { ...sentence, id: mintId() }
    }
    const had = sentence.id === undefined ? undefined : before.get(sentence.id)
    const named = namedLine(sentence, index, had, alsoHolds)
    // The line the page showed under this id no longer holds its text: the sentence left it.
    if (had && !lineHolds(index, lineKey(had.corpus, had.line), sentence.traditional, alsoHolds))
      replaced.push(lineKey(had.corpus, had.line))
    if (named) return point(sentence, named.corpus, named.line)
    const source = sentence.source
    // A written sentence that names its line is that line while its Chinese is: reworded English is a change to it,
    // not a second line with the same Chinese (the text search below prefers another corpus's line).
    if (
      source &&
      'by' in source &&
      source.line !== undefined &&
      index.byKey.get(lineKey('cantohok', source.line))?.text === sentence.traditional
    )
      return point(sentence, 'cantohok', source.line)
    const keys = index.byText.get(sentence.traditional) ?? []
    const hit =
      keys.find(key => sameSentence(sentence, key, index)) ??
      keys.find(key => !key.startsWith('cantohok:')) ??
      // No source's line holds the text today: a line that held it until it was corrected here is this sentence.
      index.bySourceText.get(sentence.traditional)?.[0]
    if (hit) {
      const [corpus, ...line] = hit.split(':')
      return point(sentence, corpus as CorpusSource, line.join(':'))
    }
    const by = writer ?? (source && 'by' in source ? source.by : CONTRIBUTOR)
    // A sentence keeps its id when its Chinese is rewritten, but it is a new sentence: a new line, so any other page
    // showing the old line keeps showing it.
    let lineId = sentence.id as string
    if (index.byKey.has(lineKey('cantohok', lineId))) {
      if (!mintId) throw new Error(`cantohok line ${lineId} already holds another sentence; a new line needs a new id`)
      lineId = mintId()
    }
    // An edit brought back a model's sentence whose reading a person had retyped: a model's own has the text's marks.
    const retyped =
      previous !== undefined && by !== CONTRIBUTOR && marksOf(sentence.jyutping) !== marksOf(sentence.traditional)
    const line = {
      by,
      english: [{ by: englishWriter(attributed(sentence), 'cantohok'), text: sentence.english }],
      id: lineId,
      jyutping: sentence.jyutping,
      jyutpingBy: retyped ? ('contributor' as const) : ('writer' as const),
      text: sentence.traditional,
    }
    newLines.push(line)
    const key = lineKey('cantohok', line.id)
    index.byKey.set(key, line)
    index.byText.set(line.text, [...(index.byText.get(line.text) ?? []), key])
    return { id: sentence.id as string, corpus: 'cantohok', line: line.id }
  }
  return { page: { ...page, exampleSentences: page.exampleSentences.map(pointerFor) }, newLines, changes, replaced }
}

/**
 * Whether storing `page` may need a new id (toPointerPage's `mintId`): a written sentence with no id, or one whose id
 * already names a cantohok line holding another sentence. It may say yes when none turns out to be needed.
 */
export function needsMint(page: PageInput, index: CorpusIndex): boolean {
  return page.exampleSentences.some(
    sentence =>
      !isPointer(sentence) &&
      (sentence.id === undefined ||
        (index.byKey.has(lineKey('cantohok', sentence.id)) &&
          index.byKey.get(lineKey('cantohok', sentence.id))!.text !== sentence.traditional)),
  )
}

/** Every line some page file in the checkout at `root` points at, as `<corpus>:<line id>`. */
export function shownLines(root: string): Set<string> {
  const shown = new Set<string>()
  const dir = join(root, 'cantonese')
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (!name.endsWith('.json')) continue
    let page: PointerPage
    try {
      page = JSON.parse(readFileSync(join(dir, name), 'utf8')) as PointerPage
    } catch {
      continue
    }
    for (const pointer of Array.isArray(page?.exampleSentences) ? page.exampleSentences : [])
      shown.add(lineKey(pointer.corpus, pointer.line))
  }
  return shown
}

/** A page file in the checkout at `root` (`cantonese/<name>.json`), its pointers resolved. */
export function readPageFile(root: string, path: string, index: CorpusIndex = readCorpusIndex(root)): PageFile {
  return resolvePage(JSON.parse(readFileSync(join(root, path), 'utf8')) as PointerPage, index).page
}

/**
 * Stores `page`, its sentences written out, in the checkout at `root` as the dictionary stores it: the page file holds
 * pointers, each new sentence is a corpus/cantohok/ line in its own file, and any line a sentence changes is
 * rewritten. Returns the page as stored.
 */
export function storePageFile(root: string, path: string, page: PageInput, mintId?: () => string): PointerPage {
  const index = readCorpusIndex(root)
  const previous = existsSync(join(root, path))
    ? (JSON.parse(readFileSync(join(root, path), 'utf8')) as PointerPage)
    : undefined
  const result = toPointerPage(page, index, previous, mintId)
  for (const change of result.changes)
    if (change.corpus !== 'cantohok')
      throw new Error(
        `${lineKey(change.corpus, change.line)} would change: store a page that agrees with its corpus lines`,
      )
  const files = new Set([
    ...result.newLines.map(line => lineFile('cantohok', line.id)),
    ...result.changes.map(change => lineFile(change.corpus, change.line)),
  ])
  for (const change of result.changes) {
    const line = index.byKey.get(lineKey(change.corpus, change.line))!
    // A person confirmed what the line said before, not this: it asks again.
    delete line.checked
    if (change.jyutping !== undefined) line.jyutping = change.jyutping
    if (change.english) {
      const shown = resolveExample({ id: '', corpus: change.corpus, line: change.line }, index)!
      line.english[line.english.findIndex(english => english.text === shown.english)] = change.english
    }
  }
  for (const file of files) {
    const source = file.split('/')[0] as CorpusSource
    const lines = [...index.byKey.entries()]
      .filter(([key, line]) => key.startsWith(`${source}:`) && lineFile(source, line.id) === file)
      .map(([, line]) => line)
      .sort((a, b) => compareIds(source, a.id, b.id))
    mkdirSync(join(root, 'corpus', source), { recursive: true })
    writeFileSync(join(root, 'corpus', file), lines.map(line => `${canonicalLine(line)}\n`).join(''))
  }
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), `${JSON.stringify(result.page, null, 2)}\n`)
  // A written sentence whose Chinese was rewritten leaves its old line: it goes once no page shows it.
  const shown = shownLines(root)
  for (const key of result.replaced.filter(replaced => replaced.startsWith('cantohok:') && !shown.has(replaced))) {
    const id = key.slice('cantohok:'.length)
    const file = join(root, 'corpus', lineFile('cantohok', id))
    const kept = readFileSync(file, 'utf8')
      .split('\n')
      .filter(json => json && (JSON.parse(json) as CorpusLine).id !== id)
    writeFileSync(file, kept.map(json => `${json}\n`).join(''))
  }
  return result.page
}
