// What the list shows, worked out from the records (no page in here: tests/list.test.ts). Runs with the same model,
// settings and cards are one line: the middle of their figures, and how many people measured it.

/** "AMD Radeon RX 7600 XT (RADV NAVI33)" → "AMD Radeon RX 7600 XT"; the driver's part stays in the details. */
export const cardName = (name) => name.replace(/\s*\(.*$/, "").replace(/\(TM\)|\(R\)/gi, "").trim();
export const cardsOf = (r) => {
  const names = r.computer.cards.map((c) => cardName(c.name));
  const different = [...new Set(names)];
  return different.length
    ? different.map((n) => {
        const count = names.filter((x) => x === n).length;
        return count > 1 ? `${count}× ${n}` : n;
      })
    : [`${r.computer.cpu || "Processor"} (no card)`];
};

export const modelName = (r) => r.model.file.replace(/(-\d{5}-of-\d{5})?\.gguf$/i, "");

export function median(values) {
  const v = [...values].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}
const tidy = (n) => (n < 10 ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10);

const sorted = (o) => Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1));
/** What makes two runs the same: not the build's commit or the computer around the card, which are in the details. What it
 * computes with is: the same build is several times slower on an old ROCm. */
const keyOf = (r) =>
  JSON.stringify([
    r.model.hash,
    r.draft?.hash ?? "",
    r.loras.map((l) => l.hash),
    r.vision,
    sorted(r.flags),
    sorted(r.env),
    r.build.backend,
    r.build.repo ?? "",
    r.build.runtime ?? "",
    cardsOf(r),
  ]);

/** How far a run's figures can be trusted: "clean"; "unchecked", from a llamatop that didn't look at what else the
 * computer did; "busy", other programs used much of it meanwhile (llamatop's src/busy.ts BUSY): too low, maybe. */
export const trustOf = (r) => (r.busy === undefined ? "unchecked" : r.busy >= 15 ? "busy" : "clean");
const TRUST = ["clean", "unchecked", "busy"];

/** The exact build: its tag, else its commit. */
export const versionOf = (r) => r.build.tag ?? (r.build.commit.slice(0, 9) || "unknown build");
/** Where that build's code is; "" when nobody can get it. */
export const sourceOf = (r) =>
  r.build.repo && r.build.commit ? `https://github.com/${r.build.repo}/commit/${r.build.commit}` : "";
/** The program that ran it, by its repository, and what it computes with. */
export const engineOf = (r) =>
  `${r.build.repo === "ggml-org/llama.cpp" ? "llama.cpp" : (r.build.repo ?? "Unknown source")} (${r.build.backend})`;
/** The engines with a colour of their own, 1 to 5, in the order they first came: a new one changes nobody's. Those
 * after, and builds of unknown source, share the grey (0). */
export function engineColors(records) {
  const colors = new Map();
  for (const r of [...records].sort((a, b) => a.issue - b.issue)) {
    const e = engineOf(r);
    if (!colors.has(e)) colors.set(e, r.build.repo ? Math.max(0, ...colors.values()) + 1 : 0);
  }
  for (const [e, n] of colors) if (n > 5) colors.set(e, 0);
  return colors;
}

/** Who made the file: its repository's owner. */
export const makerOf = (r) => r.model.repo?.split("/")[0] ?? "";

const bare = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** What a version of the test is called, as in llamatop (src/benches.ts). */
export const benchName = (version) => `Bench V${version}`;
/** The benches runs were measured with, newest first, for the filter. */
export const allBenches = (records) => [...new Set(records.map((r) => r.test))].sort((a, b) => b - a);
/** The runs the page shows: every one measured with `bench`; with none asked, a setup's from the newest bench it was
 * measured with. */
export const current = (records, bench = 0) => {
  if (bench) return records.filter((r) => r.test === bench);
  const newest = new Map();
  for (const r of records) newest.set(keyOf(r), Math.max(newest.get(keyOf(r)) ?? 0, r.test));
  return records.filter((r) => r.test === newest.get(keyOf(r)));
};

/** The lines by model, whatever the quant and whoever made it, then by card, the newest bench first; otherwise the
 * order they come in is kept. One whose model isn't known (a file from nowhere) goes by its title, with the
 * model of that name if there's one. */
export function byModel(groups) {
  const names = new Map(groups.flatMap((g) => (g.run.base ? [[bare(g.run.base.split("/")[1]), g.run.base]] : [])));
  const models = new Map();
  for (const g of groups) {
    const base = g.run.base ?? names.get(bare(g.run.model.title));
    const key = base ?? g.run.model.title;
    if (!models.has(key)) {
      const [by, name] = base ? base.split("/") : ["", g.run.model.title || modelName(g.run)];
      models.set(key, { name, by, sections: new Map() });
    }
    const m = models.get(key);
    const card = cardsOf(g.run).join(" + ");
    if (!m.sections.has(card)) m.sections.set(card, { card, lines: [] });
    m.sections.get(card).lines.push(g);
  }
  return [...models.values()].map(({ sections, ...m }) => {
    const list = [...sections.values()];
    for (const s of list) s.lines.sort((a, b) => b.run.test - a.run.test);
    const longest = (part) => Math.max(...list.flatMap((s) => s.lines.map((g) => g[part])));
    return { ...m, sections: list, most: { read: longest("read"), write: longest("write"), edit: longest("edit") } };
  });
}

/** The lines: each with its runs, newest first, and the middle of the figures of those to be trusted the most: a clean
 * run isn't pulled down by one on a busy computer. */
export function group(records) {
  const groups = new Map();
  for (const r of records) {
    const key = keyOf(r);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()].map((runs) => {
    runs.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.issue - a.issue));
    const trust = TRUST.find((t) => runs.some((r) => trustOf(r) === t));
    const counted = runs.filter((r) => trustOf(r) === trust);
    const mid = (part) => tidy(median(counted.map((r) => r.results[part].tps)));
    const write = mid("write");
    return {
      run: counted[0],
      runs,
      trust,
      write,
      edit: mid("edit"),
      read: mid("read"),
      memory: Math.round(median(runs.map((r) => r.memory.card))),
      people: new Set(runs.map((r) => r.by)).size,
      // far from what others got with the very same settings: something else was going on
      odd: new Set(
        runs.length < 3
          ? []
          : runs.filter((r) => Math.abs(r.results.write.tps - write) > 0.3 * write).map((r) => r.id),
      ),
    };
  });
}

const text = (g) => {
  const r = g.run;
  return [
    r.model.file,
    r.model.title,
    r.model.quant,
    r.model.arch,
    r.model.repo ?? "",
    r.base ?? "",
    r.draft?.file ?? "",
    ...r.loras.map((l) => l.file),
    r.vision ? "vision" : "",
    benchName(r.test),
    ...cardsOf(r),
    ...g.runs.flatMap((x) => [x.by, x.computer.cpu, x.computer.os, ...x.computer.cards.map((c) => c.name)]),
    r.build.backend,
    r.build.repo ?? "",
    r.build.runtime ?? "",
    ...g.runs.flatMap((x) => [x.build.commit, x.build.tag ?? ""]),
    ...Object.entries(r.flags).map(([f, v]) => `${f} ${v}`),
  ]
    .join("\n")
    .toLowerCase();
};

const SORTS = {
  write: (a, b) => b.write - a.write,
  edit: (a, b) => b.edit - a.edit,
  read: (a, b) => b.read - a.read,
  new: (a, b) => (a.run.at < b.run.at ? 1 : a.run.at > b.run.at ? -1 : b.run.issue - a.run.issue),
};

/** The lines that have every word of `q`, on `card`, taking at most `memory` GB of card memory, with a LoRA ("with"),
 * without ("without") or either, sorted: by speed, the newest bench first, since two benches don't compare. */
export function pick(groups, { q = "", card = "", memory = 0, lora = "", sort = "write" } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return groups
    .filter((g) => {
      if (card && !cardsOf(g.run).some((c) => c.replace(/^\d+× /, "") === card)) return false;
      if (memory && g.memory > memory * 1024) return false;
      if (lora && (lora === "with") !== g.run.loras.length > 0) return false;
      const t = words.length ? text(g) : "";
      return words.every((w) => t.includes(w));
    })
    .sort(SORTS[Object.hasOwn(SORTS, sort) ? sort : "write"])
    .sort((a, b) => (sort === "new" ? 0 : b.run.test - a.run.test));
}

/** Every card in the records, for the filter. */
export const allCards = (records) =>
  [...new Set(records.flatMap((r) => r.computer.cards.map((c) => cardName(c.name))))].sort();

const quote = (a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replaceAll("'", `'\\''`)}'`);
/** The run as a command, its files by name. */
export function command(r) {
  const args = ["-m", r.model.file];
  if (r.draft) args.push("-md", r.draft.file);
  for (const l of r.loras) args.push("--lora", l.file);
  for (const [f, v] of Object.entries(r.flags)) args.push(f, ...(v ? [v] : []));
  return [...Object.entries(r.env).map(([k, v]) => `${k}=${v}`), "llama-server", ...args.map(quote)].join(" ");
}
