# Contributing

Thanks for helping fix or grow this dictionary. This page explains how the
files are laid out and the steps to change them.

## The files

- `words/<letter>/<word>.json` — **legacy, do not edit.** One file per
  English word: the English-keyed rows the pages were built from, kept for
  reference only (`words/README.md`). Edit the page files in `cantonese/`.
- `cantonese/<characters>_<part of speech>_<id>.json` — one file per Cantonese
  word page, such as `cantonese/揮手_verb_vonj8c12.json`. A page has one
  reading, in `jyutping` beside `traditional`, and one sense. It holds
  exactly what the site shows for that word and sense: one or more English
  words that mean the same thing, each with its own short meaning, examples
  and optional `note`. The page itself has no meaning or note: they belong to
  the English words.
  Add a note only to warn about something the examples cannot show. The
  page's `id` never changes: if you rename the file (say, to fix the
  characters), keep the `id` as it is. Every file must be named after the
  `traditional`, `partOfSpeech` and `id` inside it (just `traditional` and `id`
  when `partOfSpeech` is null, `啊_abcd1234.json`); `pnpm run check` tells you
  the expected name. Page files sit directly in `cantonese/`, not in subfolders.
- `pages-by-id.json` — a lookup from every English row `id` and every page
  `id` to the page it belongs to, so an old link to a row still finds its
  page. It was first written by a script. When you add a new page, add a line
  mapping the page's `id` to itself, and a line pointing each `id` of an
  English entry you give it at the page. The
  `words/` files and the `cantonese/` files may disagree about how meanings
  are grouped; that is expected.
- `frequency.json` — this file decides the order words and meanings are
  learned in. It has two parts:
  - `words.<term>` is a word's place in the learning order. First comes the
    word's CEFR level (CEFR-J A1 through B2, then Octanove C1–C2 for harder
    words). Within the same level, words are ordered by how common they are.
    1 means "first". `999999` means "we don't know its rank yet."
  - `rows.<id>` holds three numbers for one row (one Cantonese word) in
    `words/`: `order` is a whole number, 0 or more, that was the row's position
    in its word file, `meaningShare` says how common that whole meaning is for the
    English word, and `share` says how common this particular Cantonese word
    is for that meaning. Those two numbers come from an AI's estimate, not
    from counting real text. The word rank, `meaningShare` and `share`
    exist only to decide what order things are shown in. They are
    not a claim about how often people actually say the word.
- `aliases.json` — other spellings or forms of a word that should lead to it,
  for example `"child": ["children"]`. Only words that have another form
  listed here appear in this file.
- `pictures.json` — pictures that show a page's word, keyed by the page's `id`,
  in the order they are shown. A picture is one of three kinds:
  - [Wikimedia Commons](https://commons.wikimedia.org), for things that look
    different in Hong Kong or Macau: `commons` is the file's page id (the
    number in `https://commons.wikimedia.org/?curid=<id>`), with its `license`
    and `author` copied from the file's Commons page. Only free licenses are
    accepted (the list is in `schema/pictures.schema.json`), and every
    "CC BY" license needs the author's name.
  - [Pexels](https://www.pexels.com), for everyday things: `pexels` is the
    photo's id (the number in `https://www.pexels.com/photo/<id>/`), `file`
    its file name under `https://images.pexels.com/photos/<id>/`, and
    `author` the photographer. Every Pexels photo is under the
    [Pexels License](https://www.pexels.com/license/).
  - A picture generated with an AI image model for CantoHok, for words no photo
    can show (grammar words such as "but" or "if"): `generated` is its number,
    and nothing else is listed. These are added by the maintainers only, and
    never show a real person.

  The pictures themselves are not in this repo: only the ids and the credits
  are.

- `corpus/<source>/<hh>.jsonl` — real sentences from four open corpora, one
  sentence per line, each with its Jyutping and English. To fix a reading or a
  translation, edit that line in place and keep it on one line, with the keys
  in the same (sorted) order: `pnpm run check` refuses any other form. For an
  HKCanCor or Hambaanglaang reading, fix the word's reading in `words` and the
  top-level `jyutping` together. The sentence's own text is the corpus's, so
  leave `text` as it is. [corpus/README.md](corpus/README.md) has the line
  format, how to fix each source, and the licenses.

- `schema/` — a set of rules (JSON Schema) that every file above must follow.
  If your editor is set up (see below), it warns you the moment a field is
  missing or misspelled, before you even save.

## Editor setup

If you use VS Code, you don't need to install anything. `.vscode/settings.json`
already tells VS Code to check `words/**/*.json`, `cantonese/*.json`,
`pages-by-id.json`, `frequency.json`, `aliases.json` and `pictures.json` against the rules in
`schema/`. Open any of those files and
mistakes are underlined as you type.

## What one row looks like

Each English word's file holds one or more rows — one row per Cantonese word
that can translate it. Here's a real row, for the English word "interesting":

```json
{
  "id": "q4t7x2a9",
  "partOfSpeech": "adj",
  "meaning": "arousing attention; engaging",
  "traditional": "有趣",
  "jyutping": "jau5 ceoi3",
  "note": "Use 有趣 as the all-purpose choice for something that engages your attention or holds your interest.",
  "example": {
    "english": "This book about marine life is interesting.",
    "traditional": "呢本書講海洋生物，好有趣。",
    "jyutping": "ni1 bun2 syu1 gong2 hoi2 joeng4 sang1 mat6 hou2 jau5 ceoi3"
  }
}
```

What each field means:

- `id` — a short code that names this exact row. **Never change an existing
  `id`.** A brand-new row gets a brand-new `id`: 8 lowercase letters or
  digits, made for you by `pnpm run new-id` (see the steps below).
- `partOfSpeech` — the word's grammatical type, e.g. `adj`, `noun`, `verb`.
- `meaning` — a short description of which sense of the English word this row
  is for. Two rows with the _same_ `partOfSpeech` and the _same_ `meaning`
  are two different Cantonese words for that one meaning.
- `traditional` — the Cantonese word, in traditional Chinese characters.
- `jyutping` — how to say it, written in Jyutping romanization.
- `note` — a plain-English sentence on when to reach for this word rather
  than another one with the same meaning.
- `example` — one example sentence, given in English, in Cantonese
  characters, and in Jyutping.
- `register` — only added when it matters, to flag that a word is
  `colloquial`, `written`, `formal`, and so on. Most rows don't need it.

## What one page looks like

A page file holds everything the site shows for one Cantonese word with one
part of speech, one reading and one sense. Here is
`cantonese/揮手_verb_vonj8c12.json`:

```json
{
  "id": "vonj8c12",
  "partOfSpeech": "verb",
  "english": [
    {
      "id": "i0dcd0tv",
      "word": "wave",
      "meaning": "wave your hand hello/goodbye",
      "note": "This is the all-purpose choice for waving your hand in greeting or goodbye, including a farewell signal.",
      "exampleSentences": [
        {
          "id": "k3m9x2pq",
          "english": "I wave to him when I leave.",
          "traditional": "我走嗰陣同佢揮手。",
          "jyutping": "ngo5 zau2 go2 zan6 tung4 keoi5 fai1 sau2。",
          "source": { "by": "gpt-5.6-luna" }
        }
      ]
    }
  ],
  "traditional": "揮手",
  "jyutping": "fai1 sau2"
}
```

- A page has an `id` (8 lowercase letters or digits), the `traditional`
  characters, a `partOfSpeech`, the reading in `jyutping`, and a list of
  `english` entries (at least one). A page has no `meaning`, `note` or
  `register` of its own (each English entry carries its own), and no `boxes`
  list: a page with any of these is refused. `partOfSpeech`
  is one of: `noun`, `verb`, `adj` (adjective), `adv` (adverb), `prep`
  (preposition), `pron` (pronoun), `det` (determiner), `conj` (conjunction),
  `num` (number), `name` (a proper noun), `intj` (interjection), `phrase`,
  `postp` (postposition). Any other value fails `pnpm run check`.
- `partOfSpeech` is the type of the English word (`"now"` is an adverb).
  `cantonesePartOfSpeech` says what kind of word the Cantonese is (而家 is a
  `time word`), using the word classes of the Hong Kong Cantonese Corpus; the
  schema lists all 24 (`noun`, `measure word`, `sentence-final particle`, …).
  Every page has one. They were first set by a language model that saw each
  page's English, meaning and sentence, checked against the corpus's own tags,
  so a wrong one is a welcome fix.
- Some Cantonese words have no English word: sentence-final particles like
  啊, most measure words, fillers. Their entries have `"word": null` and a
  `meaning` that says what the word does ("softens a question"), and the
  page's `partOfSpeech` is `null`. A page is either all English words or none:
  `partOfSpeech` is null exactly when no entry has a word. Such a page has one
  entry; another meaning of the word is a page of its own. The English exports
  (`pnpm run export`) leave these entries out, since they have no English
  headword to be listed under.
- A pattern, a phrase with a slot someone fills, writes the slot as `…`
  (U+2026, one character): 同…作對 "to go against someone", 直到…先 "not
  until". The reading has a `…` token in the same place (`tung4 … zok3
deoi3`). A slot at the start or end is left out (百分之 "percent", not
  百分之…), and the headword has no `+`, no `...` and no spaces.
  `pnpm run check` refuses each of these. It cannot tell a slot letter from a
  real one (A貨, 卡拉OK), so never write a slot as a letter (`A`, `N`, `V`).
- `variants` (optional) lists other spellings of the same word, such as an
  older spelling, so a search for them finds this page. None may be the page's
  own `traditional`.
- An English entry is an object. `word`, its `meaning` and `exampleSentences`
  (the sentences shown with that word; it may be empty) are required; `note`
  and `register` are optional. Every entry carries an `id` from `pnpm run new-id`
  and a `pages-by-id.json` line pointing it at its page; `id` stays optional in
  the schema only so an older reviewed suggestion still passes `check`. The page files are what the site shows
  and can be edited freely: an entry's `id`, `meaning` and `note` came from the
  English files, and you may edit them on the page. An entry's `note` must read
  on its own, like a row's. Entry ids are unique across all pages, are never a
  page's `id`, and each maps to its page in `pages-by-id.json`.
- Different parts of speech are different pages: 建議 as a verb and 建議 as
  a noun are two files. So are different readings: 片 read `pin3` and 片 read
  `pin2` are two files, each with its own `id`. So are different senses: a
  second sense of the same word, part of speech and reading is a second page
  file with its own `id` (from `pnpm run new-id`) and a line mapping that `id`
  to itself in `pages-by-id.json`. Two pages may not have the same characters,
  part of speech, reading, and English words with the same meanings (in any
  order).
- To correct a reading, change the page's `jyutping`. If a page with the right
  reading and the same English words and meanings already exists for the same
  characters and part of speech, the check refuses the change as a duplicate: move the English
  entries to that page instead, and in `pages-by-id.json` point the rows those
  entries show at it. If you delete a page, keep its line in
  `pages-by-id.json`, pointing its `id` at the page that took its entries, so
  old links still work.
- The file name is made from the characters, the part of speech and the `id`,
  so the characters and the part of speech cannot hold `\ : * ? " < > |`. For a `/` in the characters, write `／` (U+FF0F, the fullwidth slash).
- You can add, remove, merge and reorder English entries, and add several
  example sentences to an English entry.
- Every example sentence has an `id` (8 lowercase letters or digits, from
  `pnpm run new-id`), used by no other sentence in the repo. It names that
  sentence for good, so an app can remember a sentence someone picked even
  after its text is corrected. A sentence keeps its `id` wherever it goes:
  when you fix its words, when you move it to another English entry, and when
  you move it to another page (merging or splitting pages included). Only a
  brand-new sentence gets a new `id`, and so does a copy: if a sentence is kept
  in two places, the second one gets its own. Sentence ids are not in
  `pages-by-id.json`, and the exports leave them out.
- An example sentence's `jyutping` keeps everything in the sentence that is
  not a Chinese character, in place: one syllable per character, English
  words and numbers copied as words between spaces, and punctuation copied
  with no space around it unless the sentence has one there. So
  `遲少少交都得，唔緊要。` reads `ci4 siu2 siu2 gaau1 dou1 dak1，m4 gan2 jiu3。`,
  and `我同Tom食飯。` reads `ngo5 tung4 Tom sik6 faan6。`. A sentence copied
  from `corpus/` follows the same rule, so where its line's reading leaves out
  an English letter the sentence has (`H股` read `gu2`), the page's reading
  has it (`H gu2`). This is about sentences only: a page's own `jyutping`, the
  word's reading, follows the rules above.
- Every example sentence says where it came from, in `source`. A sentence
  written for the dictionary names its writer: `{ "by": "gpt-5.6-luna" }` (the
  model most sentences were written with), or `cantonesellm-v2.0-30b`,
  `claude-opus-5.5`, `claude` (a Claude model whose name was not recorded), or
  `contributor` (a person: a reader who suggested it, or the maintainer). A
  sentence copied from a line of `corpus/` names that line instead, so anyone
  can find the original and its license: `{ "corpus": "hkcancor", "line":
"bb6fb93ff6fa85b7", "englishBy": "gpt-5.6-luna" }`. `englishBy` names who
  wrote the English when that is not the sentence's writer (a written sentence)
  or not the corpus's own translator (a copied one); a Tatoeba sentence with its
  translator's English has none. The check refuses a sentence without a source,
  a writer not in the schema's list, a line that is not in `corpus/`, a line
  whose text is not the sentence's Chinese, a copied sentence without
  `englishBy` whose English is not the line's own by a person, and a sentence
  said to be written here that is a corpus line word for word (it is a copy: give
  it that line). Rewriting a sentence's Chinese makes you its writer, and
  rewriting only its English makes you its `englishBy`: change the `source` to
  say so. A new writer is added to the schema's `writer` list on purpose, in the
  change that first uses it.
- An English entry's `note` is held to the same rules as a note on a row (it
  must read on its own), and an English example must name real people and things rather than
  placeholder letters.

## Rules to follow when you edit a row

- **Never change an `id`.** It's the row's permanent name.
- **A new row or page always needs a new `id`.** Run `pnpm run new-id` — it
  prints a fresh 8-character id that isn't used anywhere else in the repo yet,
  counting both row ids and page ids.
- **Every row's `id` must also appear in `frequency.json`, under `rows`.**
  If you're forgetting this step, `pnpm run check` will catch it.
- **Every row's `id` must also appear in `pages-by-id.json`**, pointing at the
  `id` of the page in `cantonese/` that shows it. A new page's own `id` maps
  to itself. `pnpm run check` catches a missing line.
- **If your new row is another way to say a meaning that already has rows**
  (same `partOfSpeech` and the same `meaning`), copy that meaning's
  `meaningShare` number into your new row's entry in `frequency.json`. Don't
  invent a new one.
- **If you're adding a brand-new English word** (not just a new row on an
  existing word), it also needs an entry in `frequency.json` under `words`.
  If you don't know its real rank, use `999999` — that means "not ranked
  yet," and is a valid answer.
- **Only add `register` when it actually matters** — when leaving it out
  would let someone use the word in the wrong situation.

## Steps to make a change

1. Run `pnpm install` once, if you haven't already.
2. Edit the page's file under `cantonese/`.
3. If you added a new page, mint its `id` with `pnpm run new-id`, and add a
   line in `pages-by-id.json` mapping that `id` to itself. Give every new
   English entry an `id` from `pnpm run new-id` too, and add a line pointing it
   at the page. Give every new example sentence an `id` from
   `pnpm run new-id` (no `pages-by-id.json` line for a sentence).
4. If you added a brand-new word, also add it to `frequency.json`'s `words`.
5. Run `pnpm run format` to auto-format your changes, then `pnpm run check`
   to validate everything against the schema. If you changed a file in
   `scripts/`, also run `pnpm run test`, `pnpm run typecheck` and
   `pnpm run lint`.
6. Open a pull request. GitHub runs `pnpm run check`, `pnpm run test`,
   `pnpm run typecheck` and `pnpm run lint` on it automatically
   (`.github/workflows/check.yml`); a red check means one of them failed, and
   its log says which rule.

You'll need Node.js version 24.3.0 or later for any of these commands to work. Earlier 24.x releases run the scripts but silently skip their work: `import.meta.main`, which each script checks before doing anything, is not true for a `.ts` file until 24.3.0.

### A quirk on Windows

A few English words are also reserved names on Windows — `con`, `prn`, `aux`,
`nul`, `com1` through `com9`, `lpt1` through `lpt9`. Git for Windows refuses to
check out a file with one of those names, so those words are stored with a
trailing underscore before the file extension instead, for example
`words/c/con_.json`. `pnpm run check` checks that every word file is named
exactly the way it should be, including this one, so you don't need to
remember the rule — just let `check` tell you if you got a filename wrong.

## Building the release files

`pnpm run export` reads the page files in `cantonese/`, `frequency.json` and
`aliases.json`, and writes the files people actually download into `dist/`:

- `dictionary.csv` and `dictionary.jsonl` — the whole dictionary, one row per
  Cantonese word, as a spreadsheet and as JSON Lines.
- `aliases.csv` — a lookup from a word form (like "children") to the English
  word it belongs to (like "child").
- `cantohok-en-yue.txt` — a dictionary file formatted for the Pleco app. In
  Pleco: Manage Dictionaries → Add User → Create New → language English →
  open it → Import Entries → pick this file → UTF-8.

In these files an entry from an older reviewed suggestion may have no `id`, so its
`id` is composite, `<page id>:<English word>`, and its shares are 0.

`pictures.json` is not in the release files: it stays in the repo.

You don't need to run this yourself to contribute a fix — it only matters if
you're preparing a release.

## Publishing a release

Releases are built by GitHub, not on your machine. Tag a commit on `main` with
today's date and push the tag:

```sh
git fetch origin
git tag 2026-10-15 origin/main
git push origin 2026-10-15
```

A second release on the same day is `2026-10-15.2`. Push one tag at a time:
GitHub starts nothing for a push of more than three tags, so `git push --tags`
can silently skip the release.

`.github/workflows/release.yml` then runs the checks, runs `pnpm run export`,
and publishes the release with the files attached. The notes come from
`.github/release-notes.md`, with the word and row counts added on top and
GitHub's list of pull requests merged since the previous release underneath.
It refuses a tag on a commit that is not on `main`, and a tag that already has
a release. Any other tag name (`v1`, `2026.10.15`) starts nothing at all, so
if no release appears within a few minutes, check the tag's spelling first.

The data in every release is CC BY-SA 4.0 (`LICENSE`), with the attribution in
`CREDITS.md`; the scripts are MIT (`LICENSE-CODE`).
