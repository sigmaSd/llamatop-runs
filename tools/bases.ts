// Fills in the model of the runs that don't have it yet (src/bases.ts): Hugging Face didn't answer when they came.
//   node tools/bases.ts

import { baseOf } from "../src/bases.ts";
import { keep, readRuns } from "../src/runs.ts";

for (const r of readRuns("runs")) {
  if (r.base) continue;
  const base = await baseOf(r.model.repo);
  if (base) keep({ ...r, base }, "runs");
  console.log(`${r.id} ${r.model.file}: ${base ?? "not known"}`);
}
