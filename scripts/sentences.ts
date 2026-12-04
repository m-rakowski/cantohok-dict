// A page shows a sentence by pointing at its corpus line: { id, corpus, line }. Every sentence is
// stored once, in corpus/<source>/; this file turns a pointer back into the sentence it names, for
// the scripts that need its text (check, export) and for anyone reading the dictionary whole.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CORPUS_SOURCES, type CorpusSource } from './corpus.ts'
import type { EnglishEntry, Example, PageFile } from './types.ts'

/** A page sentence as the page file stores it. `id` names it on the page; the line holds everything else. */
export interface Pointer {
  id: string
  corpus: CorpusSource
  line: string
}

export interface CorpusLine {
  id: string
  text: string
  jyutping: string | null
  english: { by: string; text: string }[]
  /** A cantohok line's writer. */
  by?: string
}

export interface CorpusIndex {
  /** `<corpus>:<line id>` → the line. */
  byKey: Map<string, CorpusLine>
  /** A line's text → every `<corpus>:<line id>` holding it, in source order. */
  byText: Map<string, string[]>
}

/** A page file whose sentences are pointers. */
export type PointerPage = Omit<PageFile, 'english'> & {
  english: (Omit<EnglishEntry, 'exampleSentences'> & { exampleSentences: Pointer[] })[]
}

/** The writer of English this dictionary added by machine (`"by": "machine"` in a corpus line). */
const MACHINE_ENGLISH_WRITER = 'gpt-5.6-luna'

export const lineKey = (corpus: string, line: string): string => `${corpus}:${line}`

/** The index of lines a caller already read: `[source, line]` pairs. */
export function indexCorpusLines(lines: Iterable<[CorpusSource, CorpusLine]>): CorpusIndex {
  const byKey = new Map<string, CorpusLine>()
  const byText = new Map<string, string[]>()
  for (const [corpus, line] of lines) {
    const key = lineKey(corpus, line.id)
    byKey.set(key, line)
    byText.set(line.text, [...(byText.get(line.text) ?? []), key])
  }
  return { byKey, byText }
}

function* corpusLines(root: string): Generator<[CorpusSource, CorpusLine]> {
  for (const corpus of CORPUS_SOURCES) {
    const dir = join(root, 'corpus', corpus)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir).sort())
      if (name.endsWith('.jsonl'))
        for (const json of readFileSync(join(dir, name), 'utf8').split('\n')) {
          if (!json) continue
          let value: CorpusLine
          try {
            value = JSON.parse(json)
          } catch {
            continue // reported by checkCorpus
          }
          yield [corpus, { ...value, english: value.english ?? [] }]
        }
  }
}

/** Every corpus line under `root`. */
export function readCorpusIndex(root: string): CorpusIndex {
  return indexCorpusLines(corpusLines(root))
}

/** The sentence a pointer names, as a page shows it; null when its line is not in the corpus. */
export function resolveExample(pointer: Pointer, index: CorpusIndex): Example | null {
  const line = index.byKey.get(lineKey(pointer.corpus, pointer.line))
  if (!line || line.jyutping === null) return null
  const english = line.english.find(translation => translation.by !== 'word by word')
  if (!english) return null
  const base = { id: pointer.id, traditional: line.text, jyutping: line.jyutping, english: english.text }
  if (pointer.corpus === 'cantohok') {
    const by = line.by as string
    return { ...base, source: english.by === by ? { by } : { by, englishBy: english.by } }
  }
  const source = { corpus: pointer.corpus, line: pointer.line }
  return { ...base, source: english.by === 'machine' ? { ...source, englishBy: MACHINE_ENGLISH_WRITER } : source }
}

/** The page with every pointer resolved, and the pointers that name no line. */
export function resolvePage(page: PointerPage, index: CorpusIndex): { page: PageFile; missing: Pointer[] } {
  const missing: Pointer[] = []
  const english = page.english.map(entry => ({
    ...entry,
    exampleSentences: entry.exampleSentences.flatMap(pointer => {
      const example = resolveExample(pointer, index)
      if (!example) missing.push(pointer)
      return example ? [example] : []
    }),
  }))
  return { page: { ...page, english }, missing }
}
