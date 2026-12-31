- No dependencies and nothing to build but `node tools/build.ts`: Node 24 runs the TypeScript as is, the site is plain
  files. Check with `node --test tests/*.test.ts`.
- `src/record.ts` is llamatop's own file (github.com/sigmaSd/llamatop, src/record.ts): change it there, then copy it
  here. The test compares them when both are checked out side by side.
- A run's `base` (the model it's a quant of) is asked of Hugging Face by the bot (`src/bases.ts`), never taken from the
  record. `node tools/bases.ts` fills in those that are missing.
- A record's new optional field goes out of `plain()` (src/runs.ts) too: an older llamatop refuses a field it doesn't know.
- An issue is written by a stranger. Its text never goes into a workflow's `run:` line or a shell command, and a
  record's text only ever becomes text on the site (`textContent`), never markup.
- A new version of the speed test (llamatop's src/bench.ts `TEST`) doesn't compare with the old one: the site shows
  a setup's newest one only (site/list.js current), and marks those of an older test.
