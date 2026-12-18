"""Build data/cards.json from content/cards_*.json and check every card.

Card rows: [word, pinyin, meaning, sentence, sentence pinyin, translation, [2 wrong meanings]]
Checks: word is in the HSK 5 list; sentence contains the word; at most 12 hanzi;
toneless pinyin matches pypinyin (polyphones such as 了/得/地 can differ: those print as
warnings to check by hand); meaning over 5 words (warning); distractors differ.
Run: python3 content/build_cards.py   (needs: pip install pypinyin)
"""
import glob, hashlib, json, os, re, sys, unicodedata
from pypinyin import lazy_pinyin, Style

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HANZI = re.compile(r"[\u4e00-\u9fff]")


def audio_file(text):  # same names as content/make_audio.py
    name = hashlib.sha1(("kokoro-yunxi:" + text).encode()).hexdigest()[:12] + ".mp3"
    return name if os.path.exists(os.path.join(ROOT, "audio", name)) else None


def plain(s):
    s = unicodedata.normalize("NFD", s.lower()).replace("u\u0308", "v")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z]", "", s)


def toneless(hanzi):
    return plain("".join(lazy_pinyin(hanzi, style=Style.NORMAL, v_to_u=False)))


def main():
    words = json.load(open(os.path.join(ROOT, "content", "hsk5_words.min.json"), encoding="utf-8"))
    rank = {w["s"]: i for i, w in enumerate(sorted(words, key=lambda w: w.get("q", 10**9)))}
    errors, warnings, cards, seen = [], [], [], set()
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "cards_*.json"))):
        for row in json.load(open(path, encoding="utf-8")):
            w, p, m, x, xp, e, d = row
            tag = f"{os.path.basename(path)} {w}"
            if w in seen: errors.append(f"{tag}: duplicate"); continue
            seen.add(w)
            if w not in rank: errors.append(f"{tag}: not in the HSK 5 list")
            if w not in x: errors.append(f"{tag}: sentence does not contain the word")
            n = len(HANZI.findall(x))
            if n > 12: errors.append(f"{tag}: sentence has {n} hanzi (max 12)")
            if len(d) != 2 or m in d or d[0] == d[1]: errors.append(f"{tag}: distractors must be 2, different, not the meaning")
            if plain(p) != toneless(w): warnings.append(f"{tag}: word pinyin {p!r} vs pypinyin {toneless(w)!r}")
            if plain(xp) != toneless(x): warnings.append(f"{tag}: sentence pinyin differs from pypinyin ({toneless(x)})")
            if len(m.replace(";", " ").split()) > 5 and not m.startswith("classifier"): warnings.append(f"{tag}: meaning over 5 words")
            if len(e.split()) > 9: warnings.append(f"{tag}: translation over 9 words")
            card = {"w": w, "p": p, "m": m, "x": x, "xp": xp, "e": e, "d": d, "r": rank.get(w, 10**6)}
            aw, ax = audio_file(w), audio_file(x)
            if aw and ax: card["a"] = [aw, ax]
            else: warnings.append(f"{tag}: no recorded audio yet (run content/make_audio.py)")
            cards.append(card)
    cards.sort(key=lambda c: c["r"])
    for line in warnings: print("warn ", line)
    for line in errors: print("ERROR", line)
    if errors: sys.exit(1)
    out = os.path.join(ROOT, "data", "cards.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump({"total": len(words), "cards": cards}, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(cards)} cards of {len(words)} words to data/cards.json ({len(warnings)} warnings to check)")


if __name__ == "__main__":
    main()
