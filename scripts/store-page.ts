// `pnpm store-page cantonese/<file>.json …`: stores a page whose sentences are written out (a page pasted from an
// editor, or written by hand) the way this dictionary keeps every page: each sentence a pointer at its corpus line,
// and each new one a corpus/cantohok/ line under a fresh id. A page already stored as pointers is left as it is.
// It refuses a page whose sentence rewords another corpus's line: that is a fix to the line itself.
import { collectTakenIds, newId } from './new-id.ts'
import { readPageFile, storePageFile } from './sentences.ts'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Stores each page in `paths` (relative to `root`), minting ids no page, entry, sentence or line uses. */
export function storePages(root: string, paths: string[]): void {
  const taken = collectTakenIds(root)
  const mint = () => {
    const id = newId(taken)
    taken.add(id)
    return id
  }
  for (const path of paths) storePageFile(root, path, JSON.parse(readFileSync(join(root, path), 'utf8')), mint)
}

if (import.meta.main) {
  const paths = process.argv.slice(2)
  if (paths.length === 0) {
    console.error('Usage: pnpm store-page cantonese/<file>.json …')
    process.exit(2)
  }
  storePages(process.cwd(), paths)
  for (const path of paths)
    console.log(`stored ${path}: ${readPageFile(process.cwd(), path).exampleSentences.length} sentences`)
}
