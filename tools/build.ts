// The site as it's published: site/ as it is, every run in one file for the list (index.json), and each on its own
// (runs/<id>.json, which llamatop reads when a run's link is pasted in it).  node tools/build.ts → dist/

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { readRuns } from "../src/runs.ts";

const runs = readRuns("runs");
rmSync("dist", { recursive: true, force: true });
cpSync("site", "dist", { recursive: true });
mkdirSync("dist/runs");
for (const r of runs) writeFileSync(`dist/runs/${r.id}.json`, JSON.stringify(r));
writeFileSync("dist/index.json", JSON.stringify(runs));
console.log(`dist/: ${runs.length} runs`);
