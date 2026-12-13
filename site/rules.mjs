// Educational calculations for the PLUS revision. Inputs describe one routine
// at a time. The companion tools/probe.py tests them against the SH-2 program.
export const hz = 7159090 / (443 * 262);
export const grades = [
  ..."987654321",
  ...Array.from({ length: 9 }, (_, i) => "S" + (i + 1)),
];
export const pieces = ["I", "Z", "S", "J", "L", "O", "T"];

export function clock(ticks) {
  const two = (n) => String(n).padStart(2, "0");
  return (
    Math.floor(ticks / 3600) +
    ":" +
    two(Math.floor(ticks / 60) % 60) +
    "." +
    two(Math.floor(((ticks % 60) * 100) / 60))
  );
}

// Accept a displayed time only when the display can actually read that value.
export function parseClock(value) {
  const m = /^(?:(\d{1,2}):)?(\d{1,3})(?:[.:](\d{1,2}))?$/.exec(value.trim());
  if (!m || (m[1] && (m[2].length > 2 || +m[2] >= 60))) return null;
  const cs = +(m[3] ?? "").padEnd(2, "0");
  const frames = Math.ceil((cs * 60) / 100);
  return Math.floor((frames * 100) / 60) === cs
    ? (+(m[1] || 0) * 60 + +m[2]) * 60 + frames
    : null;
}

export function draw(seed, history, demo = false) {
  const trace = [];
  const sample = () => {
    seed = (Math.imul(seed, 0x41c64e6d) + 12345) >>> 0;
    return ((seed >>> 10) & 32767) % 7;
  };
  let selected;
  const budget = demo ? 6 : 5;
  for (let i = 0; i < budget; ++i) {
    const roll = sample();
    const hit = history.includes(roll);
    const extra = hit ? sample() : null;
    selected = extra ?? roll;
    trace.push({ roll, extra, seed });
    if (!hit) break;
  }
  return { seed, selected, history: [selected, ...history.slice(0, 3)], trace };
}

export function score({
  level,
  lines,
  combo,
  soft,
  sonic,
  lock,
  active,
  bravo,
  mode,
  gate = true,
}) {
  const cap = mode === "normal" ? 300 : mode === "death" && !gate ? 500 : 999;
  const raw = level + lines,
    end = Math.min(raw, cap);
  const chain = lines ? combo + 2 * (lines - 1) : 1;
  const base = Math.ceil(raw / 4) + soft + 2 * sonic;
  const subtotal = base * lines * chain;
  const half = subtotal ? Math.ceil(end / 2) : 0;
  const speed = subtotal ? Math.max(lock - active, 0) * 7 : 0;
  const multiplier = (bravo ? 4 : 1) * (mode === "normal" ? 6 : 1);
  const gain = (subtotal + half + speed) * multiplier;
  return { gain, base, chain, subtotal, half, speed, multiplier, raw, end };
}

export function roll(times, fours, s9) {
  const total = times.reduce((a, b) => a + b, 0);
  const first = times.slice(0, 5).reduce((a, b) => a + b, 0);
  const checks = times.map((t, i) => {
    const limit =
      i < 5 ? 3900 : (i === 5 ? Math.floor(first / 5) : times[i - 1]) + 120;
    const required = i < 5 ? 2 : i < 9 ? 1 : 0;
    return {
      limit,
      required,
      timeOK: t <= limit,
      countOK: fours[i] >= required,
    };
  });
  const flags =
    (times[0] <= 3900 ? 1 : 0) |
    (first <= 21600 ? 2 : 0) |
    (total <= 31500 ? 4 : 0) |
    (times[9] <= 2700 ? 8 : 0) |
    (checks.every((c) => c.timeOK) ? 16 : 0) |
    (checks.every((c) => c.countOK) ? 32 : 0) |
    (s9 ? 64 : 0);
  return { flags, passes: (flags & 0x75) === 0x75, checks, total };
}

export function rules({ points, factors, gradeEnds, speed }) {
  const row = (rows, v) => rows.reduce((a, b) => (b[0] <= v ? b : a), rows[0]);
  const visible = (v) => grades[gradeEnds.filter((max) => v > max).length];
  function grade(internal, held, level, lines, combo) {
    const table = row(points, internal);
    const base = table[lines];
    const factor = factors[combo][lines - 1];
    const rounded = Math.ceil((base * Math.round(factor * 10)) / 10);
    const tier = 1 + Math.floor(level / 250);
    const gain = rounded * tier;
    const promoted = held + gain >= 100;
    const next = internal + (promoted ? 1 : 0);
    return {
      base,
      factor,
      rounded,
      tier,
      gain,
      promoted,
      next,
      held: promoted ? 0 : held + gain,
      display: visible(next),
      decay: table[5],
    };
  }
  function timing(mode, level) {
    const v = (key) => row(speed[key], level)[1];
    const death = mode === "death",
      master = mode === "master";
    const gravity = death ? 5120 : v(mode === "plus" ? "master" : mode);
    const lock = death ? v("deathLock") : master ? v("masterLock") : 30;
    const entry = death ? v("deathEntry") : master ? v("masterEntry") : 25;
    const clear = death
      ? v("deathClear")
      : master && level >= 500
        ? v("masterClear")
        : 40;
    const after = death || (master && level >= 500) ? clear : 25;
    const das = death
      ? level >= 400
        ? 6
        : level >= 300
          ? 8
          : level >= 200
            ? 9
            : 10
      : master && level >= 900
        ? 6
        : master && level >= 500
          ? 8
          : 14;
    return {
      gravity,
      lock,
      entry,
      clear: mode === "doubles" ? 1 : clear,
      after,
      das,
    };
  }
  return { grade, visible, timing };
}
