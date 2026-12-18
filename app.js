/* HSK 5 Drill: screens. Rules live in engine.js; progress is kept in this phone's browser (localStorage). */
(() => {
  const KEY = "hsk5drill.v1";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const view = $("#view"), sheet = $("#sheet");
  const FLAME = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="var(--flame)" d="M12 1.8c1.2 3.8 6.3 6.4 6.3 12A6.3 6.3 0 0 1 12 20a6.3 6.3 0 0 1-6.3-6c0-2.6 1.3-4.4 2.8-5.9.3 2 1.3 3.2 2.5 3.7C10.7 8.4 10.8 5 12 1.8Z"/><path fill="#FFD23F" d="M12 11.2c.6 1.8 3 3 3 5.3a3 3 0 0 1-6 0c0-1.2.6-2 1.3-2.7.2.9.6 1.4 1.1 1.7-.1-1.7.1-3 .6-4.3Z"/></svg>`;
  const MUTED = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;
  const SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>`;

  let cards = [], byW = {}, total = 1059, fmt = n => n.toLocaleString("en-GB"), tab = "today", result = null, sel = null, celebrate = false, filter = "all", query = "";
  let S = load();
  if (!S.settings.recVoice) { S.settings.voice = "rec"; S.settings.recVoice = 1; } // recorded voice is the default
  if (S.settings.auto == null) S.settings.auto = true; // chime on right answers (speaker icon on Today mutes it)

  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return { ...Engine.fresh(), ...s, settings: { ...Engine.fresh().settings, ...s.settings } }; } catch {}
    return Engine.fresh();
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} updateBadge(); };
  const today = () => Engine.dayOf(new Date());

  // Streak on the app icon (iOS 16.4+, Home Screen app, after notifications are allowed).
  function updateBadge() {
    if (!("setAppBadge" in navigator) || !("Notification" in window) || Notification.permission !== "granted") return;
    const n = Engine.streak(S, today());
    (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  }

  // Audio: the phone's own Chinese voice, word then sentence.
  // Best first: Premium and Enhanced voices (downloaded in iPhone Settings) sound far more natural than compact ones.
  const tier = v => (/premium/i.test(v.voiceURI + v.name) ? 2 : /enhanced|neural|natural/i.test(v.voiceURI + v.name) ? 1 : 0);
  const quality = v => tier(v) * 2 + (/zh[-_]CN/i.test(v.lang) ? 1 : 0);
  const zhVoices = () => ("speechSynthesis" in window ? speechSynthesis.getVoices() : []).filter(v => /^zh[-_](CN|Hans)/i.test(v.lang) || v.lang === "zh").sort((a, b) => quality(b) - quality(a));
  const pickVoice = () => { const vs = zhVoices(); return vs.find(v => v.voiceURI === S.settings.voice) || vs[0] || null; };
  const voiceLabel = v => v.name.replace(/\s*\((Enhanced|Premium)\)/i, "") + (tier(v) === 2 ? " · Premium" : tier(v) === 1 ? " · Enhanced" : "");

  // iPhone can list voices late, and picks its default voice for a bare "zh-CN" tag:
  // so wait for the list, then set the chosen voice and that voice's own language tag.
  function voicesReady() {
    if (!("speechSynthesis" in window) || speechSynthesis.getVoices().length) return Promise.resolve();
    return new Promise(res => { const t = setTimeout(res, 1500); speechSynthesis.addEventListener?.("voiceschanged", () => { clearTimeout(t); res(); }, { once: true }); });
  }
  async function speak(...parts) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    await voicesReady();
    const voice = pickVoice();
    for (const text of parts) {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = S.settings.rate;
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = "zh-CN";
      speechSynthesis.speak(u);
    }
  }

  // Recorded natural voice (Kokoro "Yunxi") for the sentence; the iPhone's own voice for the word
  // (a recorded word alone had the wrong tone). Order, always: the word finishes, a 2 s gap, then the sentence.
  // The sentence plays through Web Audio (unlocked inside the tap, with a volume boost), never while the
  // iPhone is still talking: iPhone turns other sound down while it speaks.
  const GAP_MS = 2000; // iPhone fades other sound back up after speaking: 1 and 1.5 s both started the sentence quiet
  const RATE = { 0.6: 0.9, 0.85: 1, 1: 1.08 }; // Web Audio speed also shifts pitch, so keep the change mild
  let actx = null, out = null, source = null, token = 0;
  const buffers = new Map();
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // Always "playback": switching to "ambient" for the chime and back is the likely reason the next card did not auto-play on iPhone (v19).
  function audioUnlock() { // must run inside the tap
    try { if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback"; } catch {}
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!actx) {
      actx = new AC();
      const gain = actx.createGain(); gain.gain.value = 1.26; // sentence boost: 1.4 was slightly too loud, 10% softer
      const limit = actx.createDynamicsCompressor(); // stops the boost from clipping
      limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.1;
      gain.connect(limit); limit.connect(actx.destination); out = gain;
      actx.addEventListener?.("statechange", () => keepRunning());
    }
    if (actx.state !== "running") actx.resume().catch(() => {});
    const s = actx.createBufferSource(); s.buffer = actx.createBuffer(1, 1, 22050); s.connect(actx.destination); s.start();
  }
  function loadSentence(file) {
    if (!buffers.has(file)) {
      const p = fetch("audio/" + file).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((res, rej) => actx.decodeAudioData(b, res, rej)));
      p.catch(() => buffers.delete(file));
      buffers.set(file, p);
      if (buffers.size > 30) buffers.delete(buffers.keys().next().value);
    }
    return buffers.get(file);
  }
  function stopAudio() {
    token++;
    if (source) { try { source.stop(); } catch {} source = null; }
    fallback.pause();
    if ("speechSynthesis" in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); // a needless cancel can swallow the next speak on iPhone
  }

  // Says the word and resolves only once the iPhone has really finished it. iPhone's own events are unreliable
  // after a first round (late, early, or meant for an older utterance), so: ignore events for other utterances,
  // count the word as started only on its start event or the speaking flag, and as finished only after that
  // plus silence. If it never starts within 3 s, it is cancelled, so it can't sound late over the sentence.
  function sayWord(text, my) {
    if (!("speechSynthesis" in window)) return Promise.resolve();
    const v = pickVoice();
    if (!v && !speechSynthesis.getVoices().length) return voicesReady().then(() => my === token && sayWord(text, my));
    const u = new SpeechSynthesisUtterance(text);
    u.rate = Math.min(S.settings.rate, 0.85); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "zh-CN";
    let startAt = 0, endedAt = 0, sawFlag = false;
    const mine = e => !e || !e.utterance || e.utterance === u;
    u.onstart = e => { if (mine(e)) startAt = startAt || Date.now(); };
    u.onend = u.onerror = e => { if (mine(e) && startAt) endedAt = endedAt || Date.now(); };
    const t0 = Date.now(), minMs = 250 * [...text].length / u.rate;
    speechSynthesis.speak(u); // straight away, inside the tap
    return new Promise(done => {
      let quiet = 0;
      const tick = setInterval(() => {
        const now = Date.now();
        const talking = speechSynthesis.speaking && !speechSynthesis.paused;
        if (talking) { sawFlag = true; if (!startAt && now - t0 > 50) startAt = now; }
        quiet = talking || speechSynthesis.pending ? 0 : quiet + 1;
        const finish = () => { clearInterval(tick); done(); };
        if (my !== token) return finish();
        if (!startAt) { if (now - t0 > 3000) { speechSynthesis.cancel(); finish(); } return; }
        if (now - startAt < minMs) return;
        if (quiet >= 3 && (sawFlag || endedAt)) return finish(); // silent for 300 ms after it started
        if (endedAt && now - endedAt > 1000) return finish(); // ended, but the speaking flag is stuck
        if (now - startAt > 6000) { speechSynthesis.cancel(); finish(); }
      }, 100);
    });
  }

  const fallback = new Audio();
  const talking = () => "speechSynthesis" in window && (speechSynthesis.speaking || speechSynthesis.pending);
  // After speaking, iPhone holds the sound system for a moment (its speaking flag stays on and Web Audio is
  // paused). Starting the sentence then, or cancelling speech to force it, gave silence. So wait, up to 3 s,
  // until the flag is off and Web Audio runs again, nudging it to resume. Never cancel speech here.
  async function soundFree(my) {
    const t0 = Date.now();
    while (my === token && Date.now() - t0 < 3000) {
      if (actx.state !== "running") actx.resume().catch(() => {});
      else if (!talking()) return;
      await wait(100);
    }
  }
  async function playSentence(c, my, loaded) {
    try {
      if (!actx) throw new Error("no Web Audio");
      await soundFree(my);
      const buf = await loaded;
      if (my !== token) return;
      if (actx.state !== "running") throw new Error(actx.state);
      const s = actx.createBufferSource(); s.buffer = buf; s.playbackRate.value = RATE[S.settings.rate] ?? 1;
      s.connect(out); s.onended = () => { if (source === s) source = null; };
      source = s; s.start();
    } catch {
      if (my !== token) return;
      fallback.src = "audio/" + c.a;
      fallback.play().catch(() => speak(c.x));
    }
  }
  // Answer cues: two quick notes, made here (no file). Equal temperament, A4 = 440 Hz.
  // Right: G5 up to D6 (a perfect fifth). Wrong: G5 down to C#5 (a tritone), same octave.
  const NOTE = { "C#5": 554.37, G5: 783.99, D6: 1174.66 };
  function cue(first, second) {
    audioUnlock(); if (!actx) return;
    const t0 = actx.currentTime + 0.02, master = actx.createGain();
    master.gain.value = 0.384; master.connect(actx.destination); // +20% (was 0.32): it sounded quiet next to the voice
    [[NOTE[first], 0], [NOTE[second], 0.09]].forEach(([f, at]) => {
      for (const [mult, vol] of [[1, 1], [2, 0.18]]) { // note plus a soft octave for sparkle
        const o = actx.createOscillator(), g = actx.createGain(), t = t0 + at;
        o.type = "sine"; o.frequency.value = f * mult;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + (at ? 0.42 : 0.22));
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.45);
      }
    });
  }
  const chime = () => cue("G5", "D6"), buzz = () => cue("G5", "C#5");

  // Day finished: a bright rising arpeggio, then a held major chord (about 1.6 s), made here like the chime.
  function fanfare() {
    audioUnlock(); if (!actx) return;
    const t0 = actx.currentTime + 0.03, master = actx.createGain();
    master.gain.value = 0.36; master.connect(actx.destination); // +20% with the cues: peak about 0.51, still above them
    const note = (f, at, len, vol, type = "triangle") => {
      const o = actx.createOscillator(), g = actx.createGain(), t = t0 + at;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.05);
    };
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.09, 0.3, 0.9)); // C5 E5 G5 C6
    [523.25, 659.25, 783.99, 1046.5].forEach(f => note(f, 0.42, 1.2, 0.45));           // held C major chord
    [1567.98, 2093].forEach((f, i) => note(f, 0.5 + i * 0.08, 0.5, 0.25, "sine"));      // sparkle on top
  }

  // Full-screen reward when the day's set is done: flame, streak number ticking up, confetti, fanfare.
  function showCelebration(streak, firstTry, total) {
    if (S.settings.auto) fanfare(); // still inside the Next tap
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, prev = Math.max(0, streak - 1);
    const el = document.createElement("div");
    el.className = "cheer"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", `${plural(streak, "day")} streak`);
    el.innerHTML = `<canvas aria-hidden="true"></canvas>
      <div class="cheer-body">
        <div class="cheer-flame">${FLAME}</div>
        <div class="cheer-num" aria-hidden="true"><span class="old">${prev}</span><span class="new">${streak}</span></div>
        <p class="cheer-label">${streak === 1 ? "day streak" : "day streak"}</p>
        <p class="cheer-title">${streak === 1 ? "Streak started!" : "Streak extended!"}</p>
        <p class="cheer-score">${firstTry} of ${total} right first try</p>
      </div>
      <button class="cheer-go" data-act="cheer-close">Continue</button>`;
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add("on"));
    if (!reduce) confetti(el.querySelector("canvas"));
    el.querySelector(".cheer-go").focus({ preventScroll: true });
  }
  function closeCelebration() {
    const el = $(".cheer"); if (!el) return;
    el.classList.remove("on"); el.classList.add("off");
    setTimeout(() => el.remove(), 300);
  }
  function confetti(cv) {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, ctx = cv.getContext("2d");
    cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
    const colours = ["#FFD23F", "#FFFFFF", "#4CD964", "#5AC8FA", "#FF9F0A", "#FF2D55"];
    const bits = Array.from({ length: 140 }, (_, i) => { const left = i % 2 === 0;
      return { x: left ? -10 : W + 10, y: H * (0.55 + Math.random() * 0.25), vx: (left ? 1 : -1) * (4 + Math.random() * 7), vy: -(9 + Math.random() * 9),
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, c: colours[i % colours.length], delay: Math.random() * 12 }; });
    let frame = 0;
    const tick = () => {
      if (!cv.isConnected) return;
      ctx.clearRect(0, 0, W, H); let alive = 0;
      for (const b of bits) {
        if (frame < b.delay) { alive++; continue; }
        b.vy += 0.32; b.vx *= 0.985; b.vy *= 0.99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        if (b.y < H + 20) alive++;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.scale(1, Math.abs(Math.cos(b.r * 2)) * 0.8 + 0.2);
        ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
      }
      frame++; if (alive && frame < 400) requestAnimationFrame(tick); else ctx.clearRect(0, 0, W, H);
    };
    requestAnimationFrame(tick);
  }

  // If iPhone pauses Web Audio mid-sentence, pick it back up.
  const keepRunning = () => { if (source && actx.state !== "running") actx.resume().catch(() => {}); };

  function playCard(c) {
    stopAudio(); const my = token;
    if (S.settings.voice !== "rec" || !c.a) return speak(c.w, c.x);
    audioUnlock();
    const loaded = actx ? loadSentence(c.a) : null; loaded?.catch(() => {});
    sayWord(c.w, my).then(() => wait(GAP_MS)).then(() => { if (my === token) playSentence(c, my, loaded); });
  }

  const marked = c => esc(c.x).replace(esc(c.w), `<mark>${esc(c.w)}</mark>`);
  const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

  // ---------- Today ----------
  function renderToday() {
    const t = today(), d = Engine.ensureDay(S, cards, t), streak = Engine.streak(S, t);
    const size = d.done.length + new Set(d.queue).size, at = d.done.length;
    const head = `<div class="top"><div class="streak" aria-label="${plural(streak, "day")} streak">${FLAME}<span>${streak}</span><span class="small muted" style="font-weight:400">${streak === 1 ? "day" : "days"}</span></div>
      <div class="top-right"><div class="count">${size ? `${at} / ${size}` : ""}</div>
        <button class="auto" data-act="auto" aria-pressed="${!!S.settings.auto}" aria-label="Sound on">${S.settings.auto ? SPEAKER : MUTED}</button></div></div>
      <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${size}" aria-valuenow="${at}"><i style="width:${size ? (at / size) * 100 : 0}%"></i></div>`;
    const w = result ? result.w : Engine.current(S, t);
    if (!w) {
      view.classList.remove("has-bar");
      const left = cards.filter(c => !S.progress[c.w]).length, party = false, cheer = celebrate && size; celebrate = false;
      const firstTry = d.done.filter(x => !d.missed.includes(x)).length;
      const missed = d.missed.filter(x => byW[x] && S.progress[x]);
      const more = left ? `<button class="primary" data-act="more">5 more words</button>` : `<p class="muted small">All ${cards.length} written cards are in your word bank. More words come with the next update (${cards.length} of ${fmt(total)}).</p>`;
      view.innerHTML = head + (size ? `<div class="card done${party ? " party" : " enter"}">
          <div class="big"><span class="flame">${FLAME}${party ? `<span class="sparks" aria-hidden="true">${"<i></i>".repeat(10)}</span>` : ""}</span><span class="num">${streak}</span></div>
          <p class="day-label muted small">${streak === 1 ? "day" : "days"} in a row</p>
          <p class="headline">Done for today</p>
          <p class="score"><b>${firstTry} of ${d.done.length}</b> right first try</p>
          ${more}</div>
        ${missed.length ? `<h2>Missed today</h2><div class="list">${missed.map(x => { const c = byW[x]; return `<button class="row" data-word="${esc(x)}"><span class="zh">${esc(c.w)}</span>
          <span class="mid"><div>${esc(c.p)}</div><div class="small muted">${esc(c.m)}</div></span></button>`; }).join("")}</div>
          <p class="note">Tap a word to hear it again.</p>` : `<p class="note" style="text-align:center">No misses today.</p>`}`
        : `<div class="card done enter"><div class="big">${FLAME}${streak}</div>
          <p class="headline">Nothing due today</p><p class="muted small" style="margin:0">No reviews or new words left.</p>${more}</div>`);
      if (cheer) showCelebration(streak, d.done.filter(x => !d.missed.includes(x)).length, d.done.length);
      return;
    }
    const c = byW[w], p = S.progress[w], isNewWord = !p || p.first == null;
    const flip = result ? result.flip : Engine.flipped(S, c, t);
    const tag = result ? "" : d.missed.includes(w) ? "Once more" : isNewWord ? "New word" : flip ? "Review · pick the Chinese" : "Review";
    const opts = result ? result.choices : flip ? Engine.wordChoices(S, cards, c, S.settings.choices) : Engine.choices(S, c, S.settings.choices);
    const rightOpt = flip ? c.w : c.m;
    const label = m => flip ? `<span class="cw"><span class="zh">${esc(m)}</span><span class="cp">${esc(byW[m]?.p)}</span></span>` : `<span>${esc(m)}</span>`;
    const choice = (m, i) => {
      let cls = "choice" + (flip ? " word" : ""), mark = "";
      if (result) { if (m === rightOpt) { cls += " right"; mark = "✓"; } else if (m === result.pick) { cls += " wrong"; mark = "✕"; } else cls += " dim"; }
      else if (i === sel) { cls += " sel"; mark = "●"; }
      return `<button class="${cls}" data-pick="${i}" ${result ? "disabled" : `aria-pressed="${i === sel}"`}>${label(m)}<span class="mark" aria-hidden="true">${mark}</span></button>`;
    };
    const body = flip && !result
      ? `<div class="meaning">${esc(c.m)}</div>`
      : `<div class="word-row"><div><div class="hanzi zh">${esc(c.w)}</div><div class="pinyin">${esc(c.p)}</div></div>
        <button class="speak" data-act="speak" aria-label="Play audio">${SPEAKER}</button></div>
      <div class="sentence"><div class="zh">${marked(c)}</div><div class="xp">${esc(c.xp)}</div>${result ? `<div class="en">${esc(c.e)}</div>` : ""}</div>`;
    const status = result ? (result.ok ? "Right." : flip ? `Wrong. The word is ${esc(c.w)}, ${esc(c.p)}.` : `Wrong. It means ${esc(c.m)}.`) + " " + esc(c.e) : "";
    view.classList.add("has-bar");
    view.innerHTML = head + `<div class="card${result ? "" : " enter"}" data-w="${esc(w)}">
      <div class="tag">${tag || "&nbsp;"}</div>
      ${body}</div>
      <div class="choices" role="group" aria-label="${flip ? `Which word means ${esc(c.m)}?` : `What does ${esc(c.w)} mean?`}">${opts.map(choice).join("")}</div>
      ${result ? `<div class="answer-bar steady"><p class="sr-only" role="status">${status}</p>
        <button class="primary" data-act="next">Next</button></div>`
      : `<div class="answer-bar"><button class="primary" data-act="check" ${sel == null ? "disabled" : ""}>Check</button></div>`}`;
    view._opts = opts; view._flip = flip;
    if (!result) requestAnimationFrame(fitChoices);
  }

  // Small screen, long card: nudge the page so the last choice clears the Check bar (no scrolling to find it).
  function fitChoices() {
    const last = [...document.querySelectorAll(".choice")].at(-1), bar = $(".answer-bar"); if (!last || !bar || result) return;
    const barTop = innerHeight - bar.offsetHeight - ($(".tabs")?.offsetHeight || 0);
    const hidden = last.getBoundingClientRect().bottom + 6 - barTop;
    if (hidden > 0) scrollBy(0, hidden);
  }

  // The green choice is the only place the right meaning shows: on a short screen, scroll it out from behind the Next bar.
  function revealRight() {
    const right = $(".choice.right"), bar = $(".answer-bar"); if (!right || !bar) return;
    const barTop = innerHeight - bar.offsetHeight - ($(".tabs")?.offsetHeight || 0); // final spot, not mid slide-in
    const hidden = right.getBoundingClientRect().bottom + 12 - barTop;
    if (hidden > 0) scrollBy({ top: hidden, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  // Two taps: choose (changeable, the thumb can rest), then Check in the same spot as Next.
  function choose(i) {
    if (result) return;
    sel = i;
    document.querySelectorAll(".choice").forEach((b, k) => { const on = k === i; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", on); b.querySelector(".mark").textContent = on ? "●" : ""; });
    $("[data-act=check]")?.removeAttribute("disabled");
  }

  // A new card says its word, then the sentence, by itself (inside the Next tap, so iPhone allows it).
  // Not on flipped cards: hearing the word would give the answer away. The speaker button replays.
  function autoPlay() {
    if (!S.settings.auto || tab !== "today" || result || view._flip) return;
    const w = $(".card[data-w]")?.dataset.w; if (w && byW[w] && $(".word-row")) playCard(byW[w]);
  }

  function pick(i) {
    const t = today(), w = Engine.current(S, t); if (!w || result) return;
    const c = byW[w], opts = view._opts, flip = !!view._flip, r = Engine.answer(S, c, opts[i], t, "app", flip);
    if (!r) return;
    result = { w, pick: opts[i], ok: r.ok, choices: opts, flip };
    if (navigator.vibrate) navigator.vibrate(r.ok ? 10 : [20, 40, 20]);
    save(); renderToday(); revealRight();
    if (S.settings.auto) (r.ok ? chime : buzz)(); // still inside the Check tap, so iPhone allows it
  }

  // ---------- Word bank ----------
  function renderBank() {
    const t = today();
    let list = Engine.learnt(S).map(([w, p]) => ({ c: byW[w], p })).filter(x => x.c);
    const q = query.trim().toLowerCase(), plainP = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, "");
    if (q) list = list.filter(({ c }) => c.w.includes(q) || plainP(c.p).includes(plainP(q)) || c.m.toLowerCase().includes(q));
    if (filter === "due") list = list.filter(({ p }) => p.due <= t + 2);
    if (filter === "tough") list = list.filter(({ p }) => p.wrong >= 2);
    if (filter === "recent") list = list.filter(({ p }) => p.first >= t - 6);
    list.sort((a, b) => filter === "due" ? a.p.due - b.p.due : (b.p.first - a.p.first) || (a.c.r - b.c.r));
    const due = p => (p.off ? "Paused" : p.due <= t ? "Due today" : p.due === t + 1 ? "Tomorrow" : `In ${p.due - t} days`);
    const segs = [["all", "All"], ["due", "Due soon"], ["tough", "Tough"], ["recent", "Recent"]];
    view.innerHTML = `<h1>Word bank</h1>
      <input class="search" type="search" placeholder="Search hanzi, pinyin or English" value="${esc(query)}" aria-label="Search words" autocomplete="off" autocapitalize="off">
      <div class="seg" role="group" aria-label="Filter">${segs.map(([k, l]) => `<button data-filter="${k}" aria-pressed="${filter === k}">${l}</button>`).join("")}</div>
      <div id="rows">${list.length ? `<div class="list">${list.map(({ c, p }) => `<button class="row" data-word="${esc(c.w)}"><span class="zh">${esc(c.w)}</span>
        <span class="mid"><div>${esc(c.p)}</div><div class="small muted">${esc(c.m)}</div></span><span class="right">Box ${p.box}<br>${due(p)}</span></button>`).join("")}</div>`
        : `<div class="empty">${Engine.learnt(S).length ? "No words match." : "Words you get right on Today land here."}</div>`}</div>
      <p class="note">${plural(Engine.learnt(S).length, "word")} learnt of ${fmt(total)}.</p>`;
  }

  function openWord(w) {
    const c = byW[w], p = S.progress[w], t = today(); if (!c || !p) return;
    const hist = S.attempts.filter(a => a.w === w).slice(-12);
    sheet.innerHTML = `<div class="sheet-head"><button data-act="close">Done</button></div><div class="sheet-body">
      <div class="word-row"><div><div class="hanzi zh">${esc(c.w)}</div><div class="pinyin">${esc(c.p)}</div></div><button class="speak" data-act="speak-sheet" data-word="${esc(w)}" aria-label="Play audio">${SPEAKER}</button></div>
      <p style="font-size:20px;font-weight:600;margin:8px 0">${esc(c.m)}</p>
      <div class="sentence" style="background:var(--card)"><div class="zh">${marked(c)}</div><div class="xp">${esc(c.xp)}</div><div class="en">${esc(c.e)}</div></div>
      <h2>History</h2><p class="small muted" style="margin:0 4px">Box ${p.box} · next review ${p.due <= t ? "today" : `in ${plural(p.due - t, "day")}`} · ${p.right} right, ${p.wrong} wrong</p>
      <div class="hist">${hist.map(a => `<span class="${a.ok ? "ok" : "no"}">${a.ok ? "✓" : "✕ " + esc(a.pick)}</span>`).join("") || `<span>No answers yet</span>`}</div>
      ${p.picks.length ? `<h2>Your wrong picks</h2><p class="small" style="margin:0 4px">${p.picks.map(esc).join(" · ")}</p>` : ""}
      <button class="secondary" data-act="suspend" data-word="${esc(w)}" style="margin-top:24px">${p.off ? "Resume reviews" : "Pause reviews"}</button>
      <button class="secondary" data-act="reset-word" data-word="${esc(w)}" style="color:var(--bad)">Reset this word</button></div>`;
    sheet.showModal();
  }

  // ---------- Stats ----------
  function renderStats() {
    const t = today(), learnt = Engine.learnt(S), streak = Engine.streak(S, t);
    let best = 0, run = 0; const days = Object.keys(S.days).map(Number).sort((a, b) => a - b);
    for (let d = days[0] ?? t; d <= t; d++) { run = Engine.completed(S, d) ? run + 1 : 0; best = Math.max(best, run); }
    const weekday = (new Date().getDay() + 6) % 7, end = t + (6 - weekday), start = end - 83;
    const cal = Array.from({ length: 84 }, (_, i) => { const d = start + i; return `<i class="${d > t ? "future" : Engine.completed(S, d) ? "on" : ""}${d === t ? " today" : ""}" title=""></i>`; }).join("");
    const weeks = Array.from({ length: 8 }, (_, i) => { const hi = t - (7 - i) * 7 + 6, lo = hi - 6, a = S.attempts.filter(x => x.day >= lo && x.day <= hi); return a.length ? Math.round(a.filter(x => x.ok).length / a.length * 100) : null; });
    const boxes = Array.from({ length: 7 }, (_, i) => learnt.filter(([, p]) => p.box === i + 1).length), maxBox = Math.max(1, ...boxes);
    view.innerHTML = `<h1>Stats</h1>
      <div class="tiles"><div class="tile"><div class="muted small">Learnt</div><div class="n">${learnt.length}</div><div class="tiny muted">of ${fmt(total)} HSK 5 words</div></div>
        <div class="tile"><div class="muted small">Streak</div><div class="n">${plural(streak, "day")}</div><div class="tiny muted">Best ${plural(best, "day")}</div></div></div>
      <h2>Last 12 weeks</h2><div class="panel"><div class="cal" aria-label="Days completed in the last 12 weeks">${cal}</div><p class="tiny muted" style="margin:10px 0 0">Orange: every card answered right. Columns are weeks, Monday on top.</p></div>
      <h2>Accuracy by week</h2><div class="panel"><div class="bars">${weeks.map((v, i) => `<div><span>${v == null ? "–" : v + "%"}</span><b class="${v == null ? "none" : ""}" style="height:${(v ?? 0) * 0.8}px"></b><span>${i === 7 ? "Now" : `-${7 - i}w`}</span></div>`).join("")}</div></div>
      <h2>Words per box</h2><div class="panel"><div class="bars">${boxes.map((v, i) => `<div><span>${v}</span><b class="${v ? "" : "none"}" style="height:${(v / maxBox) * 80}px"></b><span>${Engine.GAPS[i]}d</span></div>`).join("")}</div><p class="tiny muted" style="margin:10px 0 0">Each box is reviewed after the days shown. Box 7 is nearly mastered.</p></div>`;
  }

  // ---------- Settings ----------
  function renderSettings() {
    const st = S.settings, seg = (key, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-set="${key}" data-val="${v}" aria-pressed="${st[key] === v}">${l}</button>`).join("")}</div>`;
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    const badgeOn = "Notification" in window && Notification.permission === "granted";
    view.innerHTML = `<h1>Settings</h1>
      <div class="list">
        <div class="set"><span>New words a day</span>${seg("perDay", [[5, "5"], [10, "10"], [15, "15"], [20, "20"]])}</div>
        <div class="set"><span>Reviews a day</span>${seg("reviewCap", [[5, "5"], [10, "10"], [20, "20"]])}</div>
        <div class="set"><span>Choices</span>${seg("choices", [[2, "2"], [3, "3"]])}</div>
        <div class="set"><span>Voice speed</span>${seg("rate", [[0.6, "Slow"], [0.85, "Normal"], [1, "Natural"]])}</div>
      </div>
      <p class="note">Changes to words a day start tomorrow.</p>
      <h2>Voice</h2>
      ${(() => { const vs = zhVoices(), rec = S.settings.voice === "rec", cur = rec ? null : pickVoice();
        const row = (id, label, on) => `<button class="row" style="min-height:52px" data-voice="${esc(id)}"><span class="mid"><div>${label}</div></span><span aria-hidden="true" style="color:var(--accent);font-weight:700">${on ? "✓" : ""}</span></button>`;
        return `<div class="list">${row("rec", "Yunxi · recorded sentences", rec)}${vs.map(v => row(v.voiceURI, esc(voiceLabel(v)) + ' <span class="small muted">· iPhone voice</span>', cur && v.voiceURI === cur.voiceURI)).join("")}</div>`; })()}
      <p class="note">Now using: <b>${S.settings.voice === "rec" ? "Yunxi (recorded) for sentences, iPhone voice for single words" : esc(pickVoice() ? voiceLabel(pickVoice()) : "the iPhone default")}</b>. Tap a voice to choose it and hear a sample. Recorded audio works offline; the iPhone voice reads cards that have no recording yet.</p>
      <h2>Streak on the app icon</h2>
      <div class="list"><div class="set"><span class="small">${badgeOn ? "On: the icon shows your streak." : standalone ? "Shows your streak as a number on the icon." : "First add this app to your Home Screen: Share → Add to Home Screen. Then open it from there."}</span>
        ${badgeOn ? "" : standalone && "Notification" in window ? `<button class="secondary" style="width:auto;margin:0;padding:0 16px" data-act="badge">Turn on</button>` : ""}</div></div>
      <p class="note">iPhone asks to allow notifications: that is what lets the icon show a number. The app sends no notifications. The number updates when you open the app.</p>
      <h2>Progress</h2>
      <div class="list"><button class="danger" data-act="reset-all">Reset all progress</button></div>
      <p class="note">Progress is saved on this phone only, in this app. Deleting the app from the Home Screen or clearing Safari data erases it.</p>
      <h2>About</h2>
      <p class="note">HSK 5 (HSK 3.0) words: <a href="https://github.com/drkameleon/complete-hsk-vocabulary">complete-hsk-vocabulary</a> by Yanis Zafirópulos, MIT licence. Example sentences written with Claude. Recorded voice: Kokoro (Apache 2.0) speaker "Yunxi", made with sherpa-onnx. ${cards.length} of ${fmt(total)} words have cards so far.</p>`;
  }

  // ---------- Router and events ----------
  function render() {
    if (tab !== "today") result = null;
    view.classList.remove("has-bar");
    document.querySelectorAll(".tabs button").forEach(b => b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
    ({ today: renderToday, bank: renderBank, stats: renderStats, settings: renderSettings })[tab]();
  }

  document.addEventListener("click", async e => {
    const el = e.target.closest("button"); if (!el) return;
    if (el.dataset.tab) { stopAudio(); tab = el.dataset.tab; result = null; sel = null; render(); scrollTo(0, 0); return; }
    if (el.dataset.pick != null) return choose(+el.dataset.pick);
    if (el.dataset.filter) { filter = el.dataset.filter; renderBank(); return; }
    if (el.dataset.word && el.classList.contains("row")) return openWord(el.dataset.word);
    if (el.dataset.voice) { S.settings.voice = el.dataset.voice; save(); renderSettings(); if (el.dataset.voice === "rec") playCard(cards[1]); else speak("你好，我们开始学习吧。"); return; }
    if (el.dataset.set) { const v = +el.dataset.val; S.settings[el.dataset.set] = v; save(); renderSettings(); return; }
    const act = el.dataset.act, t = today();
    if (act === "speak") playCard(byW[$(".card").dataset.w]);
    if (act === "speak-sheet") playCard(byW[el.dataset.word]);
    if (act === "check" && sel != null) { const i = sel; sel = null; pick(i); }
    if (act === "next") { stopAudio(); result = null; sel = null; celebrate = true; renderToday(); celebrate = false; scrollTo(0, 0); autoPlay(); }
    if (act === "cheer-close") closeCelebration();
    if (act === "auto") { S.settings.auto = !S.settings.auto; save(); if (!S.settings.auto) stopAudio();
      el.setAttribute("aria-pressed", S.settings.auto); el.innerHTML = S.settings.auto ? SPEAKER : MUTED; }
    if (act === "more") { Engine.more(S, cards, t, 5); save(); renderToday(); scrollTo(0, 0); autoPlay(); }
    if (act === "close") { stopAudio(); sheet.close(); }
    if (act === "suspend") { const p = S.progress[el.dataset.word]; p.off = !p.off; save(); openWord(el.dataset.word); render(); }
    if (act === "reset-word" && confirm("Reset this word? It goes back to the new words.")) { delete S.progress[el.dataset.word]; save(); sheet.close(); render(); }
    if (act === "reset-all" && confirm("Reset all progress? Your streak, word bank and stats are erased.")) { S = Engine.fresh(); result = null; sel = null; save(); if ("clearAppBadge" in navigator) navigator.clearAppBadge().catch(() => {}); render(); }
    if (act === "badge") { try { await Notification.requestPermission(); } catch {} updateBadge(); renderSettings(); }
  });
  document.addEventListener("input", e => { if (e.target.matches(".search")) { query = e.target.value; const pos = e.target.selectionStart; renderBank(); const s = $(".search"); s.focus(); s.setSelectionRange(pos, pos); } });
  sheet.addEventListener("click", e => { if (e.target === sheet) sheet.close(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { updateBadge(); if (tab === "today" && !result) renderToday(); } });
  if ("speechSynthesis" in window) { speechSynthesis.getVoices(); speechSynthesis.addEventListener?.("voiceschanged", () => { if (tab === "settings") renderSettings(); }); }

  fetch("data/cards.json").then(r => r.json()).then(data => {
    cards = data.cards; total = data.total || total; byW = Object.fromEntries(cards.map(c => [c.w, c]));
    render(); save();
  }).catch(() => { view.innerHTML = `<div class="empty">Could not load the words. Check your connection and open the app again.</div>`; });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
