"""Check the recorded voice reads every sentence with the card's tones.

The Kokoro voice splits a sentence into words with jieba and reads each word from lexicon-zh.txt; a word it
does not know is read one character at a time, with that character's single default reading (得 dé, 弹 dàn,
挣 zhēng...). This simulates that on the text the voice is given (content/spoken_fixes.json applied) and
flags any syllable whose tone differs from the card's sentence pinyin, and any particle (得 地 了...) it
would read with a full tone. Fix a flagged sentence by adding a same-sounding stand-in to spoken_fixes.json.
Run: python3 content/check_voice.py <kokoro-multi-lang-v1_0 folder>   (needs: pip install jieba)
"""
import glob, json, os, re, sys, unicodedata, logging
import jieba
jieba.setLogLevel(logging.ERROR)
L = sys.argv[1].rstrip("/"); ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIXES = {k: v for k, v in json.load(open(os.path.join(ROOT, "content", "spoken_fixes.json"), encoding="utf-8")).items() if not k.startswith("_")}
jieba.set_dictionary(L + "/dict/jieba.dict.utf8"); jieba.load_userdict(L + "/dict/user.dict.utf8")
lex = {}
for line in open(L + "/lexicon-zh.txt", encoding="utf-8"):
    w, *ph = line.split()
    lex.setdefault(w, ph)
ARROW = {"→": 1, "↗": 2, "↓": 3, "↘": 4}
MARK = {"\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4}
def our_tones(xp):
    syl = re.findall(r"[a-zA-ZüÜ\u0300-\u036f\u00e0-\u01dc]+", unicodedata.normalize("NFD", xp))
    out = []
    for s in syl:  # a joined word like "péngyou" holds several syllables: count tone marks + vowel groups
        for part in re.findall(r"[^aeiouü\u0300-\u036f]*[aeiouü\u0300-\u036f]+(?:ng|n|r(?![aeiou]))?", s.lower()):
            t = [MARK[c] for c in part if c in MARK]
            out.append(t[0] if t else 0)
    return out
bad = 0
for f in sorted(glob.glob(ROOT + "/content/cards_*.json")):
    for row in json.load(open(f, encoding="utf-8")):
        w, x, xp = row[0], FIXES.get(row[3], row[3]), row[4]  # simulate the spoken text, judge by the card's pinyin
        hanzi = re.findall(r"[\u4e00-\u9fff]", x)
        ours = our_tones(xp)
        if len(ours) != len(hanzi): continue  # can't align (erhua etc.)
        i = 0; problems = []
        PARTICLES = set("了着得地的过么吗呢吧啊")
        for word in jieba.cut(re.sub(r"[^\u4e00-\u9fff]", " ", x)):
            word = word.strip()
            if not word: continue
            units = [word] if word in lex else list(word)
            for u in units:
                k = len(u); mine = ours[i:i + k]; ph = lex.get(u, [])
                kt = [ARROW[p] for p in ph if p in ARROW]
                if "一" not in u and "不" not in u and kt:
                    if len(kt) == k:  # every syllable toned in the voice's dictionary: compare one by one
                        for ch, m_, v_ in zip(u, mine, kt):
                            if (m_ and m_ != v_) or (not m_ and ch in PARTICLES):
                                problems.append(f"{ch} in {u}: card {m_ or 'neutral'} voice {v_}")
                    elif [t for t in mine if t] != kt and len([t for t in mine if t]) == len(kt):
                        problems.append(f"{u}: card {mine} voice {kt}")
                i += k
        if problems:
            bad += 1; print(f"{w}\t{x}\t{xp}\t" + "; ".join(problems))
print("sentences flagged:", bad)
sys.exit(1 if bad else 0)
