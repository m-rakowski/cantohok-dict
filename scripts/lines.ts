// How a corpus line is written down: its one canonical form, the file it lives in, and line order. No dependency
// beyond Node, so the resolver (sentences.ts) and an app importing it can write lines too.
import { createHash } from 'node:crypto'
import type { CorpusSource } from './types.ts'

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(item => sortKeys(item))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map(key => [key, sortKeys((value as Record<string, unknown>)[key])]),
  )
}

/** The one accepted form of a line. */
export function canonicalLine(value: unknown): string {
  return JSON.stringify(sortKeys(value))
}

/** `<source>/<hh>.jsonl`: the file a line with this id belongs in. */
export function lineFile(source: CorpusSource, id: string): string {
  return `${source}/${createHash('sha1').update(id, 'utf8').digest('hex').slice(0, 2)}.jsonl`
}

export function compareIds(source: CorpusSource, a: string, b: string): number {
  if (source === 'tatoeba') return Number(a) - Number(b)
  return a < b ? -1 : a > b ? 1 : 0
}
