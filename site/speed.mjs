import {
  icon,
  q,
  all,
  stat,
  padded,
  segment,
  button,
  readChoice,
  readInt,
} from "./ui.mjs";
import { table } from "./topics.mjs";
import { normalize } from "./indexer.mjs";
export const modes = [
  ["master", "Master"],
  ["death", "T.A. Death"],
  ["normal", "Normal"],
  ["plus", "TGM+"],
  ["doubles", "Doubles"],
];
export const maxLevel = (mode) =>
  ["doubles", "normal"].includes(mode) ? 299 : 999;
const gravity = (n) => (n >= 256 ? String(n / 256) : n + "/256");
const label = (n) => (n >= 256 ? gravity(n) + "G" : n + "/256 G");
const asG = (n) =>
  n >= 256 ? gravity(n) + "G" : (n / 256).toFixed(4).replace(/0+$/, "") + "G";
const modeName = (m) => modes.find(([k]) => k === m)[1];
const same = (a, b) => Object.keys(a).every((k) => a[k] === b[k]);

// Bare levels default to Master. Explicit hex offsets stay in source search.
export function levelResult(query, timing) {
  if (/[$#-]/.test(query)) return null;
  const match = normalize(query).match(
    /^(?:(master|death|normal|plus|tgmplus|doubles)\s*)?(?:(?:level|lvl|lv)\s*)?(\d{1,3})$/,
  );
  if (!match) return null;
  const mode = match[1] === "tgmplus" ? "plus" : match[1] || "master";
  const level = Number(match[2]);
  if (level > maxLevel(mode)) return null;
  const { gravity, lock, entry, das } = timing(mode, level);
  return {
    id: "speed?mode=" + mode + "&level=" + level,
    title: modeName(mode) + " · Level " + padded(level),
    body:
      label(gravity) + " · Lock " + lock + " · ARE " + entry + " · DAS " + das,
  };
}

export function boundaries(timing, mode) {
  const result = [];
  for (let level = 0; level <= maxLevel(mode); level++) {
    const params = timing(mode, level);
    if (!result.length || !same(params, result.at(-1).params))
      result.push({ level, params });
  }
  return result;
}

export function speed({ root, params, save, rules: { timing } }) {
  let mode = readChoice(
    params,
    "mode",
    "master",
    modes.map((c) => c[0]),
  );
  let level = readInt(
    params,
    "level",
    Math.min(500, maxLevel(mode)),
    0,
    maxLevel(mode),
  );
  let data = [];
  const toggle = () => params.get("view") === "table";
  root.innerHTML = `<div class="mode-tabs">${segment("Game mode", modes, mode)}</div>
  <div class="instrument">
    <div class="instrument-head">
      <div class="gravity-heading"><span>Gravity</span><strong id="g-value"></strong><span id="g-note"></span></div>
      <div class="level-select"><label for="level">Level</label><div class="stepper">
      ${button("minus", "Decrease level")}<input type="number" id="level" inputmode="numeric" min="0" step="1" autocomplete="off">${button("plus", "Increase level")}
      </div></div>
    </div>
    <div id="plot">
      <svg id="curve" role="img" aria-label="Gravity by level"></svg>
      <input type="range" id="slider" aria-label="Level on gravity chart" min="0" step="1">
    </div>
    <dl class="stats speed-stats" aria-live="polite"></dl>
    <div class="instrument-foot"><span>Delay counters in ticks</span><button type="button" class="text-btn" id="show-table" aria-expanded="false" aria-controls="speed-table"></button></div>
    <div id="speed-table" hidden></div>
  </div>
  <p class="readout" id="detail"></p>`;
  const input = q("#level"),
    slider = q("#slider"),
    plot = q("#plot"),
    curve = q("#curve");
  let geom;
  const stepButtons = all(".stepper button");
  function saveState() {
    save({ mode, level, view: toggle() ? "table" : null });
  }
  function redraw() {
    const w = Math.floor(plot.clientWidth),
      h = Math.floor(plot.clientHeight);
    if (!w || !h || !data.length) return;
    const left = w < 455 ? 43 : 58,
      right = w < 455 ? 16 : 20;
    const bottom = h - 39,
      top = 15,
      max = maxLevel(mode);
    const x = (l) => left + (l * (w - left - right)) / max;
    const y = (n) => bottom - ((Math.log2(n / 256) + 7) / 12) * (bottom - top);
    geom = { x, y, w, left, right };
    const ticks =
      max === 299
        ? [0, 50, 100, 150, 200, 250, 299]
        : w < 610
          ? [0, 200, 400, 600, 800, 999]
          : [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 999];
    const levels = ticks.filter(
      (v, i) => w >= 310 || !(i % 2) || i === ticks.length - 1,
    );
    const axes =
      levels
        .map(
          (l) =>
            `<path class="grid vert" d="M${x(l)} ${top - 3} V${bottom}"/><text x="${x(l)}" y="${h - 5}" text-anchor="middle">${l}</text>`,
        )
        .join("") +
      [
        [4, "1/64"],
        [16, "1/16"],
        [64, "1/4"],
        [256, "1G"],
        [1024, "4G"],
        [5120, "20G"],
      ]
        .map(
          ([n, t]) =>
            `<path class="grid ${n === 256 ? "one" : ""}" d="M${left} ${y(n)} H${w - right}"/><text x="${left - 10}" y="${y(n) + 4}" text-anchor="end">${t}</text>`,
        )
        .join("");
    const steps = data.filter(
      ({ params: p }, i) => !i || data[i - 1].params.gravity !== p.gravity,
    );
    const d =
      steps
        .map(({ level: l, params: p }, i) =>
          i ? `H${x(l)} V${y(p.gravity)}` : `M${x(l)} ${y(p.gravity)}`,
        )
        .join(" ") + ` H${x(max)}`;
    curve.setAttribute("viewBox", `0 0 ${w} ${h}`);
    curve.innerHTML = `<defs>
      <linearGradient id="fall" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="var(--accent)" stop-opacity=".24"/><stop offset="100%" stop-color="var(--accent)" stop-opacity=".015"/></linearGradient>
      </defs>${axes}
      <path d="${d} V${bottom} H${left} Z" fill="url(#fall)"/>
      <path d="${d}" stroke="var(--accent)" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
      <g id="cursor"></g>`;
    slider.style.left = left - 9 + "px";
    slider.style.width = w - left - right + 18 + "px";
    mark();
  }
  function mark() {
    if (!geom) return;
    const { x, y } = geom;
    const value = timing(mode, level).gravity;
    const pos = x(level);
    curve.setAttribute(
      "aria-label",
      `${modeName(mode)} gravity on a logarithmic scale. Level ${level}, ${label(value)}.`,
    );
    q("#cursor").innerHTML =
      `<path d="M${pos} 7 V${plot.clientHeight - 33}" stroke="var(--warm)" stroke-width="1.5" stroke-dasharray="4 4"/><circle cx="${pos}" cy="${y(value)}" r="7" fill="var(--warm)" stroke="var(--panel)" stroke-width="2.5"/>`;
  }
  function update(l, write = true) {
    level = Math.max(0, Math.min(Math.round(l), maxLevel(mode)));
    let { gravity: g, lock, entry, after, clear, das } = timing(mode, level);
    if (document.activeElement !== input || input.valueAsNumber !== level)
      input.value = level;
    slider.value = level;
    slider.style.setProperty("--percent", (100 * level) / maxLevel(mode) + "%");
    slider.setAttribute("aria-valuetext", "Level " + level + ", " + label(g));
    stepButtons[0].disabled = level === 0;
    stepButtons[1].disabled = level === maxLevel(mode);
    q("#g-value").textContent = label(g);
    q("#g-note").textContent = g < 256 ? asG(g) : "log scale";
    q(".speed-stats").innerHTML =
      stat("Lock", lock) +
      stat("ARE", entry) +
      stat("Line ARE", after) +
      stat("Clear", clear) +
      stat("DAS", das);
    const next = data.find((d) => d.level > level);
    const current = data.findLast((d) => d.level <= level);
    const end = next ? next.level - 1 : maxLevel(mode);
    const period = `<strong>${modeName(mode)} · ${padded(current.level)}${current.level === end ? "" : "–" + padded(end)}</strong>`;
    const keys = {
      gravity: "gravity",
      lock: "lock delay",
      entry: "ARE",
      after: "line ARE",
      clear: "clear delay",
      das: "DAS",
    };
    const changes = next
      ? Object.keys(keys).filter((k) => next.params[k] !== current.params[k])
      : [];
    const note = changes
      .map(
        (k) =>
          keys[k] +
          " → " +
          (k === "gravity" ? label(next.params[k]) : next.params[k]),
      )
      .join(" · ");
    q("#detail").innerHTML =
      period +
      "<span>" +
      (next
        ? "Next at " + next.level + " · " + note
        : "Settings hold through the last playable level.") +
      "</span>";
    for (const tr of all("#speed-table tbody tr"))
      tr.classList.toggle("current", +tr.dataset.level === current.level);
    mark();
    if (write) saveState();
  }
  function setMode(m, write = true) {
    mode = m;
    data = boundaries(timing, mode);
    slider.max = input.max = maxLevel(mode);
    for (const b of all(".mode-tabs button"))
      b.setAttribute("aria-pressed", String(b.value === m));
    q("#speed-table").innerHTML = table(
      ["Level", "Gravity", "Lock", "ARE", "Line ARE", "Clear", "DAS"],
      data.map(({ level: l, params: v }) => [
        `<button class="inline" type="button" value="${l}">${padded(l)}</button>`,
        label(v.gravity),
        v.lock,
        v.entry,
        v.after,
        v.clear,
        v.das,
      ]),
      modeName(mode) + " · first level of each setting",
    );
    for (const tr of all("#speed-table tbody tr"))
      tr.dataset.level = q("button", tr).value;
    update(level, write);
    redraw();
  }
  function view() {
    q("#plot").hidden = toggle();
    q("#speed-table").hidden = !toggle();
    const b = q("#show-table");
    b.innerHTML = toggle()
      ? icon("speed", 16) + "Show chart"
      : icon("table", 16) + "Speed table";
    b.setAttribute("aria-expanded", String(toggle()));
  }
  q("#show-table").onclick = () => {
    if (toggle()) params.delete("view");
    else params.set("view", "table");
    view();
    saveState();
    redraw();
  };
  q("#speed-table").onclick = (e) => {
    if (e.target.matches("button")) {
      update(+e.target.value);
      root.scrollIntoView({ block: "start" });
    }
  };
  for (const b of all(".mode-tabs button")) b.onclick = () => setMode(b.value);
  input.oninput = () => {
    if (input.value && input.validity.valid) update(input.valueAsNumber);
  };
  input.onchange = () => update(input.value ? input.valueAsNumber : level);
  input.onkeydown = (e) => {
    if (e.key === "Enter") input.blur();
  };
  // Keep fast drags below WebKit’s history.replaceState rate limit.
  let commit = 0;
  function preview(value) {
    update(value, false);
    clearTimeout(commit);
    commit = setTimeout(saveState, 120);
  }
  function settle() {
    clearTimeout(commit);
    saveState();
  }
  slider.oninput = () => preview(+slider.value);
  slider.onchange = settle;
  stepButtons[0].onclick = () => update(level - 1);
  stepButtons[1].onclick = () => update(level + 1);
  let pointer = null;
  function pick(e) {
    if (pointer !== e.pointerId || !geom) return;
    const { left, w, right } = geom;
    preview(
      ((e.clientX - plot.getBoundingClientRect().left - left) *
        maxLevel(mode)) /
        (w - left - right),
    );
  }
  curve.onpointerdown = (e) => {
    if (e.button !== 0) return;
    pointer = e.pointerId;
    curve.setPointerCapture(pointer);
    pick(e);
  };
  curve.onpointermove = pick;
  curve.onlostpointercapture = () => {
    pointer = null;
    settle();
  };
  view();
  setMode(mode, false);
  const resize = new ResizeObserver(redraw);
  resize.observe(plot);
  return () => {
    clearTimeout(commit);
    resize.disconnect();
  };
}
