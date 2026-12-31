// The site as it's published: site/ as it is, every run in one file for the page (all.json), what
// each bench measures (benches.json), and what llamatop reads: every
// run (index.json), and each on its own (runs/<id>.json, when a run's link is pasted in it). Those two stay as an older
// llamatop knows them (plain): it skips a run with a field it doesn't know, so its list would be empty.  node tools/build.ts → dist/

import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { BENCHES } from "../src/benches.ts";
import { plain, readRuns } from "../src/runs.ts";

const runs = readRuns("runs");
rmSync("dist", { recursive: true, force: true });
cpSync("site", "dist", { recursive: true });
// GitHub Pages lets browsers keep a file for ten minutes: a new version gets a new address, so the page never runs an
// old script beside a new one
const files = ["list.js", "app.js", "style.css"];
const hash = createHash("sha256");
for (const f of files) hash.update(readFileSync(`site/${f}`));
const version = hash.digest("hex").slice(0, 8);
for (const page of ["index.html", "app.js"]) {
  let text = readFileSync(`dist/${page}`, "utf8");
  for (const f of files) text = text.replace(new RegExp(`(["/])${f.replace(".", "\\.")}"`, "g"), `$1${f}?v=${version}"`);
  writeFileSync(`dist/${page}`, text);
}
mkdirSync("dist/runs");
for (const r of runs) writeFileSync(`dist/runs/${r.id}.json`, JSON.stringify(plain(r)));
writeFileSync("dist/index.json", JSON.stringify(runs.map(plain)));
writeFileSync("dist/all.json", JSON.stringify(runs));
writeFileSync("dist/benches.json", JSON.stringify(BENCHES));
console.log(`dist/: ${runs.length} runs`);
