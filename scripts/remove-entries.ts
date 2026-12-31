// Deletes English words, or whole pages, and everything in the repo that pointed at them, so the check still
// passes: a page left with no English word goes too; its pages-by-id.json lines, its photos, and the sentence words
// that named it are dropped, or go to a page that replaces it; frequency rows, words and aliases that nothing holds
// any more are dropped.
//
//   node scripts/remove-entries.ts [--into <pageId>] <id>...
//
// An <id> is an English word's id or a page's id (the whole page). --into names the page that replaces every page
// this removes, for a merge: their old links and sentence words go there instead of being dropped, and so do their
// photos and a noun's classifiers when it has none (only the first removed page's, by id); a noun that listed a
// removed measure word lists the page that replaces it, or no longer lists it; a note's link to a removed page opens it too when
// its words start with its characters, and is otherwise left as its words. One --into applies to every id in the call, words
// included: their old links go to it too, so run unrelated deletions separately. Nothing is written unless every id
// exists. Run `pnpm format` after it, then `pnpm check`.
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { canonicalLine } from './lines.ts'
import { listPageFiles } from './repo.ts'
import { rewriteNoteLinks } from './note-links.ts'
import {
  CORPUS_SOURCES,
  type AliasesFile,
  type CorpusLine,
  type FrequencyFile,
  type PageFile,
  type PageLookup,
  type PicturesFile,
} from './types.ts'

export interface PruneInput {
  /** The pages as they were before this change: every page removed, and every page a word left. */
  oldPages: PageFile[]
  /** The pages that no longer exist. */
  removedPageIds: ReadonlySet<string>
  /** The page that replaces every removed page, if one does. */
  into?: string
}

const LOOKUP = 'pages-by-id.json'
const entryIds = (page: PageFile) => page.english.flatMap(entry => (entry.id ? [entry.id] : []))
const entryWords = (page: PageFile) => page.english.flatMap(entry => (entry.word ? [entry.word] : []))
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T
}

/** Every page in the repo now. */
function readPages(root: string): { path: string; page: PageFile }[] {
  return listPageFiles(root).map(path => ({ path, page: readJson<PageFile>(join(root, path)) }))
}

/**
 * After pages were removed or words left pages, takes out of the lookup files and the corpus what pointed at them, so
 * the check passes. `beforeWrite(path)` is called with each repo-relative path before it is written. Returns one line
 * per thing a person may want to know: photos dropped or moved, sentence words that lost their page.
 */
export function pruneAfter(
  root: string,
  { oldPages, removedPageIds, into }: PruneInput,
  beforeWrite: (path: string) => void = () => {},
): string[] {
  const report: string[] = []
  const pages = readPages(root).map(({ page }) => page)
  const heldIds = new Set(pages.flatMap(page => entryIds(page)))
  const heldWords = new Set(pages.flatMap(page => entryWords(page)))
  const goneIds = new Set(oldPages.flatMap(page => entryIds(page)).filter(id => !heldIds.has(id)))
  const goneWords = new Set(oldPages.flatMap(page => entryWords(page)).filter(word => !heldWords.has(word)))
  const named = (pageId: string) => {
    const page = oldPages.find(old => old.id === pageId)
    return page ? `${page.traditional} (page ${pageId})` : `page ${pageId}`
  }
  const update = <T>(name: string, change: (value: T) => boolean) => {
    const path = join(root, name)
    if (!existsSync(path)) return
    const value = readJson<T>(path)
    if (!change(value)) return
    beforeWrite(name)
    writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
  }
  const drop = (object: Record<string, unknown>, keys: Iterable<string>) =>
    [...keys].map(key => Object.hasOwn(object, key) && delete object[key]).includes(true)

  update<PageLookup>(LOOKUP, lookup => {
    let changed = false
    for (const [key, pageId] of Object.entries(lookup)) {
      if (!removedPageIds.has(pageId)) continue
      if (into) lookup[key] = into
      else delete lookup[key]
      changed = true
    }
    // A word that left a page that stays keeps its line: its old link still opens that page. With a replacing page,
    // it opens that one.
    if (into)
      for (const id of goneIds)
        if (Object.hasOwn(lookup, id) && lookup[id] !== into) {
          lookup[id] = into
          changed = true
        }
    return changed
  })
  update<FrequencyFile>('frequency.json', frequency =>
    [drop(frequency.rows, goneIds), drop(frequency.words, goneWords)].includes(true),
  )
  update<AliasesFile>('aliases.json', aliases => drop(aliases, goneWords))
  update<PicturesFile>('pictures.json', pictures => {
    let changed = false
    for (const pageId of [...removedPageIds].sort()) {
      const photos = pictures[pageId]
      if (!photos) continue
      delete pictures[pageId]
      changed = true
      const count = plural(photos.length, 'photo')
      if (into && !pictures[into]) {
        pictures[into] = photos
        report.push(`Moved ${count} of ${named(pageId)} to page ${into}.`)
      } else {
        report.push(
          `Dropped ${count} of ${named(pageId)}: ${into ? `page ${into} has its own` : 'no page replaces it'}.`,
        )
      }
    }
    return changed
  })
  if (removedPageIds.size > 0) report.push(...pruneCorpus(root, removedPageIds, into, named, beforeWrite))
  if (removedPageIds.size > 0) report.push(...pruneNoteLinks(root, removedPageIds, into, named, beforeWrite))
  if (into) report.push(...moveClassifiers(root, oldPages, removedPageIds, into, named, beforeWrite))
  if (removedPageIds.size > 0) report.push(...pruneClassifiers(root, removedPageIds, into, named, beforeWrite))
  return report
}

/**
 * A note's link to a removed page (`[label](pageId)`, CONTRIBUTING.md, "What one page looks like") opens `into` when its words
 * start with that page's characters, the check's rule; otherwise its words stay, unlinked. Only the note's text in the
 * file changes, so the file keeps its layout.
 */
function pruneNoteLinks(
  root: string,
  removedPageIds: ReadonlySet<string>,
  into: string | undefined,
  named: (pageId: string) => string,
  beforeWrite: (path: string) => void,
): string[] {
  const pages = readPages(root)
  const intoPage = pages.find(({ page }) => page.id === into)?.page
  const counts = new Map<string, number>()
  for (const { path, page } of pages) {
    let text = readFileSync(join(root, path), 'utf8')
    if (page.note !== undefined) {
      const note = rewriteNoteLinks(page.note, link => {
        if (!removedPageIds.has(link.pageId)) return link.pageId
        // Never onto the note's own page: a merge's replacing page may be the one that linked the removed one.
        const opens =
          intoPage && intoPage.id !== page.id && link.label.startsWith(intoPage.traditional) ? intoPage.id : null
        const key = `${link.pageId}\n${opens ?? ''}`
        counts.set(key, (counts.get(key) ?? 0) + 1)
        return opens
      })
      if (note !== page.note) text = text.replace(JSON.stringify(page.note), JSON.stringify(note))
    }
    if (text === readFileSync(join(root, path), 'utf8')) continue
    beforeWrite(path)
    writeFileSync(join(root, path), text)
  }
  return [...counts]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, count]) => {
      const [pageId, opens] = key.split('\n') as [string, string]
      return `${plural(count, 'note link')} to ${named(pageId)}: ${opens ? `${count === 1 ? 'it opens' : 'they open'} page ${opens} now` : `${count === 1 ? 'its words stay' : 'their words stay'}, unlinked`}.`
    })
}

/** As with photos: a noun that has no classifiers takes those, and their English, of the first noun, by id, merged into it. */
function moveClassifiers(
  root: string,
  oldPages: PageFile[],
  removedPageIds: ReadonlySet<string>,
  into: string,
  named: (pageId: string) => string,
  beforeWrite: (path: string) => void,
): string[] {
  const target = readPages(root).find(({ page }) => page.id === into)
  let page = target?.page
  return oldPages
    .filter(old => removedPageIds.has(old.id) && old.classifiers)
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map(({ id, classifiers, classifierEnglish }) => {
      if (!target || page?.cantonesePartOfSpeech !== 'noun')
        return `Dropped the classifiers of ${named(id)}: page ${into} is not a noun.`
      if (page.classifiers) return `Dropped the classifiers of ${named(id)}: page ${into} has its own.`
      page = { ...page, classifiers, ...(classifierEnglish ? { classifierEnglish } : {}) }
      beforeWrite(target.path)
      writeFileSync(join(root, target.path), `${JSON.stringify(page, null, 2)}\n`)
      return `Moved the classifiers of ${named(id)} to page ${into}.`
    })
}

/** Nouns that listed a removed measure word list `into` in its place when that is a measure word page too, else drop it; its English goes with it. */
function pruneClassifiers(
  root: string,
  removedPageIds: ReadonlySet<string>,
  into: string | undefined,
  named: (pageId: string) => string,
  beforeWrite: (path: string) => void,
): string[] {
  const pages = readPages(root)
  const instead = pages.find(({ page }) => page.id === into && page.cantonesePartOfSpeech === 'measure word')?.page.id
  const counts = new Map<string, number>()
  for (const { path, page } of pages) {
    const gone = page.classifiers?.filter(id => removedPageIds.has(id)) ?? []
    if (!page.classifiers || gone.length === 0) continue
    for (const id of gone) counts.set(id, (counts.get(id) ?? 0) + 1)
    const { classifiers, classifierEnglish = {}, ...rest } = page
    const left = [...new Set(classifiers.flatMap(id => (removedPageIds.has(id) ? (instead ?? []) : id)))]
    // The page that stands in keeps its own English when the noun listed it already.
    const moved = gone.find(id => classifierEnglish[id])
    const english = Object.fromEntries(
      left.flatMap(id => {
        const text = classifierEnglish[id] ?? (id === instead && moved ? classifierEnglish[moved] : undefined)
        return text === undefined ? [] : [[id, text]]
      }),
    )
    const kept = {
      ...rest,
      ...(left.length > 0 ? { classifiers: left } : {}),
      ...(Object.keys(english).length > 0 ? { classifierEnglish: english } : {}),
    }
    beforeWrite(path)
    writeFileSync(join(root, path), `${JSON.stringify(kept, null, 2)}\n`)
  }
  return [...counts]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([pageId, count]) => {
      const list = count === 1 ? 'it lists' : 'they list'
      return `${plural(count, 'noun')} ${count === 1 ? 'was' : 'were'} counted with ${named(pageId)}: ${list} ${instead ? `page ${instead} now` : 'it no more'}.`
    })
}

/** Sentence words that named a removed page name `into`, or none (and are then no longer rated as an example). */
function pruneCorpus(
  root: string,
  removedPageIds: ReadonlySet<string>,
  into: string | undefined,
  named: (pageId: string) => string,
  beforeWrite: (path: string) => void,
): string[] {
  const counts = new Map<string, number>()
  for (const source of CORPUS_SOURCES) {
    const dir = join(root, 'corpus', source)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)
      .filter(file => file.endsWith('.jsonl'))
      .sort()) {
      const path = join(dir, name)
      const text = readFileSync(path, 'utf8')
      let changed = false
      const next = text.split('\n').map(json => {
        if (!json.includes('"page":')) return json
        const line = JSON.parse(json) as CorpusLine
        let touched = false
        for (const word of line.cut ?? []) {
          if (word.page === null || !removedPageIds.has(word.page)) continue
          counts.set(word.page, (counts.get(word.page) ?? 0) + 1)
          if (into) word.page = into
          else {
            word.page = null
            delete word.asExample
          }
          touched = true
        }
        if (!touched) return json
        changed = true
        return canonicalLine(line)
      })
      if (!changed) continue
      beforeWrite(`corpus/${source}/${name}`)
      writeFileSync(path, next.join('\n'))
    }
  }
  return [...counts]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(
      ([pageId, count]) =>
        `${plural(count, 'sentence word')} named ${named(pageId)}: ${count === 1 ? 'it names' : 'they name'} ${into ? `page ${into}` : 'no page'} now.`,
    )
}

/**
 * Deletes the English words and pages with these ids, then everything that pointed at them (`pruneAfter`). Refuses,
 * writing nothing, when an id is on no page, or the replacing page is missing or removed itself.
 */
export function removeEntries(
  root: string,
  ids: string[],
  {
    into,
    beforeWrite = () => {},
    refuse = () => null,
  }: {
    into?: string
    beforeWrite?: (path: string) => void
    /** Called before anything is written, with every page and word id that will stop existing; a reason refuses. */
    refuse?: (goneIds: string[]) => string | null
  } = {},
): { report: string[] } {
  const pages = readPages(root)
  const pageOf = new Map<string, { path: string; page: PageFile }>()
  for (const item of pages) {
    pageOf.set(item.page.id, item)
    for (const id of entryIds(item.page)) pageOf.set(id, item)
  }
  const unknown = ids.filter(id => !pageOf.has(id))
  if (unknown.length > 0) throw new Error(`no page or English word has the id ${unknown.join(', ')}`)
  if (into !== undefined && !pages.some(({ page }) => page.id === into)) throw new Error(`no page has the id ${into}`)

  const wanted = new Set(ids)
  const report: string[] = []
  const oldPages: PageFile[] = []
  const removedPageIds = new Set<string>()
  const edits: { path: string; page: PageFile }[] = []
  for (const { path, page } of pages) {
    const whole = wanted.has(page.id)
    const left = whole ? [] : page.english.filter(entry => !(entry.id && wanted.has(entry.id)))
    if (left.length === page.english.length) continue
    oldPages.push(page)
    if (left.length === 0) {
      removedPageIds.add(page.id)
      report.push(`Deleted ${page.traditional} (page ${page.id})${whole ? '' : ': its last English word went'}.`)
      continue
    }
    for (const gone of page.english.filter(item => !left.includes(item)))
      report.push(`Deleted "${gone.word}" (${gone.id}) from ${page.traditional} (page ${page.id}).`)
    edits.push({ path, page: { ...page, english: left } })
  }
  if (into !== undefined && removedPageIds.has(into))
    throw new Error(`page ${into} replaces a removed page but is removed itself`)
  const goneIds = oldPages.flatMap(page => [
    ...(removedPageIds.has(page.id) ? [page.id] : []),
    ...entryIds(page).filter(id => !edits.some(edit => edit.page.id === page.id && entryIds(edit.page).includes(id))),
  ])
  const reason = refuse(goneIds.sort())
  if (reason !== null) throw new Error(reason)

  for (const { path, page } of edits) {
    beforeWrite(path)
    writeFileSync(join(root, path), `${JSON.stringify(page, null, 2)}\n`)
  }
  for (const { path, page } of pages)
    if (removedPageIds.has(page.id)) {
      beforeWrite(path)
      unlinkSync(join(root, path))
    }
  report.push(...pruneAfter(root, { oldPages, removedPageIds, ...(into ? { into } : {}) }, beforeWrite))
  return { report }
}

if (import.meta.main) {
  const { values, positionals: ids } = parseArgs({ allowPositionals: true, options: { into: { type: 'string' } } })
  if (ids.length === 0) {
    console.error('usage: node scripts/remove-entries.ts [--into <pageId>] <id>...')
    process.exit(2)
  }
  const { report } = removeEntries(process.cwd(), ids, values.into ? { into: values.into } : {})
  for (const line of report) console.log(line)
  console.log('Now run `pnpm format`, then `pnpm check`.')
}
