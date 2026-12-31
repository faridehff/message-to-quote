import { readFile } from "node:fs/promises";
import { extractWithRules } from "../src/extract.ts";
import type { Service } from "../src/types.ts";

interface Case { text: string; services: string[]; postcode: string | null; urgent: boolean }
const load = async (path: string) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const services: Service[] = await load("../data/price-book.json");
const cases: Case[] = await load("./messages.json");

const right = { services: 0, postcode: 0, urgent: 0 };
for (const c of cases) {
  const got = await extractWithRules(c.text, services);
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
for (const [key, n] of Object.entries(right)) console.log(`${key}: ${n}/${cases.length}`);
