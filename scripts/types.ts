// The shapes of the dictionary's data, all in one place, so every script
// agrees on what a page or a row looks like. TypeScript uses these
// to catch a typo or a missing field while a script is being written, before
// it ever runs. There's no command to run this file by itself — the other
// scripts import from it.
export interface Example {
  /** A page sentence's permanent name, unique on its page (page.schema.json requires it). An exported row's copy has none. */
  id?: string
  english: string
  traditional: string
  jyutping: string
  /** Where a page sentence came from (page.schema.json requires it). */
  source?: SentenceSource
}

/** Who wrote a sentence (`by`, and its corpus/cantohok/ `line` once it has one), or the corpus line it was copied from; `englishBy` names who wrote its English when someone else did. */
export type SentenceSource =
  { by: string; englishBy?: string; line?: string } | { corpus: string; line: string; englishBy?: string }

/** A word that needs a warning (`schema/page.schema.json`): read but not said, swearing, or street talk. An ordinary word has none. */
export type Register = 'written' | 'vulgar' | 'slang'

export interface Row {
  id: string
  partOfSpeech: string
  meaning: string
  traditional: string
  jyutping: string
  register?: Register
  note: string
  example?: Example
  /** A person has checked the page's meaning and note (`PageFile.checked`). */
  checked?: true
}

/**
 * One English word of a page. An entry with an `id` came from the dictionary's first build or was given one since; an
 * entry without an `id` is one an editor added. What the page says about its words (meaning, note, register,
 * sentences) is the page's, once.
 */
export interface EnglishEntry {
  /** Null when English has no word for it (a sentence-final particle like 啊); the page's `meaning` then says what it does. */
  word: string | null
  id?: string
}

/**
 * A Cantonese word page: cantonese/<traditional>_<partOfSpeech>_<id>.json (or <traditional>_<id>.json with no English
 * word). It has one reading and one sense; a second sense of the same word is a second page file. So it has one
 * meaning, one note, one register and one list of sentences, whichever of its English words a reader came by.
 */
export interface PageFile {
  id: string
  traditional: string
  /** The English word's type; null exactly when no entry has an English word. */
  partOfSpeech: string | null
  jyutping: string
  /** What the word means on this page, in plain words. */
  meaning: string
  note?: string
  register?: Register
  /** A person has checked this page's meaning and note; absent, they are as the AI wrote them. */
  checked?: true
  english: EnglishEntry[]
  /** The sentences the page shows (always present, possibly empty). */
  exampleSentences: Example[]
  /** What kind of word it is in Cantonese ("time word"); `partOfSpeech` is the English word's. */
  cantonesePartOfSpeech?: string
  /** Other ways the same word is said (呢 "this": ni1 beside nei1), none equal to `jyutping`. */
  otherReadings?: string[]
  /** Other spellings of the word, none equal to `traditional`. */
  variants?: string[]
  /** What the noun is counted with: the page ids of its measure words, the most said first. */
  classifiers?: string[]
  /** The noun counted with each of them, in English, by the measure word's page id: 條麵包 is "a loaf of bread". */
  classifierEnglish?: Record<string, string>
  /** The open dictionary the page was first written from, credited on the page (schema/page.schema.json). */
  basedOn?: 'cccanto' | 'cccedict' | 'wiktionary'
}

/** The link lookup (pages-by-id.json): every English row id and every page id, mapped to a page id. */
export type PageLookup = Record<string, string>

export interface FrequencyFile {
  rows: Record<string, { meaningShare: number; share: number; order: number }>
  words: Record<string, number>
}

export type AliasesFile = Record<string, string[]>

/** One hand-picked Wikimedia Commons photo: the file's page id (https://commons.wikimedia.org/?curid=<commons>), its license and its author. */
export interface CommonsPhoto {
  commons: number
  author?: string
  license: string
}

/**
 * One Pexels photo (https://www.pexels.com/photo/<pexels>/), under the Pexels License: its id, its
 * file name on https://images.pexels.com/photos/<pexels>/ and its photographer.
 */
export interface PexelsPhoto {
  pexels: number
  file: string
  author: string
}

/**
 * A picture generated with an AI image model for CantoHok: its number alone. It has no author, no
 * license and no source page; the maintainers add these.
 */
export interface GeneratedPicture {
  generated: number
}

export type PicturePhoto = CommonsPhoto | PexelsPhoto | GeneratedPicture

/** pictures.json: a page id → that page's photos, in display order. */
export type PicturesFile = Record<string, PicturePhoto[]>

/** The corpora under corpus/, one folder each: the open sources and the sentences written for this dictionary. */
export const CORPUS_SOURCES = [
  'tatoeba',
  'hkcancor',
  'hambaanglaang',
  'commonvoice',
  'cantohok',
  'wiktionary',
  'wikipedia',
] as const
export type CorpusSource = (typeof CORPUS_SOURCES)[number]

export const ID_PATTERN = /^[a-z0-9]{8}$/

/** Where a Cantonese page's file lives, relative to the repo root. A page with no English type leaves it out (啊_<id>.json). */
export function pagePath(traditional: string, partOfSpeech: string | null, id: string): string {
  return partOfSpeech === null
    ? `cantonese/${traditional}_${id}.json`
    : `cantonese/${traditional}_${partOfSpeech}_${id}.json`
}

// Characters no file name may hold on Windows (and "/" on any system).
const FORBIDDEN_IN_FILE_NAME = new Set('/\\:*?"<>|')

// Neither part can end the file name: it always continues with
// `_<partOfSpeech>_<id>.json` after the characters and `_<id>.json` after the
// part of speech, so a trailing "." or " " is fine in both.
function textProblem(label: string, text: string): string | null {
  const s = label === 'characters' ? '' : 's'
  for (const char of text) {
    if (char === '/')
      return `${label} "${text}" contain${s} "/", which cannot appear in a file name; write "／" (U+FF0F, fullwidth slash) instead`
    if (FORBIDDEN_IN_FILE_NAME.has(char))
      return `${label} "${text}" contain${s} "${char}", which cannot appear in a file name`
    if (/\p{Cc}/u.test(char))
      return `${label} "${text}" contain${s} a control character, which cannot appear in a file name`
  }
  return null
}

/** Null when a page's characters and part of speech can make a file name; otherwise a message naming what cannot. */
export function pageNameProblem(traditional: string, partOfSpeech: string | null): string | null {
  return (
    textProblem('characters', traditional) ??
    (partOfSpeech === null ? null : textProblem('part of speech', partOfSpeech))
  )
}

/** One word of a line's cut: the dictionary page it is in this sentence (null: none fits). */
export interface CorpusCutWord {
  w: string
  /** The place of each of its characters in the text, counted in Unicode code points from 0. Only in a cut whose words do not stand side by side. */
  at?: number[]
  page: string | null
  asExample?: 'great' | 'ok' | 'poor'
}

/** One sentence as corpus/<source>/<hh>.jsonl stores it. Which fields a source's lines carry is its schema's to say. */
export interface CorpusLine {
  id: string
  text: string
  /** The text as the source wrote it, kept only when `text` was changed here. */
  sourceText?: string
  jyutping: string | null
  jyutpingBy?: string
  /** A Tatoeba translation carries Tatoeba's own `id`; one a contributor wrote here carries none. */
  english: { by: string | null; text: string; id?: number }[]
  /** A cantohok line's writer. */
  by?: string
  words?: { text: string; jyutping: string; pos?: string }[]
  cut?: CorpusCutWord[]
  /** A person corrected the cut. */
  cutBy?: 'contributor'
  /** A wiktionary line's Wiktionary pages, and a quotation's citation. */
  pages?: string[]
  citation?: string
  /** A person confirmed the line's machine-made parts as they read. Absent means not checked. */
  checked?: true
}
