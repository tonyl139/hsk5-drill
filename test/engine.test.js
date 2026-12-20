// Run: node --test test/engine.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../engine.js");

const cards = Array.from({ length: 40 }, (_, i) => ({ w: "w" + i, m: "m" + i, d: ["x" + i, "y" + i] }));
const byW = Object.fromEntries(cards.map(c => [c.w, c]));
const finishDay = (s, day) => { let w; while ((w = E.current(s, day))) E.answer(s, byW[w], byW[w].m, day); };

test("queue: 10 new words in rank order on day 1", () => {
  const s = E.fresh(), d = E.ensureDay(s, cards, 100);
  assert.deepEqual(d.queue, cards.slice(0, 10).map(c => c.w));
});

test("queue is built once per day", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  E.answer(s, byW.w0, "m0", 100);
  assert.equal(E.ensureDay(s, cards, 100).queue.length, 9);
});

test("wrong answer goes to the back and is remembered as a wrong pick", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  const r = E.answer(s, byW.w0, "x0", 100);
  assert.equal(r.ok, false);
  assert.equal(s.days[100].queue.at(-1), "w0");
  assert.deepEqual(s.progress.w0.picks, ["x0"]);
  assert.equal(s.progress.w0.first, null);
});

test("wrong picks keep only the last 3", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  s.days[100].queue = ["w0"];
  for (const p of ["a", "b", "c", "d"]) E.answer(s, byW.w0, p, 100);
  assert.deepEqual(s.progress.w0.picks, ["b", "c", "d"]);
});

test("the last wrong pick shows among the choices next time", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  s.days[100].queue = ["w0"];
  E.answer(s, byW.w0, "m7", 100);
  const ch = E.choices(s, byW.w0, 3);
  assert.ok(ch.includes("m0") && ch.includes("m7"));
  assert.equal(ch.length, 3);
});

test("right answer sets box and due day; missed today means box 1", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  E.answer(s, byW.w0, "m0", 100);
  assert.equal(s.progress.w0.box, 1);
  assert.equal(s.progress.w0.due, 101);
  E.answer(s, byW.w1, "x1", 100); // w1 to the back
  while (E.current(s, 100) !== "w1") { const w = E.current(s, 100); E.answer(s, byW[w], byW[w].m, 100); }
  E.answer(s, byW.w1, "m1", 100);
  assert.equal(s.progress.w1.box, 1);
});

test("boxes climb through the gaps and stop at 8", () => {
  const s = E.fresh();
  let day = 100;
  s.days[day] = { queue: ["w0"], missed: [], done: [], completed: false };
  for (let i = 0; i < 10; i++) {
    s.days[day] = { queue: ["w0"], missed: [], done: [], completed: false };
    E.answer(s, byW.w0, "m0", day);
    day = s.progress.w0.due;
  }
  assert.equal(s.progress.w0.box, 8);
  assert.deepEqual(E.GAPS, [1, 3, 7, 14, 30, 60, 120, 240]);
});

test("the day completes only when every card is answered right", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  E.answer(s, byW.w0, "x0", 100);
  assert.equal(E.completed(s, 100), false);
  finishDay(s, 100);
  assert.equal(E.completed(s, 100), true);
});

test("reviews come first the next day, capped", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  finishDay(s, 100);
  const d = E.ensureDay(s, cards, 101);
  assert.deepEqual(d.queue.slice(0, 10), cards.slice(0, 10).map(c => c.w));
  assert.deepEqual(d.queue.slice(10), cards.slice(10, 20).map(c => c.w));
});

test("streak across midnight: open today keeps yesterday's run, a missed day resets", () => {
  const s = E.fresh();
  for (const day of [100, 101, 102]) { E.ensureDay(s, cards, day); finishDay(s, day); }
  assert.equal(E.streak(s, 102), 3);
  E.ensureDay(s, cards, 103);
  assert.equal(E.streak(s, 103), 3); // today still open
  assert.equal(E.streak(s, 104), 0); // 103 was never finished
});

test("5 more words appends new words only", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  finishDay(s, 100);
  assert.equal(E.more(s, cards, 100, 5), 5);
  assert.deepEqual(s.days[100].queue, cards.slice(10, 15).map(c => c.w));
});

test("choices are shuffled but stable for the same try", () => {
  const s = E.fresh();
  assert.deepEqual(E.choices(s, byW.w3, 3), E.choices(s, byW.w3, 3));
  assert.equal(new Set(E.choices(s, byW.w3, 2)).size, 2);
});

test("flipped: only reviews, about half, same all day", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  assert.equal(E.flipped(s, byW.w0, 100), false); // new word
  finishDay(s, 100);
  const day = 101, d = E.ensureDay(s, cards, day);
  const flips = cards.slice(0, 10).map(c => E.flipped(s, c, day));
  assert.ok(flips.some(Boolean) && flips.some(f => !f));
  assert.deepEqual(cards.slice(0, 10).map(c => E.flipped(s, c, day)), flips);
  d.missed.push("w0");
  assert.equal(E.flipped(s, byW.w0, day), false); // a retry is never flipped
  const big = Array.from({ length: 400 }, (_, i) => "k" + i), s2 = E.fresh();
  for (const w of big) s2.progress[w] = { first: 1 };
  s2.days[5] = { missed: [] };
  const share = big.filter(w => E.flipped(s2, { w }, 5)).length / big.length;
  assert.ok(share > 0.4 && share < 0.6, String(share));
});

test("flipped answer: right is the word; wrong word is not stored as a meaning", () => {
  const s = E.fresh();
  E.ensureDay(s, cards, 100);
  const r = E.answer(s, byW.w0, "w5", 100, "app", true);
  assert.equal(r.ok, false);
  assert.equal(r.right, "w0");
  assert.deepEqual(s.progress.w0.picks, []);
  assert.equal(s.attempts.at(-1).flip, 1);
  E.ensureDay(s, cards, 100).queue.splice(0, 9); // only w0 left
  assert.equal(E.answer(s, byW.w0, "w0", 100, "app", true).ok, true);
});

test("wordChoices: right word plus same-length words with no shared gloss", () => {
  const cs = [
    { w: "安装", m: "to install; to fit", d: [] }, { w: "装", m: "to install; to pretend", d: [] },
    { w: "安装工", m: "fitter", d: [] }, { w: "设置", m: "to fit (out)", d: [] },
    { w: "办法", m: "way; method", d: [] }, { w: "保险", m: "insurance", d: [] }, { w: "表演", m: "to perform", d: [] },
  ];
  const s = E.fresh(), opts = E.wordChoices(s, cs, cs[0], 3);
  assert.equal(opts.length, 3);
  assert.ok(opts.includes("安装"));
  for (const w of opts) assert.ok(["安装", "办法", "保险", "表演"].includes(w), w);
  assert.deepEqual(E.wordChoices(s, cs, cs[0], 3), opts);
});

test("celebration: spirit rotates by streak day, number untouched", () => {
  const sp = n => E.celebration(n).spirit;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(sp), [0, 1, 2, 3, 4, 5]);
  assert.equal(sp(8), 0); assert.equal(sp(15), 0); assert.equal(sp(30 + 1), 2); assert.equal(sp(21), 6);
  assert.equal(E.celebration(42).streak, 42);
});

test("celebration: milestones from the list, then every 100 and 365", () => {
  for (const n of [7, 14, 30, 60, 90, 100, 365, 200, 300, 400, 730, 1000, 1095]) assert.equal(E.celebration(n).kind, "milestone", String(n));
  for (const n of [1, 6, 8, 21, 28, 35, 50, 99, 101, 150, 250, 364, 366, 450]) assert.equal(E.celebration(n).kind, "daily", String(n));
  assert.equal(E.isMilestone(0), false);
  assert.equal(E.isMilestone(45, { list: [45], every: [] }), true); // configurable
});

// Day size: reviews first, new words fill the rest.
const withDue = (n, day) => { const s = E.fresh(); for (let i = 0; i < n; i++) s.progress["w" + i] = { box: 1, due: day - (i % 3), first: day - 5, right: 1, wrong: 0, picks: [] }; return s; };

test("day size: 4 reviews due -> 4 reviews + 10 new", () => {
  const d = E.ensureDay(withDue(4, 200), cards, 200);
  assert.equal(d.queue.length, 14); assert.equal(d.fresh, 10);
});

test("day size: 14 reviews due -> 14 reviews + 6 new (20 in all)", () => {
  const d = E.ensureDay(withDue(14, 200), cards, 200);
  assert.equal(d.queue.length, 20); assert.equal(d.fresh, 6);
  assert.deepEqual(d.queue.slice(14), ["w14", "w15", "w16", "w17", "w18", "w19"]);
});

test("day size: 25 reviews due -> the 20 most overdue, no new words", () => {
  const s = withDue(25, 200), d = E.ensureDay(s, cards, 200);
  assert.equal(d.queue.length, 20); assert.equal(d.fresh, 0);
  const dues = d.queue.map(w => s.progress[w].due);
  assert.deepEqual(dues, [...dues].sort((a, b) => a - b));
  assert.ok(d.queue.every(w => s.progress[w]));
});

test("day size follows the Cards a day setting; old saves without it get 20", () => {
  const s = withDue(25, 200); s.settings.cards = 30;
  const d = E.ensureDay(s, cards, 200);
  assert.equal(d.queue.length, 30); assert.equal(d.fresh, 5);
  const old = withDue(14, 200); delete old.settings.cards; old.settings.reviewCap = 10;
  assert.equal(E.ensureDay(old, cards, 200).queue.length, 20);
});

test("5 more words still adds new words on a review-only day", () => {
  const s = withDue(25, 200); E.ensureDay(s, cards, 200);
  E.more(s, cards, 200);
  assert.equal(s.days[200].queue.length, 25);
});
