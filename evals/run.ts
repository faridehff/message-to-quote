import { readFile } from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { extractWithRules } from "../src/extract.ts";
import { claudeExtractor, DEFAULT_MODEL } from "../src/extract-claude.ts";
import type { Service } from "../src/types.ts";

interface Case { text: string; services: string[]; postcode: string | null; urgent: boolean }
const load = async (path: string) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const services: Service[] = await load("../data/price-book.json");
const cases: Case[] = await load("./messages.json");

// No backup here: a failed AI call must count as a failure, not as a keyword result.
const useAI = process.argv.includes("--ai");
const model = process.env.CLAUDE_MODEL || DEFAULT_MODEL;
const extract = useAI ? claudeExtractor(new Anthropic(), model) : extractWithRules;
console.log(`Reading ${cases.length} messages with ${useAI ? model : "keyword rules"}`);

const right = { services: 0, postcode: 0, urgent: 0 };
let failed = 0;

async function check(c: Case): Promise<void> {
  let got;
  try {
    got = await extract(c.text, services);
  } catch (error) {
    failed++;
    console.log(`FAILED "${c.text}": ${error instanceof Error ? error.message : error}`);
    return;
  }
  const ok = {
    services: got.serviceIds.toSorted().join() === c.services.toSorted().join(),
    postcode: got.postcode === c.postcode,
    urgent: got.urgent === c.urgent,
  };
  for (const key of Object.keys(ok) as (keyof typeof ok)[]) {
    if (ok[key]) right[key]++;
    else console.log(`MISS ${key}: "${c.text}"`);
  }
}

// One call first, so a missing or wrong key stops the run before 30 failures.
const [first, ...rest] = cases;
await check(first!);
if (failed) process.exit(1);
// Then five at a time: quick, without hitting rate limits.
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let c = rest.shift(); c; c = rest.shift()) await check(c);
}));
for (const [key, n] of Object.entries(right)) console.log(`${key}: ${n}/${cases.length}`);
if (failed) console.log(`failed calls: ${failed}`);
