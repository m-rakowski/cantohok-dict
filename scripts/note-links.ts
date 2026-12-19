// Links inside a note: `[label](pageId)`. The label is the words a reader sees (the characters, and the jyutping as
// written); the id is a page file's own id. CantoHok draws a link; every other reader of a note (the export, Anki,
// search rows) shows the label alone. CONTRIBUTING.md, "What one page looks like".

const LINK = /\[([^[\]\n]+)\]\(([a-z0-9]{8})\)/g
/** Text that looks like link code: `[…](…)`, with or without its `)`, or a bare `](`. Kept only when it holds `](`. */
const CODE_LIKE = /\[[^[\]\n]*\]\([^)\n]*\)?|\]\(/g

export interface NoteLink {
  start: number
  end: number
  label: string
  pageId: string
}

/** Each link of a note, with where it stands. */
export function noteLinks(note: string): NoteLink[] {
  return [...note.matchAll(LINK)].map(match => ({
    start: match.index,
    end: match.index + match[0].length,
    label: match[1]!,
    pageId: match[2]!,
  }))
}

/** The note as a reader without links sees it: each link's words, no code. */
export function notePlainText(note: string): string {
  return note.replace(LINK, '$1')
}

/**
 * Link code that is not a link: a `](` outside a valid link, `[label](` without its `)`, or an id that is not eight
 * lowercase letters and digits. A lone `[` or `]` is text (方括號's note names both).
 */
export function brokenNoteLinkCode(note: string): { start: number; end: number; code: string }[] {
  const masked = note.replace(LINK, link => ' '.repeat(link.length))
  return [...masked.matchAll(CODE_LIKE)]
    .filter(match => match[0].includes(']('))
    .map(match => ({ start: match.index, end: match.index + match[0].length, code: match[0] }))
}

/** The note with each link rewritten by `change`: a new `[label](id)`, or the label alone when it gives null. */
export function rewriteNoteLinks(note: string, change: (link: NoteLink) => string | null): string {
  return note.replace(LINK, (code, label: string, pageId: string, start: number) => {
    const link = { start, end: start + code.length, label, pageId }
    const into = change(link)
    return into === null ? label : `[${label}](${into})`
  })
}
