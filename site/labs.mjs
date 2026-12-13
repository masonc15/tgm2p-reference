import { pieces, score, draw, clock, parseClock, roll, hz } from "./rules.mjs";
import {
  examples,
  outlines,
  secret,
  deathGate,
  garbage,
  normalBonus,
  sectionMedal,
} from "./cases.mjs";
import { modes, speed } from "./speed.mjs";
import {
  q,
  all,
  stat,
  icon,
  button,
  segment,
  field,
  select,
  toggle,
  num,
  padded,
  readInt,
} from "./ui.mjs";
import { table } from "./topics.mjs";
import { hex } from "./indexer.mjs";

const outcome = (label, value, explanation = "", tone = "") =>
  `<div class="outcome ${tone}"><span>${label}</span><strong>${value}</strong><p>${explanation}</p></div>`;
const list = (items) =>
  `<dl class="ledger">${items.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
const header = (title, reset = true) =>
  `<div class="lab-heading"><h2>${title}</h2>${reset ? `<button class="text-btn" type="reset">${icon("reset", 15)}Reset</button>` : ""}</div>`;
const lineOptions = [
  "No clear",
  "Single",
  "Double",
  "Triple",
  "Four lines",
].map((l, i) => [i, l]);

// Calculator query parameters are always validated against the actual controls.
// No user-provided string is inserted directly into markup.
function calculator(
  { root, params, save },
  title,
  controls,
  calculate,
  change = () => {},
) {
  root.innerHTML = `<form class="lab">${header(title)}<div class="controls">${controls}</div><div class="output" aria-live="polite"></div></form>`;
  const form = q("form", root),
    output = q(".output", root);
  const inputs = all("[name]", form);
  for (const field of inputs) {
    const value = params.get(field.name);
    if (value === null) continue;
    if (field.type === "checkbox") field.checked = value === "1";
    else if (field.tagName === "SELECT") {
      if ([...field.options].some((o) => o.value === value))
        field.value = value;
    } else if (
      /^\d+$/.test(value) &&
      +value >= +field.min &&
      +value <= +field.max
    )
      field.value = +value;
  }
  function update(write = true, source = null) {
    change(form.elements, source);
    if (!form.checkValidity()) {
      const bad = inputs.find((i) => !i.validity.valid);
      output.innerHTML = `<p class="error">Enter a whole number from ${bad.min} to ${bad.max} for ${bad.labels[0].firstChild.textContent.toLowerCase()}.</p>`;
      return;
    }
    const values = {};
    for (const field of inputs) {
      if (field.type === "checkbox") values[field.name] = field.checked;
      else
        values[field.name] =
          field.tagName === "SELECT" && !/^\d+$/.test(field.value)
            ? field.value
            : Number(field.value);
    }
    output.innerHTML = calculate(values);
    if (write)
      save(
        Object.fromEntries(
          Object.entries(values).map(([k, v]) => [
            k,
            typeof v === "boolean" ? Number(v) : v,
          ]),
        ),
      );
  }
  form.oninput = (e) => update(true, e.target);
  form.onsubmit = (e) => e.preventDefault();
  // A microtask can run before a native reset applies the original controls.
  form.onreset = () =>
    requestAnimationFrame(() => {
      if (form.isConnected) update();
    });
  update(false);
  return { form, update, output };
}

function scoring(ctx) {
  const { timing } = ctx.rules;
  const ctrls =
    select("mode", "Solo mode", modes.slice(0, -1), "master") +
    field("level", "Before clear", 0, 998, 96) +
    select("lines", "Clear", lineOptions, 4) +
    field("combo", "Prior score combo", 1, 999, 1) +
    field("soft", "Soft-drop ticks", 0, 255, 0) +
    field("sonic", "Sonic rows", 0, 20, 0) +
    field("lock", "Initial lock", 0, 30, 30) +
    field("active", "Active ticks", 0, 65535, 20) +
    toggle("bravo", "Bravo (all clear)", true) +
    toggle("gate", "Passed Death gate", true);
  calculator(
    ctx,
    "Score a lock",
    ctrls,
    (values) => {
      if (!values.lines) values.bravo = false;
      const v = score(values);
      return (
        outcome(
          "Points for this lock",
          "+" + num(v.gain),
          "Before the total score cap of 999,999.",
        ) +
        list([
          [
            "Level after clear",
            v.raw === v.end ? v.end : v.raw + " → " + v.end,
          ],
          ["Base with drop bonuses", v.base],
          ["Lines × updated combo", values.lines + " × " + v.chain],
          ["Line subtotal", num(v.subtotal)],
          ["Level bonus", "+" + v.half],
          ["Speed bonus", "+" + v.speed],
          ["Final multiplier", "×" + v.multiplier],
        ]) +
        `<p class="hint">Changing the mode or level loads its lock delay. You can edit that value to test a different starting condition.</p>`
      );
    },
    (els, source) => {
      const mode = els.mode.value;
      els.gate.parentElement.hidden = mode !== "death";
      els.bravo.parentElement.hidden = els.lines.value === "0";
      els.level.max =
        mode === "normal"
          ? 299
          : mode === "death" && !els.gate.checked
            ? 499
            : 998;
      if (source === els.mode || source === els.gate)
        els.level.value = Math.min(+els.level.max, +els.level.value);
      if (source === els.mode || source === els.level)
        els.lock.value = timing(mode, +els.level.value).lock;
      if (!source && !ctx.params.has("lock"))
        els.lock.value = timing(mode, +els.level.value).lock;
    },
  );
}

function grading(ctx) {
  const { grade, visible } = ctx.rules;
  const controls =
    field("internal", "Internal grade", 0, 51, 12) +
    field("held", "Current points", 0, 99, 45) +
    field("level", "After clear, pre-cap", 0, 1002, 500) +
    select("lines", "Clear", lineOptions.slice(1), 3) +
    field("combo", "Prior multi-clears", 0, 9, 1);
  calculator(
    ctx,
    "Grade calculator",
    controls,
    ({ internal, held, level, lines, combo }) => {
      const g = grade(internal, held, level, lines, combo);
      return (
        outcome(
          g.promoted ? "Promotion" : "Grade gain",
          "+" + g.gain + " pts",
          g.promoted
            ? `Internal grade ${internal} → ${g.next}. The balance resets to zero.`
            : `${100 - g.held} more points for the next promotion.`,
        ) +
        `<div class="meter" aria-hidden="true"><i style="width:${held}%"></i><i style="width:${Math.min(g.gain, 100 - held)}%"></i></div>` +
        list([
          [
            "Base × combo, rounded up",
            `${g.base} × ${g.factor.toFixed(1)} → ${g.rounded}`,
          ],
          ["Level multiplier", "×" + g.tier],
          ["Points after clear", g.held + " / 100"],
          ["Grade on screen", visible(internal) + " → " + g.display],
          ["Decay before clear", g.decay + " ticks / pt"],
        ])
      );
    },
  );
}

const piece = (id) => `<span class="piece p${id}">${pieces[id]}</span>`;
function randomizer(ctx) {
  const opts = pieces.map((p, i) => [i, p]);
  const controls =
    field("seed", "32-bit seed (decimal)", 0, 4294967295, 1) +
    select(
      "demo",
      "Draw path",
      [
        [0, "Standard"],
        [1, "Demo"],
      ],
      0,
    ) +
    `<div class="history" role="group" aria-labelledby="prior-pieces"><span class="form-label" id="prior-pieces">History · newest first</span><div class="slots">${[0, 1, 2, 5].map((p, i) => select("h" + i, `<span class="sr">History slot ${i + 1}</span>`, opts, p)).join("")}</div></div>`;
  let current;
  const { form, update, output } = calculator(
    ctx,
    "Trace a preview",
    controls,
    (v) => {
      const result = draw(v.seed, [v.h0, v.h1, v.h2, v.h3], !!v.demo);
      current = result;
      const steps = result.trace.map(({ roll: r, extra }, i) => {
        const last = i === result.trace.length - 1;
        return [
          2 * i + 1,
          piece(r),
          extra === null ? "New" : "In history",
          extra === null ? "—" : piece(extra),
          last ? (extra === null ? "Keep draw" : "Keep extra") : "Discard both",
        ];
      });
      return (
        `<div class="preview">${piece(result.selected)}<div><strong>Next preview · ${pieces[result.selected]}</strong><span>Seed ${result.seed} · ${hex(result.seed, 8)}</span></div>
      <button type="button" id="advance" class="action">Next draw ${icon("arrow", 16)}</button></div>` +
        table(["Sample", "Draw", "Test", "Extra", "Result"], steps) +
        `<p class="hint">New history · ${result.history.map((i) => pieces[i]).join(" → ")}. The extra column consumes the following even-numbered sample.</p>`
      );
    },
  );
  output.onclick = (e) => {
    if (!e.target.closest("#advance")) return;
    form.elements.seed.value = current.seed;
    current.history.forEach((v, i) => (form.elements["h" + i].value = v));
    update();
    q("#advance").focus({ preventScroll: true });
  };
}

function diagram(e, phase) {
  const target = phase === 1,
    success = e.shift !== null;
  const shape =
    outlines[e.piece][phase === 0 || (phase === 2 && !success) ? e.from : e.to];
  const shift = phase === 2 && success ? e.shift : 0;
  const cells = [];
  let first = true;
  for (let y = -1; y <= 4; y++)
    for (let x = -2; x <= 4; x++) {
      const solid = e.blocks.some(([a, b]) => a === x && b === y);
      const active = shape.some(([a, b]) => a + shift === x && b === y);
      const overlap = active && solid;
      const kind = overlap
        ? first
          ? "hit"
          : "overlap"
        : active
          ? "active"
          : solid
            ? "block"
            : "empty";
      if (overlap) first = false;
      const left = (x + 2) * 20 + 1,
        top = (y + 1) * 20 + 1;
      cells.push(
        `<rect class="${kind}" x="${left}" y="${top}" width="18" height="18" rx="2"/>`,
      );
      if (overlap)
        cells.push(
          `<path stroke="currentColor" stroke-width="1.8" d="M${left + 5} ${top + 5}l8 8m0-8-8 8"/>`,
        );
    }
  const label =
    phase === 0
      ? "Before"
      : target
        ? "Test turn"
        : !success
          ? "Blocked"
          : shift === 1
            ? "Kick right"
            : shift === -1
              ? "Kick left"
              : "Fits";
  return `<figure><svg viewBox="0 0 140 120" aria-hidden="true">${cells.join("")}</svg><figcaption>${label}</figcaption></figure>`;
}

function rotation({ root, params, save }) {
  let current = readInt(params, "example", 0, 0, examples.length - 1);
  root.innerHTML = `<div class="lab rotation">${header("Wall-kick examples", false)}
   ${segment(
     "Rotation example",
     examples.map((e, i) => [i, e.title]),
     current,
   )}
   <div class="kick-result" aria-live="polite"></div></div>`;
  const buttons = all(".segments button", root);
  function show(n) {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === n)));
    const e = examples[n];
    q(".kick-result").innerHTML =
      `<div class="diagrams">${[0, 1, 2].map((i) => diagram(e, i)).join(icon("arrow", 20))}</div>
    <div class="legend"><span>Piece</span><span>Stack</span><span>First hit</span></div>
    <p><strong>${e.piece} · ${e.from} → ${e.to}.</strong> ${e.note}</p>`;
  }
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        show(i);
        save({ example: i });
      }),
  );
  show(current);
}

function staircase(ctx) {
  calculator(
    ctx,
    "Staircase check",
    field("rows", "Correct rows", 0, 19, 19) +
      toggle("capped", "Cover the last hole", true),
    ({ rows, capped }) => {
      const count = secret(rows, capped);
      let squares = "";
      for (let y = 20; y > 0; y--)
        for (let x = 1; x <= 10; x++) {
          const hole = x === Math.min(y, 20 - y);
          const cap =
            capped && rows && y === rows + 1 && x === Math.min(rows, 20 - rows);
          const cell = cap
            ? "hit"
            : y > rows
              ? "empty"
              : hole
                ? y === rows && !capped
                  ? "open"
                  : "active"
                : "block";
          squares += `<rect class="${cell}" x="${(x - 1) * 12}" y="${(20 - y) * 12}" width="10.5" height="10.5" rx="1"/>`;
        }
      return `<div class="stair"><svg viewBox="0 0 120 240" aria-hidden="true">${squares}</svg><div>${outcome("Returned count", count + " / 20", count === 20 ? "Full staircase. A count of 19 gets promoted to 20." : count < 5 ? "Below the display threshold of five." : `${count} covered holes qualify.`)}
    <p>Mint marks a counted opening. ${!rows ? "Increase the number of rows to start." : capped ? "The gold block covers the top opening." : "The top opening has no roof, so it earns nothing."}</p></div></div>`;
    },
  );
}

function timers(ctx) {
  const { form, update } = calculator(
    ctx,
    "Convert game time",
    field("tick", "Counted ticks", 0, 359999, 12300) +
      `<div class="nudges">${button("minus", "Subtract one tick")}${button("plus", "Add one tick")}</div>`,
    ({ tick }) =>
      outcome(
        "Game clock",
        clock(tick),
        "About " +
          (tick / hz).toFixed(3) +
          " seconds at the nominal refresh rate.",
      ) +
      list([
        ["Death at 500", deathGate(tick) ? "Pass · M" : "Time limit missed"],
        ["Normal at 300", "+" + num(normalBonus(tick)) + " points"],
      ]),
  );
  for (const b of all(".nudges button", form))
    b.onclick = () => {
      const f = form.elements.tick;
      f.value = Math.min(
        359999,
        Math.max(0, +f.value + (b.dataset.action === "plus" ? 1 : -1)),
      );
      update();
    };
}

function medal(ctx) {
  calculator(
    ctx,
    "Section time medal",
    field("time", "Your time in ticks", 0, 359999, 3000) +
      field("par", "Record in ticks", 0, 359999, 3000),
    ({ time, par }) =>
      outcome(
        "Award",
        ["No medal", "Bronze", "Silver", "Gold"][sectionMedal(time, par)],
        `${clock(time)} against a par of ${clock(par)}. A tie earns silver.`,
      ),
  );
}

function garbageLab(ctx) {
  calculator(
    ctx,
    "Row counter",
    field("level", "Current level", 0, 999, 550) +
      field("misses", "No-clear locks", 0, 13, 6),
    ({ level, misses }) => {
      const n = garbage(level),
        remaining = Math.max(n - misses, 0);
      return (
        `<div class="segments-meter" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < misses ? "filled" : ""}"></i>`).join("")}</div>` +
        outcome(
          "Next garbage row",
          remaining
            ? remaining + " more " + (remaining === 1 ? "lock" : "locks")
            : "Row due",
          `Threshold at level ${level} is ${n}. Only pieces without a clear advance the count.`,
        )
      );
    },
  );
}

function qualification({ root, params, save }) {
  const ids = Array.from({ length: 10 }, (_, i) => i);
  const samples = (key, defaults, min, max) => {
    const fields = (params.get(key) ?? "").split(",");
    return ids.map((i) =>
      /^\d+$/.test(fields[i]) && +fields[i] >= min && +fields[i] <= max
        ? +fields[i]
        : defaults[i],
    );
  };
  let times = samples("times", Array(10).fill(3000), 1, 35999);
  const counts = samples("fours", [2, 2, 2, 2, 2, 1, 1, 1, 1, 0], 0, 99);
  let ticks = params.get("unit") === "ticks";
  const seconds = (n) =>
    n >= 6000 ? clock(n) : Math.floor(n / 60) + "." + clock(n).slice(-2);
  const show = (n) => (ticks ? n : seconds(n));
  const name = (i) =>
    padded(i * 100) + "–" + padded(i === 9 ? 999 : i * 100 + 99);
  root.innerHTML = `<form class="lab qualify">${header("Check a Master run")}
  <div class="roll-tools">${toggle("s9", "Reached S9", params.get("s9") !== "0")}
  ${segment(
    "Time unit",
    [
      ["seconds", "Seconds"],
      ["ticks", "Ticks"],
    ],
    ticks ? "ticks" : "seconds",
  )}</div>
  <div id="roll-result" aria-live="polite"></div>
  <p class="hint" id="entry-hint"></p>
  <table class="split-table"><thead><tr><th scope="col">Section</th><th scope="col">Time</th><th scope="col">Limit</th><th scope="col" title="Four-line clears">Fours</th><th scope="col">Need</th></tr></thead>
  <tbody>${ids.map((i) => `<tr><th scope="row">${name(i)}</th><td><input aria-label="Time ${name(i)}" type="text" inputmode="decimal" name="t${i}" value="${show(times[i])}" required maxlength="9"></td><td class="limit"></td><td><input aria-label="Fours ${name(i)}" name="f${i}" value="${counts[i]}" type="number" inputmode="numeric" min="0" max="99" required></td><td class="need"></td></tr>`).join("")}</tbody></table>
  <p class="hint">The example starts with ten 50-second sections. Reset restores those splits.</p></form>`;
  const form = q("form", root),
    fields = form.elements;
  const switches = all(".segments button", root);
  const trs = all(".split-table tbody tr", root);
  function read(value) {
    const n = ticks
      ? /^\d+$/.test(value)
        ? Number(value)
        : null
      : parseClock(value);
    return n > 0 && n <= 35999 ? n : null;
  }
  function update(write = true) {
    const values = ids.map((i) => read(fields["t" + i].value));
    const fours = ids.map((i) => fields["f" + i].valueAsNumber);
    let invalid = false;
    for (const i of ids) {
      const time = fields["t" + i],
        count = fields["f" + i];
      if (values[i] === null || !count.validity.valid) invalid = true;
      time.setAttribute("aria-invalid", String(values[i] === null));
      count.setAttribute("aria-invalid", String(!count.validity.valid));
      time.classList.remove("miss");
      count.classList.remove("miss");
    }
    q("#entry-hint").textContent = ticks
      ? "Enter the duration of each section in game ticks. 60 ticks = 1.00 second."
      : "Enter each section’s duration in seconds (52.50) or clock time (0:52.50).";
    if (invalid) {
      for (const cell of all(".limit,.need", root)) cell.textContent = "—";
      q("#roll-result").innerHTML =
        `<p class="error">${ticks ? "Use 1–35,999 ticks." : "Use a positive time under 10 minutes that can appear on the clock. Try 50.01 or 50.03 instead of 50.02."} Four-line counts must be whole numbers from 0 to 99.</p>`;
      return false;
    }
    times = values;
    const result = roll(times, fours, fields.s9.checked);
    const misses = [];
    const ticksText = (n) => n + (n === 1 ? " tick" : " ticks");
    if (!fields.s9.checked) misses.push("S9 is required");
    if (result.total > 31500)
      misses.push(
        "Total exceeds 8:45.00 by " + ticksText(result.total - 31500),
      );
    for (const [i, c] of result.checks.entries()) {
      const tr = trs[i];
      q(".limit", tr).textContent = show(c.limit);
      q(".need", tr).textContent = c.required;
      fields["t" + i].classList.toggle("miss", !c.timeOK);
      fields["f" + i].classList.toggle("miss", !c.countOK);
      if (!c.timeOK)
        misses.push(name(i) + " is " + ticksText(times[i] - c.limit) + " over");
      if (!c.countOK)
        misses.push(
          name(i) +
            " needs " +
            (c.required - fours[i]) +
            " more four-line clear" +
            (c.required - fours[i] === 1 ? "" : "s"),
        );
    }
    q("#roll-result").innerHTML =
      `<div class="roll-summary ${result.passes ? "" : "failed"}"><strong>${result.passes ? "M-Roll qualified" : "Missed M-Roll"}</strong><span>${clock(result.total)} · ${hex(result.flags, 2)}</span></div>${misses.length ? `<ul class="issues">${misses.map((m) => `<li>${m}</li>`).join("")}</ul>` : ""}`;
    if (write)
      save({
        times: times.join(","),
        fours: fours.join(","),
        s9: Number(fields.s9.checked),
        unit: ticks ? "ticks" : null,
      });
    return true;
  }
  function refresh() {
    for (const i of ids) fields["t" + i].value = show(times[i]);
    for (const b of switches)
      b.setAttribute("aria-pressed", String((b.value === "ticks") === ticks));
    update();
  }
  for (const b of switches)
    b.onclick = () => {
      if (update(false)) {
        ticks = b.value === "ticks";
        refresh();
      } else q("[aria-invalid=true]", form).focus();
    };
  form.oninput = () => update();
  form.onsubmit = (e) => e.preventDefault();
  form.onreset = (event) => {
    event.preventDefault();
    ticks = false;
    times = Array(10).fill(3000);
    ids.forEach((i) => (fields["f" + i].value = i < 5 ? 2 : i < 9 ? 1 : 0));
    fields.s9.checked = true;
    refresh();
  };
  update(false);
}

import { itemDraw } from "./items.mjs";
export const labs = {
  items: itemDraw,
  speed,
  score: scoring,
  grades: grading,
  randomizer,
  roll: qualification,
  rotation,
  medals: medal,
  secret: staircase,
  clock: timers,
  garbage: garbageLab,
};
