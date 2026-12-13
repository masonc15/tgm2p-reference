export const version = "1.0.0";
export const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const paths = {
  items: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7 5l9 5",
  debug:
    "M14 17a7 7 0 1 0-7-7c0 .6.07 1.2.2 1.8L2 17v5h5v-3h3l2.1-2.2a7 7 0 0 0 1.9.2ZM16 7v2",
  speed: "M3 18h4v-5h5V8h5V4h4M3 21h18",
  movement: "M12 3v18m-4-4 4 4 4-4M3 10h18M6 7l-3 3 3 3M18 7l3 3-3 3",
  rotation: "M3 11a9 9 0 1 1 3 7M3 4v7h7M10 9h6v6h-6z",
  randomizer:
    "M3 6h3c5 0 6 12 11 12h4m-4-4 4 4-4 4M3 18h3c1.8 0 3-1 4-3m4-6c1-2 2-3 4-3h3m-4-4 4 4-4 4",
  levels: "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  score:
    "M5 5h14v4a7 7 0 0 1-14 0zm0 2H2c0 5 1 6 4 6m13-6h3c0 5-1 6-4 6m-6 3v4m-5 1h10",
  grades: "M4 13h3v7H4zM10 9h3v11h-3zM16 4h3v16h-3z",
  roll: "M7 3H4v18h16V3h-3M9 2h6v4H9zM8 11l3 3 5-5m-8 8h8",
  medals:
    "M8 11 3 3h6l3 5 3-5h6l-5 8M18.5 15.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM12 13l.9 1.5 1.6.3-1.2 1.3.2 1.5-1.5-.7-1.5.7.2-1.5-1.2-1.3 1.6-.3z",
  secret: "M2 12q9-14 20 0-11 14-20 0Zm13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z",
  clock:
    "M20.5 14a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0ZM12 14l3-5M9 2h6m-3 0v3m6 2 2-2",
  garbage: "M3 20h18v-5H3zm5-5v5m8-5v5M12 12V3m-4 4 4-4 4 4",
  multiplayer:
    "M8 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM1 21v-2c0-6 14-6 14 0v2M16 4c5 0 5 7 0 7m2 4c3 0 4 2 4 4v2",
  field: "M3 3h18v18H3zm6 0v18m6-18v18M3 9h18M3 15h18",
  findings: "M3 5h14l-3-3m3 3-3 3M21 19H7l3-3m-3 3 3 3M3 12h18",
  functions: "m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  about: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-10 5v-6h-1m1-4v.4",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  link: "M10 13a5 5 0 0 0 7.4.6l3-3A5 5 0 0 0 13 4l-1.8 1.8M14 11a5 5 0 0 0-7.4-.6l-3 3A5 5 0 0 0 11 20l1.8-1.8",
  menu: "M2 5h20M2 12h20M2 19h20",
  close: "M5 5l14 14M19 5 5 19",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  check: "m4 12 5 5L20 6",
  external: "M5 19 19 5M6 5h13v13",
  reset: "M4 10a8.5 8.5 0 1 1 .8 6M4 4v6h6",
  minus: "M5 12h14",
  plus: "M5 12h14m-7-7v14",
  table: "M2 4h20v16H2zm0 5h20M2 14h20M9 9v11",
  github:
    "M16 22v-4c0-1.3-.5-2-1-2.5 4-.4 7-2 7-7a5.3 5.3 0 0 0-1.5-3.7A5 5 0 0 0 20 1.5c-1-.2-3.1.9-4.2 1.6a14 14 0 0 0-7.6 0C7 2.4 5 1.3 4 1.5a5 5 0 0 0-.5 3.3A5.3 5.3 0 0 0 2 8.5c0 5 3 6.6 7 7-.5.5-1 1.2-1 2.5v4m0-3c-4 1-4-2-6-2.5",
};
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
export const num = (n) => n.toLocaleString("en-US");
export const padded = (n) => String(n).padStart(3, "0");
export const q = (selector, root = document) => root.querySelector(selector);
export const all = (selector, root = document) => [
  ...root.querySelectorAll(selector),
];
export const setText = (selector, text) => {
  q(selector).textContent = text;
};
export const select = (name, title, choices, value) =>
  `<label class="form-label">${title}<select name="${name}">${choices
    .map((c) => {
      const [id, label] = Array.isArray(c) ? c : [c, c];
      return `<option value="${id}" ${String(value) === String(id) ? "selected" : ""}>${label}</option>`;
    })
    .join("")}</select></label>`;
export const field = (name, title, min, max, value, step = 1) =>
  `<label class="form-label">${title}<input name="${name}" type="number" min="${min}" max="${max}" value="${value}" step="${step}" required inputmode="numeric" autocomplete="off"></label>`;
export const toggle = (name, title, checked) =>
  `<label class="check"><input type="checkbox" name="${name}" ${checked ? "checked" : ""}>${title}</label>`;
export const button = (type, title, caption = icon(type)) =>
  `<button type="button" class="icon-button" data-action="${type}" aria-label="${title}" title="${title}">${caption}</button>`;
export const segment = (name, items, value) =>
  `<div class="segments" role="group" aria-label="${name}">${items.map(([id, label]) => `<button type="button" value="${id}" aria-pressed="${value === id}">${label}</button>`).join("")}</div>`;
export const readInt = (params, key, def, min, max) => {
  const raw = params.get(key);
  return raw !== null && /^\d+$/.test(raw) && +raw >= min && +raw <= max
    ? +raw
    : def;
};
export const readChoice = (params, key, def, items) =>
  items.includes(params.get(key)) ? params.get(key) : def;
export const stat = (label, value, unit = "") =>
  `<div><dt>${label}</dt><dd>${value}${unit ? `<small>${unit}</small>` : ""}</dd></div>`;
export const ext = `target="_blank" rel="noopener noreferrer"`;
