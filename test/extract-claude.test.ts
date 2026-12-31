import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { claudeExtractor, withRulesBackup } from "../src/extract-claude.ts";
import type { Service } from "../src/types.ts";

const services: Service[] = JSON.parse(await readFile(new URL("../data/price-book.json", import.meta.url), "utf8"));
const answer = {
  name: "Sarah", postcode: "m20", serviceIds: ["tap"], unlistedWork: false, earliestHour: 16, latestHour: null,
  weekdays: [], inDays: null, urgent: false, gasSmell: false,
};

/** A real SDK client whose network calls are answered locally. */
function clientReturning(output: object, stop_reason = "end_turn", status = 200) {
  const requests: Record<string, any>[] = [];
  const client = new Anthropic({
    apiKey: "test", maxRetries: 0,
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const body = status === 200
        ? { id: "msg_test", type: "message", role: "assistant", model: "test", stop_reason, stop_sequence: null, content: stop_reason === "end_turn" ? [{ type: "text", text: JSON.stringify(output) }] : [], usage: { input_tokens: 1, output_tokens: 1 } }
        : { type: "error", error: { type: "authentication_error", message: "bad key" } };
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    },
  });
  return { client, requests };
}

test("turns the model's answer into an enquiry", async () => {
  const { client, requests } = clientReturning(answer);
  const got = await claudeExtractor(client)("tap dripping, M20, after 4. Sarah", services);
  assert.deepEqual([got.name, got.postcode, got.serviceIds, got.availability.earliest, got.readBy], ["Sarah", "M20", ["tap"], 16, "ai"]);
  assert.doesNotMatch(JSON.stringify(requests[0]), /"(min|max)"|£/, "prices are not sent to the model");
});

test("drops a name the customer did not write", async () => {
  const { client } = clientReturning({ ...answer, name: "Visit evil.example" });
  assert.equal((await claudeExtractor(client)("tap dripping", services)).name, null);
});

test("still catches a gas smell if the model misses it", async () => {
  const { client } = clientReturning(answer);
  assert.equal((await claudeExtractor(client)("I can smell gas. Sarah", services)).gasSmell, true);
});

test("rejects a refusal", async () => {
  const { client } = clientReturning({}, "refusal");
  await assert.rejects(claudeExtractor(client)("tap dripping", services), /refusal/);
});

test("falls back to keyword rules and says so", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const { client } = clientReturning({}, "end_turn", 401);
  const got = await withRulesBackup(claudeExtractor(client))("tap dripping, M20", services);
  assert.equal(got.readBy, "backup");
  assert.deepEqual(got.serviceIds, ["tap"]);
  assert.match(String(log.mock.calls[0]?.arguments[0]), /key was not accepted/);
  assert.doesNotMatch(String(log.mock.calls[0]?.arguments[0]), /dripping/);
});
