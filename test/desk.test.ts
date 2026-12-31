import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { at } from "../src/calendar.ts";
import { Desk } from "../src/desk.ts";
import { extractWithRules } from "../src/extract.ts";
import type { Service } from "../src/types.ts";

const services: Service[] = JSON.parse(await readFile(new URL("../data/price-book.json", import.meta.url), "utf8"));
const monday = new Date(2027, 0, 4, 9);
const desk = () => new Desk(services, { workingDays: [1, 2, 3, 4, 5], opens: 8, closes: 18 }, [], extractWithRules, () => monday);
const SARAH = "hi mate, tap in kitchen leaking again, also can u look at the boiler? im in M20, home after 4 most days. Sarah";

test("drafts a quote from the price book and the customer's hours", async () => {
  const d = desk();
  await d.receive("a", SARAH);
  const draft = d.drafts[0]!;
  assert.equal(draft.enquiry.name, "Sarah");
  assert.equal(draft.enquiry.postcode, "M20");
  assert.deepEqual([draft.min, draft.max], [170, 250]);
  assert.deepEqual(draft.slot, { start: at(monday, 1, 16), end: at(monday, 1, 18) });
});

test("sends nothing until the owner approves", async () => {
  const d = desk();
  await d.receive("a", SARAH);
  assert.equal(d.messages.filter((m) => m.from === "business").length, 0);
  d.send(1);
  assert.equal(d.messages.filter((m) => m.from === "business").length, 1);
  assert.throws(() => d.send(1), /already sent/);
});

test("books only after the customer accepts", async () => {
  const d = desk();
  await d.receive("a", SARAH);
  await d.receive("a", "yes");
  assert.equal(d.bookings.length, 0, "accepting before a quote is sent books nothing");
  d.send(2);
  await d.receive("a", "Yes please");
  assert.equal(d.bookings.length, 1);
  assert.equal(d.drafts[1]!.status, "booked");
});

test("a counter-offer makes a new draft instead of a booking", async () => {
  const d = desk();
  await d.receive("a", SARAH);
  d.send(1);
  await d.receive("a", "ok but can you do Friday instead?");
  assert.equal(d.bookings.length, 0);
  assert.equal(d.drafts[0]!.status, "superseded");
  assert.equal(d.drafts[1]!.slot!.start.getDay(), 5);
});

test("does not offer two customers the same time", async () => {
  const d = desk();
  await Promise.all([d.receive("a", "tap leaking, M1"), d.receive("b", "tap leaking, M2")]);
  assert.notDeepEqual(d.drafts[0]!.slot, d.drafts[1]!.slot);
});

test("never invents a price for unknown work", async () => {
  const d = desk();
  await d.receive("a", "How much to move a shower? SK4");
  assert.equal(d.drafts[0]!.min, null);
  assert.throws(() => d.send(1), /Add a price/);
  d.edit(1, { min: 300, max: 450, slotStart: null, note: "" });
  assert.match(d.drafts[0]!.reply, /estimate for this job is £300 to £450/);
  d.send(1);
});

test("a gas smell gets safety advice, not a quote", async () => {
  const d = desk();
  await d.receive("a", "I can smell gas near the boiler");
  assert.equal(d.drafts[0]!.min, null);
  assert.equal(d.drafts[0]!.slot, null);
  assert.match(d.drafts[0]!.reply, /0800 111 999/);
});

test("rejects bad edits", async () => {
  const d = desk();
  await d.receive("a", SARAH);
  assert.throws(() => d.edit(1, { min: 200, max: 100, slotStart: null, note: "" }), /lower price first/);
  assert.throws(() => d.edit(1, { min: 100, max: 200, slotStart: "2030-01-01", note: "" }), /offered times/);
});
