// The page: reads all.json and benches.json (src/benches.ts), and shows the lines list.js works out. What's in a record was written by a stranger: it
// only ever becomes text (textContent), never markup. The search is in the address (?q=…&card=…), and an open run in its
// end (#run=<id>), so both can be sent to someone.

import {
  allBenches,
  allCards,
  benchName,
  byModel,
  cardsOf,
  command,
  engineColors,
  engineOf,
  group,
  makerOf,
  modelName,
  pick,
  sourceOf,
  trustOf,
  versionOf,
} from "./list.js";

const $ = (id) => document.getElementById(id);
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
const link = (href, text) => h("a", { href, rel: "noopener" }, text);
const gb = (mib) => `${(mib / 1024).toFixed(1)} GB`;

let records = [];
let colors = new Map();
let open = "";

const fields = ["q", "card", "memory", "lora", "bench", "sort", "view"];
function asked() {
  return {
    q: $("q").value,
    card: $("card").value,
    memory: Number($("memory").value),
    lora: $("lora").value,
    sort: $("sort").value,
  };
}
/** The bench shown, and the lines asked for, all measured with it. */
const bench = () => Number($("bench").value);
const lines = () => pick(group(records.filter((r) => r.test === bench())), asked());
function keepAddress() {
  const p = new URLSearchParams();
  for (const f of fields) if ($(f).selectedIndex !== 0 && $(f).value) p.set(f, $(f).value);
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

/** The exact build, linked to its code when that's public. */
function build(r) {
  const { tag, commit } = r.build;
  const name = tag ? `${tag} (${commit.slice(0, 9)})` : versionOf(r);
  return sourceOf(r) ? link(sourceOf(r), name) : name;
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
    build(r),
    r.build.runtime ? `, ${r.build.runtime}` : "",
    " · ",
    link(`https://github.com/sigmaSd/llamatop-runs/issues/${r.issue}`, `#${r.issue}`),
    trustOf(r) === "busy" ? h("em", {}, ` · not a clean run: other programs used ${r.busy}% of the processor`) : null,
    trustOf(r) === "unchecked" ? " · not checked for other programs" : null,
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
      row("Speed test", benchLink(r.test)),
      row("Context", `${r.context.toLocaleString("en-US")} tokens`),
      row("Memory", `${gb(r.memory.card)} on the card, ${gb(r.memory.host)} in the computer's`),
      r.vision ? row(
            "Pictures",
            r.vision === "other card"
              ? "yes, its vision model on another card (llamatop picks one here, or -mmdev)"
              : "yes, its vision model was loaded too",
          ) : [],
      row(
        "Engine",
        r.build.repo ? link(`https://github.com/${r.build.repo}`, r.build.repo) : "of unknown source",
        " ",
        build(r),
        ` · ${r.build.runtime ?? r.build.backend}`,
      ),
      r.leftOut.length ? row("Not shared", `${r.leftOut.join(", ")}: without it, the speed may differ`) : [],
    ),
    h("h3", {}, g.people > 1 ? `Measured by ${g.people} people` : "Measured by"),
    h("ul", {}, g.runs.map((x) => measured(x, g.odd.has(x.id)))),
  );
}

/** What tells two lines of the same model apart. */
function extrasOf(r) {
  const kv = r.flags["-ctk"];
  return [
    `${Math.round(r.context / 1024)}k context`,
    kv && kv !== "f16" ? `${kv} cache` : "",
    r.draft ? "drafter" : "",
    r.flags["--spec-type"]?.includes("draft-mtp") ? "MTP" : "",
    r.flags["--spec-type"]?.includes("ngram") ? "repeats" : "",
    r.loras.length ? "LoRA" : "",
    r.vision ? "vision" : "",
  ].filter(Boolean);
}

/** Its engine's colour: the bars', and the dot's beside the engine's name. */
const colorOf = (r) => `c${colors.get(engineOf(r)) ?? 0}`;

/** A bench's name, that goes to what it measures. Not a link: the address keeps the open run. */
const benchLink = (version) =>
  h("button", { type: "button", class: "bench", title: "What it measures", onclick: () => $("benches").scrollIntoView({ behavior: "smooth" }) }, benchName(version));

/** What each bench measures. */
function describe(b) {
  return h(
    "div",
    { class: "version" },
    h("h3", {}, benchName(b.version), h("small", {}, ` since llamatop ${b.since}, ${b.date}`)),
    h("p", {}, b.why),
    h("dl", {}, row("Reads", b.read), row("Writes", b.write), row("Rewrites", b.edit)),
    h("p", {}, link(`https://github.com/sigmaSd/llamatop/blob/v${b.since}/src/bench.ts`, "Its exact code")),
  );
}

/** What's said of a line whose figures may be off. */
const doubt = (g) =>
  g.trust === "busy"
    ? h("em", {}, "Not a clean run: the computer was busy")
    : g.trust === "unchecked"
      ? "Not checked for other programs"
      : null;

const isOpen = (g) => g.runs.some((x) => x.id === open);
const toggle = (g) => () => {
  open = isOpen(g) ? "" : g.run.id;
  keepAddress();
  show();
};

const PARTS = [
  ["read", "Reads"],
  ["write", "Writes"],
  ["edit", "Rewrites a file"],
];

/** One speed as a bar, `most` being the longest one of its model. The width is set by script: the page allows no inline
 * styles. */
function bar(g, part, what, most) {
  const fill = h("i", { class: colorOf(g.run) });
  fill.style.width = `${(g[part] / most) * 100}%`;
  return h(
    "span",
    { class: "bar" },
    h("small", {}, what),
    h("span", { class: "track" }, h("span", {}, fill), h("b", {}, g[part].toLocaleString("en-US"))),
  );
}

/** A model, and its setups on each card. */
function model(m) {
  return h(
    "article",
    {},
    h("h2", {}, m.name, m.by ? h("small", {}, ` by ${m.by}`) : null),
    m.sections.map(({ card, lines }) => [
      h("div", { class: "head" }, h("h3", {}, card), PARTS.map(([, what]) => h("small", {}, what))),
      lines.map((g) => {
        const r = g.run;
        const others = new Set(g.runs.map(versionOf)).size - 1;
        return h(
          "div",
          { class: isOpen(g) ? "setup open" : "setup", "data-run": r.id },
          h(
            "div",
            { class: "row" },
            h(
              "div",
              { class: "what" },
              h(
                "button",
                { type: "button", "aria-expanded": String(isOpen(g)), onclick: toggle(g) },
                h("b", {}, r.model.quant || modelName(r)),
                makerOf(r) ? ` · ${makerOf(r)}` : "",
              ),
              h(
                "small",
                {},
                h("i", { class: `dot ${colorOf(r)}` }),
                h("span", { class: "engine" }, r.build.repo ?? "Unknown source"),
                " ",
                build(r),
                others ? ` and ${others} other ${others > 1 ? "builds" : "build"}` : "",
                ` · ${r.build.runtime ?? r.build.backend}`,
              ),
              h("small", {}, extrasOf(r).join(" · ")),
              doubt(g) ? h("small", {}, doubt(g)) : null,
            ),
            PARTS.map(([part, what]) => bar(g, part, what, m.most[part])),
          ),
          isOpen(g) ? details(g) : null,
        );
      }),
    ]),
  );
}

function line(g) {
  const r = g.run;
  const mine = isOpen(g);
  return h(
    "li",
    { class: mine ? "open" : undefined, "data-run": r.id },
    h(
      "button",
      {
        type: "button",
        class: "line",
        "aria-expanded": String(mine),
        onclick: toggle(g),
      },
      h(
        "span",
        { class: "what" },
        h("b", {}, modelName(r)),
        h("small", {}, [cardsOf(r).join(" + "), engineOf(r), versionOf(r), ...extrasOf(r), g.trust === "busy" ? "not a clean run" : ""].filter(Boolean).join(" · ")),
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
  const list = lines();
  const models = $("view").value === "list" ? null : byModel(list);
  $("count").replaceChildren(
    ...(records.length ? [benchLink(bench()), ": "] : []),
    list.length
      ? `${models ? `${models.length} ${models.length > 1 ? "models" : "model"}, ` : ""}${list.length} ${list.length > 1 ? "setups" : "setup"}${models ? ". Tokens a second: longer is faster." : ""}`
      : records.length
        ? "nothing measured like that yet. Fewer words, another card or an older bench?"
        : "No runs yet.",
  );
  $("models").replaceChildren(...(models ?? []).map(model));
  $("list").replaceChildren(...(models ? [] : list.map(line)));
}

function openFromAddress(scroll) {
  open = /^#run=([0-9a-f]{12})$/.exec(location.hash)?.[1] ?? "";
  // a link to a run shows it with its bench, whatever the search was
  const run = records.find((r) => r.id === open);
  if (run) $("bench").value = String(run.test);
  if (run && !lines().some(isOpen)) for (const f of ["q", "card", "memory", "lora"]) $(f).value = "";
  show();
  if (open && scroll) document.querySelector("li.open, .setup.open")?.scrollIntoView({ block: "center" });
}

try {
  const [runs, benches] = await Promise.all(
    ["all.json", "benches.json"].map(async (file) => {
      const answer = await fetch(file, { cache: "no-cache" });
      if (!answer.ok) throw new Error(`the site answered ${answer.status}`);
      return answer.json();
    }),
  );
  records = runs;
  $("versions").replaceChildren(...benches.toReversed().map(describe));
  colors = engineColors(records);
  $("card").append(...allCards(records).map((c) => h("option", { value: c }, c)));
  $("bench").append(
    ...allBenches(records).map((v) => {
      const n = group(records.filter((r) => r.test === v)).length;
      return h("option", { value: v }, `V${v} (${n} ${n > 1 ? "setups" : "setup"})`);
    }),
  );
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
