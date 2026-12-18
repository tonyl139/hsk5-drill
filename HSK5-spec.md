# HSK 5 Drill app and widget spec

Source: the Claude Doc "HSK 5 Drill app and widget spec" (18 Dec 2026). The Doc is the master copy; this file mirrors it for Claude Code.

## Goal and scope

A native iPhone app and Home Screen widget that drill the HSK 5 word list (HSK 3.0, simplified) until each word's meaning comes from its pinyin in context. The app owns one word bank, and the widget reads and writes it through shared storage.

The learner is at HSK 4. The aim is to turn pinyin and pronunciation into meaning, so every word is shown with its pinyin and inside an example sentence with that sentence's pinyin, never as a bare character.

**In scope**
- Daily queue of new words plus due reviews, answered by multiple choice
- A day counts toward the streak only at 100%: every card answered right
- A word bank of learnt words with spaced review, wrong-pick memory and stats
- Home and Lock Screen widgets that run the same drill with taps
- Audio of the word and sentence through iOS text to speech

**Out of scope for v1**
- Accounts, cloud sync, sharing, other HSK levels, handwriting, speech recognition
- Importing progress from the current Claude widget (its data cannot be exported)

## Architecture

Two Xcode targets, the app and a WidgetKit extension, share one Swift package and one SwiftData store in an App Group container (`group.<your-team>.hsk5`). Neither target holds its own copy of the progress.

```
App target ──┐                         ┌── WidgetKit extension
             ├── Swift package: models + DrillEngine ──┤
             └──────── SwiftData store (App Group) ────┘
```

Both targets call the same DrillEngine, so a tap on the widget and an answer in the app follow the same rules and land in the same store. The app needs a paid Apple Developer account for the App Group to work beyond 7-day free signing.

## Data model

Four SwiftData models live in one store in the App Group container. Word content ships read-only. Progress, attempts and day logs are the learner's word bank.

| Model | Fields | Notes |
|---|---|---|
| Word | id (hanzi), pinyin, meaning, rank, sentence, sentencePinyin, translation, distractors [String] | Seeded from the bundled JSON. rank = frequency order, most common first |
| Progress | wordId, box (0 to 7), dueDay, firstLearnt, timesRight, timesWrong, wrongPicks [String] (last 3) | One row per word ever answered. A word is learnt once it is answered right |
| Attempt | wordId, day, picked, correct, source (app or widget), timestamp | Every answer, for stats and the tough-words list |
| DayLog | day, queue [wordId], answered [wordId], completed (Bool) | Today's queue and whether it hit 100% |

A day is a calendar day in the phone's time zone, stored as an integer day number so midnight changes are exact. Keep the store small: Attempt rows older than 180 days can be rolled into Progress counts.

## Learning rules

These match the current Claude widget, so the habit carries over unchanged.

1. **Daily queue.** At the first open or widget load of a new day, build the queue: up to 10 due reviews (oldest due first), then 10 new words in rank order that have no Progress row. "5 more words" appends 5 new words.
2. **Card.** Shows the hanzi, its pinyin, the example sentence and the sentence pinyin. A speaker button reads the word, then the sentence.
3. **Multiple choice.** 3 meanings in the app and the Large widget, 2 in Medium. The choices are the right meaning, the learner's last wrong pick for this word (if any, so they must beat it), then the stored distractors. The order is shuffled per card and per try.
4. **Wrong answer.** Record the pick in wrongPicks (keep the last 3), mark the card missed, and move it to the back of today's queue. It comes back until answered right.
5. **Right answer.** Remove it from the queue and set the box: missed today → box 1, else box + 1 (max 7). dueDay = today + gap for that box.
6. **Day complete.** When the queue is empty, every card has been answered right: set DayLog.completed and add the day to the streak.
7. **Streak.** Consecutive completed days ending today, or ending yesterday if today is not yet complete.

| Box | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Days to next review | 1 | 2 | 4 | 7 | 15 | 30 | 60 |

## Content

All sentences and distractors are generated once, before the build, and shipped in the app bundle. The app needs no API key and works offline.

- **Word list:** the HSK 3.0 level 5 list from [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) (MIT), file `wordlists/exclusive/new/5.min.json`, about 1,059 words with pinyin, meanings and frequency rank. Keep its licence notice in the app's About screen.
- **Generation script** (Python, run once): send words in batches of 25 to the Claude API (Message Batches API, about half price) with the prompt below. Save `hsk5_cards.json`.
- **Prompt per word:** pinyin with tone marks; a short English meaning, at most 5 words; one everyday sentence in simplified Chinese that uses the word, at most 12 characters, other words mostly HSK 1 to 4; the sentence's pinyin with tone marks, spaced by word; an English translation, at most 8 words; 2 wrong meanings of the same part of speech and length.
- **Checks in the script:** the sentence contains the word; at most 12 hanzi; the pinyin syllable count matches the hanzi count (check with the `pypinyin` package); distractors differ from the meaning. Regenerate failures, then hand-check 30 at random.
- **Audio:** `AVSpeechSynthesizer` with a zh-CN voice reads the word and sentence. No audio files ship.

## App screens

Four tabs. Today is the default and the only one needed to keep the streak.

| Tab | Shows | Actions |
|---|---|---|
| Today | Streak, "3 of 14" progress, the current card, choices; after answering: right or wrong, the meaning, your pick, the translation | Answer, Next, play audio, 5 more words when done |
| Word bank | Every learnt word: hanzi, pinyin, meaning, box, next review date. Search by hanzi, pinyin or English. Filters: All, Due soon, Tough (2+ misses), Recent | Open a word: its sentence, history of answers, wrong picks; reset or suspend it |
| Stats | Learnt of 1,059, a 12-week completion calendar, accuracy by week, words per box | None |
| Settings | New words per day (default 10), review cap (10), choices (3), voice speed | Reset all progress, with a confirm |

The card layout matches the widget so both feel like one product. Use system fonts, Dynamic Type and dark mode.

## Widget

The widget runs the same drill with taps, through interactive widget buttons (`Button(intent:)` with App Intents, iOS 17 or later). Each tap runs an intent in the widget extension that writes the shared store, then the widget redraws.

| Size | Before answering | After answering |
|---|---|---|
| Small | Word and pinyin, one meaning with "?", Yes and No buttons | Tick or cross, the right meaning, Next |
| Medium | Word, pinyin, streak, sentence and sentence pinyin, 2 choices | Tick or cross, meaning, "You picked", Next |
| Large | Streak and "3 of 14 today", word, pinyin, sentence box, 3 stacked choices | Meaning, your pick, the translation in the sentence box, Next |
| Lock Screen | Circular: flame and streak. Rectangular: streak and words left. Inline: "Mandarin 12-day streak" | Same |

- **Intents:** `AnswerIntent(wordId, picked)`, `NextIntent`, `StartDayIntent`, `MoreWordsIntent`. They call the same `DrillEngine` the app uses, so the rules live in one place.
- **Timeline:** one entry now, one at the next midnight so a new day starts without opening the app. Reload the timeline after every intent and whenever the app changes the store (`WidgetCenter.shared.reloadAllTimelines()`).
- **Deep link:** tapping outside a button opens the app on Today at the same card.

## Build order and acceptance

Build in this order. Each step ends with something that runs on the phone.

- [ ] Generate and check `hsk5_cards.json` with the script (Content section)
- [ ] Xcode project: app and widget targets, App Group, shared Swift package with the models and `DrillEngine`
- [ ] Unit tests for `DrillEngine`: queue building, wrong answer requeues, box and due dates, 100% completes the day, streak across midnight
- [ ] Today tab with multiple choice and audio
- [ ] Widget sizes with interactive intents, midnight timeline
- [ ] Word bank, Stats and Settings tabs
- [ ] Lock Screen widgets

**Done when**
- Answering on the widget and then opening the app shows the same card, progress and streak, and the reverse
- A wrong pick reappears among the choices the next time that word comes up
- The streak only increases on a day where every queued card was answered right
- Works with no network; a new day starts at midnight without opening the app
