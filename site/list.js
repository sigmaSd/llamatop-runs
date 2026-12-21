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
/** What makes two runs the same: not the build's number or the computer around the card, which are in the details. */
const keyOf = (r) =>
  JSON.stringify([
    r.test,
    r.model.hash,
    r.draft?.hash ?? "",
    r.loras.map((l) => l.hash),
    r.vision,
    sorted(r.flags),
    sorted(r.env),
    r.build.backend,
    r.build.repo ?? "",
    cardsOf(r),
  ]);

/** The lines: each with its runs, newest first, and the middle of their figures. */
export function group(records) {
  const groups = new Map();
  for (const r of records) {
    const key = keyOf(r);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()].map((runs) => {
    runs.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.issue - a.issue));
    const mid = (part) => tidy(median(runs.map((r) => r.results[part].tps)));
    const write = mid("write");
    return {
      run: runs[0],
      runs,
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
    r.draft?.file ?? "",
    ...r.loras.map((l) => l.file),
    r.vision ? "vision" : "",
    ...cardsOf(r),
    ...g.runs.flatMap((x) => [x.by, x.computer.cpu, x.computer.os, ...x.computer.cards.map((c) => c.name)]),
    r.build.backend,
    r.build.repo ?? "",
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

/** The lines that have every word of `q`, on `card`, taking at most `memory` GB of card memory, sorted. */
export function pick(groups, { q = "", card = "", memory = 0, sort = "write" } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return groups
    .filter((g) => {
      if (card && !cardsOf(g.run).some((c) => c.replace(/^\d+× /, "") === card)) return false;
      if (memory && g.memory > memory * 1024) return false;
      const t = words.length ? text(g) : "";
      return words.every((w) => t.includes(w));
    })
    .sort(SORTS[Object.hasOwn(SORTS, sort) ? sort : "write"]);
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
