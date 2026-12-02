// One small job: list every Cantonese page file (cantonese/*.json, and anything below it) in the dictionary, so the other scripts don't
// each have to know how to walk those folders.
// Used by check.ts, export.ts and new-id.ts. There's no command to run this
// file by itself.
import { existsSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'

/** Every .json file under cantonese/ (subfolders too, so check can refuse them), repo-relative with `/` separators, sorted; empty when there is no cantonese/ folder. */
export function listPageFiles(root: string): string[] {
  const dir = join(root, 'cantonese')
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.json'))
    .map(name => `cantonese/${name.split(sep).join('/')}`)
    .sort()
}
