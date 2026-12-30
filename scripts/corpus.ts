// The corpus example sentences: corpus/<source>/<hh>.jsonl, one sentence per line.
//
// Every line is checked on its own against schema/corpus-<source>.schema.json. On top of that:
// - A line must be written exactly as JSON.stringify writes it with its keys sorted at every
//   level (Prettier does not read .jsonl, so nothing else keeps the form fixed), and every line
//   ends with a newline.
// - A line lives in the file named by the first two hex digits of sha1(id), so adding or removing
//   a sentence never moves another; inside a file, lines are sorted by id (Tatoeba numerically).
// - An id appears once per source.
// - A generated reading (jyutpingBy "picker", "tojyutping" or, on a Wikipedia line, "entries") has one syllable per Han character
//   in the text, plus one for each lowercase letter-and-tone run the text itself contains (a
//   chess square written c5 stays c5). It counts; it does not check which syllable is which. A corpus reading ("corpus") is the corpus's own words' readings
//   with the sentence's marks copied in between (corpusReading), because these corpora read
//   digits and Latin letters aloud too (323 is saam1 ji6 saam1).
//   A written reading ("writer") has the sentence's own marks, in order, unless a contributor wrote the sentence.
//   A contributor's reading ("contributor") is counted like a generated one; on a line that has `words` it is, like
//   the corpus's own, those words' readings.
// - A line's `sourceText` (the text as the source wrote it, kept when `text` was corrected here) is never the text itself.
// - A line's `cut` takes every character of the text but spaces and marks, and says where its words are (`at`) only when
//   they do not stand side by side, each character in one word.
// - Each source folder has a LICENSE file, and corpus/ holds nothing but README.md and the
//   source folders. cantohok/ holds the sentences written for this dictionary; pages point to
//   every sentence they show, here or in another source.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { corpusReading } from './corpus-reading.ts'
import { formatSchemaError } from './schema-errors.ts'
import tatoebaSchema from '../schema/corpus-tatoeba.schema.json' with { type: 'json' }
import hkcancorSchema from '../schema/corpus-hkcancor.schema.json' with { type: 'json' }
import hambaanglaangSchema from '../schema/corpus-hambaanglaang.schema.json' with { type: 'json' }
import commonvoiceSchema from '../schema/corpus-commonvoice.schema.json' with { type: 'json' }
import cantohokSchema from '../schema/corpus-cantohok.schema.json' with { type: 'json' }
import wiktionarySchema from '../schema/corpus-wiktionary.schema.json' with { type: 'json' }
import wikipediaSchema from '../schema/corpus-wikipedia.schema.json' with { type: 'json' }
import cutSchema from '../schema/corpus-cut.schema.json' with { type: 'json' }

import { CORPUS_SOURCES, type CorpusCutWord, type CorpusLine, type CorpusSource } from './types.ts'
import { marksOf, normalizeSentenceText } from './sentence-text.ts'
import { canonicalLine, compareIds, lineFile } from './lines.ts'
export { CORPUS_SOURCES, type CorpusSource, canonicalLine, compareIds, lineFile }

type Line = CorpusLine

/** The longest line that gets a cut: a longer one is rarely a beginner's example. */
export const CUT_MAX_CHARACTERS = 30
/** What a cut leaves out of the text: spaces and punctuation. */
const UNCUT = /[\s\p{P}\p{S}]/u
/** What no word takes a part of: a character with the accents on it, or a whole run of other letters or digits (CD, MP3). */
const WHOLE = /[\p{Script=Han}\p{Co}]\p{M}*|(?:(?![\p{Script=Han}\p{Co}])[\p{L}\p{N}]\p{M}*)+/gu

/** The order of a cut's words, by their places: first place, then the longer, then place by place. */
function comparePlaces(a: readonly number[], b: readonly number[]): number {
  if (a[0] !== b[0]) return a[0]! - b[0]!
  if (a.length !== b.length) return b.length - a.length
  const differs = a.findIndex((place, n) => place !== b[n])
  return differs === -1 ? 0 : a[differs]! - b[differs]!
}

/** The places of a plain cut's words: they spell the text in order, so each takes the next ones. */
function plainPlaces(cut: readonly CorpusCutWord[], wanted: readonly number[]): number[][] {
  let next = 0
  return cut.map(word => wanted.slice(next, (next += [...word.w].length)))
}

/** Why a cut's words are not where it says they are, or do not take the whole text. `wanted`: the places a cut takes. */
function placeProblems(cut: readonly CorpusCutWord[], text: readonly string[], wanted: readonly number[]): string[] {
  const placed = cut.filter(word => word.at !== undefined)
  if (placed.length === 0) {
    const [spelled, whole] = [cut.map(word => word.w).join(''), wanted.map(place => text[place]).join('')]
    return spelled === whole ? [] : [`cut spells "${spelled}", not the sentence's "${whole}"`]
  }
  if (placed.length < cut.length) return ['a cut gives every word its places (at), or none']
  const problems: string[] = []
  for (const { w, at = [] } of cut) {
    if (at.some((place, n) => n > 0 && place <= at[n - 1]!))
      problems.push(`cut word "${w}" has places that do not rise: ${at.join(', ')}`)
    else if ([...w].length !== at.length || [...w].some((character, n) => text[at[n]!] !== character))
      problems.push(`cut word "${w}" is not what the sentence has at ${at.join(', ')}`)
    else if (at.some(place => UNCUT.test(text[place]!)))
      problems.push(`cut word "${w}" takes a space, a punctuation mark or a symbol`)
  }
  if (problems.length > 0) return problems
  const places = cut.map(word => word.at!)
  const taken = new Set(places.flat())
  const left = wanted.filter(place => !taken.has(place))
  if (left.length > 0) return [`the cut leaves out "${left.map(place => text[place]).join('')}"`]
  for (const [n, at] of places.entries()) {
    const order = n === 0 ? -1 : comparePlaces(places[n - 1]!, at)
    if (order === 0) return [`the cut has "${cut[n]!.w}" at ${at.join(', ')} twice`]
    if (order > 0) return ['cut words are out of order: by first place, the longer first, then place by place']
  }
  return places.flat().every((place, n, all) => n === 0 || place > all[n - 1]!)
    ? ['a cut whose words stand side by side, each character in one, gives no places (at)']
    : []
}

/** Everything wrong with a line's cut. `pageIds` are the pages the dictionary has. */
export function cutProblems(line: Line, pageIds: ReadonlySet<string>): string[] {
  if (!line.cut) return line.cutBy === undefined ? [] : ['cutBy says who corrected the cut, and the line has none']
  const text = [...line.text]
  if (text.length > CUT_MAX_CHARACTERS) return [`a line over ${CUT_MAX_CHARACTERS} characters carries no cut`]
  const wanted = text.flatMap((character, place) => (UNCUT.test(character) ? [] : [place]))
  const problems = placeProblems(line.cut, text, wanted)
  if (problems.length === 0) {
    const places = line.cut.every(word => word.at) ? line.cut.map(word => word.at!) : plainPlaces(line.cut, wanted)
    const wholes = [...line.text.matchAll(WHOLE)].map(match => {
      const start = Array.from(line.text.slice(0, match.index)).length
      return { text: match[0], places: [...match[0]].map((_, n) => start + n) }
    })
    for (const [n, word] of line.cut.entries()) {
      const taken = new Set(places[n])
      for (const whole of wholes) {
        const count = whole.places.filter(place => taken.has(place)).length
        if (count > 0 && count < whole.places.length)
          problems.push(`cut word "${word.w}" takes only part of "${whole.text}"`)
      }
    }
  }
  for (const word of line.cut) {
    if (word.page !== null && !pageIds.has(word.page)) {
      problems.push(`cut word "${word.w}" names page ${word.page}, which pages-by-id.json does not have`)
    }
    // The grade is given with the cut. A person who corrects the cut gives none.
    if (word.page !== null && word.asExample === undefined && line.cutBy === undefined)
      problems.push(`cut word "${word.w}" names a page but no asExample`)
    if (word.page === null && word.asExample !== undefined)
      problems.push(`cut word "${word.w}" names no page but has an asExample`)
  }
  return problems
}

// strictTuples off: a Tatoeba line's first English is its own case (a contributor's may stand there), in a list of any length.
const ajv = new Ajv2020({ allErrors: true, strictTuples: false }).addSchema(cutSchema)
const validators = {
  tatoeba: ajv.compile(tatoebaSchema),
  hkcancor: ajv.compile(hkcancorSchema),
  hambaanglaang: ajv.compile(hambaanglaangSchema),
  commonvoice: ajv.compile(commonvoiceSchema),
  cantohok: ajv.compile(cantohokSchema),
  wiktionary: ajv.compile(wiktionarySchema),
  wikipedia: ajv.compile(wikipediaSchema),
}

export const HAN = /\p{Script=Han}/gu
// Lowercase only: a syllable is written in lowercase, and an uppercase run (C5) is Latin left as is.
export const TONED = /[a-z]+[1-6]/gu

const WORDS_DO_NOT_COVER = "words do not cover the text's Han characters, in order"

/** Why a line's reading is wrong, or null. */
export function readingProblem(source: CorpusSource, line: Line): string | null {
  if (line.jyutping === null) return null
  // A line that has words is read by them, whoever wrote the reading: a contributor corrects the words with it.
  if (line.words !== undefined) {
    const expected = corpusReading(source, line)
    if (expected === null) return WORDS_DO_NOT_COVER
    return expected === line.jyutping
      ? null
      : `jyutping is not its words' readings with the sentence's marks ("${expected}")`
  }
  // A written reading reads Latin aloud as its writer heard it (Uber is jau1 baa4), so its syllables are not counted:
  // they are checked against syllables.txt, by the page check. Its marks are the sentence's own, unless a contributor
  // wrote the sentence: what they typed is kept.
  if (line.jyutpingBy === 'writer') {
    if (line.by === 'contributor') return null
    const [found, expected] = [marksOf(line.jyutping), marksOf(line.text)]
    return found === expected ? null : `jyutping has the marks "${found}" for the sentence's "${expected}"`
  }
  // A contributor's correction of a written reading may read Latin aloud too, and is kept as typed. Their correction of
  // a copied line's reading is counted like the generated reading it replaced.
  if (source === 'cantohok' && line.jyutpingBy === 'contributor') return null
  const expected = (line.text.match(HAN) ?? []).length + (line.text.match(TONED) ?? []).length
  const found = (line.jyutping.match(TONED) ?? []).length
  return found === expected
    ? null
    : `jyutping has ${found} syllables for ${expected} (one per Han character, plus each toned Latin run in the text)`
}

/** Why a line's `sourceText` is wrong, or null: it is kept only for a text that was changed here. */
export function sourceTextProblem(line: Pick<CorpusLine, 'text' | 'sourceText' | 'english'>): string | null {
  if (line.sourceText === undefined) return null
  if (normalizeSentenceText(line.sourceText) === '') return 'sourceText is empty'
  // The gloss is the source's word-by-word English for the words the sentence had.
  if (line.english.some(english => english.by === 'word by word'))
    return 'a line with a sourceText carries no word-by-word gloss'
  return normalizeSentenceText(line.sourceText) === normalizeSentenceText(line.text)
    ? "sourceText is the line's own text; it is kept only when the text was changed here"
    : null
}

/** Every problem in corpus/, as `<path>: <message>` (or `<path>:<line>: <message>`). */
export function checkCorpus(root: string): string[] {
  const errors: string[] = []
  const lookupPath = join(root, 'pages-by-id.json')
  const pageIds = new Set<string>(
    existsSync(lookupPath) ? Object.values(JSON.parse(readFileSync(lookupPath, 'utf8'))) : [],
  )
  const dir = join(root, 'corpus')
  if (!existsSync(dir)) return ['corpus/: missing']
  for (const name of readdirSync(dir).sort()) {
    if (name !== 'README.md' && !(CORPUS_SOURCES as readonly string[]).includes(name)) {
      errors.push(`corpus/${name}: not a corpus source (expected README.md or one of ${CORPUS_SOURCES.join(', ')})`)
    }
  }
  for (const source of CORPUS_SOURCES) {
    const sourceDir = join(dir, source)
    if (!existsSync(sourceDir)) {
      errors.push(`corpus/${source}/: missing`)
      continue
    }
    if (!existsSync(join(sourceDir, 'LICENSE'))) errors.push(`corpus/${source}/LICENSE: missing`)
    const seen = new Set<string>()
    for (const name of readdirSync(sourceDir).sort()) {
      if (name === 'LICENSE') continue
      const path = `corpus/${source}/${name}`
      if (!/^[0-9a-f]{2}\.jsonl$/u.test(name) || !statSync(join(sourceDir, name)).isFile()) {
        errors.push(`${path}: not a corpus file (expected <two hex digits>.jsonl)`)
        continue
      }
      const text = readFileSync(join(sourceDir, name), 'utf8')
      if (!text.endsWith('\n')) errors.push(`${path}: does not end with a newline`)
      let previous: string | null = null
      text
        .replace(/\n$/u, '')
        .split('\n')
        .forEach((json, index) => {
          const where = `${path}:${index + 1}`
          let value: unknown
          try {
            value = JSON.parse(json)
          } catch {
            errors.push(`${where}: invalid JSON`)
            return
          }
          const validate = validators[source]
          if (!validate(value)) {
            for (const error of validate.errors ?? []) errors.push(formatSchemaError(where, error))
            return
          }
          const line = value as unknown as Line
          if (canonicalLine(line) !== json) errors.push(`${where}: not in canonical form (keys sorted, no spaces)`)
          if (lineFile(source, line.id) !== `${source}/${name}`) {
            errors.push(`${where}: id ${line.id} belongs in corpus/${lineFile(source, line.id)}`)
          }
          if (seen.has(line.id)) errors.push(`${where}: duplicate id ${line.id}`)
          seen.add(line.id)
          if (previous !== null && compareIds(source, previous, line.id) >= 0) {
            errors.push(`${where}: id ${line.id} is out of order after ${previous}`)
          }
          previous = line.id
          const problem = readingProblem(source, line)
          if (problem) errors.push(`${where}: ${problem}`)
          const sourceText = sourceTextProblem(line)
          if (sourceText) errors.push(`${where}: ${sourceText}`)
          for (const cutProblem of cutProblems(line, pageIds)) errors.push(`${where}: ${cutProblem}`)
        })
    }
  }
  return errors
}
