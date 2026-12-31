- No dependencies and nothing to build but `node tools/build.ts`: Node 24 runs the TypeScript as is, the site is plain
  files. Check with `node --test tests/*.test.ts`.
- `src/record.ts` and `src/benches.ts` are llamatop's own files (github.com/sigmaSd/llamatop): change them there, then copy
  them here. The test compares them when both are checked out side by side.
- A run's `base` (the model it's a quant of) is asked of Hugging Face by the bot (`src/bases.ts`), never taken from the
  record. `node tools/bases.ts` fills in those that are missing.
- A record's new optional field goes out of `plain()` (src/runs.ts) too: an older llamatop refuses a field it doesn't know.
- An issue is written by a stranger. Its text never goes into a workflow's `run:` line or a shell command, and a
  record's text only ever becomes text on the site (`textContent`), never markup.
- The versions of the speed test are Bench V1, V2…, each described in `src/benches.ts`. Two don't compare, so the site
  never shows two at the same time: the newest, or the one picked.
