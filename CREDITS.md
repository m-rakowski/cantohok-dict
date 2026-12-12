# Credits

This dictionary is built on top of several open sources. This page lists all
of them.

## Where the Jyutping evidence comes from

The Cantonese words and most of their Jyutping come from these sources:

- [Wiktionary](https://en.wiktionary.org) (CC BY-SA 4.0)
- [CC-Canto](https://cantonese.org) (CC BY-SA 3.0)
- CC-CEDICT Cantonese Readings, copyright (c) 2015 Pleco Software
  Incorporated, via https://cccanto.org/ (CC BY-SA 3.0)

Some words, mostly market foods and goods, take their Jyutping from the
[words.hk](https://words.hk) word list (`wordslist`, public domain). Many of
those words come from the Hong Kong Food and Environmental Hygiene Department's
list of common food and goods items sold in public markets.

A minority of rows had their Jyutping written mechanically instead, by
[ToJyutping](https://github.com/CanCLID/ToJyutping) (Cantonese Computational
Linguistics Infrastructure Development Workgroup, BSD-2-Clause).

The list of Cantonese syllables a reading may use (`syllables.txt`) is taken
from the names of the syllable recordings in
[jyutnet-cantonese-syllables](https://github.com/jyutnet/jyutnet-cantonese-syllables)
(粵音資料集叢 / jyut.net, CC BY 4.0), leaving out the spellings Jyutping never
writes.

## Pages written from another dictionary

A page with a `basedOn` field was first written from that dictionary's entry for
the word: its text was copied and then edited by the contributor, and the page
keeps the credit however much it changes later. Every download carries it too:
the `basedOn` column of the CSV, the `basedOn` field of the JSONL, and a
"Based on …" line in the Pleco file.

- `cccanto`: [CC-Canto](https://cantonese.org) (CC BY-SA 3.0)
- `cccedict`: [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict)
  (CC BY-SA 4.0), with the Cantonese readings credited above
- `wiktionary`: [Wiktionary](https://en.wiktionary.org) (CC BY-SA 4.0)

## Where the English word list and ordering come from

The English words themselves, and the rank each one gets in `frequency.json`,
were chosen and graded using:

- **CEFR-J Vocabulary Profile** (version 1.5), compiled by Yukio Tono, Tokyo
  University of Foreign Studies — http://www.cefr-j.org/, free for research
  and commercial use with citation.
- **Octanove Vocabulary Profile for C1/C2** (version 1.0), created by Octanove
  Labs — https://github.com/openlanguageprofiles/olp-en-cefrj, CC BY-SA 4.0.
- **wordfreq** (English frequency data, version 3.1.1), compiled by Robyn
  Speer and wordfreq contributors — https://github.com/rspeer/wordfreq,
  CC BY-SA 4.0.

None of their text is in these files — they were used only to pick and order
the words.

## Example sentences from open corpora

The sentences in `corpus/` come from, and keep the licenses of:

- [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR), each sentence and translation credited to
  its Tatoeba user
- the Hong Kong Cantonese Corpus, K. K. Luke and May L. Y. Wong (2015), "The Hong Kong
  Cantonese Corpus: Design and Uses" (CC BY 4.0), via https://github.com/fcbond/hkcancor
- the [Hambaanglaang 冚唪唥粵文讀本](https://hambaanglaang.hk) graded readers (CC BY 4.0),
  via https://github.com/hblhk/stories
- [Mozilla Common Voice](https://commonvoice.mozilla.org/yue), Cantonese (CC0 1.0)
- [Wiktionary](https://en.wiktionary.org) (CC BY-SA 4.0): the Cantonese sentences its pages quote, each
  line naming the pages (`pages`), credited to Wiktionary's contributors

A page shows a sentence from one of these corpora by pointing at its line, which keeps that corpus's
license.

Readings added to Tatoeba and Common Voice sentences were written by ToJyutping or chosen
from the Jyutping sources above. [corpus/README.md](corpus/README.md) says which license
covers which field.

## Photos

`pictures.json` names photos from [Wikimedia Commons](https://commons.wikimedia.org)
and [Pexels](https://www.pexels.com) that show some of the words. Each photo
belongs to its author. A Commons photo is under its own license, listed beside
it; a Pexels photo is under the [Pexels License](https://www.pexels.com/license/).
This dictionary's license does not cover them. The repo holds only each photo's
id and its credit, not the photo itself.

## License

The dictionary data is CC BY-SA 4.0 (`LICENSE`); the scripts are MIT
(`LICENSE-CODE`).
