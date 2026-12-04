// One run, then deleted: every page sentence becomes a pointer at its corpus line, and every sentence written for
// the dictionary becomes a corpus/cantohok/ line. Prints what it could not keep as it was.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { canonicalLine, compareIds, lineFile, type CorpusSource } from './corpus.ts'
import { listPageFiles } from './repo.ts'
import { lineKey, readCorpusIndex, resolveExample, toPointerPage, type CorpusLine } from './sentences.ts'

const root = process.cwd()
const index = readCorpusIndex(root)
const touched = new Set<string>()
const englishFixed = new Set<string>()
for (const path of listPageFiles(root).sort()) {
  const page = JSON.parse(readFileSync(join(root, path), 'utf8'))
  const written = new Map<string, unknown>()
  for (const entry of page.english) for (const sentence of entry.exampleSentences) written.set(sentence.id, sentence)
  const result = toPointerPage(page, index)
  for (const line of result.newLines) touched.add(lineFile('cantohok', line.id))
  for (const change of result.changes) {
    const key = lineKey(change.corpus, change.line)
    const line = index.byKey.get(key)! as CorpusLine & { jyutpingBy?: string }
    const shown = resolveExample({ id: '', corpus: change.corpus, line: change.line }, index)!
    // A corpus's own reading is its words' readings: a page's copy that differs is listed, never written onto it.
    if (change.jyutping !== undefined && line.jyutpingBy === 'corpus') {
      console.log(`KEPT-CORPUS-READING ${key} "${line.jyutping}", page had "${change.jyutping}" (${path})`)
      delete change.jyutping
    }
    // Two pages that rewrote one line's English differently: the first page's stays.
    if (change.english && englishFixed.has(key)) {
      console.log(`KEPT-FIRST-ENGLISH ${key} "${shown.english}", page had "${change.english.text}" (${path})`)
      delete change.english
    }
    if (change.english) englishFixed.add(key)
    if (change.jyutping !== undefined) {
      console.log(`FIX ${change.corpus}:${change.line} jyutping "${line.jyutping}" -> "${change.jyutping}" (${path})`)
      line.jyutping = change.jyutping
    }
    if (change.english) {
      console.log(
        `FIX ${change.corpus}:${change.line} english "${shown.english}" -> "${change.english.text}" (${path})`,
      )
      const at = line.english.findIndex(english => english.text === shown.english)
      line.english[at] = change.english
    }
    touched.add(lineFile(change.corpus, change.line))
  }
  for (const entry of result.page.english)
    for (const pointer of entry.exampleSentences) {
      const sentence = written.get(pointer.id) as { source?: { by?: string } } | undefined
      if (pointer.corpus === 'cantohok' && pointer.line !== pointer.id)
        console.log(`MERGED ${path} sentence ${pointer.id} -> cantohok:${pointer.line}`)
      if (pointer.corpus !== 'cantohok' && sentence?.source?.by !== undefined)
        console.log(`WRITTEN-IS-CORPUS ${path} sentence ${pointer.id} -> ${pointer.corpus}:${pointer.line}`)
    }
  writeFileSync(join(root, path), `${JSON.stringify(result.page, null, 2)}\n`)
}
for (const file of touched) {
  const [source] = file.split('/') as [CorpusSource]
  const lines = [...index.byKey.entries()]
    .filter(([key, line]) => key.startsWith(`${source}:`) && lineFile(source, line.id) === file)
    .map(([, line]) => line)
    .sort((a, b) => compareIds(source, a.id, b.id))
  mkdirSync(join(root, 'corpus', source), { recursive: true })
  writeFileSync(join(root, 'corpus', file), lines.map(line => `${canonicalLine(line)}\n`).join(''))
}
