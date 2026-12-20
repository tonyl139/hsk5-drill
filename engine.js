// DrillEngine: the learning rules from HSK5-spec.md, with no DOM, so Node can test it.
// A "day" is a whole number: calendar days since 1 Jan 1970 in the phone's own time zone.
const Engine = (() => {
  const GAPS = [1, 3, 7, 14, 30, 60, 120, 240]; // box 1..8 -> days to next review (box 8 = mastered, back every 240 days)
  const MAX_ATTEMPTS = 5000;

  const dayOf = (date = new Date()) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);

  const fresh = () => ({
    v: 1,
    progress: {}, // word -> {box, due, first, right, wrong, picks: [last 3 wrong picks], off: suspended}
    attempts: [], // {w, day, pick, ok, t}
    days: {}, // day -> {queue: [word], missed: [word], done: [word], completed: bool}
    settings: { cards: 20, perDay: 10, choices: 3, rate: 0.85 }, // cards = most a day starts with; perDay = most new words
  });

  const isNew = (s, w) => !s.progress[w];
  const learnt = s => Object.entries(s.progress).filter(([, p]) => p.first != null);

  // Build today's queue once. Reviews come first, most overdue first, up to the day's size (settings.cards);
  // new words fill what is left, up to settings.perDay. So reviews are never left to pile up: on a busy day
  // there are fewer new words, or none ("5 more words" can still add some).
  function ensureDay(s, cards, today) {
    if (s.days[today]) return s.days[today];
    const size = s.settings.cards || 20;
    const due = Object.entries(s.progress)
      .filter(([, p]) => !p.off && p.due <= today)
      .sort((a, b) => a[1].due - b[1].due)
      .slice(0, size)
      .map(([w]) => w);
    const room = Math.max(0, Math.min(s.settings.perDay, size - due.length));
    const fresh = cards.filter(c => isNew(s, c.w)).slice(0, room).map(c => c.w);
    s.days[today] = { queue: [...due, ...fresh], missed: [], done: [], completed: false, fresh: fresh.length };
    return s.days[today];
  }

  function more(s, cards, today, n = 5) {
    const d = ensureDay(s, cards, today), inQ = new Set(d.queue);
    const add = cards.filter(c => isNew(s, c.w) && !inQ.has(c.w)).slice(0, n).map(c => c.w);
    d.queue.push(...add);
    return add.length;
  }

  const current = (s, today) => s.days[today]?.queue[0] ?? null;

  // A small seeded shuffle, so the order is the same on a redraw but new on each try.
  function shuffle(list, seedText) {
    let h = 2166136261;
    for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      const j = h % (i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Right meaning, then the learner's last wrong pick (they must beat it), then stored distractors.
  function choices(s, card, n = s.settings.choices) {
    const p = s.progress[card.w], tries = s.attempts.filter(a => a.w === card.w).length;
    const pool = [card.m];
    const last = p?.picks?.[p.picks.length - 1];
    if (last && last !== card.m) pool.push(last);
    for (const d of card.d) if (!pool.includes(d)) pool.push(d);
    return shuffle(pool.slice(0, Math.max(2, n)), card.w + ":" + tries);
  }

  // Half of review cards flip: show the meaning, pick the Chinese word. Never new words, never a "once more"
  // retry. Fixed for the word and day, so a redraw or reopening the app keeps the same direction.
  function flipped(s, card, today) {
    const p = s.progress[card.w], d = s.days[today];
    if (!p || p.first == null || d?.missed.includes(card.w)) return false;
    let h = 2166136261;
    for (const ch of card.w + "|" + today) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return ((h >>> 0) % 2) === 1;
  }

  // Glosses of a meaning, for keeping a choice whose meaning overlaps out of a flipped card.
  const glosses = m => m.toLowerCase().split(/[;,]/).map(g => g.replace(/\(.*?\)/g, "").replace(/^\s*(to|a|an|the) /, "").trim()).filter(Boolean);

  // Choices for a flipped card: the word plus other words of the same length (so length gives nothing away),
  // never one that contains it, sits inside it, or shares a gloss with it.
  function wordChoices(s, cards, card, n = s.settings.choices) {
    const mine = new Set(glosses(card.m)), len = [...card.w].length, tries = s.attempts.filter(a => a.w === card.w).length;
    const ok = c => c.w !== card.w && !c.w.includes(card.w) && !card.w.includes(c.w) && !glosses(c.m).some(g => mine.has(g));
    const pool = cards.filter(ok), same = pool.filter(c => [...c.w].length === len);
    const others = shuffle(same.length >= n - 1 ? same : pool, card.w + ":w:" + tries).slice(0, Math.max(1, n - 1)).map(c => c.w);
    return shuffle([card.w, ...others], card.w + ":" + tries);
  }

  function answer(s, card, pick, today, source = "app", flip = false) {
    const d = s.days[today];
    if (!d || d.queue[0] !== card.w) return null;
    const ok = pick === (flip ? card.w : card.m);
    s.attempts.push({ w: card.w, day: today, pick, ok, t: Date.now(), src: source, ...(flip ? { flip: 1 } : {}) });
    if (s.attempts.length > MAX_ATTEMPTS) s.attempts.splice(0, s.attempts.length - MAX_ATTEMPTS);
    const p = s.progress[card.w] ?? { box: 0, due: today, first: null, right: 0, wrong: 0, picks: [] };
    d.queue.shift();
    if (!ok) {
      p.wrong++;
      if (!flip) p.picks = [...p.picks, pick].slice(-3); // wrong meanings only: they become distractors
      if (!d.missed.includes(card.w)) d.missed.push(card.w);
      d.queue.push(card.w); // comes back until answered right
    } else {
      p.right++;
      p.box = d.missed.includes(card.w) ? 1 : Math.min(p.box + 1, GAPS.length);
      p.due = today + GAPS[p.box - 1];
      p.first = p.first ?? today; // learnt once answered right
      d.done.push(card.w);
      if (!d.queue.length) d.completed = true;
    }
    s.progress[card.w] = p; // one row per word ever answered
    return { ok, right: flip ? card.w : card.m, pick };
  }

  const completed = (s, day) => !!s.days[day]?.completed;

  // Completed days in a row, ending today, or yesterday while today is still open.
  function streak(s, today) {
    let n = 0;
    for (let day = completed(s, today) ? today : today - 1; completed(s, day) && n < 3660; day--) n++;
    return n;
  }

  // Streak celebration rules (no drawing here). Spirits rotate by streak day, not weekday: day 1 -> spirit 0 ... day 7 -> 6,
  // day 8 -> 0. Milestones replace the daily spirit with the diamond merge. Beyond its first time, every multiple of a number in
  // `every` is a milestone too (200, 300, 730...). Add days to `list` to add milestones; the animation needs no change.
  const MILESTONES = { list: [7, 14, 30, 60, 90, 100, 365], every: [100, 365] };
  function isMilestone(n, m = MILESTONES) {
    if (!Number.isInteger(n) || n < 1) return false;
    return m.list.includes(n) || m.every.some(k => n > k && n % k === 0);
  }
  const celebration = (n, m = MILESTONES) => isMilestone(n, m) ? { kind: "milestone", streak: n } : { kind: "daily", streak: n, spirit: (Math.max(1, n) - 1) % 7 };

  return { GAPS, MILESTONES, isMilestone, celebration, learnt, dayOf, fresh, ensureDay, more, current, choices, flipped, wordChoices, answer, completed, streak, shuffle };
})();
if (typeof module !== "undefined") module.exports = Engine;
