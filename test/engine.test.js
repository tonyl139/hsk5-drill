// Run: node --test test/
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

test("boxes climb through the gaps and stop at 7", () => {
  const s = E.fresh();
  let day = 100;
  s.days[day] = { queue: ["w0"], missed: [], done: [], completed: false };
  for (let i = 0; i < 9; i++) {
    s.days[day] = { queue: ["w0"], missed: [], done: [], completed: false };
    E.answer(s, byW.w0, "m0", day);
    day = s.progress.w0.due;
  }
  assert.equal(s.progress.w0.box, 7);
  assert.equal(E.GAPS[6], 60);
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
