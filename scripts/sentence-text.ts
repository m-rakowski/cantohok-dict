// How a line's text is compared with the text its source wrote (was it changed here?) and with its reading (does the
// reading keep its marks?). It imports nothing,
// so a tool outside this repository can load the same function by type stripping.

/** Trimmed, runs of whitespace collapsed: a space added around a sentence, or doubled inside it, is not a change. */
export function normalizeSentenceText(value: string): string {
  return value.trim().replace(/\s+/gu, ' ')
}

/** The punctuation and symbols of a text, in order: what a reading copies from its sentence as it is. */
export function marksOf(text: string): string {
  return (text.match(/[\p{P}\p{S}]/gu) ?? []).join('')
}
