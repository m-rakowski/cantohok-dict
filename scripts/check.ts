// This script is the dictionary's gatekeeper. It reads every file in the
// repo and reports anything wrong with it, so a mistake gets caught before
// it is merged rather than after someone downloads a broken dictionary. Run
// it with `pnpm run check` (which also runs Prettier's own formatting check
// first).
//
// Rules enforced here, in plain words.
// - Every Cantonese page file (cantonese/<traditional>_<partOfSpeech>_<id>.json, or
//   cantonese/<traditional>_<id>.json for a page with no English word)
//   must be valid JSON and match schema/page.schema.json: at least one
//   English word, no "boxes" key, one "meaning" and one "exampleSentences"
//   list for the page (and optionally one "note", "register" and "checked"),
//   and no text of an English entry's own.
// - A page's "partOfSpeech" must be null (no English word) or one of 13 values: noun, verb, adj
//   (adjective), adv (adverb), prep (preposition), pron (pronoun), det
//   (determiner), conj (conjunction), num (number), name (a proper noun),
//   intj (interjection), phrase, postp (postposition). It is the English word's
//   type, so it is null exactly when no English entry has a word: a word English
//   has no word for (the sentence-final particle 啊) is a page whose one entry has
//   "word": null and whose "meaning" says what it does.
// - A page may say what kind of word it is in Cantonese, "cantonesePartOfSpeech",
//   one of the names in the schema (noun, time word, measure word,
//   sentence-final particle...). Its "partOfSpeech" stays the English word's.
// - A noun ("cantonesePartOfSpeech") may list what it is counted with, "classifiers":
//   the ids of measure word pages, each once. No other page may. Beside it,
//   "classifierEnglish" may say what the noun means with each (條麵包 "a loaf of
//   bread"): only for ids in the list.
// - A page may list other spellings of its word, "variants" (an older corpus
//   spelling, say), each once and none equal to the page's own "traditional".
// - A page file's name must match its "traditional", "partOfSpeech" and "id"
//   (cantonese/的士_noun_abcd1234.json; cantonese/啊_abcd1234.json for a page
//   with no English type); characters that cannot appear in a file name are reported
//   instead of being turned into a path.
// - Page files live directly in cantonese/ (a file in a subfolder is
//   refused), and no two page paths may differ only in letter case, because
//   macOS and Windows would treat them as one file.
// - No two pages may share an "id".
// - A page has one main reading, in its "jyutping", compared exactly as stored, and
//   one sense. It may list other ways the same word is said, "otherReadings", each
//   one whole reading, once, and none equal to its "jyutping". Two pages may not have the same characters, part of speech,
//   reading, English words (in any order) and meaning; they
//   would be the same page twice. A second sense of the same word is a second
//   page file.
// - pages-by-id.json (the link lookup) is required once any page file
//   exists, and must match schema/pages-by-id.schema.json. Every value must
//   be an existing page id; every page id must map to itself.
// - The note and example rules below apply to a page's note and sentences (the
//   note is judged against the page's words together and its meaning).
// - A page lists its English words as entries ({ "word": ..., and optionally
//   "id" }). No two entries may share an "id",
//   no entry id may equal a page id, and every entry id must be a key in
//   pages-by-id.json that maps to the page holding the entry.
// - frequency.json and aliases.json must exist.
// - Every id listed in frequency.json's "rows" must be an English entry's id
//   on a page. Each of those entries carries an integer "order".
// - Every term listed in frequency.json's "words" must be some page entry's
//   word.
// - Every term used as a key in aliases.json must likewise be some page
//   entry's word.
// - pictures.json (hand-picked photos) must exist and match
//   schema/pictures.schema.json: each key is a page id, each value the page's
//   photos in display order. A photo is either a Wikimedia Commons file (its
//   id, its license, one of the free licenses the schema lists, and its author,
//   which every "CC BY" license requires) or a Pexels photo (its id, its file
//   name on images.pexels.com and its photographer). Every key must be a page
//   file's own id (an old id that pages-by-id.json maps to a page is not
//   enough), and no page may list the same photo twice.
// - Every word of letters and digits in a page's reading, and in each of its
//   sentences' readings, is either a Cantonese syllable in syllables.txt
//   (seoi2) or appears word for word in the text it reads (OK, Esc, 839: kept
//   as written). So sui2, Sui2, b1, one2, sik7 and an untoned seoi are refused.
//   Each line of syllables.txt has a recording in the jyut.net syllable set.
// - A note must read on its own, and an English example must name real
//   people and things rather than placeholder letters. Those two rules live
//   in scripts/shown-text.ts, which has no imports so the generator can load
//   the very same file.
//
// The shape of each file on its own — which fields are required, that text
// fields can't be empty, that an id is 8 lowercase letters/digits, and so on
// — is checked separately, against the rules in schema/ (page.schema.json, pages-by-id.schema.json, frequency.schema.json, aliases.schema.json, pictures.schema.json). This file loads those schemas
// and reports whatever they flag, on top of the checks above that only make
// sense by comparing files to each other.
import { patternProblem } from './pattern.ts'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Ajv2020 } from 'ajv/dist/2020.js'
import type { ValidateFunction } from 'ajv'
import { checkCorpus } from './corpus.ts'
import { formatSchemaError } from './schema-errors.ts'
import { listPageFiles } from './repo.ts'
import { readCorpusIndex, resolvePage, type CorpusIndex, type PointerPage } from './sentences.ts'
import { noteProblems, placeholderLetters } from './shown-text.ts'
import { brokenNoteLinkCode, noteLinks, notePlainText } from './note-links.ts'
import {
  ID_PATTERN,
  pageNameProblem,
  pagePath,
  type AliasesFile,
  type FrequencyFile,
  type PageFile,
  type PageLookup,
  type PicturesFile,
} from './types.ts'
import pageSchema from '../schema/page.schema.json' with { type: 'json' }
import frequencySchema from '../schema/frequency.schema.json' with { type: 'json' }
import aliasesSchema from '../schema/aliases.schema.json' with { type: 'json' }
import pageLookupSchema from '../schema/pages-by-id.schema.json' with { type: 'json' }
import picturesSchema from '../schema/pictures.schema.json' with { type: 'json' }

const ajv = new Ajv2020({ allErrors: true })
const validatePage = ajv.compile(pageSchema)
/** The allowed `partOfSpeech` values, read from the page schema so the list lives in one place. */
// The schema's list also holds null (a page with no English word), which is no part of speech.
const ALLOWED_PARTS_OF_SPEECH: readonly string[] = pageSchema.properties.partOfSpeech.enum.filter(
  value => value !== null,
)
const validateFrequency = ajv.compile(frequencySchema)
const validateAliases = ajv.compile(aliasesSchema)
const validatePageLookup = ajv.compile(pageLookupSchema)
const validatePictures = ajv.compile(picturesSchema)

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isFilled = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

function runSchema(path: string, json: unknown, validate: ValidateFunction, errors: string[]): boolean {
  if (validate(json)) return true
  for (const error of validate.errors ?? []) errors.push(formatSchemaError(path, error))
  return false
}

const INVALID = Symbol('invalid JSON')

/** Parses `path`'s JSON, pushing `<path>: invalid JSON` and returning `INVALID` on failure. */
function parseJson(root: string, path: string, errors: string[]): unknown | typeof INVALID {
  const text = readFileSync(join(root, path), 'utf8')
  try {
    return JSON.parse(text)
  } catch {
    errors.push(`${path}: invalid JSON`)
    return INVALID
  }
}

/**
 * A page file that parsed into an object with string `traditional` and
 * `partOfSpeech` joins the file-name check even when it fails the schema, so
 * one bad field is one message. `id` is null unless the file parsed and holds
 * a non-empty string `id`; `valid` is true only when the whole file passed
 * the schema. A file that is not JSON is kept (so the lookup knows a page
 * exists) with `id` null.
 */
interface CheckedPage {
  path: string
  id: string | null
  file: PageFile | null
  valid: boolean
  /** The ids of its English entries, read even when the page fails the schema; empty when the file is not JSON. */
  entryIds: string[]
  /** The English words of its entries, read the same way. */
  entryWords: string[]
}

/** English words of entries in a parsed page, ignoring anything of the wrong shape (the schema reports those). */
function rawEntryWords(json: unknown): string[] {
  if (!isObject(json) || !Array.isArray(json.english)) return []
  const words: string[] = []
  for (const entry of json.english) if (isObject(entry) && isFilled(entry.word)) words.push(entry.word)
  return words
}

/** Ids of English entries in a parsed page, ignoring anything of the wrong shape (the schema reports those). */
function rawEntryIds(json: unknown): string[] {
  if (!isObject(json) || !Array.isArray(json.english)) return []
  const ids: string[] = []
  for (const entry of json.english)
    if (isObject(entry) && typeof entry.id === 'string' && ID_PATTERN.test(entry.id)) ids.push(entry.id)
  return ids
}

/**
 * One message per sentence id used a second time anywhere in the repo, naming the page that used it
 * first. Pages that failed the schema are skipped (a missing or malformed id is reported there). Ids
 * are unique across all pages, not just one: a deleted page's id is redirected to another page, so a
 * sentence picked on the old page must never find an unrelated sentence holding the same id there.
 */
function checkSentenceIds(pages: CheckedPage[], errors: string[]): void {
  const firstSeen = new Map<string, string>()
  for (const page of pages) {
    if (!page.file) continue
    for (const sentence of page.file.exampleSentences) {
      if (sentence.id === undefined) continue
      const earlier = firstSeen.get(sentence.id)
      if (earlier === undefined) firstSeen.set(sentence.id, page.path)
      else errors.push(`${page.path}: example sentence id "${sentence.id}" is already used in ${earlier}`)
    }
  }
}

/** A sentence written for the dictionary is stored once: a cantohok line that is another corpus line word for word is that line. */
function checkCantohokCopies(index: CorpusIndex, errors: string[]): void {
  // The text a line had before it was corrected here is that line too.
  const holders = new Map(index.byText)
  for (const [text, keys] of index.bySourceText) holders.set(text, [...(holders.get(text) ?? []), ...keys])
  for (const keys of holders.values()) {
    const other = keys.find(key => !key.startsWith('cantohok:'))
    if (!other) continue
    for (const ours of keys.filter(key => key.startsWith('cantohok:'))) {
      const [corpus, ...line] = other.split(':')
      errors.push(
        `corpus/${ours.replace(':', ' line ')} is corpus/${corpus} line ${line.join(':')} word for word: point at that line instead`,
      )
    }
  }
}

/**
 * One message per page path that differs only in letter case from an earlier
 * one (macOS and Windows would treat them as one file). A page that already
 * failed the file-name rule (`nameOk` false) is left out, so one wrong name is
 * one message.
 */
export function casePathDuplicates(pages: { path: string; nameOk: boolean }[]): string[] {
  const messages: string[] = []
  const byLowerPath = new Map<string, string>()
  for (const { path, nameOk } of pages) {
    if (!nameOk) continue
    const other = byLowerPath.get(path.toLowerCase())
    if (other) messages.push(`${path}: duplicates ${other} when letter case is ignored`)
    else byLowerPath.set(path.toLowerCase(), path)
  }
  return messages
}

function checkPages(root: string, index: CorpusIndex, errors: string[]): CheckedPage[] {
  const pages: CheckedPage[] = []
  const names: { path: string; nameOk: boolean }[] = []
  for (const path of listPageFiles(root)) {
    if (path.split('/').length > 2) {
      errors.push(`${path}: page files live directly in cantonese/`)
      continue
    }
    const json = parseJson(root, path, errors)
    if (json === INVALID) {
      pages.push({ path, id: null, file: null, valid: false, entryIds: [], entryWords: [] })
      continue
    }
    const valid = runSchema(path, json, validatePage, errors)
    let nameOk = true
    // An id of the wrong shape is already reported by the schema and cannot
    // be a key in the lookup, so it counts as no usable id.
    const id = isObject(json) && isFilled(json.id) && ID_PATTERN.test(json.id) ? json.id : null
    // A partOfSpeech outside the allowed list is already reported by the
    // schema; a file-name message for it would ask for a name that fails too.
    if (
      isObject(json) &&
      isFilled(json.traditional) &&
      (json.partOfSpeech === null ||
        (isFilled(json.partOfSpeech) && ALLOWED_PARTS_OF_SPEECH.includes(json.partOfSpeech)))
    ) {
      const traditional = json.traditional
      const partOfSpeech = json.partOfSpeech as string | null
      const problem = pageNameProblem(traditional, partOfSpeech)
      const named = [traditional, partOfSpeech, id].filter(part => part !== null).join(' ')
      if (problem) errors.push(`${path}: ${problem}`)
      else if (id !== null && pagePath(traditional, partOfSpeech, id) !== path)
        errors.push(`${path}: file name does not match ${named} (expected ${pagePath(traditional, partOfSpeech, id)})`)
      nameOk = !problem && id !== null && pagePath(traditional, partOfSpeech, id) === path
      const shape = isFilled(json.jyutping) ? patternProblem(traditional, json.jyutping) : null
      if (shape) errors.push(`${path}: ${shape}`)
    }
    // A page's English type is its English word's: none exactly when no entry has a word, so a page is never half
    // English (one word and one entry without).
    if (isObject(json) && Array.isArray(json.english) && json.english.length > 0 && json.english.every(isObject)) {
      const wordless = json.english.filter(entry => entry.word === null).length
      const consistent = json.partOfSpeech === null ? wordless === json.english.length : wordless === 0
      if (!consistent)
        errors.push(
          `${path}: partOfSpeech is the English word's, so it must be null exactly when no English entry has a word`,
        )
      // A page is one meaning; with no English word nothing labels a second entry, so a second meaning is a page of its own.
      else if (json.partOfSpeech === null && json.english.length > 1)
        errors.push(`${path}: a page with no English word has one entry; give each other meaning a page of its own`)
    }
    if (isObject(json) && isFilled(json.traditional) && Array.isArray(json.otherReadings))
      for (const reading of json.otherReadings) {
        if (!isFilled(reading)) continue
        if (reading === json.jyutping) errors.push(`${path}: other reading "${reading}" is the page's own reading`)
        const shape = patternProblem(json.traditional, reading)
        if (shape) errors.push(`${path}: other reading "${reading}": ${shape}`)
      }
    // A spelling the page already is would make search find the page twice by one word.
    if (isObject(json) && Array.isArray(json.variants) && json.variants.includes(json.traditional))
      errors.push(`${path}: variant "${json.traditional}" is the page's own word`)
    names.push({ path, nameOk })
    let file: PageFile | null = null
    if (valid) {
      const resolved = resolvePage(json as unknown as PointerPage, index)
      for (const pointer of resolved.missing)
        errors.push(
          `${path}: sentence ${pointer.id} points at ${pointer.corpus}:${pointer.line}, which is no sentence a page can show (no such line in corpus/, or one with no reading or no translation)`,
        )
      file = resolved.page
    }
    pages.push({
      path,
      id,
      file,
      valid,
      entryIds: rawEntryIds(json),
      entryWords: rawEntryWords(json),
    })
  }
  errors.push(...casePathDuplicates(names))
  return pages
}

/**
 * No two pages are the same word, part of speech, reading, and English words with their meanings (in any order). Only
 * pages that passed the schema are judged. Readings are compared exactly as stored.
 */
function checkPageReadings(pages: CheckedPage[], errors: string[]): void {
  const firstPath = new Map<string, string>()
  for (const { path, file } of pages) {
    if (!file) continue
    const words = file.english.flatMap(entry => (entry.word === null ? [] : [entry.word])).sort()
    const senses = [`${words.join(', ')}${words.length ? ': ' : ''}${file.meaning}`]
    const key = JSON.stringify([file.traditional, file.partOfSpeech, file.jyutping, words, file.meaning])
    const earlier = firstPath.get(key)
    if (earlier)
      errors.push(
        `${path}: same word, part of speech, reading, English words and meaning (${[file.traditional, file.partOfSpeech, file.jyutping].filter(part => part !== null).join(' ')} ${senses.join(' · ')}) as ${earlier}`,
      )
    else firstPath.set(key, path)
  }
}

/** No two pages share an id, and English entry ids are unique and are not page ids. Pages without a usable id are skipped. */
function checkPageIds(pages: CheckedPage[], errors: string[]): void {
  const idPath = new Map<string, string>()
  for (const { path, id } of pages) {
    if (id === null) continue
    const previous = idPath.get(id)
    if (previous) errors.push(`duplicate page id "${id}" in ${previous} and ${path}`)
    else idPath.set(id, path)
  }
  const entryPath = new Map<string, string>()
  for (const { path, entryIds } of pages)
    for (const id of entryIds) {
      const previous = entryPath.get(id)
      if (previous) errors.push(`duplicate English entry id "${id}" in ${previous} and ${path}`)
      else entryPath.set(id, path)
      if (idPath.has(id)) errors.push(`${path}: English entry id "${id}" is also a page id`)
    }
}

/**
 * pages-by-id.json is required only once a page file exists. A page without a
 * usable id (broken JSON, or no id) is already reported, and its id cannot be
 * known, so while one exists the "points at a non-page" rule stays quiet
 * rather than echo the same page as a lookup error.
 */
function checkPageLookup(root: string, pages: CheckedPage[], errors: string[]): void {
  if (pages.length === 0) return
  const lookup = readTopLevelFile(root, 'pages-by-id.json', validatePageLookup, errors) as PageLookup | null
  if (!lookup) return
  const pageIds = new Set(pages.flatMap(({ id }) => (id === null ? [] : [id])))
  const someIdUnknown = pages.some(({ id }) => id === null)
  if (!someIdUnknown)
    for (const [key, value] of Object.entries(lookup))
      if (!pageIds.has(value)) errors.push(`pages-by-id.json: "${key}" points at "${value}", which is not a page id`)
  for (const { path, id } of pages)
    if (id !== null && lookup[id] !== id) errors.push(`pages-by-id.json: page "${id}" (${path}) does not map to itself`)
  for (const { path, id, entryIds } of pages)
    for (const entryId of entryIds) {
      if (!Object.hasOwn(lookup, entryId))
        errors.push(`pages-by-id.json: English entry "${entryId}" (${path}) has no entry`)
      else if (id !== null && lookup[entryId] !== id)
        errors.push(
          `pages-by-id.json: English entry "${entryId}" (${path}) maps to "${lookup[entryId]}", not to its page "${id}"`,
        )
    }
}

function readTopLevelFile(root: string, path: string, validate: ValidateFunction, errors: string[]): unknown | null {
  if (!existsSync(join(root, path))) {
    errors.push(`${path}: missing`)
    return null
  }
  const json = parseJson(root, path, errors)
  if (json === INVALID) return null
  return runSchema(path, json, validate, errors) ? json : null
}

/**
 * While a page failed its schema or is not JSON (already reported), its entries cannot be trusted, so the rules
 * that need every page's English entries (frequency.json's and aliases.json's keys) stay quiet rather than echo
 * that page as orphaned keys. The cost: an orphaned key elsewhere is reported on the run after the page is fixed.
 */
const someEntriesUnknown = (pages: CheckedPage[]): boolean => pages.some(({ valid }) => !valid)

function checkFrequency(root: string, pages: CheckedPage[], errors: string[]): void {
  const json = readTopLevelFile(root, 'frequency.json', validateFrequency, errors) as FrequencyFile | null
  if (!json || someEntriesUnknown(pages)) return
  const entryIds = new Set(pages.flatMap(page => page.entryIds))
  for (const id of Object.keys(json.rows))
    if (!entryIds.has(id)) errors.push(`frequency.json: id "${id}" is in no page entry`)
  const entryWords = new Set(pages.flatMap(page => page.entryWords))
  for (const term of Object.keys(json.words))
    if (!entryWords.has(term)) errors.push(`frequency.json: "${term}" is no page entry's word`)
  checkMeaningShare(pages, json, errors)
}

/**
 * meaningShare says how common one meaning is for its English word, so every entry for that meaning (same English
 * word, part of speech and meaning, on any page) lists the same number in frequency.json.
 */
function checkMeaningShare(pages: CheckedPage[], frequency: FrequencyFile, errors: string[]): void {
  const byMeaning = new Map<string, { meaningShare: number; path: string }[]>()
  for (const { path, file } of pages) {
    if (!file) continue
    for (const entry of file.english) {
      const row = entry.id === undefined ? undefined : frequency.rows[entry.id]
      if (row === undefined || entry.word === null) continue
      const key = `"${entry.word}" (${file.partOfSpeech} · ${file.meaning})`
      byMeaning.set(key, [...(byMeaning.get(key) ?? []), { meaningShare: row.meaningShare, path }])
    }
  }
  for (const [key, entries] of byMeaning)
    if (new Set(entries.map(({ meaningShare }) => meaningShare)).size > 1)
      errors.push(
        `frequency.json: ${key} has entries with different meaningShare (${entries.map(({ meaningShare, path }) => `${meaningShare} in ${path}`).join(', ')})`,
      )
}

function checkAliases(root: string, pages: CheckedPage[], errors: string[]): void {
  const json = readTopLevelFile(root, 'aliases.json', validateAliases, errors) as AliasesFile | null
  if (!json || someEntriesUnknown(pages)) return
  const terms = new Set(pages.flatMap(page => page.entryWords))
  for (const term of Object.keys(json))
    if (!terms.has(term)) errors.push(`aliases.json: "${term}" is no page entry's word`)
}

/**
 * Every pictures.json key is a page file's own id, and no page lists one photo twice. As in
 * checkPageLookup, while a page without a usable id exists (already reported) the "not a page id"
 * rule stays quiet, since that page's id cannot be known.
 */
function checkPictures(root: string, pages: CheckedPage[], errors: string[]): void {
  const json = readTopLevelFile(root, 'pictures.json', validatePictures, errors) as PicturesFile | null
  if (!json) return
  const pageIds = new Set(pages.flatMap(({ id }) => (id === null ? [] : [id])))
  const someIdUnknown = pages.some(({ id }) => id === null)
  for (const [pageId, photos] of Object.entries(json)) {
    if (!someIdUnknown && !pageIds.has(pageId)) errors.push(`pictures.json: "${pageId}" is not a page id`)
    const seen = new Set<string>()
    for (const photo of photos) {
      const name =
        'commons' in photo
          ? `Commons file ${photo.commons}`
          : 'pexels' in photo
            ? `Pexels photo ${photo.pexels}`
            : `generated picture ${photo.generated}`
      if (seen.has(name)) errors.push(`pictures.json: page "${pageId}" lists ${name} twice`)
      seen.add(name)
    }
  }
}

/** A word of a reading: a run of letters (any case, accents included) and digits (fullwidth included). */
const READING_WORD = /[\p{Script=Latin}\p{N}]+/gu

/**
 * The words of `reading` that are neither a known syllable nor in `text` word for word (English or a number kept as
 * written), each once, in order.
 */
export function unknownSyllables(reading: string, text: string, known: ReadonlySet<string>): string[] {
  return [...new Set(reading.match(READING_WORD) ?? [])].filter(word => !known.has(word) && !text.includes(word))
}

/** syllables.txt: one toned syllable per line, sorted, no repeats. Null (and reported) when it is missing or malformed. */
function readSyllables(root: string, errors: string[]): Set<string> | null {
  const path = 'syllables.txt'
  if (!existsSync(join(root, path))) {
    errors.push(`${path}: missing`)
    return null
  }
  const lines = readFileSync(join(root, path), 'utf8').split('\n')
  if (lines.at(-1) === '') lines.pop()
  const before = errors.length
  lines.forEach((line, index) => {
    if (!/^[a-z]+[1-6]$/u.test(line))
      errors.push(`${path}:${index + 1}: "${line}" is not a lowercase syllable with a tone digit 1-6`)
    else if (index > 0 && line <= lines[index - 1]!)
      errors.push(`${path}:${index + 1}: "${line}" is out of order or repeated (sort the file)`)
  })
  return errors.length === before ? new Set(lines) : null
}

/** Every toned syllable on a page, in its reading and its sentences' readings, is a known Cantonese syllable. */
function checkSyllables(root: string, pages: CheckedPage[], errors: string[]): void {
  const known = readSyllables(root, errors)
  if (!known) return
  const report = (path: string, what: string, reading: string, text: string) => {
    for (const word of unknownSyllables(reading, text, known))
      errors.push(
        `${path}: ${what} "${reading}" has "${word}", which is not a Cantonese syllable (syllables.txt) nor in "${text}"`,
      )
  }
  for (const { path, file } of pages) {
    if (!file) continue
    report(path, 'reading', file.jyutping, file.traditional)
    for (const reading of file.otherReadings ?? []) report(path, 'other reading', reading, file.traditional)
    for (const sentence of file.exampleSentences)
      report(path, 'sentence reading', sentence.jyutping, sentence.traditional)
  }
}

function checkPageShownText(pages: CheckedPage[], errors: string[]): void {
  for (const { path, valid, file } of pages) {
    if (!valid || !file) continue
    // The page's words together are the note's term: "slice" is fine where any of them, or the meaning, is about slices.
    const words = file.english.flatMap(entry => (entry.word === null ? [] : [entry.word])).join(' ')
    if (file.note !== undefined)
      for (const problem of noteProblems(notePlainText(file.note), words, file.meaning))
        errors.push(`${path}: ${problem}`)
    file.exampleSentences.forEach((example, exampleIndex) => {
      const letters = placeholderLetters(example.english)
      if (letters.length)
        errors.push(`${path}: sentence ${exampleIndex + 1} english has a placeholder letter (${letters.join(', ')})`)
    })
  }
}

/**
 * Each link in a note (`[label](pageId)`, CONTRIBUTING.md, "What one page looks like") opens another page that exists, and its
 * words start with that page's characters; link code that is not a link is an error.
 */
function checkNoteLinks(pages: CheckedPage[], errors: string[]): void {
  const byId = new Map(pages.flatMap(({ file }) => (file ? [[file.id, file] as const] : [])))
  for (const { path, valid, file } of pages) {
    if (!valid || !file) continue
    if (file.note === undefined) continue
    const where = `${path}: note`
    for (const { code } of brokenNoteLinkCode(file.note)) errors.push(`${where} has broken link code near "${code}"`)
    for (const link of noteLinks(file.note)) {
      const target = byId.get(link.pageId)
      if (link.pageId === file.id) errors.push(`${where} links its own page`)
      else if (!target) errors.push(`${where} links a page that does not exist: ${link.pageId}`)
      else if (!link.label.startsWith(target.traditional))
        errors.push(`${where} link "${link.label}" does not start with its page's characters (${target.traditional})`)
    }
  }
}

/** A noun's classifiers are measure word pages, and only a noun has any; their English is for them alone. */
function checkClassifiers(pages: CheckedPage[], errors: string[]): void {
  const byId = new Map(pages.flatMap(({ file }) => (file ? [[file.id, file] as const] : [])))
  for (const { path, file } of pages) {
    for (const id of Object.keys(file?.classifierEnglish ?? {}))
      if (!file?.classifiers?.includes(id))
        errors.push(`${path}: classifierEnglish ${id} is not one of the page's classifiers`)
    if (!file?.classifiers) continue
    if (file.cantonesePartOfSpeech !== 'noun')
      errors.push(`${path}: only a noun (cantonesePartOfSpeech) has classifiers`)
    for (const id of file.classifiers) {
      const target = byId.get(id)
      if (!target) errors.push(`${path}: classifier ${id} is not a page id`)
      else if (target.cantonesePartOfSpeech !== 'measure word')
        errors.push(`${path}: classifier ${id} (${target.traditional}) is not a measure word page`)
    }
  }
}

/** Runs every check in this file against the repo at `root` and returns the list of error messages (empty means the repo is clean). */
export function checkRepo(root: string): string[] {
  const errors: string[] = []
  const index = readCorpusIndex(root)
  const pages = checkPages(root, index, errors)
  checkPageIds(pages, errors)
  checkPageReadings(pages, errors)
  checkNoteLinks(pages, errors)
  checkClassifiers(pages, errors)
  checkSentenceIds(pages, errors)
  checkCantohokCopies(index, errors)
  checkPageLookup(root, pages, errors)
  checkFrequency(root, pages, errors)
  checkAliases(root, pages, errors)
  checkPictures(root, pages, errors)
  checkPageShownText(pages, errors)
  checkSyllables(root, pages, errors)
  errors.push(...checkCorpus(root))
  return errors
}

if (import.meta.main) {
  const errors = checkRepo(process.cwd())
  for (const error of errors) console.error(error)
  console.log(errors.length ? `${errors.length} problem(s)` : 'OK')
  process.exit(errors.length ? 1 : 0)
}
