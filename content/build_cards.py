"""Build data/cards.json from content/cards_*.json and check every card.

Card rows: [word, pinyin, meaning, sentence, sentence pinyin, translation, [2 wrong meanings]]
Checks: word is in the HSK 5 list; no duplicate word, sentence or meaning; sentence contains the word; at most 12 hanzi;
toneless pinyin matches pypinyin (polyphones such as 了/得/地 can differ: those print as
warnings to check by hand); meaning over 5 words (warning); distractors differ;
the English translation uses at least one of the meaning's glosses ("god; spirit; amazing"
-> "This story is amazing!"), so the learner sees which English word the Chinese word is.
Run: python3 content/build_cards.py   (needs: pip install pypinyin)
"""
import glob, hashlib, json, os, re, sys, unicodedata
from pypinyin import lazy_pinyin, Style

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HANZI = re.compile(r"[\u4e00-\u9fff]")


FIXES = {k: v for k, v in json.load(open(os.path.join(ROOT, "content", "spoken_fixes.json"), encoding="utf-8")).items() if not k.startswith("_")}


def audio_file(text):  # same names as content/make_audio.py (named after the spoken text)
    name = hashlib.sha1(("kokoro-yunxi-v3:" + FIXES.get(text, text)).encode()).hexdigest()[:12] + ".mp3"
    return name if os.path.exists(os.path.join(ROOT, "audio", name)) else None


def plain(s):
    s = unicodedata.normalize("NFD", s.lower()).replace("u\u0308", "v")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z]", "", s)


def toneless(hanzi):
    return plain("".join(lazy_pinyin(hanzi, style=Style.NORMAL, v_to_u=False)))


# Coverage: a gloss counts as used when each of its content words appears in the translation,
# in any common form (go/goes/went/going). Irregular past forms are listed by hand.
SKIP = {"to", "a", "an", "the", "of", "be", "sb", "sth", "someone", "something", "one", "one's", "oneself", "sb's", "for", "with", "at", "in", "on", "up", "out", "off", "and", "or"}
IRREGULAR = {"went": "go", "gone": "go", "bought": "buy", "brought": "bring", "thought": "think", "caught": "catch", "taught": "teach",
             "fought": "fight", "sought": "seek", "made": "make", "took": "take", "taken": "take", "gave": "give", "given": "give",
             "got": "get", "gotten": "get", "ran": "run", "sat": "sit", "stood": "stand", "understood": "understand", "held": "hold",
             "kept": "keep", "left": "leave", "lost": "lose", "met": "meet", "paid": "pay", "said": "say", "sold": "sell", "sent": "send",
             "spent": "spend", "told": "tell", "won": "win", "wore": "wear", "worn": "wear", "wrote": "write", "written": "write",
             "broke": "break", "broken": "break", "chose": "choose", "chosen": "choose", "fell": "fall", "fallen": "fall", "felt": "feel",
             "found": "find", "grew": "grow", "grown": "grow", "hid": "hide", "hidden": "hide", "hit": "hit", "hung": "hang", "knew": "know",
             "known": "know", "led": "lead", "lit": "light", "rose": "rise", "risen": "rise", "saw": "see", "seen": "see", "shook": "shake",
             "shot": "shoot", "slept": "sleep", "spoke": "speak", "spoken": "speak", "stole": "steal", "stolen": "steal", "struck": "strike",
             "swam": "swim", "threw": "throw", "thrown": "throw", "woke": "wake", "built": "build", "dealt": "deal", "dug": "dig",
             "drew": "draw", "drawn": "draw", "drove": "drive", "driven": "drive", "ate": "eat", "eaten": "eat", "fed": "feed", "flew": "fly",
             "forgot": "forget", "froze": "freeze", "frozen": "freeze", "began": "begin", "begun": "begin", "bit": "bite", "blew": "blow",
             "bore": "bear", "born": "bear", "bent": "bend", "bound": "bind", "bred": "breed", "burnt": "burn", "cast": "cast", "clung": "cling",
             "crept": "creep", "did": "do", "done": "do", "fled": "flee", "forbade": "forbid", "laid": "lay", "lay": "lie", "lent": "lend",
             "meant": "mean", "rode": "ride", "rang": "ring", "sang": "sing", "sank": "sink", "slid": "slide", "spun": "spin", "split": "split",
             "spread": "spread", "sprang": "spring", "stuck": "stick", "stung": "sting", "swept": "sweep", "swore": "swear", "tore": "tear",
             "torn": "tear", "wept": "weep", "wound": "wind", "withdrew": "withdraw", "was": "be", "were": "be", "is": "be", "are": "be",
             "had": "have", "has": "have", "couldn't": "can't", "could": "can", "sped": "speed", "heard": "hear", "better": "good", "best": "good", "worse": "bad", "worst": "bad", "children": "child",
             "people": "person", "men": "man", "women": "woman", "feet": "foot", "teeth": "tooth", "mice": "mouse", "lives": "life", "wives": "wife"}


def forms(word):
    """The word plus the base forms it may come from: stayed -> stay, making -> make, stopping -> stop, studies -> study."""
    out = {word, IRREGULAR.get(word, word)}
    for end in ("ing", "ed", "es", "s", "d", "er", "est", "ly"):
        if word.endswith(end) and len(word) - len(end) >= (2 if end == "ing" else 3):  # doing -> do, going -> go
            base = word[: -len(end)]
            out |= {base, base + "e"}
            if len(base) > 3 and base[-1] == base[-2]: out.add(base[:-1])  # stopping -> stop
            if base.endswith("i"): out.add(base[:-1] + "y")  # studies -> study, easily -> easy
    return out


def words_of(text):
    return re.findall(r"[a-z']+", re.sub(r"'s\b", "", text.lower().replace("’", "'")))  # today's -> today


def glosses_used(meaning, translation):
    """The glosses of the meaning that the translation uses (classifiers: none, they are exempt)."""
    if meaning.startswith("classifier"):  # measure words have no English word of their own
        return []
    tokens = [forms(t) for t in words_of(translation)]
    def used(g):
        gs = forms(g)
        # same word in any form, or a longer word built on it (compete -> competitive, champion -> championship)
        return any(gs & t or any(len(c) >= 4 and any(x.startswith(c) for x in t) for c in gs | {g.rstrip("e")}) for t in tokens)
    out = []
    for gloss in meaning.split(";"):
        ws = words_of(re.sub(r"\(.*?\)", " ", gloss))
        # "or", "out of", "to be in": when only small words are left, they are the meaning (minus to/a/the)
        need = [w for w in ws if w not in SKIP] or [w for w in ws if w not in ("to", "a", "an", "the")] or ws
        if need and all(used(w) for w in need):
            out.append(gloss.strip())
    return out


def covers(meaning, translation):
    return meaning.startswith("classifier") or bool(glosses_used(meaning, translation))


def write_coverage_report(cards):
    """content/coverage_report.md: which of each word's English meanings its sentence translation uses."""
    lines = ["# Coverage report", "", "Generated by `content/build_cards.py`. Each sentence translation must use at least one of the word's",
             "English meanings (classifiers are exempt). This lists the ones it uses; **2+** marks cards that use more than one.", ""]
    total = {"1": 0, "2+": 0, "classifier": 0}
    rows = []
    for i, c in enumerate(cards, 1):
        used = glosses_used(c["m"], c["e"])
        kind = "classifier" if c["m"].startswith("classifier") else "2+" if len(used) > 1 else "1"
        total[kind] += 1
        rows.append(f"| {i} | {c['w']} | {c['m']} | {c['e']} | {', '.join(used) or '(classifier)'} | {'**2+**' if kind == '2+' else ''} |")
    lines += [f"Cards: {len(cards)}. One meaning used: {total['1']}. Two or more: {total['2+']}. Classifiers: {total['classifier']}.", "",
              "| # | Word | Meanings | Translation | Uses | |", "|---|---|---|---|---|---|"] + rows
    open(os.path.join(ROOT, "content", "coverage_report.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"coverage: {total['1']} cards use 1 meaning, {total['2+']} use 2 or more, {total['classifier']} classifiers (content/coverage_report.md)")


def main():
    words = json.load(open(os.path.join(ROOT, "content", "hsk5_words.min.json"), encoding="utf-8"))
    rank = {w["s"]: i for i, w in enumerate(sorted(words, key=lambda w: w.get("q", 10**9)))}
    errors, warnings, cards, seen, seen_x, seen_m = [], [], [], set(), {}, {}
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "cards_*.json"))):
        for row in json.load(open(path, encoding="utf-8")):
            w, p, m, x, xp, e, d = row
            tag = f"{os.path.basename(path)} {w}"
            if w in seen: errors.append(f"{tag}: duplicate"); continue
            seen.add(w)
            if x in seen_x: errors.append(f"{tag}: same sentence as {seen_x[x]}")
            if m in seen_m: errors.append(f"{tag}: same meaning as {seen_m[m]} (give near-synonyms different glosses)")
            seen_x.setdefault(x, w); seen_m.setdefault(m, w)
            if w not in rank: errors.append(f"{tag}: not in the HSK 5 list")
            if w not in x: errors.append(f"{tag}: sentence does not contain the word")
            n = len(HANZI.findall(x))
            if n > 12: errors.append(f"{tag}: sentence has {n} hanzi (max 12)")
            if len(d) != 2 or m in d or d[0] == d[1]: errors.append(f"{tag}: distractors must be 2, different, not the meaning")
            if plain(p) != toneless(w): warnings.append(f"{tag}: word pinyin {p!r} vs pypinyin {toneless(w)!r}")
            if plain(xp) != toneless(x): warnings.append(f"{tag}: sentence pinyin differs from pypinyin ({toneless(x)})")
            if len(m.replace(";", " ").split()) > 5 and not m.startswith("classifier"): warnings.append(f"{tag}: meaning over 5 words")
            if len(e.split()) > 9: warnings.append(f"{tag}: translation over 9 words")
            if not covers(m, e): errors.append(f"{tag}: translation {e!r} uses none of the meanings {m!r}")
            card = {"w": w, "p": p, "m": m, "x": x, "xp": xp, "e": e, "d": d, "r": rank.get(w, 10**6)}
            ax = audio_file(x)
            if ax: card["a"] = ax
            else: warnings.append(f"{tag}: no recorded audio yet (run content/make_audio.py)")
            cards.append(card)
    cards.sort(key=lambda c: c["r"])
    write_coverage_report(cards)
    for line in warnings: print("warn ", line)
    for line in errors: print("ERROR", line)
    if errors: sys.exit(1)
    out = os.path.join(ROOT, "data", "cards.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump({"total": len(words), "cards": cards}, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(cards)} cards of {len(words)} words to data/cards.json ({len(warnings)} warnings to check)")


if __name__ == "__main__":
    main()
