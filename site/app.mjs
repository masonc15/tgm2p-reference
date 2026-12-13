import { articles } from "./topics.mjs";
import { source, repo, decomp, revision } from "./indexer.mjs";
import { rules } from "./rules.mjs";
import { version, q, all, icon, ext, escape } from "./ui.mjs";
import { labs } from "./labs.mjs";
import { finder, browser } from "./navigation.mjs?v=1.0.1";

const main = q("main");
const drawer = q("#drawer");
let cleanup, observer, noticeTimer;
async function data(name) {
  const response = await fetch("./data/" + name + ".json");
  if (!response.ok) throw Error("Unable to load " + name);
  return response.json();
}
const copyButton = () => icon("link", 17) + "<span>Copy link</span>";
function announce(message) {
  q("#notice").textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    q("#notice").textContent = "";
  }, 2400);
}
async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    const btn = q("#copy");
    btn.innerHTML = icon("check", 17) + "<span>Copied</span>";
    announce("Link copied");
    setTimeout(() => {
      btn.innerHTML = copyButton();
    }, 1800);
  } catch {
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url: location.href });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    window.prompt("Copy this link", location.href);
  }
}

function content(part, id) {
  const citations = part.refs
    .map(
      (r) =>
        `<a title="Open ${r.file}, lines ${r.start}–${r.end} on GitHub" href="${source(r.file, r.start, r.end)}" ${ext}>${r.file}:${r.start}${r.start === r.end ? "" : "–" + r.end}${icon("external", 12)}</a>`,
    )
    .join("");
  return `<section class="reading" id="sec-${part.id}">
   <h2><a href="#${id}/${part.id}">${part.title}${icon("link", 17)}</a></h2>
   ${part.text}
   ${citations ? `<div class="citations"><span>${icon("functions", 17)} Source</span>${citations}</div>` : ""}
 </section>`;
}
function setup(topics, rows, facts) {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const nav =
    `<nav class="topics" aria-label="Topics">` +
    [...new Set(topics.map((t) => t.group))]
      .map(
        (group) =>
          `<h2>${group}</h2>` +
          topics
            .filter((t) => t.group === group)
            .map(
              (t) =>
                `<a href="#${t.id}" data-topic="${t.id}">${icon(t.id)}${t.title}</a>`,
            )
            .join(""),
      )
      .join("") +
    `</nav>
  <footer class="small-print"><a href="${repo}" ${ext}>${icon("github", 16)} Reference v${version} ${icon("external", 13)}</a></footer>`;
  q(".left-rail").innerHTML = nav;
  drawer.innerHTML =
    `<div class="drawer-head"><strong>Topics</strong><button aria-label="Close topics">${icon("close", 22)}</button></div>` +
    nav;
  q("#menu").innerHTML = icon("menu", 22);
  q("#github").innerHTML =
    icon("github", 19) + "<span>View decomp</span>" + icon("external", 15);
  q("#github").href = decomp + "/tree/" + revision;
  q("#menu").onclick = () => {
    drawer.showModal();
    q("[aria-current]", drawer)?.scrollIntoView({ block: "nearest" });
  };
  drawer.onclick = (e) => {
    if (e.target.closest("a,button")) drawer.close();
  };
  for (const dialog of all("dialog"))
    dialog.addEventListener("click", (e) => {
      if (e.target !== dialog) return;
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      if (
        e.clientX < left ||
        e.clientX > right ||
        e.clientY < top ||
        e.clientY > bottom
      )
        dialog.close();
    });
  q(".skip").onclick = (e) => {
    e.preventDefault();
    main.focus();
  };
  const computed = rules(facts);
  indexSearch(topics, rows, computed.timing);
  q("#menu").disabled = false;
  function route(initial = false) {
    const raw = location.hash.slice(1);
    const [path, query] = raw.split("?");
    const [id, section] = path.split("/");
    const params = new URLSearchParams(query || "");
    const t = byId.get(id || "speed");
    cleanup?.();
    cleanup = null;
    observer?.disconnect();
    if (!t || (section && !t.parts.some((p) => p.id === section))) {
      main.innerHTML = `<h1>Topic not found</h1><p>Use the search above or return to <a href="#speed">Speed & timing</a>.</p>`;
      q(".right-rail").innerHTML = "";
      window.scrollTo(0, 0);
      return;
    }
    const save = (values) => {
      const next = new URLSearchParams();
      for (const [key, value] of Object.entries(values))
        if (value !== null) next.set(key, value);
      const str = next.toString();
      history.replaceState(null, "", "#" + t.id + (str ? "?" + str : ""));
      for (const a of all("[data-jump]"))
        a.hash = t.id + "/" + a.dataset.jump + (str ? "?" + str : "");
      for (const a of all(".reading h2 a"))
        a.hash =
          t.id +
          "/" +
          a.closest("section").id.slice(4) +
          (str ? "?" + str : "");
    };
    for (const a of all("[data-topic]")) {
      if (a.dataset.topic === t.id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    const active = q(".left-rail [aria-current]");
    if (active && active.offsetParent !== null) {
      const box = active.getBoundingClientRect();
      if (box.bottom > innerHeight || box.top < 65)
        active.scrollIntoView({ block: "nearest" });
    }
    document.title = t.title + " · TGM2+ Reference";
    const lab = t.id === "functions" ? browser : labs[t.id];
    const related = t.related
      .map(
        (id) =>
          `<a href="#${id}">${byId.get(id).title} ${icon("right", 14)}</a>`,
      )
      .join("");
    const suffix = query ? "?" + params.toString() : "";
    const jumps = t.parts
      .map(
        (p) =>
          `<a data-jump="${p.id}" href="#${t.id}/${p.id}${escape(suffix)}">${p.title}</a>`,
      )
      .join("");
    q(".right-rail").innerHTML =
      `<nav aria-label="On this page"><h2>On this page</h2>
     <a href="#${t.id}${escape(suffix)}" data-start>${lab ? (t.id === "functions" ? "Browse functions" : t.id === "speed" ? "Speed explorer" : "Interactive example") : "Overview"}</a>${jumps}</nav>
     <div class="related"><h2>Related topics</h2>${related}</div>
     <a class="revision" href="${decomp}/tree/${revision}" ${ext}>${icon("github", 15)} ${revision.slice(0, 8)} ${icon("external", 13)}</a>`;
    main.innerHTML = `<article><div class="intro">
     <div class="context"><span>${t.group}</span><button id="copy" title="Copy a link with the current settings" aria-label="Copy link">${copyButton()}</button></div>
     <h1>${t.title}</h1><p>${t.summary}</p></div>
     ${lab ? '<div id="lab"></div>' : ""}
     <details class="quick-nav"><summary>On this page ${icon("down", 16)}</summary><nav>${jumps}</nav></details>
     ${t.parts.map((p) => content(p, t.id)).join("")}
     <div class="related"><h2>Related topics</h2>${related}</div></article>
     <footer class="page-end"><a href="#about">TGM2+ Technical Reference</a><a href="${repo}" ${ext}>v${version} · GitHub ${icon("external", 14)}</a></footer>`;
    q("#copy").onclick = copyLink;
    if (query) for (const a of all(".reading h2 a")) a.hash += suffix;
    if (lab)
      cleanup = lab({
        root: q("#lab"),
        topics,
        facts,
        rows,
        rules: computed,
        params,
        save: (values) => {
          save(values);
          q("[data-start]").hash = location.hash;
        },
      });
    const sections = all(".reading");
    function mark() {
      const current = sections
        .filter((s) => s.getBoundingClientRect().top <= 120)
        .at(-1);
      for (const a of all(".right-rail nav a")) {
        if (
          current
            ? "sec-" + a.dataset.jump === current.id
            : a.hasAttribute("data-start")
        )
          a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      }
    }
    observer = new IntersectionObserver(mark, {
      rootMargin: "-90px 0px -60% 0px",
    });
    for (const s of sections) observer.observe(s);
    if (!initial) main.focus({ preventScroll: true });
    function scroll() {
      if (section)
        document
          .getElementById("sec-" + section)
          .scrollIntoView({ block: "start" });
      else window.scrollTo(0, 0);
      mark();
    }
    scroll();
    if (initial && section)
      document.fonts.ready.then(() => {
        if (location.hash.slice(1) === raw) scroll();
      });
  }
  window.addEventListener("hashchange", () => route());
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (
      a &&
      a.hash === location.hash &&
      !a.classList.contains("skip") &&
      !e.defaultPrevented
    ) {
      e.preventDefault();
      route();
    }
  });
  route(true);
}
// A phone can open the keyboard only in response to a user gesture. Bind
// search before fetching the index so the first tap always focuses its input.
const indexSearch = finder();
try {
  const [facts, rows] = await Promise.all([data("facts"), data("functions")]);
  setup(articles(facts), rows, facts);
} catch (err) {
  console.error(err);
  q(".search-button").disabled = q("#menu").disabled = true;
  q("#finder").close();
  main.innerHTML =
    '<h1>Reference unavailable</h1><p>The reference files didn’t load. <a href="">Try again</a> or <a href="' +
    decomp +
    '">open the decompilation</a>.</p>';
} finally {
  main.removeAttribute("aria-busy");
}
