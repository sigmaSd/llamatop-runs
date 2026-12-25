// Takes in the run an issue shares (.github/workflows/submit.yml): checks it (src/runs.ts take), commits it to main, and
// answers. The issue's text is data here: it never becomes part of a command line, and what's repeated of it in an answer
// is put between code quotes, so it can't mention anyone or draw anything.

import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { SITE } from "../src/record.ts";
import { baseOf } from "../src/bases.ts";
import { type Issue, keep, type Kept, take } from "../src/runs.ts";

const { issue } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8")) as { issue: Issue };
const number = String(Number(issue.number));
const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const answer = (body: string) => run("gh", "issue", "comment", number, "--body", body);

let kept: Kept | undefined;
try {
  kept = take(issue, "runs");
  // no answer: it's compared by its name until tools/bases.ts asks again
  const base = await baseOf(kept.model.repo);
  if (base) keep({ ...kept, base }, "runs");
} catch (e) {
  const why = (e as Error).message.replace(/[`\r\n]+/g, " ");
  answer(`This run can't be added:\n\n\`${why}\`\n\nEdit the issue to correct it, and it's checked again.`);
}

if (kept) {
  run("git", "config", "user.name", "github-actions[bot]");
  run("git", "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com");
  run("git", "add", "--", `runs/${kept.id}.json`);
  run("git", "commit", "-m", `Run ${kept.id} from ${kept.by} (#${number})`);
  // another run may be added at the same moment: each is a file of its own, so putting this one after it is enough
  for (let left = 5; ; left--) {
    try {
      run("git", "push", "origin", "HEAD:main");
      break;
    } catch (e) {
      if (!left) throw e;
      run("git", "pull", "--rebase", "origin", "main");
    }
  }
  answer(`Added, thank you. It's on the site in a minute or two: ${SITE}#run=${kept.id}`);
  run("gh", "issue", "close", number, "--reason", "completed");
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "added=true\n");
}
