import { findSlots, overlaps } from "./calendar.ts";
import { writeReply } from "./reply.ts";
import type { Booking, Draft, Extractor, Hours, Message, Service, Slot } from "./types.ts";

export class DeskError extends Error {}

export interface Edit { min: number; max: number; slotStart: string | null; note: string }

function isAcceptance(text: string): boolean {
  return /^\s*(yes|yep|yeah|ok|okay|sure|perfect|great|sounds good|book it)\b/i.test(text)
    && !/\?|\b(but|instead|cheaper|can you|could you|rather|different)\b/i.test(text);
}

/** Owns the conversation: message in, draft for review, reply out, booking on acceptance. */
export class Desk {
  messages: Message[] = [];
  drafts: Draft[] = [];
  bookings: Booking[];
  #services: Service[];
  #hours: Hours;
  #extract: Extractor;
  #now: () => Date;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(services: Service[], hours: Hours, bookings: Booking[], extract: Extractor, now = () => new Date()) {
    this.#services = services;
    this.#hours = hours;
    this.bookings = [...bookings];
    this.#extract = extract;
    this.#now = now;
  }

  /** Messages are handled one at a time so two enquiries cannot be offered the same slot. */
  receive(sender: string, text: string): Promise<void> {
    const run = this.#queue.then(() => this.#handle(sender, text));
    this.#queue = run.catch(() => {});
    return run;
  }

  async #handle(sender: string, text: string): Promise<void> {
    this.messages.push({ sender, from: "customer", text });
    const open = this.drafts.find((d) => d.sender === sender && (d.status === "pending" || d.status === "sent"));
    if (open?.status === "sent" && open.slot && isAcceptance(text)) {
      if (open.slot.start > this.#now() && !this.bookings.some((b) => overlaps(b, open.slot!))) {
        const work = open.services.map((s) => s.name).join(", ") || "Job";
        this.bookings.push({ ...open.slot, title: [work, open.enquiry.name, open.enquiry.postcode].filter(Boolean).join(" · ") });
        open.status = "booked";
        return;
      }
    }
    const source = open ? `${open.source}\n${text}` : text;
    const enquiry = await this.#extract(source, this.#services);
    if (open) open.status = "superseded";
    const services = this.#services.filter((s) => enquiry.serviceIds.includes(s.id));
    const priced = services.length > 0 && !enquiry.gasSmell;
    const options = enquiry.gasSmell ? [] : this.#slots(services, enquiry);
    const draft = {
      id: this.drafts.length + 1, sender, source, enquiry, services,
      min: priced ? services.reduce((sum, s) => sum + s.min, 0) : null,
      max: priced ? services.reduce((sum, s) => sum + s.max, 0) : null,
      slot: options[0] ?? null, options, note: "", status: "pending" as const,
    };
    this.drafts.push({ ...draft, reply: writeReply(draft) });
  }

  #slots(services: Service[], enquiry: Draft["enquiry"]): Slot[] {
    const held = this.drafts.flatMap((d) => ((d.status === "pending" || d.status === "sent") && d.slot ? [d.slot] : []));
    const hours = services.reduce((sum, s) => sum + s.hours, 0) || 1;
    return findSlots(this.#now(), hours, enquiry.availability, enquiry.urgent, this.#hours, [...this.bookings, ...held]);
  }

  #pending(id: number): Draft {
    const draft = this.drafts.find((d) => d.id === id);
    if (!draft) throw new DeskError("Draft not found.");
    if (draft.status !== "pending") throw new DeskError(`This draft is already ${draft.status}.`);
    return draft;
  }

  edit(id: number, change: Edit): void {
    const draft = this.#pending(id);
    if (draft.enquiry.gasSmell) throw new DeskError("A gas safety reply cannot be edited.");
    if (![change.min, change.max].every((n) => Number.isInteger(n) && n > 0 && n <= 100_000) || change.min > change.max) {
      throw new DeskError("Enter whole pounds, with the lower price first.");
    }
    const slot = change.slotStart === null ? null : draft.options.find((s) => s.start.toISOString() === change.slotStart);
    if (slot === undefined) throw new DeskError("Choose one of the offered times.");
    if (slot && this.#taken(draft, slot)) throw new DeskError("That time has just been taken.");
    Object.assign(draft, { min: change.min, max: change.max, slot, note: change.note.trim().slice(0, 300) });
    draft.reply = writeReply(draft);
  }

  #taken(draft: Draft, slot: Slot): boolean {
    return this.bookings.some((b) => overlaps(b, slot)) || this.drafts.some((d) =>
      d !== draft && (d.status === "pending" || d.status === "sent") && d.slot !== null && overlaps(d.slot, slot));
  }

  send(id: number): void {
    const draft = this.#pending(id);
    if (draft.min === null && !draft.enquiry.gasSmell) throw new DeskError("Add a price before sending.");
    draft.status = "sent";
    this.messages.push({ sender: draft.sender, from: "business", text: draft.reply });
  }

  reject(id: number): void {
    this.#pending(id).status = "rejected";
  }
}
