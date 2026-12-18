# HSK 5 Drill

Offline iPhone web app (GitHub Pages) that drills the HSK 5 word list (HSK 3.0, simplified) with pinyin, example sentences, audio and multiple choice. Original native-app spec: [HSK5-spec.md](HSK5-spec.md).

## Status (18 Dec 2026)

Decision: build it as an **offline web app on GitHub Pages** (no Mac needed). The widget is dropped; the streak shows as a **badge number on the app icon** instead (iOS 16.4+, Home Screen app, after allowing notifications; it updates when the app opens).

| Step | State |
|---|---|
| Spec (`HSK5-spec.md`) | In repo. Web version: localStorage in place of SwiftData, Web Speech in place of AVSpeechSynthesizer, no widget |
| Word list (1,059 words) | `content/hsk5_words.min.json` |
| Cards | **500 of 1,059** written (`content/cards_001.json` to `cards_005.json`, 100 each), checked by `content/build_cards.py` (pypinyin), built to `data/cards.json` |
| Engine (`engine.js`) + 17 unit tests | Done: `node --test test/engine.test.js` |
| Today, Word bank, Stats, Settings | Done, tested on iPhone 14 Pro and iPhone SE sizes (Playwright) |
| Today screen (v16, from a grill-me session) | v18/v20: answer cues made with Web Audio (no file), equal temperament A4 = 440: right = G5 up to D6 (perfect fifth), wrong = G5 down to C#5 (tritone, same octave), checked within 0.1 cents by rendering offline. The audio session always stays "playback" (switching to "ambient" for the cue in v18-19 likely stopped auto-play), so the silent switch does not mute them; the top speaker icon does; v19: each new card says its word then sentence by itself when it appears (after Next or "5 more words", inside that tap; not on flipped cards, where it would give the answer away; not on the first card after opening, as iPhone needs a tap first), the speaker button replays; finishing the day opens a full-screen reward (flame, streak number ticking up, confetti, a synthesised fanfare) with Continue; the speaker icon at the top mutes the chime; half of review cards flip to meaning -> pick the Chinese word (hanzi + pinyin buttons; never new words or retries); end of day: streak celebration, "X of Y right first try", missed words. v17: answering takes two taps, choose (can change) then **Check**, which sits where Next appears, so the thumb can rest while thinking; on iPhone SE the layout is tighter and long cards nudge up so every choice clears the Check bar. Pinyin stays visible; a missed word keeps coming back until right; Next is always a tap |
| Offline (service worker), icon badge | Done; badge needs a real iPhone to check |
| Streak celebration (v23) | Full-screen, drawn in `celebrate.js` (canvas, no image files). Seven original gourd spirits rotate by streak day (day 1 strength, 2 far sight, 3 iron body, 4 fire + lightning, 5 whirlpool, 6 invisible, 7 magic gourd; day 8 starts again), each with its own 6-7 s scene built around the streak number and a Chinese word for its power. Milestones (`Engine.MILESTONES`: 7, 14, 30, 60, 90, 100, 365, then every 100 and every 365) play an 11 s merge into the diamond gourd. Plays once a day; Continue appears only when the scene ends; reduced motion shows the final frame. Settings > Streak celebration previews all eight. Inspired by the gourd-brothers folk tale; the spirits are original, not the cartoon's characters |
| Celebration v24: unique climaxes and sounds | Each spirit's climax shows its own power (the generic expanding rings are gone from the daily scenes): strength stomps three times and slams the ground; far sight charges its eyes, then two beams sweep the screen in three passes and burn the number in; iron body is struck by three lightning bolts that glance off, then a fourth ricochets into the number; fire flings flames that erupt across the screen and explode around the number (lightning only flickers twice); whirlpool spins in the middle of a screen-wide vortex that spins with it; magic gourd bends space into its mouth, swallows the runes and the number, is sealed with 封, then lets it all out. Invisible is unchanged. The diamond milestone is now 22 s: arrival of each spirit with its power, orbit, seven colour beams into the core, heartbeat build-up, flash, shards form the diamond gourd, reveal, three fireworks. Every scene has its own sound, made in `celebrate.js` with Web Audio (no files) from the same event times as the drawing (`T` in each scene); while sound plays, the animation runs on the audio clock so they cannot drift. Sound follows the speaker toggle on Today; with reduced motion only the climax sound plays. Measured: every event's sound starts within 11 ms of its picture (one frame is 16.7 ms) |
| Remaining 559 cards | To do, in batches of 100 |

Audio: iPhone web apps can only use the basic Tingting voice, so every example sentence is pre-recorded with Kokoro v1.0 (Apache 2.0) speaker "Yunxi" via sherpa-onnx: `python3 content/make_audio.py <kokoro-multi-lang-v1_0 folder>` (skips existing files), files in `audio/`. Single words are said by the iPhone voice: Kokoro got the tone of a lone word wrong. Playback waits until the iPhone has really stopped speaking (end event plus `speechSynthesis.speaking`), pauses 2 s (iPhone fades other sound back up after speaking; 1 and 1.5 s started the sentence quiet), then plays the sentence through Web Audio with a 1.26× boost (1.4 until v22): iPhone turns other sound down while it speaks, which made overlapping sentences quiet. Recordings are compressed and limited to about -13 LUFS.

Voice misreadings: Kokoro reads a word missing from its lexicon one character at a time, with each character's default tone (得 dé, 只 zhǐ, 倒 dào, 漂 piāo...). `content/check_voice.py <kokoro folder>` (needs jieba on `PYTHONPATH`) simulates its reading and flags every tone that differs from the card's pinyin. The fix goes in `content/spoken_fixes.json`: the real sentence maps to a same-sounding text the voice is given instead (得 -> 的, 漂亮 -> 票亮). The card still shows the real sentence; the audio file name is a hash of the spoken text, so a fix makes a new file.

Add cards: write `content/cards_NNN.json` rows `[word, pinyin, meaning, sentence, sentence pinyin, translation, [2 wrong meanings]]`, run `content/make_audio.py`, `content/check_voice.py` (fix and re-record until 0 flagged), then `python3 content/build_cards.py`, bump `VERSION` in `sw.js`.
Rules the builder enforces: the sentence contains the word, at most 12 hanzi, 2 distinct wrong meanings, and **the English translation uses at least one of the meaning's glosses** (meaning "god; spirit; amazing" -> "This story is **amazing**!"; classifiers exempt), no repeated word, sentence or meaning text (near-synonyms get different glosses). It writes `content/coverage_report.md`: the glosses each translation uses, with cards that use 2 or more marked. Before release, every new batch gets a separate review pass for natural Chinese, correct pinyin, natural English (no literal idioms) and wrong meanings that are really wrong.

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
