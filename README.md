# HSK 5 Drill

Offline iPhone web app (GitHub Pages) that drills the HSK 5 word list (HSK 3.0, simplified) with pinyin, example sentences, audio and multiple choice. Original native-app spec: [HSK5-spec.md](HSK5-spec.md).

## Status (18 Dec 2026)

Decision: build it as an **offline web app on GitHub Pages** (no Mac needed). The widget is dropped; the streak shows as a **badge number on the app icon** instead (iOS 16.4+, Home Screen app, after allowing notifications; it updates when the app opens).

| Step | State |
|---|---|
| Spec (`HSK5-spec.md`) | In repo. Web version: localStorage in place of SwiftData, Web Speech in place of AVSpeechSynthesizer, no widget |
| Word list (1,059 words) | `content/hsk5_words.min.json` |
| Cards | **200 of 1,059** written (`content/cards_001.json`, `cards_002.json`), checked by `content/build_cards.py` (pypinyin), built to `data/cards.json` |
| Engine (`engine.js`) + 12 unit tests | Done: `node --test test/engine.test.js` |
| Today, Word bank, Stats, Settings | Done, tested on iPhone 14 Pro and iPhone SE sizes (Playwright) |
| Offline (service worker), icon badge | Done; badge needs a real iPhone to check |
| Remaining 859 cards | To do, in batches of about 100 |

Audio: iPhone web apps can only use the basic Tingting voice, so every example sentence is pre-recorded with Kokoro v1.0 (Apache 2.0) speaker "Yunxi" via sherpa-onnx: `python3 content/make_audio.py <kokoro-multi-lang-v1_0 folder>` (skips existing files), files in `audio/`. Single words are said by the iPhone voice: Kokoro got the tone of a lone word wrong. Playback waits until the iPhone has really stopped speaking (end event plus `speechSynthesis.speaking`), pauses 2 s (iPhone fades other sound back up after speaking; 1 and 1.5 s started the sentence quiet), then plays the sentence through Web Audio with a 1.4× boost: iPhone turns other sound down while it speaks, which made overlapping sentences quiet. Recordings are compressed and limited to about -13 LUFS.

Add cards: write `content/cards_NNN.json` rows `[word, pinyin, meaning, sentence, sentence pinyin, translation, [2 wrong meanings]]`, run `content/make_audio.py`, then `python3 content/build_cards.py`, bump `VERSION` in `sw.js`.

## Spec review (18 Dec 2026)

Blockers
1. **A Mac with Xcode is needed** to build the app and put it on the iPhone. The cloud session that wrote this repo runs Linux, with no Swift toolchain, so it can write the Swift code but cannot compile or test it.
2. **Apple account:** with a free Apple ID the app stops opening after 7 days and has to be reinstalled from the Mac. A paid Apple Developer account ($99 a year) lasts a year. The spec says the App Group needs the paid account; check this on the first build.
3. **Content generation** uses the Claude API: it needs an API key and costs a little (1,059 words, batch price). The other option is to have Claude Code write the cards in a session, which needs no key.

Smaller points
4. **Small widget Yes/No:** answering "No" to a wrong meaning is "right" without the learner ever seeing the right one. Suggest: a "No" that is right shows the right meaning and counts only as "seen", or Small uses 2 choices like Medium.
5. **"100%" streak rule:** wrong cards come back until answered right, so every finished day is 100%. The rule really means "finish the queue". Fine, but say so in the app.
6. **Pinyin syllable check:** skip punctuation and digits, and count erhua (儿, as in 小偷儿) as part of the syllable before it, or the check fails on good sentences.
7. **Word list readings:** some words have several readings in the list (令 lìng / lǐng, 神 shén / Shén). The script must ask Claude for the HSK 5 reading, not take the list's first one.
8. **The Claude widget** (Mandarin Streak) keeps its own streak; once this app ships, it can be removed.

## Credits

Word list: [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary), MIT licence (`content/LICENSE-complete-hsk-vocabulary.txt`).
