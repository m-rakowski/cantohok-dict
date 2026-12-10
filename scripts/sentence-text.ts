// How a line's text is compared with the text its source wrote, to say whether it was changed here. It imports nothing,
// so a tool outside this repository can load the same function by type stripping.

/** Trimmed, runs of whitespace collapsed: a space added around a sentence, or doubled inside it, is not a change. */
export function normalizeSentenceText(value: string): string {
  return value.trim().replace(/\s+/gu, ' ')
}
