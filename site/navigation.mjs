import { icon, q, all, num, escape, ext } from "./ui.mjs";
import {
  source,
  ram,
  hex,
  address,
  functions,
  createIndex,
  references,
} from "./indexer.mjs";

import { levelResult } from "./speed.mjs";

function codeResult(row) {
  const [offset, size, name, file, line] = row;
  return `<a class="result" href="${source(file, line)}" ${ext}>
    ${icon("functions")}<div><strong>${name}</strong><span>${hex(offset)} · ${size} B · ${file}:${line}</span></div>${icon("external", 15)}</a>`;
}
const docResult = (id, title, sub) =>
  `<a class="result" href="#${id}">${icon(id.split("?")[0].split("/")[0])}<div><strong>${title}</strong><span>${escape(sub)}</span></div>${icon("right", 16)}</a>`;
export function finder() {
  const dialog = q("#finder"),
    input = q("#query"),
    output = q("#results");
  let search, topics, timing;
  q(".search-button").insertAdjacentHTML("afterbegin", icon("search", 19));
  q(".finder-top").insertAdjacentHTML("afterbegin", icon("search", 21));
  q("#dismiss").innerHTML = icon("close", 20);
  let active = -1;
  function highlight(i) {
    const matches = all("a", output);
    if (!matches.length) return;
    active = (i + matches.length) % matches.length;
    matches.forEach((a, j) => a.classList.toggle("focus", j === active));
    matches[active].scrollIntoView({ block: "nearest" });
    q("#search-status").textContent = matches[active].textContent;
  }
  function update() {
    const query = input.value.trim();
    active = -1;
    if (!search) {
      output.innerHTML = '<p class="hint">Loading the reference…</p>';
      q("#search-status").textContent = "Loading the reference";
    } else if (!query) {
      const picks = ["roll", "rotation", "randomizer", "score", "functions"];
      output.innerHTML =
        `<h3>Quick links</h3>` +
        picks
          .map((k) => {
            const t = topics.find((t) => t.id === k);
            return docResult(k, t.title, t.group);
          })
          .join("") +
        `<p class="hint">Try “Death 301”, “IRS”, “f_3a02” or “0x06003508”.</p>`;
      q("#search-status").textContent = "Quick links";
    } else {
      const { pages, rows: codes } = search(query);
      const level = levelResult(query, timing);
      const speed = level
        ? `<h3>Speed & timing</h3>` +
          docResult(level.id, level.title, level.body)
        : "";
      const technical =
        /^(?:[fFdD]_|\$|0x|rom|ram|0600)|\.c$/i.test(query) ||
        (codes.length === 1 && address(query) !== null);
      const hits = pages.length
        ? `<h3>Topics · ${pages.length}</h3>` +
          pages
            .map((p) =>
              docResult(
                p.id,
                p.title,
                p.id.includes("/") ? p.topic : p.group + " · " + p.body,
              ),
            )
            .join("")
        : "";
      const code = codes.length
        ? `<h3>Source · ${codes.length}</h3>` +
          codes.slice(0, 6).map(codeResult).join("") +
          docResult(
            "functions?q=" + encodeURIComponent(query),
            "View in function index",
            codes.length + " matched",
          )
        : "";
      output.innerHTML =
        speed + (technical ? code + hits : hits + code) ||
        `<div class="no-results"><strong>No results for “${escape(query)}”</strong><p>Try another term or search by a function name or hex address.</p><a href="#functions">Browse all functions</a></div>`;
      q("#search-status").textContent =
        `${pages.length + Number(!!level)} topic results and ${codes.length} functions`;
    }
    output.scrollTop = 0;
  }
  function open() {
    if (dialog.open || q(".search-button").disabled) return;
    q("#drawer").close();
    input.value = "";
    update();
    dialog.showModal();
    input.focus();
  }
  q(".search-button").onclick = open;
  q(".search-button").disabled = false;
  input.oninput = update;
  q("#dismiss").onclick = () => dialog.close();
  output.onclick = (e) => {
    if (e.target.closest("a")) dialog.close();
  };
  output.onpointermove = () => {
    if (active >= 0) {
      q(".focus", output)?.classList.remove("focus");
      active = -1;
    }
  };
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      highlight(
        e.key === "ArrowDown" ? active + 1 : active < 0 ? -1 : active - 1,
      );
    } else if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      const a = all("a", output)[Math.max(0, active)];
      if (a) a.click();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.isComposing) return;
    if (
      (e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.target.closest("input,textarea,select,[contenteditable]")) ||
      ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
    ) {
      e.preventDefault();
      open();
    }
  });
  return (articles, rows, levelTiming) => {
    topics = articles;
    timing = levelTiming;
    search = createIndex(topics, rows);
    if (dialog.open) update();
  };
}

export function browser({ root, rows, params, save, topics }) {
  const limit = 40;
  const initial = (params.get("q") ?? "").slice(0, 100);
  let page = Math.max(0, parseInt(params.get("page") || 1, 10) - 1) || 0;
  root.innerHTML = `<div class="lookup"><label>${icon("search", 20)}<input type="search" name="filter" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="100" aria-label="Filter functions" placeholder="Name, file or address"></label>
   <div class="lookup-help">Try ${["f_3c88", "medal.c", "0x06003508"].map((x) => `<button type="button" class="inline" value="${x}">${x}</button>`).join(" ")}</div>
   <div id="matches"></div></div>`;
  const search = q(".lookup input"),
    output = q("#matches");
  search.value = initial;
  const entries = new Map();
  for (const t of topics) {
    for (const part of t.parts) {
      for (const ref of part.refs) {
        for (const row of references(rows, ref)) {
          if (!entries.has(row[2])) entries.set(row[2], new Map());
          entries.get(row[2]).set(t.id, t.title);
        }
      }
    }
  }
  function render(write = true) {
    const query = search.value.trim();
    const matches = functions(rows, query);
    const pages = Math.ceil(matches.length / limit);
    page = Math.max(0, Math.min(page, pages - 1));
    const begin = page * limit,
      end = Math.min(matches.length, begin + limit);
    const paging = `<div class="pages"><span>${matches.length ? num(begin + 1) + "–" + num(end) + " of " : ""}${num(matches.length)} functions</span>
    ${pages > 1 ? `<div><button type="button" class="icon-button" data-dir="-1" aria-label="Previous functions" ${!page ? "disabled" : ""}>${icon("left")}</button><button type="button" class="icon-button" data-dir="1" aria-label="Next functions" ${page + 1 === pages ? "disabled" : ""}>${icon("right")}</button></div>` : ""}</div>`;
    const message =
      address(query) !== null
        ? "No indexed function covers this address. Check whether it points to code or data."
        : "No matching functions. Try a shorter name or a hex offset.";
    output.innerHTML =
      paging +
      (matches.length
        ? `<div class="symbol-list">
      <div class="symbol-head"><span>Function & source</span><span>ROM</span><span>RAM</span><span>Bytes</span></div>` +
          matches
            .slice(begin, end)
            .map(([start, size, name, file, line]) => {
              const located = address(query);
              const offset =
                located === null || located < start || located >= start + size
                  ? 0
                  : located - start;
              const links = [...(entries.get(name) ?? [])];
              return `<div class="symbol">
         <div class="sym-name"><a href="${source(file, line)}" ${ext}>${name} ${icon("external", 13)}</a><span>${file}:${line}</span></div>
         <div data-label="ROM">${hex(start)}</div>
         <div data-label="RAM">${ram(start) ? hex(ram(start), 8) : "Boot"}</div>
         <div data-label="Size">${num(size)}<span class="only-phone"> B</span></div>
         ${offset || links.length ? `<div class="sym-context">${offset ? `<span>+${hex(offset, 2)} inside ${name}</span>` : ""}${links.map(([id, label]) => `<a href="#${id}">${label}</a>`).join("")}</div>` : ""}
      </div>`;
            })
            .join("") +
          "</div>" +
          (pages > 1 ? paging : "")
        : `<p class="no-results">${message}</p>`);
    if (write) save({ q: query || null, page: page ? page + 1 : null });
  }
  search.oninput = () => {
    page = 0;
    render();
  };
  root.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-dir")) {
      page += +b.dataset.dir;
      render();
      root.scrollIntoView({ block: "start" });
      q(".pages button:not(:disabled)", output)?.focus({ preventScroll: true });
    } else {
      search.value = b.value;
      page = 0;
      render();
    }
  };
  render(false);
}
