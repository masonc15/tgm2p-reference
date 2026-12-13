// Source coordinates in this edition always point at one immutable public revision.
export const repo = "https://github.com/masonc15/tgm2p-reference";
export const decomp = "https://github.com/masonc15/tgm2p-decomp";
export const revision = "da1aede80fc3fc182b36657d968d11df8382e756";
export function source(file, line, end) {
  return `${decomp}/blob/${revision}/src/${file}#L${line}${end && end !== line ? "-L" + end : ""}`;
}
export const hex = (value, width = 5) =>
  "0x" + value.toString(16).toUpperCase().padStart(width, "0");
export const ram = (rom) =>
  rom >= 0x780 && rom < 0x313fc ? rom + 0x6000000 - 0x780 : null;
export function address(input) {
  const clean = input.trim().toLowerCase();
  const token = clean.match(
    /^(?:(?:rom|ram)\s*:?\s*)?(?:0x|\$)?([0-9a-f]{3,8})$/,
  );
  if (!token) return null;
  const n = parseInt(token[1], 16);
  if (n >= 0x6000000 && n < 0x6030c7c) return n - 0x6000000 + 0x780;
  return n;
}
export function locate(rows, n) {
  return n === null
    ? null
    : (rows.find(([start, length]) => start <= n && n < start + length) ??
        null);
}

export function functions(rows, query) {
  const s = query.trim().toLowerCase();
  if (!s) return rows;
  const match = locate(rows, address(s));
  if (match && (/^(rom|ram|0x|\$|0)/.test(s) || /\d/.test(s))) return [match];
  if (/^(rom|ram|0x|\$)/.test(s) && address(s) !== null) return [];
  const parts = s.split(/\s+/);
  return rows
    .filter(([start, , name, file]) => {
      const text =
        `${name} src/${file} ${hex(start)} ${ram(start) ? hex(ram(start), 8) : ""}`.toLowerCase();
      return parts.every((k) => text.includes(k));
    })
    .sort(
      (a, b) =>
        Number(b[2].toLowerCase() === s) - Number(a[2].toLowerCase() === s),
    );
}

const ignore = new Set(
  "a an do does did how in to the it is why of on can at i my when what for which was are and or get this me you".split(
    " ",
  ),
);
export const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", " ")
    .replace(/\bm[\s-]?roll/g, "mroll")
    .replace(/t[. ]*a[. ]*death/g, "death")
    .replace(/tgm\+/g, "tgmplus")
    .replace(/tgm2\+/g, "tap")
    .replace(/[^a-z0-9_]+/g, " ")
    .trim();
export const textOnly = (html) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
export function references(rows, ref) {
  const same = rows
    .filter((row) => row[3] === ref.file && row[4] <= ref.end)
    .sort((a, b) => a[4] - b[4]);
  return same.filter((row, i) => !same[i + 1] || same[i + 1][4] > ref.start);
}
const includes = (text, term) =>
  term.length <= 3
    ? (" " + text + " ").includes(" " + term + " ")
    : text.includes(term);
const shortcuts = {
  irs: "rotation/irs",
  das: "movement/das",
  are: "speed/counters",
  rng: "randomizer",
  tgmplus: "garbage",
  gm: "roll",
  st: "medals/st",
  re: "medals/re",
  ro: "medals/ro",
  ac: "medals/table",
  co: "medals/table",
  sk: "medals/table",
  s9: "grades/display",
  tap: "about",
  vs: "multiplayer/versus",
  ars: "rotation",
  bravo: "score/bravo",
  "20g": "speed",
  "1g": "speed/gravity",
};

export function createIndex(topics, rows) {
  const pages = [];
  for (const topic of topics) {
    const context = normalize(
      topic.title + " " + topic.summary + " " + topic.keywords,
    );
    for (const part of [null, ...topic.parts]) {
      const refs = part?.refs ?? [];
      const names = refs
        .flatMap((ref) => references(rows, ref))
        .map((r) => r[2]);
      const body = textOnly(part?.text ?? topic.summary);
      const label = part?.title ?? topic.title;
      pages.push({
        topic: topic.title,
        title: label,
        id: topic.id + (part ? "/" + part.id : ""),
        group: topic.group,
        body,
        fields: [
          normalize(label),
          normalize((part?.aliases ?? topic.keywords) + " " + names.join(" ")),
          normalize(body),
          normalize(refs.map((r) => r.file).join(" ")),
          context,
        ],
      });
    }
  }
  return function search(query) {
    const clean = normalize(query);
    let tokens = clean.split(" ").filter((s) => s && !ignore.has(s));
    if (!tokens.length && clean) tokens = [clean];
    if (!tokens.length) return { pages: [], rows: [] };
    const hits = [];
    for (const page of pages) {
      const [title, aliases, body, file] = page.fields;
      let score = title === clean ? 150 : includes(title, clean) ? 50 : 0;
      if (shortcuts[clean] === page.id) score += 100;
      let matched = 0;
      for (const t of tokens) {
        const k = page.fields.findIndex((str) => includes(str, t));
        if (k < 0 && shortcuts[clean] === page.id) {
          matched++;
          continue;
        }
        if (k < 0) continue;
        matched++;
        score += [22, 16, 9, 6, 3][k];
        if (
          (" " + [title, aliases, body, file].join(" ") + " ").includes(
            " " + t + " ",
          )
        )
          score += 8;
      }
      if (
        matched === tokens.length ||
        (tokens.length >= 3 && matched >= tokens.length * 0.7)
      )
        hits.push({ ...page, score: score + matched * 16 });
    }
    hits.sort((a, b) => b.score - a.score);
    // Parent hits already provide a route to the article. Hide redundant
    // section hits that only matched the parent’s context.
    return {
      pages: hits.filter(
        (h) =>
          !h.id.includes("/") ||
          tokens.some((t) => h.fields.slice(0, 4).some((s) => includes(s, t))),
      ),
      rows: functions(rows, query),
    };
  };
}
