import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { checkRecord, type SharedRun } from "../src/record.ts";
import { baseOf } from "../src/bases.ts";
import { type Issue, keep, plain, readRuns, recordIn, take } from "../src/runs.ts";
import {
  byModel,
  cardsOf,
  current,
  allBenches,
  command,
  engineColors,
  engineOf,
  group,
  trustOf,
  median,
  pick,
  sourceOf,
  versionOf,
} from "../site/list.js";

export const RECORD: SharedRun = {
  v: 1,
  test: 1,
  app: "0.1.21",
  at: "2026-12-21",
  model: {
    file: "Muse-Q4_K_M.gguf",
    size: 100,
    hash: "0123456789abcdef",
    title: "Muse",
    quant: "Q4_K_M",
    arch: "muse",
  },
  loras: [],
  vision: false,
  flags: { "-c": "32768", "-ts": "3,1" },
  env: {},
  leftOut: [],
  context: 32768,
  build: { number: 4242, commit: "abcdef1", backend: "Vulkan" },
  computer: {
    cards: [{ name: "AMD Radeon RX 7600 XT (RADV NAVI33)", mib: 16368 }],
    cpu: "A processor",
    ramGB: 32,
    os: "Linux 7.3 x64",
  },
  memory: { card: 12000, host: 500 },
  results: {
    read: { tokens: 5000, tps: 500 },
    write: { tokens: 400, tps: 40, kept: 60 },
    edit: { tokens: 900, tps: 80.5, kept: null },
  },
};
const form = (record: unknown) => `### Record\n\n\`\`\`json\n${JSON.stringify(record)}\n\`\`\`\n`;
const issue = (body: string, login = "someone", number = 7): Issue => ({ number, body, user: { login } });
const today = new Date("2026-12-21T12:00:00Z");
mkdirSync("node_modules/.cache", { recursive: true });
const folder = () => mkdtempSync("node_modules/.cache/runs-");

test("every run kept here is a right one", () => {
  readRuns("runs");
});

test("record.ts and benches.ts are llamatop's own (when both are checked out side by side)", (t) => {
  if (!existsSync("../llamatop/src/benches.ts")) return t.skip("no llamatop beside");
  for (const file of ["src/record.ts", "src/benches.ts"])
    assert.equal(readFileSync(file, "utf8"), readFileSync(`../llamatop/${file}`, "utf8"), file);
});

test("a form's run is kept, with who sent it; the same again is refused", () => {
  const dir = folder();
  const kept = take(issue(form(RECORD)), dir, today);
  assert.match(kept.id, /^[0-9a-f]{12}$/);
  assert.deepEqual(readRuns(dir), [{ id: kept.id, by: "someone", issue: 7, ...RECORD }]);
  assert.throws(() => take(issue(form(RECORD)), dir, today), /already/);
  // someone else's of the same is another measuring
  take(issue(form(RECORD), "another"), dir, today);
  assert.equal(readRuns(dir).length, 2);
});

test("what isn't a run is refused, and nothing is written", () => {
  const dir = folder();
  const refused = (body: string, why: RegExp, login?: string) =>
    assert.throws(() => take(issue(body, login), dir, today), why);
  refused("hello", /no record/);
  refused("```json\n{ nope }\n```", /isn't whole/);
  refused(form({ ...RECORD, flags: { "--host": "0.0.0.0" } }), /--host/);
  refused(form({ ...RECORD, id: "../../x" }), /"id" has no place/);
  refused(form({ ...RECORD, at: "2027-01-01" }), /hasn't come/);
  refused(form(RECORD), /people/, "../x");
  refused("x".repeat(70_000), /too long/);
  assert.deepEqual(readRuns(dir), []);
});

test("the record is found with or without its block", () => {
  assert.deepEqual(checkRecord(recordIn(form(RECORD))), RECORD);
  assert.deepEqual(checkRecord(recordIn(JSON.stringify(RECORD, null, 2))), RECORD);
  assert.deepEqual(checkRecord(recordIn(form(RECORD).replaceAll("\n", "\r\n"))), RECORD);
});

const kept = (id: string, change: (r: any) => void = () => {}, by = "someone") => {
  const r = structuredClone({ id, by, issue: 1, ...RECORD });
  change(r);
  return r;
};

test("the list: the same settings on the same card are one line, at the middle; far ones are marked", () => {
  const tps = (n: number) => (r: any) => (r.results.write.tps = n);
  const groups = group([
    kept("a", tps(40)),
    kept("b", tps(42), "two"),
    kept("c", tps(10), "three"),
    kept("d", (r) => (r.flags["-ctk"] = "q8_0")),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].write, 40);
  assert.equal(groups[0].people, 3);
  assert.deepEqual([...groups[0].odd], ["c"]);
  assert.equal(median([4, 1]), 2.5);
});

test("the search: every word, a card, a memory, and the order", () => {
  const groups = group([
    kept("a"),
    kept("b", (r) => {
      r.model.file = "Qwen4-IQ3.gguf";
      r.model.hash = "f".repeat(16);
      r.model.title = "Qwen4";
      r.model.arch = "qwen4";
      r.memory.card = 20000;
      r.results.write.tps = 90;
      r.results.edit.tps = 50;
      r.computer.cards = [
        { name: "NVIDIA GeForce RTX 4090", mib: 24564 },
        { name: "NVIDIA GeForce RTX 4090", mib: 24564 },
      ];
    }),
  ]);
  const ids = (o: object) => pick(groups, o).map((g: any) => g.run.id);
  assert.deepEqual(ids({}), ["b", "a"]);
  assert.deepEqual(ids({ sort: "edit" }), ["a", "b"]);
  assert.deepEqual(ids({ q: "MUSE vulkan 7600" }), ["a"]);
  assert.deepEqual(ids({ q: "muse nvidia" }), []);
  assert.deepEqual(ids({ memory: 16 }), ["a"]);
  assert.deepEqual(ids({ card: "NVIDIA GeForce RTX 4090" }), ["b"]);
  assert.deepEqual(cardsOf(groups[1].run), ["2× NVIDIA GeForce RTX 4090"]);
  assert.equal(ids({ sort: "constructor" }).length, 2);
});

test("by model: every quant of it, whoever made it, then by card; a file from nowhere goes by its name", () => {
  const as = (base: string | undefined, repo: string, quant: string, write: number) => (r: any) => {
    r.base = base;
    if (repo) r.model.repo = repo;
    r.model.hash = quant.padEnd(16, "0");
    r.model.quant = quant;
    r.results.write.tps = write;
  };
  const list = pick(
    group([
      kept("a", as("meta/Muse", "one/Muse-GGUF", "Q3", 30)),
      kept("b", as("meta/Muse", "two/Muse-GGUF", "Q4", 40)),
      kept("c", as(undefined, "", "Q5", 20)), // its title is Muse
      kept("d", (r) => {
        as("meta/Muse", "one/Muse-GGUF", "Q3", 90)(r);
        r.computer.cards[0].name = "NVIDIA GeForce RTX 4090";
      }),
      kept("e", (r) => {
        as(undefined, "", "Q8", 10)(r);
        r.model.title = "Something else";
      }),
    ]),
  );
  const models = byModel(list);
  assert.deepEqual(
    models.map((m: any) => [m.name, m.by, m.sections.map((s: any) => [s.card, s.lines.map((x: any) => x.run.id)])]),
    [
      ["Muse", "meta", [["NVIDIA GeForce RTX 4090", ["d"]], ["AMD Radeon RX 7600 XT", ["b", "a", "c"]]]],
      ["Something else", "", [["AMD Radeon RX 7600 XT", ["e"]]]],
    ],
  );
  // one longest bar for the model, so its cards compare
  assert.equal(models[0].most.write, 90);
});

test("a run on a busy computer: marked, and it counts only when there's nothing better", () => {
  const as = (busy: number | undefined, write: number) => (r: any) => {
    if (busy !== undefined) r.busy = busy;
    r.results.write.tps = write;
  };
  const line = (...runs: any[]) => {
    const [g] = group(runs);
    assert.equal(trustOf(g.run), g.trust); // the one whose settings and build are shown
    return [g.trust, g.write, g.runs.length];
  };
  const clean = kept("a", as(3, 40));
  const busy = kept("b", as(40, 20));
  const unchecked = kept("c", as(undefined, 30));
  assert.deepEqual(line(clean, busy, unchecked), ["clean", 40, 3]);
  assert.deepEqual(line(busy, unchecked), ["unchecked", 30, 2]);
  assert.deepEqual(line(busy), ["busy", 20, 1]);
});

test("a setup shows its newest bench's runs, and one with only an older bench stays, after the others; or one bench's", () => {
  const as = (test: number, edit: number) => (r: any) => {
    r.test = test;
    r.results.edit.tps = edit;
  };
  const shown = current([kept("a", as(1, 200)), kept("b", as(2, 90)), kept("c", as(2, 60))]);
  assert.deepEqual(shown.map((r: any) => r.id), ["b", "c"]);
  assert.deepEqual(group(shown).map((g: any) => g.edit), [75]); // the same settings: one line
  assert.deepEqual(current([]), []);
  const other = kept("d", (r) => {
    as(1, 300)(r);
    r.flags["-c"] = "4096";
  });
  const all = current([other, kept("a", as(1, 200)), kept("b", as(2, 90))]);
  assert.deepEqual(all.map((r: any) => r.id), ["d", "b"]);
  assert.deepEqual(allBenches([other, kept("b", as(2, 90)), kept("a", as(1, 200))]), [2, 1]);
  const records = [other, kept("a", as(1, 200)), kept("b", as(2, 90))];
  assert.deepEqual(current(records, 1).map((r: any) => r.id), ["d", "a"]); // one asked for: replaced ones too
  assert.deepEqual(pick(group(all), { q: "bench v1" }).map((g: any) => g.run.id), ["d"]);
  assert.deepEqual(byModel(group(all))[0].sections[0].lines.map((g: any) => g.run.id), ["b", "d"]);
  assert.deepEqual(pick(group(all), { sort: "edit" }).map((g: any) => g.run.id), ["b", "d"]);
});

test("a LoRA or not: a choice of its own", () => {
  const groups = group([
    kept("a"),
    kept("b", (r) => (r.loras = [{ file: "l.gguf", size: 1, hash: "1".repeat(16) }])),
  ]);
  const ids = (lora: string) => pick(groups, { lora }).map((g: any) => g.run.id);
  assert.deepEqual([ids("with"), ids("without"), ids("").length], [["b"], ["a"], 2]);
});

test("the engine: its exact build, linked when it's public; its colour stays when others come", () => {
  const run = (id: string, n: number, build: object) =>
    kept(id, (r) => {
      r.issue = n;
      Object.assign(r.build, build);
    });
  const a = run("a", 1, {});
  const b = run("b", 2, { repo: "zed/llama.cpp" });
  const c = run("c", 3, { repo: "ann/valinor", tag: "v1.1.1", runtime: "ROCm 10.2.0", backend: "ROCm" });
  assert.equal(versionOf(a), "abcdef1");
  assert.equal(sourceOf(a), "");
  assert.equal(versionOf(c), "v1.1.1");
  assert.equal(sourceOf(c), "https://github.com/ann/valinor/commit/abcdef1");
  assert.equal(engineOf(c), "ann/valinor (ROCm)");
  const before = engineColors([b, a]);
  const after = engineColors([c, b, a]);
  assert.deepEqual([before.get(engineOf(a)), before.get(engineOf(b))], [0, 1]);
  assert.deepEqual([after.get(engineOf(b)), after.get(engineOf(c))], [1, 2]);
  const many = Array.from({ length: 8 }, (_, i) => run(`m${i}`, i, { repo: `o${i}/llama.cpp` }));
  assert.deepEqual([...engineColors(many).values()], [1, 2, 3, 4, 5, 0, 0, 0]);
  // an old ROCm is another line
  const old = structuredClone(c);
  old.build.runtime = "ROCm 7.2.0";
  assert.equal(group([c, old]).length, 2);
});

test("the model a repository's files are a version of, as Hugging Face says", async () => {
  const says = (base_model: unknown) => async () => ({ cardData: { base_model } });
  assert.equal(await baseOf("a/M-GGUF", says(["meta/M"])), "meta/M");
  assert.equal(await baseOf("a/M-GGUF", says("meta/M")), "meta/M");
  assert.equal(await baseOf("a/M-GGUF", says(["x/1", "y/2"])), "a/M-GGUF"); // a merge
  assert.equal(await baseOf("a/M-GGUF", says(undefined)), "a/M-GGUF");
  assert.equal(await baseOf("a/M-GGUF", says("<b>")), "a/M-GGUF");
  assert.equal(await baseOf(undefined, says("meta/M")), undefined);
  assert.equal(
    await baseOf("a/M-GGUF", async () => {
      throw new Error("no answer");
    }),
    undefined,
  );
});

test("a run's own page is one an older llamatop reads: without what it doesn't know", () => {
  const dir = folder();
  const full = kept("0123456789ab", (r) => {
    r.base = "meta/Muse";
    r.busy = 2;
    Object.assign(r.build, { repo: "ann/valinor", tag: "v1.1.1", runtime: "ROCm 10.2.0" });
  });
  keep(full, dir);
  assert.deepEqual(readRuns(dir), [full]);
  const { id, by, issue, ...record } = plain(full);
  assert.deepEqual(record.build, { ...RECORD.build, repo: "ann/valinor" });
  assert.deepEqual(Object.keys(record).sort(), Object.keys(RECORD).sort());
});

test("the page loads its script and style, and has every element the script looks for", () => {
  const page = readFileSync("site/index.html", "utf8");
  for (const [, file] of page.matchAll(/(?:src|href)="([\w.]+)"/g)) assert.ok(existsSync(`site/${file}`), file);
  assert.match(page, /<script type="module" src="app\.js">/);
  for (const [, id] of readFileSync("site/app.js", "utf8").matchAll(/\$\("(\w+)"\)/g))
    assert.ok(page.includes(`id="${id}"`), id);
});

test("a run as a command, its files by name", () => {
  const r = kept("a", (x) => {
    x.draft = { ...RECORD.model, file: "my draft.gguf" };
    x.flags["--mlock"] = "";
    x.env.GGML_VK_RM_KQ = "4";
  });
  assert.equal(
    command(r),
    "GGML_VK_RM_KQ=4 llama-server -m Muse-Q4_K_M.gguf -md 'my draft.gguf' -c 32768 -ts 3,1 --mlock",
  );
});
