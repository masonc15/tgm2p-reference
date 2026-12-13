import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { clock, parseClock, score, draw, roll, rules } from "../site/rules.mjs";
const { timing, grade, visible } = rules(
  JSON.parse(readFileSync(new URL("../data/facts.json", import.meta.url))),
);

test("every displayed time through 15 minutes is reversible", () => {
  for (let t = 0; t <= 54000; t++) assert.equal(parseClock(clock(t)), t);
  assert.equal(clock(12300), "3:25.00");
  assert.equal(parseClock("1:05:00"), 3900);
  assert.equal(parseClock("52.5"), 3150);
  assert.equal(parseClock("100"), 6000);
  assert.equal(parseClock("599.98"), 35999);
  for (const invalid of [
    "1:005",
    "-1",
    "3:60",
    "2:03.99",
    "0.02",
    "5.001",
    "abc",
    "",
  ])
    assert.equal(parseClock(invalid), null);
});

test("direct parameter lookups on either side of the breakpoints", () => {
  assert.equal(timing("master", 199).gravity, 144);
  assert.equal(timing("master", 200).gravity, 4);
  assert.equal(timing("master", 251).gravity, 256);
  assert.equal(timing("plus", 500).lock, 30);
  assert.equal(timing("master", 500).gravity, 5120);
  assert.equal(timing("master", 900).lock, 30);
  assert.equal(timing("master", 901).lock, 17);
  assert.equal(timing("death", 100).lock, 30);
  assert.equal(timing("death", 101).lock, 26);
  assert.equal(timing("death", 500).entry, 4);
  assert.equal(timing("normal", 299).gravity, 240);
  assert.equal(timing("doubles", 299).clear, 1);
});

test("the last failed history check keeps the extra sample", () => {
  const live = draw(1, [0, 1, 2, 5]);
  assert.equal(live.seed, 267834847);
  assert.deepEqual(
    live.trace.flatMap(({ roll, extra }) => [roll, extra]),
    [2, 2, 1, 5, 1, 4, 2, 0, 2, 2],
  );
  assert.deepEqual(live.history, [2, 0, 1, 2]);
  const demo = draw(1, [0, 1, 2, 5], true);
  assert.equal(demo.seed, 836760821);
  assert.equal(demo.selected, 1);
  assert.equal(demo.trace.length, 6);
  const first = draw(1, [0, 1, 1, 5]);
  assert.equal(first.trace[0].extra, null);
  assert.equal(first.trace.length, 1);
});

test("score bonuses, multipliers, caps and combo resets", () => {
  const input = {
    level: 96,
    lines: 4,
    combo: 1,
    soft: 0,
    sonic: 0,
    lock: 30,
    active: 20,
    bravo: false,
    mode: "master",
  };
  assert.equal(score(input).gain, 820);
  assert.equal(score({ ...input, bravo: true }).gain, 3280);
  assert.equal(score({ ...input, bravo: true, mode: "normal" }).gain, 19680);
  assert.equal(score({ ...input, level: 998 }).half, 500);
  assert.equal(score({ ...input, level: 998 }).base, 251);
  assert.equal(score({ ...input, active: 50 }).speed, 0);
  assert.equal(score({ ...input, lines: 1, combo: 9 }).chain, 9);
  assert.equal(score({ ...input, lines: 0, combo: 9 }).chain, 1);
  assert.equal(score({ ...input, lines: 0, combo: 9 }).gain, 0);
});

test("internal rank, rounding order, saturation of the display", () => {
  assert.equal(visible(14), "1");
  assert.equal(visible(15), "S1");
  assert.equal(visible(30), "S8");
  assert.equal(visible(31), "S9");
  assert.equal(visible(50), "S9");
  assert.equal(grade(12, 0, 500, 3, 1).gain, 60);
  assert.equal(grade(12, 99, 500, 3, 1).held, 0);
  assert.equal(grade(12, 99, 500, 3, 1).next, 13);
  assert.equal(grade(12, 0, 500, 4, 9).gain, 0);
});

test("M-Roll requires S9 but allows a slow final section within the relative limit", () => {
  const times = Array(10).fill(3150);
  const fours = [2, 2, 2, 2, 2, 1, 1, 1, 1, 0];
  const run = roll(times, fours, true);
  assert.equal(run.total, 31500);
  assert.equal(run.flags, 0x77);
  assert(run.passes);
  assert(!roll(times, fours, false).passes);
  times[9]++;
  assert(!roll(times, fours, true).passes);
  times.fill(3000);
  times[0]++;
  times[5] = 3120;
  assert(roll(times, fours, true).passes);
  times[5]++;
  assert(!roll(times, fours, true).passes);
  times[5]--;
  fours[8] = 0;
  assert(!roll(times, fours, true).passes);
});

import {
  examples,
  outlines,
  secret,
  deathGate,
  normalBonus,
  garbage,
  sectionMedal,
} from "../site/cases.mjs";

test("the first overlapping cell determines the kick", () => {
  for (const e of examples) {
    const hits = (coord, dx) =>
      e.blocks.some(([x, y]) => coord[0] + dx === x && coord[1] === y);
    const fits = (r, dx) => !outlines[e.piece][r].some((c) => hits(c, dx));
    assert(fits(e.from, 0));
    const first = outlines[e.piece][e.to].find((c) => hits(c, 0));
    assert.equal(
      e.shift,
      !first
        ? 0
        : e.piece === "I" || first[0] === 1
          ? null
          : fits(e.to, 1)
            ? 1
            : fits(e.to, -1)
              ? -1
              : null,
    );
  }
});

test("section clock and field boundaries", () => {
  assert(deathGate(12300));
  assert(!deathGate(12301));
  assert.equal(normalBonus(17999), 1253);
  assert.equal(normalBonus(18000), 0);
  assert.equal(sectionMedal(3000, 3000), 2);
  assert.equal(sectionMedal(3600, 3000), 0);
  assert.equal(garbage(99), 13);
  assert.equal(garbage(999), 4);
  assert.equal(secret(19, false), 18);
  assert.equal(secret(19, true), 20);
});

import { effects, intervals, selection, fullMask } from "../site/items.mjs";

test("the 19 weighted item intervals dispatch to matched code", () => {
  const { items } = JSON.parse(
    readFileSync(new URL("../data/facts.json", import.meta.url)),
  );
  const rows = JSON.parse(
    readFileSync(new URL("../data/functions.json", import.meta.url)),
  );
  assert.equal(effects.length, 19);
  assert.equal(items.length, effects.length);
  assert.equal(intervals(items, fullMask).total, 1970);
  for (const [i, [weight, rom]] of items.entries()) {
    assert(rows.some((row) => row[0] === rom));
    const mask = 1 << i;
    assert.deepEqual(selection(items, mask, weight), [i + 1, 0]);
  }
  assert.equal(selection(items, fullMask, 51)[0], 2);
  assert.equal(selection(items, fullMask - 1, 51)[0], 3);
  assert.equal(items[14][1], 0x1c708);
  assert.equal(items[7][1], 0x1ba20);
});
