// The page: reads index.json, and shows the lines list.js works out. What's in a record was written by a stranger: it
// only ever becomes text (textContent), never markup. The search is in the address (?q=…&card=…), and an open run in its
// end (#run=<id>), so both can be sent to someone.

import { allCards, cardsOf, command, group, modelName, pick } from "./list.js";

const $ = (id) => document.getElementById(id);
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
const link = (href, text) => h("a", { href, rel: "noopener" }, text);
const gb = (mib) => `${(mib / 1024).toFixed(1)} GB`;

let groups = [];
let open = "";

const fields = ["q", "card", "memory", "sort"];
function asked() {
  return { q: $("q").value, card: $("card").value, memory: Number($("memory").value), sort: $("sort").value };
}
function keepAddress() {
  const p = new URLSearchParams();
  for (const f of fields) if ($(f).value && !(f === "sort" && $(f).value === "write")) p.set(f, $(f).value);
  const q = p.toString();
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${open ? `#run=${open}` : ""}`);
}

function figure(n, what) {
  return h("span", { class: "figure" }, h("b", {}, String(n)), h("small", {}, what));
}

function row(label, ...value) {
  return [h("dt", {}, label), h("dd", {}, ...value)];
}

function hub(f) {
  return f.repo ? [f.file, " · ", link(`https://huggingface.co/${f.repo}`, f.repo)] : [f.file];
}

/** One person's measuring of a line. */
function measured(r, odd) {
  const { read, write, edit } = r.results;
  const kept = (x) => (x.kept === null ? "" : ` (${x.kept}% of guesses kept)`);
  return h(
    "li",
    {},
    link(`https://github.com/${r.by}`, r.by),
    ` · ${r.at} · writes ${write.tps}${kept(write)}, rewrites ${edit.tps}${kept(edit)}, reads ${read.tps} tok/s · `,
    `${r.computer.cards.map((c) => c.name).join(" + ") || "no card"} · ${r.computer.cpu}, ${r.computer.ramGB} GB · ${r.computer.os} · `,
    // a build whose commit is on no known repository has nowhere to link to
    r.build.repo && r.build.commit
      ? link(`https://github.com/${r.build.repo}/commit/${r.build.commit}`, `build ${r.build.number} (${r.build.commit.slice(0, 9)})`)
      : `build ${r.build.number || "unknown"}`,
    " · ",
    link(`https://github.com/sigmaSd/llamatop-runs/issues/${r.issue}`, `#${r.issue}`),
    odd ? h("em", {}, " · far from the others") : null,
  );
}

function copier(text, label) {
  const b = h("button", { type: "button" }, label);
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = "Copied";
    } catch {
      b.textContent = "Could not copy";
    }
    setTimeout(() => (b.textContent = label), 1500);
  });
  return b;
}

function details(g) {
  const r = g.run;
  const page = `${location.origin}${location.pathname}#run=${r.id}`;
  return h(
    "div",
    { class: "details" },
    h("pre", {}, command(r)),
    h(
      "div",
      { class: "buttons" },
      copier(page, "Copy link for llamatop"),
      copier(command(r), "Copy command"),
      h("small", {}, "In llamatop: New, then paste the link under “From a shared run”."),
    ),
    h(
      "dl",
      {},
      row("Model", ...hub(r.model), ` · ${(r.model.size / 1e9).toFixed(2)} GB`),
      r.draft ? row("Guesses with", ...hub(r.draft)) : [],
      r.loras.map((l) => row("LoRA", ...hub(l))),
      row("Context", `${r.context.toLocaleString("en-US")} tokens`),
      row("Memory", `${gb(r.memory.card)} on the card, ${gb(r.memory.host)} in the computer's`),
      r.vision ? row(
            "Pictures",
            r.vision === "other card"
              ? "yes, its vision model on another card (llamatop picks one here, or -mmdev)"
              : "yes, its vision model was loaded too",
          ) : [],
      row("llama.cpp", `${r.build.backend}${r.build.repo ? ", " : ""}`, r.build.repo ? link(`https://github.com/${r.build.repo}`, r.build.repo) : ", from an unknown source"),
      r.leftOut.length ? row("Not shared", `${r.leftOut.join(", ")}: without it, the speed may differ`) : [],
    ),
    h("h3", {}, g.people > 1 ? `Measured by ${g.people} people` : "Measured by"),
    h("ul", {}, g.runs.map((x) => measured(x, g.odd.has(x.id)))),
  );
}

function line(g) {
  const r = g.run;
  const mine = g.runs.some((x) => x.id === open);
  // what tells two lines of the same model apart
  const kv = r.flags["-ctk"];
  const extras = [
    `${Math.round(r.context / 1024)}k context`,
    kv && kv !== "f16" ? `${kv} cache` : "",
    r.draft ? "drafter" : "",
    r.flags["--spec-type"]?.includes("draft-mtp") ? "MTP" : "",
    r.flags["--spec-type"]?.includes("ngram") ? "repeats" : "",
    r.loras.length ? "LoRA" : "",
    r.vision ? "vision" : "",
  ].filter(Boolean);
  return h(
    "li",
    { class: mine ? "open" : undefined, "data-run": r.id },
    h(
      "button",
      {
        type: "button",
        class: "line",
        "aria-expanded": String(mine),
        onclick: () => {
          open = mine ? "" : r.id;
          keepAddress();
          show();
        },
      },
      h(
        "span",
        { class: "what" },
        h("b", {}, modelName(r)),
        h("small", {}, [cardsOf(r).join(" + "), r.build.backend, ...extras].join(" · ")),
      ),
      figure(g.write, "writes tok/s"),
      figure(g.edit, "rewrites tok/s"),
      figure(g.read, "reads tok/s"),
      figure(g.memory ? gb(g.memory) : "none", "card memory"),
      figure(g.runs.length, g.runs.length > 1 ? "runs" : "run"),
    ),
    mine ? details(g) : null,
  );
}

function show() {
  const list = pick(groups, asked());
  $("count").textContent = list.length
    ? `${list.length} ${list.length > 1 ? "setups" : "setup"}`
    : groups.length
      ? "Nothing measured like that yet. Fewer words, or another card?"
      : "No runs yet.";
  $("list").replaceChildren(...list.map(line));
}

function openFromAddress(scroll) {
  open = /^#run=([0-9a-f]{12})$/.exec(location.hash)?.[1] ?? "";
  // a link to a run shows it whatever the search was
  if (open && !pick(groups, asked()).some((g) => g.runs.some((r) => r.id === open)))
    for (const f of ["q", "card", "memory"]) $(f).value = "";
  show();
  if (open && scroll) document.querySelector("li.open")?.scrollIntoView({ block: "center" });
}

try {
  const answer = await fetch("index.json", { cache: "no-cache" });
  if (!answer.ok) throw new Error(`the site answered ${answer.status}`);
  const records = await answer.json();
  groups = group(records);
  $("card").append(...allCards(records).map((c) => h("option", { value: c }, c)));
  const p = new URLSearchParams(location.search);
  for (const f of fields) {
    if (!p.has(f)) continue;
    $(f).value = p.get(f);
    if ($(f).value === "" && f !== "q") $(f).selectedIndex = 0; // a value the list doesn't have
  }
  openFromAddress(true);
} catch (e) {
  $("count").textContent = `Could not read the runs: ${e.message}`;
}
for (const f of fields)
  $(f).addEventListener("input", () => {
    open = "";
    keepAddress();
    show();
  });
$("search").addEventListener("submit", (e) => e.preventDefault());
addEventListener("hashchange", () => openFromAddress(true));
