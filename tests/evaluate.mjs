// Run the actual website functions on each scenario emitted by tools/probe.py.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { draw, score, roll, rules, grades } from "../site/rules.mjs";
import { selection } from "../site/items.mjs";
const facts = JSON.parse(
  readFileSync(new URL("../data/facts.json", import.meta.url)),
);
const { grade, timing, visible } = rules(facts);
import {
  examples,
  outlines,
  secret,
  deathGate,
  garbage,
  sectionMedal,
  normalBonus,
} from "../site/cases.mjs";
const checks = {
  item: (mask, pick) => selection(facts.items, mask, pick),
  kick: (i) => {
    const e = examples[i];
    return [outlines[e.piece][e.from], outlines[e.piece][e.to], e.shift];
  },
  secret,
  deathGate,
  garbage,
  sectionMedal,
  normalBonus,
  timing: (mode, level) => Object.values(timing(mode, level)),
  score: (opts) => score(opts).gain,
  roll: (...args) => roll(...args).flags,
  draw: (...args) => {
    const r = draw(...args);
    return [r.seed, r.selected, ...r.history];
  },
  visible: (v) => grades.indexOf(visible(v)),
  grade: (...args) => {
    const g = grade(...args);
    return [g.next, g.held];
  },
};
const totals = {};
for (const [key, args, expected] of JSON.parse(readFileSync(0, "utf8"))) {
  assert.deepEqual(
    checks[key](...args),
    expected,
    key + " " + JSON.stringify(args),
  );
  totals[key] = (totals[key] || 0) + 1;
}
console.log("Calculator comparisons to original routine results:", totals);
