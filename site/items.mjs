import { source } from "./indexer.mjs";
import { q, all, icon, readInt, num, ext } from "./ui.mjs";

// The order is the one-based task ID, not a sorting by frequency.
export const effects = [
  "Death Block",
  "Nega Field",
  "Color Block",
  "Del Field ↑",
  "Del Field ↓",
  "Mov Field →",
  "Mov Field ←",
  "Del Even",
  "180° Field",
  "Shot Gun",
  "Hard Block",
  "Laser Block",
  "Roll Roll",
  "Trans Form",
  "Free Fall",
  "X-Ray",
  "Exchg Field",
  "Mirror Block",
  "Dark Block",
];
export const fullMask = (1 << effects.length) - 1;
export function intervals(items, mask) {
  let total = 0;
  const ranges = items.map(([weight], i) => {
    if (!(mask & (1 << i))) return null;
    const start = total + 1;
    total += weight;
    return [start, total];
  });
  return { ranges, total };
}

export function selection(items, mask, pick) {
  const { ranges, total } = intervals(items, mask);
  if (pick < 1 || pick > total) return [0, mask];
  const i = ranges.findIndex((range) => range && range[1] >= pick);
  return [i + 1, mask & ~(1 << i)];
}

export function itemDraw({ root, rows, params, save, facts: { items } }) {
  let mask = readInt(params, "mask", fullMask, 1, fullMask);
  let pick = readInt(params, "pick", 51, 1, intervals(items, mask).total);
  root.innerHTML = `<div class="lab items">
    <div class="lab-heading"><h2>Weighted draw</h2><button type="button" class="text-btn" id="refill">${icon("reset", 15)}Reset</button></div>
    <div class="pick-header">
      <label class="form-label">Pick from 1 to <span id="sum"></span><input type="number" name="pick" min="1" required inputmode="numeric"></label>
      <div id="effect" class="outcome" aria-live="polite"></div>
    </div>
    <p class="hint">Uncheck items already used to see the remaining ranges. Each name opens its C handler.</p>
    <table><thead><tr><th scope="col">In bag</th><th scope="col">ID · Item</th><th scope="col">Weight</th><th scope="col">Pick</th></tr></thead><tbody>
    ${items
      .map(([weight, rom], i) => {
        const [, , name, file, line] = rows.find((row) => row[0] === rom);
        return `<tr><td><label><input type="checkbox" value="${i}" aria-label="${effects[i]} in bag"></label></td><th scope="row"><span>${i + 1}</span> <a href="${source(file, line)}" title="${name} · ${file}" ${ext}>${effects[i]} ${icon("external", 12)}</a></th><td>${weight}</td><td class="interval"></td></tr>`;
      })
      .join("")}</tbody></table></div>`;
  const input = q('[name="pick"]', root);
  const boxes = all("input[type=checkbox]", root);
  function show(write = true) {
    const { ranges, total } = intervals(items, mask);
    pick = Math.min(pick, total);
    const [kind] = selection(items, mask, pick);
    if (input.valueAsNumber !== pick) input.value = pick;
    input.max = total;
    q("#sum").textContent = num(total);
    q("#effect").innerHTML =
      `<span>Item ${kind}</span><strong>${effects[kind - 1]}</strong>`;
    const last = (mask & (mask - 1)) === 0;
    boxes.forEach((cb, i) => {
      const tr = cb.closest("tr");
      const bounds = ranges[i];
      cb.checked = !!bounds;
      cb.disabled = last && cb.checked;
      tr.classList.toggle("current", i === kind - 1);
      q(".interval", tr).textContent = !bounds
        ? "—"
        : bounds[0] === bounds[1]
          ? bounds[0]
          : bounds.join("–");
    });
    if (write) save({ mask, pick });
  }
  boxes.forEach(
    (cb, i) =>
      (cb.onchange = () => {
        mask = cb.checked ? mask | (1 << i) : mask & ~(1 << i);
        show();
      }),
  );
  input.oninput = () => {
    if (input.validity.valid) {
      pick = input.valueAsNumber;
      show();
    } else
      q("#effect").innerHTML =
        '<p class="error">Use a whole number in range.</p>';
  };
  input.onblur = () => show();
  q("#refill").onclick = () => {
    mask = fullMask;
    pick = 51;
    show();
  };
  show(false);
}
