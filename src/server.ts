import Anthropic from "@anthropic-ai/sdk";
import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { at, describeSlot } from "./calendar.ts";
import { Desk, DeskError, type Edit } from "./desk.ts";
import { extractWithRules } from "./extract.ts";
import { claudeExtractor, withRulesBackup } from "./extract-claude.ts";
import { missingDetails } from "./reply.ts";
import type { Service, Slot } from "./types.ts";

const root = new URL("../", import.meta.url);
const json = async (path: string) => JSON.parse(await readFile(new URL(path, root), "utf8"));
const services: Service[] = await json("data/price-book.json");
const { busy, ...hours } = await json("data/calendar.json");

const useAI = process.env.EXTRACTOR === "claude";
const extract = useAI ? withRulesBackup(claudeExtractor(new Anthropic(), process.env.CLAUDE_MODEL || undefined)) : extractWithRules;

function newDesk(): Desk {
  const today = new Date();
  const bookings = busy.map((b: { inDays: number; from: number; to: number; title: string }) =>
    ({ start: at(today, b.inDays, b.from), end: at(today, b.inDays, b.to), title: b.title }));
  return new Desk(services, hours, bookings, extract);
}
let desk = newDesk();

const label = (slot: Slot) => ({ value: slot.start.toISOString(), label: describeSlot(slot) });
const view = () => ({
  messages: desk.messages,
  drafts: desk.drafts.map((d) => ({
    id: d.id, sender: d.sender, status: d.status, name: d.enquiry.name, postcode: d.enquiry.postcode,
    urgent: d.enquiry.urgent, gasSmell: d.enquiry.gasSmell, unlistedWork: d.enquiry.unlistedWork, readBy: d.enquiry.readBy, services: d.services.map((s) => s.name),
    missing: missingDetails(d), min: d.min, max: d.max, slot: d.slot && label(d.slot),
    options: d.options.map(label), note: d.note, reply: d.reply,
  })),
  bookings: desk.bookings.toSorted((a, b) => +a.start - +b.start).map((b) => ({ when: describeSlot(b), title: b.title })),
});

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new DeskError("Send JSON.");
  let text = "";
  req.setEncoding("utf8");
  for await (const chunk of req) if ((text += chunk).length > 10_000) throw new DeskError("Message is too long.");
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object") return value;
  } catch { /* reported below */ }
  throw new DeskError("Invalid JSON.");
}

const files: Record<string, [string, string]> = {
  "/": ["index.html", "text/html"], "/app.js": ["app.js", "text/javascript"], "/style.css": ["style.css", "text/css"],
};

const server = createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname;
  const send = (status: number, data: unknown) =>
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
  try {
    const file = files[path];
    if (req.method === "GET" && file) {
      const content = await readFile(new URL(`public/${file[0]}`, root));
      res.writeHead(200, { "content-type": `${file[1]}; charset=utf-8`, "content-security-policy": "default-src 'self'" }).end(content);
      return;
    }
    if (req.method === "GET" && path === "/api/state") return send(200, view());
    if (req.method !== "POST") return send(404, { error: "Not found." });
    const data = await body(req);
    const action = path.match(/^\/api\/drafts\/(\d+)\/(edit|send|reject)$/);
    if (path === "/api/messages") {
      const { sender, text } = data;
      if (typeof sender !== "string" || !sender || typeof text !== "string" || !text.trim()) throw new DeskError("Write a message first.");
      await desk.receive(sender.slice(0, 40), text.trim().slice(0, 2000));
    } else if (path === "/api/reset") {
      desk = newDesk();
    } else if (action) {
      const id = Number(action[1]);
      if (action[2] === "send") desk.send(id);
      else if (action[2] === "reject") desk.reject(id);
      else desk.edit(id, {
        min: Number(data.min), max: Number(data.max), note: String(data.note ?? ""),
        slotStart: typeof data.slotStart === "string" ? data.slotStart : null,
      } satisfies Edit);
    } else return send(404, { error: "Not found." });
    send(200, view());
  } catch (error) {
    if (error instanceof DeskError) return send(400, { error: error.message });
    console.error(error);
    send(500, { error: "Something went wrong." });
  }
});

const port = Number(process.env.PORT ?? 4310);
// Local only: the simulator has no login.
server.listen(port, "127.0.0.1", () => console.log(`Open http://localhost:${port} (reading messages with ${useAI ? "Claude" : "keyword rules"})`));
