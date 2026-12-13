import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { articles } from "../site/topics.mjs";
import { createIndex, references, source, revision } from "../site/indexer.mjs";

import { levelResult } from "../site/speed.mjs";
import { rules } from "../site/rules.mjs";
import { version } from "../site/ui.mjs";

const load = (name) =>
  JSON.parse(
    readFileSync(new URL("../data/" + name + ".json", import.meta.url)),
  );
const topics = articles(load("facts")),
  rows = load("functions"),
  search = createIndex(topics, rows);
const ids = topics.map((t) => t.id),
  paths = topics.flatMap((t) => [
    t.id,
    ...t.parts.map((p) => t.id + "/" + p.id),
  ]);

test("all articles, subheads, examples and related topics resolve", () => {
  assert.equal(paths.length, new Set(paths).size);
  for (const t of topics) {
    for (const id of t.related) assert(ids.includes(id) && id !== t.id, id);
    for (const p of t.parts) {
      assert(p.refs.length || t.id === "about", p.title);
      for (const ref of p.refs) {
        assert(ref.start >= 1 && ref.end >= ref.start, p.title);
        assert(
          // Two links point directly to declarations before the first function.
          references(rows, ref).length > 0 ||
            ["f_1175c.c:38", "field_hole_81cc.c:3"].includes(
              ref.file + ":" + ref.start,
            ),
          ref.file + ":" + ref.start,
        );
        assert(source(ref.file, ref.start, ref.end).includes(revision));
      }
      for (const [, href] of p.text.matchAll(/href="([^"]*)"/g)) {
        if (href.startsWith("#"))
          assert(paths.includes(href.slice(1).split("?")[0]), href);
        else assert(href.startsWith("https://"), href);
      }
    }
  }
});

test("rank useful mechanic, acronym and symbol results", () => {
  for (const [q, id] of Object.entries({
    IRS: "rotation/irs",
    "item bag": "items",
    "free fall": "items/normal",
    "free play": "debug",
    "debug code": "debug",
    DAS: "movement/das",
    ARE: "speed/counters",
    "TA Death": "clock",
    mroll: "roll",
    "M-Roll": "roll",
    "0x75": "roll",
    recovery: "medals/re",
    "secret grade": "secret",
    "wall kicks": "rotation",
    "why do I stop at 99": "levels/stop",
    "score formula": "score",
    f_3a02: "rotation",
    f_3c88: "movement",
    "grade points": "grades",
    "TGM+": "garbage",
    "TGM2+": "about",
    rng: "randomizer",
    "20g": "speed",
    GM: "roll",
    d_3af77: "grades",
    "what is a torikan": "clock",
    "lock delay": "movement",
    "section time": "medals",
  })) {
    const found = search(q)
      .pages.slice(0, 3)
      .map((r) => r.id);
    assert(
      found.some((r) => r === id || r.startsWith(id + "/")),
      q + " → " + found,
    );
  }
  assert(!search("irs").pages.some((r) => r.id === "randomizer/first"));
  assert.deepEqual(search("nosuchmechanic"), { pages: [], rows: [] });
});

test("open the exact speed settings for a level query", () => {
  const { timing } = rules(load("facts"));
  for (const [input, mode, level] of [
    ["500", "master", 500],
    ["level 0", "master", 0],
    ["master 999", "master", 999],
    ["T.A. Death lvl 301", "death", 301],
    ["TGM+ 600", "plus", 600],
    ["Doubles 299", "doubles", 299],
    ["normal lv99", "normal", 99],
  ]) {
    const result = levelResult(input, timing);
    assert.equal(result.id, "speed?mode=" + mode + "&level=" + level);
    assert(result.body.includes("Lock " + timing(mode, level).lock));
  }
  for (const input of [
    "$500",
    "0x500",
    "06003508",
    "ROM 500",
    "normal 300",
    "doubles 300",
    "-5",
    "1000",
    "20g",
    "level 99 stop",
  ])
    assert.equal(levelResult(input, timing), null, input);
});

test("the app and its search module ship at the documented version", () => {
  const file = (name) =>
    readFileSync(new URL("../" + name, import.meta.url), "utf8");
  assert(file("index.html").includes('src="./site/app.mjs?v=' + version + '"'));
  assert(
    file("site/app.mjs").includes('from "./navigation.mjs?v=' + version + '"'),
  );
  assert(file("CHANGELOG.md").startsWith("# Changelog\n\n## " + version + " "));
});
