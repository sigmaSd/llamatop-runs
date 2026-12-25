// The records in runs/: one file per shared run, <id>.json, what llamatop measured (src/record.ts) plus who sent it and
// in which issue. Taking one in is here, apart from GitHub (tools/submit.ts), so it can be tested.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkRecord, isRepo, type SharedRun } from "./record.ts";

export interface Kept extends SharedRun {
  id: string;
  /** The GitHub name of who sent it. */
  by: string;
  issue: number;
  /** The model it's a version of, owner/name on Hugging Face (src/bases.ts), when that's known. */
  base?: string;
}

/** An issue as GitHub's event gives it: only what's used. */
export interface Issue {
  number: number;
  body: string | null;
  user: { login: string };
}

/** What one person may add in a day (by the day it was measured): enough for an evening of trying settings. */
export const PER_DAY = 30;

/** The record in a form's text: what's in its ```json block, or from the first { to the last }. */
export function recordIn(body: string): unknown {
  if (body.length > 60_000) throw new Error("That's too long to be a run");
  const block = /```(?:json)?\s*\n([\s\S]*?)\n\s*```/.exec(body)?.[1] ?? body;
  const text = block.slice(block.indexOf("{"), block.lastIndexOf("}") + 1);
  if (!text) throw new Error("There's no record in it: copy it from llamatop's Share panel");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("The record isn't whole: copy it again from llamatop's Share panel");
  }
}

/** The same run sent twice by the same person has the same id. */
export function idOf(record: SharedRun, by: string): string {
  return createHash("sha256").update(JSON.stringify([by, record])).digest("hex").slice(0, 12);
}

export function readRuns(dir: string): Kept[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const { id, by, issue, base, ...record } = JSON.parse(readFileSync(join(dir, f), "utf8")) as Kept;
      if (`${id}.json` !== f) throw new Error(`${f}: its id is ${id}`);
      if (!/^[\w-]{1,39}$/.test(by)) throw new Error(`${f}: by whom?`);
      if (!Number.isInteger(issue)) throw new Error(`${f}: from which issue?`);
      if (base !== undefined && !isRepo(base)) throw new Error(`${f}: a version of what?`);
      try {
        return { id, by, issue, ...(base ? { base } : {}), ...checkRecord(record) };
      } catch (e) {
        throw new Error(`${f}: ${(e as Error).message}`);
      }
    });
}

/** Check the run in an issue and keep it in `dir`; throws what's wrong with it, in words for its author. */
export function take(issue: Issue, dir: string, today = new Date()): Kept {
  const by = issue.user.login;
  if (!/^[\w-]{1,39}$/.test(by)) throw new Error("Runs come from people");
  const record = checkRecord(recordIn(issue.body ?? ""));
  // a day of margin: it's a day already in New Zealand
  if (Date.parse(record.at) > today.getTime() + 86_400_000) throw new Error("at: that day hasn't come yet");
  const id = idOf(record, by);
  if (existsSync(join(dir, `${id}.json`))) throw new Error("You shared this one already");
  if (readRuns(dir).filter((r) => r.by === by && r.at === record.at).length >= PER_DAY)
    throw new Error(`${PER_DAY} runs a day is the most one person can add`);
  const kept: Kept = { id, by, issue: issue.number, ...record };
  keep(kept, dir);
  return kept;
}

/** Write a run's file. */
export function keep(run: Kept, dir: string) {
  writeFileSync(join(dir, `${run.id}.json`), `${JSON.stringify(run, null, 2)}\n`);
}

/** A run as llamatop reads it, for one from before these were in a record: it refuses what it doesn't know, and
 * needs none of them to set the run up. */
export function plain({ base: _base, busy: _busy, ...run }: Kept): Omit<Kept, "base" | "busy"> {
  const { tag: _tag, runtime: _runtime, ...build } = run.build;
  return { ...run, build };
}
