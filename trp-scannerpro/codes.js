import { beginRequest } from "./performance.js?v=1.7.5-11";
// TRP ScannerPro: a full-screen reference card, ✕ or back closes it. Its contents come from an
// optional radio-codes.txt beside index.html, read fresh on each opening (never cached) and shown
// as text only. Without the file, the card says how to add one.
import { escapeHtml as esc } from "/api/client.js";
import { pref, onHold, savedOrder } from "./ui-helpers.js?v=1.7.5-11";
const $ = id => document.getElementById(id);
let scannerUI;

const FILE = "radio-codes.txt";
const MAX = 262144; // characters read at most

// One item per line:
//   # Heading          starts a section (with a link at the top when there are two or more)
//   Code<Tab>Meaning   a row in two columns
//   <Tab>text          a smaller line under the row above
//   !Label<Tab>Meaning a column header row
//   anything else      a note; blank lines are skipped
function parse(text) {
  const sections = [];
  let cur = null;
  const section = (title) => { cur = { title, items: [] }; sections.push(cur); };
  for (const raw of text.replace(/^\uFEFF/, "").slice(0, MAX).split(/\r?\n/)) {
    const l = raw.trimEnd();
    if (!l.trim()) continue;
    if (/^#\s/.test(l) || l === "#") { section(l.slice(1).replace(/\t+/g, " ").trim()); continue; }
    if (!cur) section("");
    const last = cur.items.at(-1);
    if (l[0] === "\t") {
      const sub = l.replace(/\t+/g, " ").trim();
      if (last?.type === "row") last.subs.push(sub);
      else cur.items.push({ type: "note", text: sub });
      continue;
    }
    const tab = l.indexOf("\t");
    if (tab < 0) { cur.items.push({ type: "note", text: l.trim() }); continue; }
    let code = l.slice(0, tab).trim();
    const head = code[0] === "!";
    if (head) code = code.slice(1).trim();
    cur.items.push({ type: head ? "head" : "row", code, text: l.slice(tab + 1).replace(/\t+/g, " ").trim(), subs: [] });
  }
  return sections.filter((s) => s.title || s.items.length);
}

function codesHtml(sections) {
  const linked = sections.filter((s) => s.title).length > 1;
  const toc = linked ? `<label class="cd-mode"><input type="checkbox"> Show one section at a time</label>
    <nav class="cd-toc" aria-label="Code sections">${sections.map((s, i) =>
      s.title ? `<a href="#cd-s${i}" data-section="${i}">${esc(s.title)}</a>` : "").join("")}</nav>` : "";
  return toc + '<div class="cd-pages">' + sections.map((s, i) => {
    const wide = s.items.some((it) => (it.type === "row" || it.type === "head") && it.code.length > 6);
    const items = s.items.map((it) => it.type === "note"
      ? `<p class="panel-note">${esc(it.text)}</p>`
      : `<div class="cd-row${it.type === "head" ? " cd-head" : ""}"><b>${esc(it.code)}</b><span>${esc(it.text)}${it.subs.length ? `<span class="cd-sub">${it.subs.map((t) => `<span>${esc(t)}</span>`).join("")}</span>` : ""}</span></div>`).join("");
    return `<section class="cd-sec${wide ? " cd-wide" : ""}">${s.title ? `<h3 id="cd-s${i}">${esc(s.title)}</h3>` : ""}${items}</section>`;
  }).join("") + "</div>";
}

function markHidden(link, hidden) {
  link.classList.toggle("cd-hidden", hidden);
  link.title = hidden ? "Hidden. Hold to show this section" : "Hold to hide this section";
  link.setAttribute("aria-expanded", String(!hidden));
}

const blocksByLink = new WeakMap();
function toggleSection(link) {
  const body = link.closest(".codes");
  if (!body || body.classList.contains("cd-single")) return;
  const hide = !link.classList.contains("cd-hidden");
  for (const section of blocksByLink.get(link)) section.hidden = hide;
  markHidden(link, hide);
  const positions = [...body.querySelectorAll(".cd-toc a")].flatMap(a =>
    a.classList.contains("cd-hidden") ? [Number(a.dataset.section)] : []);
  pref.set("codesHidden", positions);
}

// Keep the controls outside the scrolling page in single-section mode.
// Save only the position so a settings backup contains no text from the codes file.
function setupSections(body) {
  const mode = body.querySelector(".cd-mode input");
  if (!mode) return;
  const pages = body.querySelector(".cd-pages");
  const nav = body.querySelector(".cd-toc");
  // Keep original file positions for saved orders, hidden sections and selection.
  const links = new Map([...nav.children].map(link => [Number(link.dataset.section), link]));
  const order = savedOrder("codesOrder", links.keys());
  const intro = [], groups = new Map();
  let group = intro;
  // An untitled block after a heading travels with the preceding named section.
  [...pages.children].forEach((section, i) => {
    if (links.has(i)) {
      group = [];
      groups.set(i, group);
    }
    group.push(section);
  });
  const saved = pref.get("codesSection", null);
  let current = links.has(saved) ? saved : order[0];

  function arrange(ids) {
    nav.replaceChildren(...ids.map(i => links.get(i)));
    pages.replaceChildren(...intro, ...ids.flatMap(i => groups.get(i)));
    display(ids);
  }
  if (scannerUI) $("codesOrder").hidden = false;
  if (scannerUI) $("codesOrder").onclick = () => scannerUI.orderSheet("Code sections", order, i => links.get(i).textContent, next => {
    pref.set("codesOrder", next);
    arrange(next);
  }, "Shortcuts and sections move together. The file stays unchanged.");

  function display(ids = order) {
    body.classList.toggle("cd-single", mode.checked);
    const positions = pref.get("codesHidden", []);
    const hidden = new Set(Array.isArray(positions) ? positions : []);
    for (const section of intro) section.hidden = mode.checked && current !== ids[0];
    links.forEach((link, i) => {
      const hide = mode.checked ? i !== current : hidden.has(i);
      for (const section of groups.get(i)) section.hidden = hide;
      if (mode.checked) {
        link.classList.remove("cd-hidden");
        link.removeAttribute("title");
        link.removeAttribute("aria-expanded");
      } else markHidden(link, hide);
      if (mode.checked && i === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    pages.scrollTop = body.scrollTop = 0;
    if (mode.checked) links.get(current).scrollIntoView({ block: "nearest" });
  }

  mode.checked = pref.get("codesSingle", false) === true;
  mode.onchange = () => {
    pref.set("codesSingle", mode.checked);
    display();
  };
  links.forEach((link, i) => {
    const sections = groups.get(i);
    blocksByLink.set(link, sections);
    link.onclick = ev => {
      ev.preventDefault();
      if (!mode.checked && sections[0].hidden) return;
      current = i;
      pref.set("codesSection", i);
      if (mode.checked) display();
      else sections[0].querySelector("h3")?.scrollIntoView({ block: "start" });
    };
  });
  arrange(order);
}

const EXAMPLE = "# Sample Codes\n10-4\tAcknowledged\n10-20\tLocation\n\n# Sample Town Units\nUnits you may hear on the town's dispatch channel:\n!Label\tAgency\n7Kilo\tSample Town Police\n9Lima\tSample Town Fire";
function helpHtml(why) {
  return `<div class="cd-help">
    <h3>${esc(why)}</h3>
    <p>To show your own codes here, make a plain text file named <b>${FILE}</b> and put it in this app's folder in the recorder's interfaces directory, next to <b>index.html</b>. Then open this screen again.</p>
    <p>One item per line (put a <b>Tab</b> between the two columns, shown here as ⇥):</p>
    <section class="cd-sec cd-wide">
    <div class="cd-row"><b># Title</b><span>starts a section, with a link at the top</span></div>
    <div class="cd-row"><b>Code⇥Text</b><span>a row in two columns</span></div>
    <div class="cd-row"><b>⇥Text</b><span>a smaller line under the row above</span></div>
    <div class="cd-row"><b>!Label⇥Text</b><span>a column header</span></div>
    <div class="cd-row"><b>Other lines</b><span>a note (blank lines are skipped)</span></div>
    </section>
    <p>Example:</p>
    <pre class="cd-example">${esc(EXAMPLE)}</pre>
    <p>Keep a copy of the file: copying a new version of the app over its folder may replace it.</p>
  </div>`;
}

function initCodes(ui) {
  scannerUI = ui;
  const el = document.createElement("div");
  el.id = "codesPanel";
  el.className = "overlay panel";
  el.hidden = true;
  el.innerHTML = `<div class="panel-head"><h2>Codes</h2><a class="small-key" id="codesTab" href="./codes.html" target="_blank" rel="noopener">OPEN IN NEW TAB</a><button type="button" id="codesOrder" class="small-key" hidden>REORDER</button><button class="icon-btn close" data-close="codesPanel" aria-label="Close">✕</button></div>
    <div class="panel-body codes"></div>`;
  document.body.append(el);
  ui.panels.push("codesPanel");
  const body = el.querySelector(".codes");
  new MutationObserver(() => {
    if (!el.hidden || history.state?.lcdOnly) return;
    ++asked;
    pendingCodes?.abort();
    $("codesOrder").onclick = null;
    body.replaceChildren();
  }).observe(el, { attributes: true, attributeFilter: ["hidden"] });
  onHold(body, ".codes:not(.cd-single) .cd-toc a", toggleSection, body);
}

let asked = 0, pendingCodes;
async function loadCodes() {
  const n = ++asked;
  pendingCodes?.abort();
  const controller = pendingCodes = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  const finishRequest = beginRequest();
  let html;
  try {
    const res = await fetch(FILE, { cache: "no-store", signal: controller.signal });
    if (!res.ok || /html/i.test(res.headers.get("content-type") ?? "")) html = helpHtml(`No ${FILE} found`);
    else {
      const sections = parse(await res.text());
      html = sections.length ? codesHtml(sections) : helpHtml(`${FILE} is empty`);
    }
  } catch {
    html = helpHtml(`Couldn't reach the recorder to read ${FILE}`);
  } finally {
    clearTimeout(timeout);
    if (pendingCodes === controller) pendingCodes = null;
    finishRequest();
  }
  if (n !== asked) return; // a newer opening's answer wins
  const body = $("codesPanel").querySelector(".panel-body");
  body.innerHTML = html;
  setupSections(body);
  body.scrollTop = 0;
}
function openCodes() {
  $("codesOrder").hidden = true;
  const body = $("codesPanel").querySelector(".panel-body");
  body.classList.remove("cd-single");
  body.innerHTML = `<p class="panel-note">Loading…</p>`;
  scannerUI.openPanel("codesPanel");
  body.scrollTop = 0;
  loadCodes();
}

// codes.html loads only the reference card. No recorder connection or audio session.
if (document.body.classList.contains("codes-tab")) {
  const body = $("codesPanel").querySelector(".codes");
  onHold(body, ".codes:not(.cd-single) .cd-toc a", toggleSection, body);
  loadCodes();
}

export { initCodes, openCodes };
