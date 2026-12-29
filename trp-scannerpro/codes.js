import { beginRequest } from "./performance.js?v=1.6.4-9";
// TRP ScannerPro: a full-screen reference card, ✕ or back closes it. Its contents come from an
// optional radio-codes.txt beside index.html, read fresh on each opening (never cached) and shown
// as text only. Without the file, the card says how to add one.
import { escapeHtml as esc } from "/api/client.js";
import { $, openPanel, pref } from "./app.js?v=1.6.4-9";
import { onHold, orderSheet, savedOrder } from "./lists.js?v=1.6.4-9";
import { panels } from "./settings.js?v=1.6.4-9";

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
      `<a href="#cd-s${i}"${s.title ? "" : " hidden"}>${esc(s.title || "Section " + (i + 1))}</a>`).join("")}</nav>` : "";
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

function toggleSection(link) {
  const body = link.closest(".codes");
  if (!body || body.classList.contains("cd-single")) return;
  const section = $(link.hash.slice(1)).closest(".cd-sec");
  section.hidden = !section.hidden;
  markHidden(link, section.hidden);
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
  const sections = [...pages.children];
  const links = [...body.querySelectorAll(".cd-toc a")];
  // Shortcut order is independent of the file positions used for hiding and selection.
  const nav = body.querySelector(".cd-toc");
  links.forEach((link, i) => { link.dataset.section = i; });
  const arrange = ids => nav.replaceChildren(...ids.map(i => links[i]));
  const order = savedOrder("codesOrder", links.keys());
  arrange(order);
  $("codesOrder").hidden = false;
  $("codesOrder").onclick = () => orderSheet("Code shortcuts", order, i => links[i].textContent, next => {
    pref.set("codesOrder", next);
    arrange(next);
  }, "Only the shortcuts move. The file stays unchanged.");
  const saved = pref.get("codesSection", 0);
  let current = Number.isInteger(saved) && sections[saved] ? saved : 0;

  function display() {
    body.classList.toggle("cd-single", mode.checked);
    const positions = pref.get("codesHidden", []);
    const hidden = new Set(Array.isArray(positions) ? positions : []);
    sections.forEach((section, i) => {
      section.hidden = mode.checked ? i !== current : hidden.has(i) && !!section.querySelector("h3");
      if (mode.checked) {
        links[i].classList.remove("cd-hidden");
        links[i].removeAttribute("title");
        links[i].removeAttribute("aria-expanded");
      } else markHidden(links[i], section.hidden);
      links[i].hidden = !mode.checked && !section.querySelector("h3");
      if (mode.checked && i === current) links[i].setAttribute("aria-current", "true");
      else links[i].removeAttribute("aria-current");
    });
    pages.scrollTop = body.scrollTop = 0;
    if (mode.checked) links[current].scrollIntoView({ block: "nearest" });
  }

  mode.checked = pref.get("codesSingle", false) === true;
  mode.onchange = () => {
    pref.set("codesSingle", mode.checked);
    display();
  };
  links.forEach((link, i) => {
    link.onclick = ev => {
      ev.preventDefault();
      if (!mode.checked && sections[i].hidden) return;
      current = i;
      pref.set("codesSection", i);
      if (mode.checked) display();
      else sections[i].querySelector("h3")?.scrollIntoView({ block: "start" });
    };
  });
  display();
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

function initCodes() {
  const el = document.createElement("div");
  el.id = "codesPanel";
  el.className = "overlay panel";
  el.hidden = true;
  el.innerHTML = `<div class="panel-head"><h2>Codes</h2><button type="button" id="codesOrder" class="small-key" hidden>REORDER</button><button class="icon-btn close" data-close="codesPanel" aria-label="Close">✕</button></div>
    <div class="panel-body codes"></div>`;
  document.body.append(el);
  panels.push("codesPanel");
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
  openPanel("codesPanel");
  body.scrollTop = 0;
  loadCodes();
}

export { initCodes, openCodes };
