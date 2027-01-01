# Contributing

Thanks for helping fix or grow this dictionary. This page explains how the
files are laid out and the steps to change them.

## The files

- `cantonese/<characters>_<part of speech>_<id>.json` — one file per Cantonese
  word page, such as `cantonese/揮手_verb_vonj8c12.json`. A page has one
  main reading, in `jyutping` beside `traditional`, and one sense. It holds
  exactly what the site shows for that word and sense: one or more English
  words that mean the same thing, one short `meaning`, an optional `note`,
  and example sentences. The meaning, the note and the sentences are the
  page's: whichever of its English words a reader came by, they see the same
  ones.
  A note gives context the examples cannot show (see below). The
  page's `id` never changes: if you rename the file (say, to fix the
  characters), keep the `id` as it is. Every file must be named after the
  `traditional`, `partOfSpeech` and `id` inside it (just `traditional` and `id`
  when `partOfSpeech` is null, `啊_abcd1234.json`); `pnpm run check` tells you
  the expected name. Page files sit directly in `cantonese/`, not in subfolders.
- `pages-by-id.json` — a lookup from every English entry `id` and every page
  `id` to the page it belongs to, so an old link still finds its page. It was
  first written by a script. When you add a new page, add a line mapping the
  page's `id` to itself, and a line pointing each `id` of an English entry you
  give it at the page.
- `frequency.json` — this file decides the order words and meanings are
  learned in. It has two parts:
  - `words.<term>` is a word's place in the learning order. First comes the
    word's CEFR level (CEFR-J A1 through B2, then Octanove C1–C2 for harder
    words). Within the same level, words are ordered by how common they are.
    1 means "first". `999999` means "we don't know its rank yet."
  - `rows.<id>` holds three numbers for one English entry (one Cantonese word
    for that English word): `order` is a whole number, 0 or more, the entry's
    place among the English word's entries, `meaningShare` says how common that whole meaning is for the
    English word, and `share` says how common this particular Cantonese word
    is for that meaning. Those two numbers come from an AI's estimate, not
    from counting real text. The word rank, `meaningShare` and `share`
    exist only to decide what order things are shown in. They are
    not a claim about how often people actually say the word.
- `syllables.txt` — every Cantonese syllable a reading may use, with its tone
  (`seoi2`), one per line in sorted order. `pnpm run check` reads every word of
  letters or digits in a page's reading and in its sentences' readings: each
  must be a syllable listed here, or appear word for word in the Chinese text
  it reads (English or a number kept as written: `OK`, `Esc`, `839`). So a typo
  or another romanization (`sui2` or `Sui2` for `seoi2`, `yu2` for `jyu2`,
  `sik7`, a letter read as `b1`, a dropped tone) cannot get in. Every syllable
  here has a recording in the
  [jyut.net syllable set](https://github.com/jyutnet/jyutnet-cantonese-syllables);
  its spellings that Jyutping never writes (`i`, `u`, `yu` and the like with no
  initial, which Jyutping writes `ji`, `wu`, `jyu`) are left out. Add a
  syllable only together with a recording of it.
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
  top-level `jyutping` together. The sentence's own text is the corpus's: change
  `text` only when it is not what was said, and keep the source's own in `sourceText`. [corpus/README.md](corpus/README.md) has the line
  format, how to fix each source, and the licenses.

- `schema/` — a set of rules (JSON Schema) that every file above must follow.
  If your editor is set up (see below), it warns you the moment a field is
  missing or misspelled, before you even save.

## Editor setup

If you use VS Code, you don't need to install anything. `.vscode/settings.json`
already tells VS Code to check `cantonese/*.json`,
`pages-by-id.json`, `frequency.json`, `aliases.json` and `pictures.json` against the rules in
`schema/`. Open any of those files and
mistakes are underlined as you type.

## What one page looks like

A page file holds everything the site shows for one Cantonese word with one
part of speech, one reading and one sense. Here is
`cantonese/揮手_verb_vonj8c12.json`:

```json
{
  "id": "vonj8c12",
  "partOfSpeech": "verb",
  "meaning": "wave your hand hello/goodbye",
  "english": [{ "id": "i0dcd0tv", "word": "wave" }],
  "traditional": "揮手",
  "jyutping": "fai1 sau2",
  "note": "eg. waving to a friend across the street, or from a train window. to say the word bye see: 拜拜 baai1 baai3",
  "exampleSentences": [{ "id": "k3m9x2pq", "corpus": "cantohok", "line": "k3m9x2pq" }]
}
```

- A page has an `id` (8 lowercase letters or digits), the `traditional`
  characters, a `partOfSpeech`, the reading in `jyutping`, a `meaning`, a list
  of `english` entries (at least one) and a list of `exampleSentences` (it may
  be empty). `note`, `register` and `checked` are optional. An English entry
  holds its `word` and its `id` and nothing else: an entry with a `meaning`,
  `note`, `register`, `checked` or `exampleSentences` of its own is refused,
  and so is a page with a `boxes` list. `partOfSpeech`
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
  啊, most measure words, fillers. Such a page has one entry, `{ "word": null }`,
  its `meaning` says what the word does ("softens a question"), and its
  `partOfSpeech` is `null`. A page is either all English words or none:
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
- `classifiers` lists what a noun is counted with (狗 `隻`, 雞蛋 `隻` and `個`): the page ids of those measure
  words, the one said most first. Only a page whose `cantonesePartOfSpeech` is `noun` has it.
  A noun that is itself a counted amount has none, since nothing goes in front of it: 日 (三日), 美元, 一覺, 大部分. The lists were
  first written by a language model from its knowledge, this dictionary's notes and what stands before the noun in
  the sentences under `corpus/`, so a wrong one is a welcome fix.
- `classifierEnglish` says what the noun means with each of its `classifiers`, by the measure word's page id: 條麵包
  "a loaf of bread", 塊麵包 "a slice of bread", 個麵包 "a bun". Two that mean the same have the same words. When you
  add a classifier, add its English too. Leave one out when people do not say the two together, or when the noun already
  holds it (一張相). Written by a language model too, so a wrong one is a welcome fix.
- `otherReadings` (optional) lists the other ways people say the same word with the same meaning: 呢 "this" has
  `"jyutping": "nei1"` and `"otherReadings": ["ni1"]`. Most words have one correct reading, so add one only when people
  really say both. Each is one whole reading, and none is the page's own `jyutping`. A reading that means something
  else is a page of its own.
- `variants` (optional) lists other spellings of the same word, such as an
  older spelling, so a search for them finds this page. None may be the page's
  own `traditional`.
- An English entry is an object holding its `word`. Every entry with a word carries an `id` from `pnpm run new-id`
  and a `pages-by-id.json` line pointing it at its page (a page with no English word keeps its one
  `{ "word": null }` entry with no id: the page's own id is its link); `id` stays optional in
  the schema only so an older reviewed suggestion still passes `check`. The page files are what the site shows
  and can be edited freely. A page's `note` gives context in short, plain words. It may start with a lowercase word, and a sentence after a full stop starts with a capital. It says when the word is used (the situation, and for social words the culture around it), what it combines with (its classifier, its usual verb, the everyday phrase), and which other word to use instead. Write `eg.` before an example, `Careful:` before a warning and `see: 字 jyutping` to point at another word, and put the jyutping beside every Cantonese word in it. A word the note names can be a link to its page, written `[字 jyutping](pageId)`: the words a reader sees in the brackets (they must start with that page's `traditional`), the page's 8-character `id` after them. Link only a page other than this one that exists. CantoHok draws a link; the exports and every other reader show the words alone. A lone `[` or `]` is text. It must read on its own. Leave out what the meaning already says: "This is the all-purpose word for…" tells a learner nothing. Only add `register` when
  leaving it out would let someone use the word in the wrong situation, and only one of three values:
  `written` (people read it but do not say it; they say another word, as 唔 for 不), `vulgar` (swearing,
  crude words, slurs) or `slang` (casual street talk, fine with friends). An ordinary word has none. Entry ids are unique across all pages, are never a
  page's `id`, and each maps to its page in `pages-by-id.json`.
- Different parts of speech are different pages: 建議 as a verb and 建議 as
  a noun are two files. So are readings that differ in meaning: 片 read `pin3` and 片 read
  `pin2` are two files, each with its own `id` (one meaning said two ways is one file, see `otherReadings`). So are different senses: a
  second sense of the same word, part of speech and reading is a second page
  file with its own `id` (from `pnpm run new-id`) and a line mapping that `id`
  to itself in `pages-by-id.json`. Two pages may not have the same characters,
  part of speech, reading, English words (in any order) and meaning.
- To correct a reading, change the page's `jyutping`. If a page with the right
  reading and the same English words and meaning already exists for the same
  characters and part of speech, the check refuses the change as a duplicate: move the English
  entries to that page instead, and in `pages-by-id.json` point those entries'
  ids at it. To delete English words or pages, run
  `pnpm remove-entries [--into <pageId>] <id>...`, then `pnpm format`: it also
  removes what pointed at them (a deleted page's `pages-by-id.json` lines,
  photos, its place in nouns' `classifiers` and `classifierEnglish`, and the sentence words that named it; the frequency rows of deleted
  words), so the check still passes. A deleted word's `pages-by-id.json` line
  stays while its page does, so its old link still opens that page. When
  another page took a deleted page's entries, name it with `--into`, so old
  links, photos, classifiers and sentence words go to it. One `--into` applies to every id
  in the call, so run unrelated deletions separately.
- The file name is made from the characters, the part of speech and the `id`,
  so the characters and the part of speech cannot hold `\ : * ? " < > |`. For a `/` in the characters, write `／` (U+FF0F, the fullwidth slash).
- You can add, remove and reorder English entries, and add several
  example sentences to a page.
- An example sentence is a pointer at the corpus line that holds it:
  `{ "id": "k3m9x2pq", "corpus": "cantohok", "line": "k3m9x2pq" }`. Every
  sentence is stored once, in `corpus/` (see [corpus/README.md](corpus/README.md)),
  so a fix to a line shows on every page that points at it. A page written with its sentences out in
  full (pasted from an editor, or written by hand) is stored this way by `pnpm store-page cantonese/<file>.json`,
  which points each sentence at its line and makes a `corpus/cantohok/` line for each new one. The order of
  `exampleSentences` is the order a reader sees them in. A sentence written for
  the dictionary is a line of `corpus/cantohok/`: `by` names its writer
  (`gpt-5.6-luna`, the model most were written with, `cantonesellm-v2.0-30b`,
  `claude-opus-5.5`, `claude` for a Claude model whose name was not recorded,
  or `contributor`, a person), and each English names its own writer. A new
  writer is added to `schema/corpus-cantohok.schema.json`'s `writer` list on
  purpose, in the change that first uses it. The check refuses a pointer at a
  line that is not in `corpus/`, and a cantohok line that is another corpus
  line word for word (point at that line instead). A written line stays in
  `corpus/cantohok/` when no page points at it: taking a sentence off a page does not delete it.
- Every pointer has an `id` (8 lowercase letters or digits, from
  `pnpm run new-id`), used by no other sentence in the repo. It names that
  sentence on its page for good, so an app can remember a sentence someone
  picked even after its text is corrected. It keeps its `id` wherever it goes:
  when you move it up or down the list or to another page. Only a new
  pointer gets a new `id`, so two pages showing one line each have their own.
  A new cantohok line takes the `id` of the pointer that first shows it.
  Sentence ids are not in `pages-by-id.json`, and the exports leave them out.
- A written sentence's `jyutping` (a cantohok line) keeps everything in the
  sentence that is not a Chinese character, in place: one syllable per
  character, English words and numbers copied as words between spaces, and
  punctuation copied with no space around it unless the sentence has one there.
  So `遲少少交都得，唔緊要。` reads `ci4 siu2 siu2 gaau1 dou1 dak1，m4 gan2 jiu3。`,
  and `我同Tom食飯。` reads `ngo5 tung4 Tom sik6 faan6。`. `pnpm check` refuses a
  written reading whose punctuation is not the sentence's, unless a
  contributor wrote the sentence or the reading (`"by"` or `"jyutpingBy"` is `"contributor"`). A line from another
  corpus keeps that corpus's reading (corpus/README.md says how each is made).
- A page's `note` must read on its own (no "sense 2", no "the side of
  the meaning"), and an English example must name real people and things rather than
  placeholder letters.

## Rules to follow when you edit an entry

- **Never change an `id`.** It's the entry's, page's or sentence's permanent name.
- **A new page, English entry or sentence always needs a new `id`.** Run
  `pnpm run new-id`: it prints a fresh 8-character id that isn't used anywhere
  else in the repo yet.
- **Every English entry's `id` must appear in `pages-by-id.json`**, pointing at
  the `id` of the page that holds it. A new page's own `id` maps to itself.
  `pnpm run check` catches a missing line.
- **If your new entry is another way to say a meaning that already has entries**
  (same English word and `partOfSpeech`, on a page with the same `meaning`), give it a `frequency.json`
  line under `rows` and copy that meaning's `meaningShare` number into it. Don't
  invent a new one.
- **If you're adding a brand-new English word**, give it a rank in
  `frequency.json` under `words`. If you don't know its real rank, use `999999`:
  that means "not ranked yet," and is a valid answer.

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
