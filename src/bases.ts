// Which model a run's file is a version of, so every quant of it, whoever made it, is compared under its name. Hugging Face
// says it of each repository ("base_model"); the person who shares a run isn't asked, and can't say something else.

import { isRepo } from "./record.ts";

type Get = (url: string) => Promise<unknown>;
const get: Get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Hugging Face answered ${r.status}`);
  return r.json();
};

/** The model `repo`'s files were made from, owner/name; the repository itself when it names none, or several (a merge).
 * undefined when it isn't known: no such repository, or no answer. */
export async function baseOf(repo: string | undefined, ask = get): Promise<string | undefined> {
  if (!repo || !isRepo(repo)) return undefined;
  try {
    const { cardData } = (await ask(`https://huggingface.co/api/models/${repo}`)) as {
      cardData?: { base_model?: unknown };
    };
    const said = [cardData?.base_model ?? []].flat();
    return said.length === 1 && typeof said[0] === "string" && isRepo(said[0]) ? said[0] : repo;
  } catch {
    return undefined;
  }
}
