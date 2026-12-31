# Example sentences from open corpora

Real Cantonese sentences, each with its Jyutping and English, from open sources, and the sentences
written for this dictionary (`cantohok/`). Each source keeps its own license, in the `LICENSE` file of its
folder. A page shows a sentence by pointing to its line here, so every sentence is stored once.

| Folder           | Source                                                                                 | License of the sentences |
| ---------------- | -------------------------------------------------------------------------------------- | ------------------------ |
| `tatoeba/`       | [Tatoeba](https://tatoeba.org)                                                         | CC BY 2.0 FR             |
| `hkcancor/`      | [Hong Kong Cantonese Corpus](https://github.com/fcbond/hkcancor), Luke and Wong (2015) | CC BY 4.0                |
| `hambaanglaang/` | [Hambaanglaang graded readers](https://github.com/hblhk/stories)                       | CC BY 4.0                |
| `commonvoice/`   | [Mozilla Common Voice, Cantonese](https://commonvoice.mozilla.org/yue)                 | CC0 1.0                  |
| `wiktionary/`    | [Wiktionary](https://en.wiktionary.org): the Cantonese sentences its pages quote       | CC BY-SA 4.0             |
| `wikipedia/`     | [Cantonese Wikipedia](https://zh-yue.wikipedia.org): short sentences from its articles | CC BY-SA 4.0             |
| `cantohok/`      | Written for this dictionary; `by` names the writer (a model, or `contributor`)         | CC BY-SA 4.0             |

## Which license covers which field

- `text`, `author`, `title`, `url` and `words`: the source's own, under the source's license. Where a
  `text` was corrected here, `sourceText` is the source's own, and the correction is under this
  repository's license. A sentence written for this dictionary (`cantohok/`) keeps its earlier text in `sourceText`
  the same way once a contributor corrects it, so a page still holding the old text finds its line.
- `english`: the source's own for Tatoeba (its users' translations) and Hambaanglaang (the
  readers' word-by-word gloss, `"by": "word by word"`); a machine translation added here
  (`"by": "machine"`) for HKCanCor, Common Voice and, next to its gloss, Hambaanglaang. Once a
  person has corrected one, its `by` is `"contributor"`. A Tatoeba line may also hold one English
  written here, first in the list and with no Tatoeba `id` (`"by": "contributor"`).
- Wiktionary (`wiktionary/`): `text`, `pages`, `citation`, the `jyutping` (`"jyutpingBy": "corpus"`) and an English
  with `"by": "wiktionary"` are Wiktionary's own, under CC BY-SA 4.0, except that a changed tone is written here as it
  sounds (Wiktionary's `si6-2` is stored as `si2`), and that an editor's slips are corrected: stray marks, `[…]`
  written as `…`, a misspelling, a wrong reading, a source line that stops short. Where Wiktionary gives no English, the English was translated here
  (`"by": "claude-opus-5.5"`). A line is named by the first 12 hex digits of the SHA-1 of its text, since Wiktionary
  gives a sentence no id, and one text quoted on several pages is one line listing them all.
- Wikipedia (`wikipedia/`): `text` and `pages` (the articles that hold the sentence) are Cantonese Wikipedia's, under
  CC BY-SA 4.0. Everything else was added here by machine: the English (`"by": "claude-sonnet-5.5"`), the division
  into words (`cut`) and the `jyutping` (`"jyutpingBy": "entries"`), which is the reading of the entry each word was
  tied to when `cut` was made, and a romanizer's reading (ToJyutping) for a word tied to none. The sentences were picked by
  machine too: short ones (6 to 20 characters) that two model checks judged to be ordinary Cantonese a learner could
  meet. Some are more formal than speech. A line is named like a Wiktionary one, by its text's SHA-1.
- `jyutping`: the source's own syllables for HKCanCor and Hambaanglaang (`"jyutpingBy": "corpus"`),
  with the sentence's punctuation copied in between them here.
  For Tatoeba and Common Voice it was added here: by ToJyutping (`"tojyutping"`), or chosen
  word by word from Wiktionary, CC-Canto and CC-CEDICT readings (`"picker"`), so it carries
  those sources' share-alike terms. Once a person has corrected a reading, its `jyutpingBy` is
  `"contributor"`, on any source's lines and on our own (`cantohok/`).
- Everything added here is under this repository's license, CC BY-SA 4.0 ([LICENSE](../LICENSE)).

Readings added here were made by machine, and some are wrong. Fixes are welcome.

## One line, one sentence

Each folder holds up to 256 files, `00.jsonl` to `ff.jsonl`. A sentence's file is the first
two hex digits of the SHA-1 of its `id`, so adding or removing a sentence never moves another.
Inside a file, lines are sorted by `id` (Tatoeba's numerically). Each line is exactly what
`JSON.stringify` writes with the keys sorted, for example (Tatoeba records no username for
this sentence, so `author` is null):

```text
{"author":null,"english":[{"by":"sadhen","id":1787898,"text":"Where are my dragons?"}],"id":"1792543","jyutping":"ngo5 di1 lung4 hai2 bin1 dou6 aa3？","jyutpingBy":"picker","text":"我啲龍喺邊度呀？"}
```

The shape of each source's lines is in `schema/corpus-<source>.schema.json`. `pnpm run check`
also refuses a line in the wrong file, out of order, not in that exact form, or with a reading
that does not fit:

- on Tatoeba, Common Voice and Wikipedia, a generated reading (`"picker"`, `"tojyutping"`, `"entries"`), and a
  contributor's correction of one (`"contributor"`), has one lowercase syllable per Han
  character, plus one for each lowercase letter-and-tone run the text itself contains (a chess
  square written `c5` stays `c5`). The check counts syllables; it does not know which is right.
- on HKCanCor and Hambaanglaang, a reading (`"corpus"`, or `"contributor"` once a person corrected
  it) is its `words` readings in order (for Hambaanglaang with each
  `-` turned into a space and lowercased), with everything the sentence has between them copied
  in place: a punctuation mark flush against its neighbors (`lok6，keoi5`) unless the sentence
  has a space before it, a run of letters or digits no word reads as a word of its own
  (`lin4 pantry dou1`). A mark at the edge of a word's own text (`打波：`) is copied too, unless
  the word's reading speaks it (`15%` is `sap6 ng5 percent`); marks inside a word's text
  (`7-11`) are left to that word's reading.

## Fixing a sentence

- **A line a person has checked**: `"checked": true` says someone read its machine-made parts (its reading, its
  English, or both) and confirmed them as they stand. It is absent until then and never `false`. When you fix a
  checked line's reading or English, remove `"checked"` too: nobody has checked the new text yet.
- **A Tatoeba, Common Voice or Wikipedia reading**: edit `jyutping`, one syllable per character, and set
  `jyutpingBy` to `"contributor"`, so it is no longer shown as made by machine.
- **One word's reading changed across many lines** (a rule such as "魚 on its own is `jyu2`", applied by
  script): edit only that word's syllables, and leave each line's `jyutpingBy` as it was. `"contributor"`
  says a person stands behind the line's whole reading, and nobody read the rest of these lines; the
  other syllables are still made by machine. Remove `"checked"` from a line you change, as above.
- **An HKCanCor or Hambaanglaang reading**: edit the word's own reading in `words`, then the
  top-level `jyutping` to match (the check compares the two), and set `jyutpingBy` to
  `"contributor"`.
- **An English translation we added** (`"by": "machine"`: HKCanCor, Common Voice, Hambaanglaang; a model's name: Wiktionary, Wikipedia): edit its `text`,
  and set its `by` to `"contributor"`.
- **A Tatoeba sentence's English**: leave Tatoeba's own translations as they are, and put yours
  first in `english`, as `{"by":"contributor","text":"…"}` with no `id`. A page then shows yours.
- **The sentence's text**, when it is not what was said (a recording says another word, a
  character is a typo): copy the old `text` into `sourceText` (once: a line that already has a
  `sourceText` keeps it), edit `text`, fix the reading to match and set `jyutpingBy` to
  `"contributor"`, and delete the line's `cut` (and its `cutBy`). On HKCanCor and Hambaanglaang, edit `words` so
  they spell the new text, each with its reading, and delete a Hambaanglaang line's word-by-word
  gloss, which described the words the sentence had (the check refuses a gloss beside a
  `sourceText`). A space added around the text or doubled inside it is not a change: the check
  refuses a `sourceText` that differs from `text` only that way. If the text is ever the source's
  again, delete `sourceText`.
- **How the sentence is cut into words**: edit `cut`, and set `cutBy` to `"contributor"`. A word you changed needs no
  `asExample` (that grade was given to the word as it was). Wiktionary's lines have no `cutBy`: there, give a changed
  word that names a page an `asExample` yourself. As long as the words stand side by side and each character is in one
  word, `cut` is only the words in order:

  ```json
  [
    { "page": null, "w": "我" },
    { "page": null, "w": "可以" },
    { "page": null, "w": "去" }
  ]
  ```

  A word whose characters are not side by side, or a character in more than one word, needs places. Then every word has
  an `at`: the place of each of its characters in `text`, counted in Unicode code points from 0 (𠮶 is one). In
  可唔可以, 可以 is said twice over and 唔 stands inside:

  ```json
  [
    { "at": [0, 1, 2, 3], "page": null, "w": "可唔可以" },
    { "at": [0, 3], "page": null, "w": "可以" },
    { "at": [1], "page": null, "w": "唔" },
    { "at": [2, 3], "page": null, "w": "可以" }
  ]
  ```

  The check refuses an `at` where none is needed, and an `at` on only some of the words. Words are ordered by their first
  place, then the longer first, then place by place. Every character but spaces and marks is in a word. No word takes
  only part of a run of letters or digits (`CD`), or a letter without its accent.

- Leave `author`, `title`, `url` and Tatoeba's own English as the source wrote them.

## Changes made here

The sources' material is used with changes, as their licenses ask us to say: texts, readings and
translations may have been corrected in this repository (each line's git history shows what
changed and when). A line whose text was corrected keeps the source's own text in `sourceText`;
a line without that field has the source's text. HKCanCor's and Hambaanglaang's sentence readings have the sentence's own punctuation (and any
Latin text the source left unread) copied in between the source's syllables, Hambaanglaang's
is stored lowercased with its `-` turned into spaces, and its gloss is joined with `/`.
