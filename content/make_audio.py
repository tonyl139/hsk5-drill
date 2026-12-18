"""Record natural audio for every card's example sentence, as audio/<hash>.mp3.

Words alone are NOT recorded: Kokoro gets the tone of a word spoken on its own wrong (the user heard it
wrong every time), so the app says the word with the iPhone voice and plays this recording for the sentence.

Voice: Kokoro v1.0 multi-lang (Apache 2.0) speaker zm_yunxi (id 50), run locally with sherpa-onnx.
Needs: pip install sherpa-onnx soundfile pypinyin; ffmpeg; the model folder from
https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2
Run: python3 content/make_audio.py /path/to/kokoro-multi-lang-v1_0   then  python3 content/build_cards.py
Files that exist are skipped, so adding cards only records the new ones.
A one-character word whose usual reading differs from the card's (弹 dàn vs tán) is spoken with a
homophone that has only the card's reading, so the word audio says the right sound.
"""
import glob, hashlib, json, os, re, subprocess, sys, tempfile
import sherpa_onnx, soundfile as sf
from pypinyin import pinyin, lazy_pinyin, Style

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPEAKER, VOICE_TAG = 50, "kokoro-yunxi-v3"  # v3: louder (about -10 LUFS), heavy compression + limiter
OVERRIDES = {"待": "呆"}  # dāi: no clean homophone by pypinyin; Kokoro reads 呆 as dāi


FIXES = {k: v for k, v in json.load(open(os.path.join(ROOT, "content", "spoken_fixes.json"), encoding="utf-8")).items() if not k.startswith("_")}


def spoken(sentence):
    """What the voice is given: the sentence, or its same-sounding stand-in from content/spoken_fixes.json."""
    return FIXES.get(sentence, sentence)


def audio_name(text):
    """Named after the text actually spoken, so a fixed recording gets a new name and phones fetch it fresh."""
    return hashlib.sha1((VOICE_TAG + ":" + spoken(text)).encode()).hexdigest()[:12] + ".mp3"


def to_mp3(src, dst):
    """Trim the lead-in silence and make it as loud as the iPhone voice: compress hard, loudnorm to -10 LUFS, limit peaks to -1 dB."""
    chain = ("silenceremove=start_periods=1:start_threshold=-50dB,"
             "acompressor=threshold=-30dB:ratio=6:attack=3:release=60:makeup=10,"
             "loudnorm=I=-10:TP=-1:LRA=5,"
             "alimiter=limit=0.89:attack=2:release=40")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af", chain, "-ar", "44100", "-ac", "1", "-b:a", "64k", dst], check=True)


def engine(m):
    m = m.rstrip("/") + "/"
    cfg = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
            model=m + "model.onnx", voices=m + "voices.bin", tokens=m + "tokens.txt", data_dir=m + "espeak-ng-data",
            dict_dir=m + "dict", lexicon=m + "lexicon-us-en.txt," + m + "lexicon-zh.txt"), num_threads=4),
        rule_fsts=f"{m}date-zh.fst,{m}phone-zh.fst,{m}number-zh.fst")
    return sherpa_onnx.OfflineTts(cfg)


def rows():
    for path in sorted(glob.glob(os.path.join(ROOT, "content", "cards_*.json"))):
        yield from json.load(open(path, encoding="utf-8"))


def spoken_word(w, p, pool):
    """The text to speak for the word, so its audio has the card's reading."""
    if w in OVERRIDES: return OVERRIDES[w]
    if len(w) != 1: return w
    target = p.strip().lower()
    if lazy_pinyin(w, style=Style.TONE)[0] == target: return w
    for c in pool:
        if c != w and lazy_pinyin(c, style=Style.TONE)[0] == target and len(pinyin(c, style=Style.TONE, heteronym=True)[0]) == 1:
            return c
    print("  no clean homophone for", w, p)
    return w


def main(model_dir):
    out = os.path.join(ROOT, "audio"); os.makedirs(out, exist_ok=True)
    words = json.load(open(os.path.join(ROOT, "content", "hsk5_words.min.json"), encoding="utf-8"))
    pool = sorted({ch for w in words for ch in w["s"]} | {ch for r in rows() for ch in r[3]})
    tts, made = None, 0
    for w, p, m, x, xp, e, d in rows():
        for kind, text, speed in (("sentence", x, 0.9),):
            f = os.path.join(out, audio_name(w if kind == "word" else x))
            if os.path.exists(f): continue
            if kind == "word" and text != w: print(f"  {w} ({p}) spoken as {text}")
            tts = tts or engine(model_dir)
            if spoken(text) != text: print(f"  {text} spoken as {spoken(text)}")
            g = tts.generate(spoken(text), sid=SPEAKER, speed=speed)
            with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
                sf.write(tmp.name, g.samples, g.sample_rate)
                to_mp3(tmp.name, f)
            made += 1
    print(f"recorded {made} new files into audio/")


if __name__ == "__main__":
    main(sys.argv[1])
