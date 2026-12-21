import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { checkRecord, type SharedRun } from "../src/record.ts";
import { type Issue, readRuns, recordIn, take } from "../src/runs.ts";
import { cardsOf, command, group, median, pick } from "../site/list.js";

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

test("record.ts is llamatop's own (when both are checked out side by side)", (t) => {
  const theirs = "../llamatop/src/record.ts";
  if (!existsSync(theirs)) return t.skip("no llamatop beside");
  assert.equal(readFileSync("src/record.ts", "utf8"), readFileSync(theirs, "utf8"));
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
