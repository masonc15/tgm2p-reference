// Run after audit.py. Read only tracked source as it was at the pinned commit.
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { articles } from "../site/topics.mjs";
import { revision } from "../site/indexer.mjs";

const base = process.argv[2];
if (!base) throw Error("Provide a path to the local decompilation");
const audit = readFileSync(new URL("audit.py", import.meta.url), "utf8");
assert(audit.includes('REV = "' + revision + '"'));
const load = (name) =>
  JSON.parse(
    readFileSync(new URL("../data/" + name + ".json", import.meta.url)),
  );
const refs = articles(load("facts")).flatMap((t) =>
  t.parts.flatMap((p) => p.refs),
);
const files = new Map();
function check(file, start, end) {
  if (!files.has(file)) {
    const text = execFileSync(
      "git",
      ["-C", base, "show", revision + ":src/" + file],
      { encoding: "utf8" },
    );
    files.set(file, text.trimEnd().split("\n"));
  }
  const lines = files.get(file);
  assert(
    start > 0 && start <= end && end <= lines.length,
    `${file}:${start}-${end} (${lines.length} lines)`,
  );
  assert(
    lines
      .slice(start - 1, end)
      .join("")
      .trim(),
    file + ":" + start,
  );
}
for (const { file, start, end } of refs) check(file, start, end);
const rows = load("functions");
for (const [, , , file, line] of rows) check(file, line, line);
console.log(
  `${refs.length} article citations and ${rows.length} function links verified across ${files.size} C files.`,
);
