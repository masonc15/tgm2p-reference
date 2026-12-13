import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import {
  ram,
  hex,
  functions,
  locate,
  address,
  source,
  revision,
} from "../site/indexer.mjs";
const rows = JSON.parse(
  readFileSync(new URL("../data/functions.json", import.meta.url)),
);
test("all symbols have exact ranges, names and two-way addresses", () => {
  assert.equal(rows.length, 731);
  let next = 0x400;
  let total = 0;
  for (const row of rows) {
    const [rom, len, name, file, line] = row;
    assert.equal(rom, next === 0x1dc76 ? 0x1dc78 : next);
    next = rom + len;
    total += len;
    assert.equal(functions(rows, name)[0], row);
    assert.equal(functions(rows, hex(rom))[0], row);
    assert(
      source(file, line).endsWith(revision + "/src/" + file + "#L" + line),
    );
    assert.equal(locate(rows, rom + len - 1), row);
    if (rom < 0x780) assert.equal(ram(rom), null);
    else assert.equal(functions(rows, hex(ram(rom), 8))[0], row);
  }
  assert.equal(next, 0x313fc);
  assert.equal(total, 200698);
});
test("resolve instructions inside functions without crossing gaps", () => {
  for (const s of [
    "0x3c88",
    "3c88",
    "rom: $03C88",
    "06003508",
    "RAM 0x06003508",
    "0x3C8a",
    "f_3c88",
  ]) {
    assert.equal(functions(rows, s)[0][2], "f_3c88", s);
  }
  for (const s of [
    "0x1dc76",
    "0x1dc77",
    "0x313FC",
    "0x399",
    "0x06030c7c",
    "0xff123123",
  ]) {
    assert.deepEqual(functions(rows, s), []);
  }
  assert.equal(address("f_3c88"), null);
  assert(functions(rows, "f_2f68.c").length > 8);
});
