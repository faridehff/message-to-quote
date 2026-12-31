import { describeSlot } from "./calendar.ts";
import type { Draft } from "./types.ts";

function list(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export function missingDetails(draft: Pick<Draft, "enquiry" | "services">): string[] {
  const missing = draft.services.flatMap((s) => s.ask);
  if (!draft.enquiry.postcode) missing.push("your postcode");
  return missing;
}

export function writeReply(draft: Omit<Draft, "reply">): string {
  const { enquiry, services, min, max, slot, note } = draft;
  const hello = `Hi${enquiry.name ? ` ${enquiry.name}` : ""}, thanks for your message.`;
  if (enquiry.gasSmell) {
    return `${hello} If you can smell gas, please leave the property and call the National Gas Emergency Service now on 0800 111 999. Don't use switches or flames. I can help once they say it is safe.`;
  }
  const lines = [hello];
  if (min !== null && max !== null) {
    const work = services.length ? list(services.map((s) => s.name)) : "this job";
    lines.push(`My estimate for the ${work} is ${min === max ? `£${min}` : `£${min} to £${max}`}.`.replace("the this", "this"));
  }
  lines.push(slot ? `I can come on ${describeSlot(slot)}. Does that work for you?` : "Which days and times suit you?");
  const missing = missingDetails(draft);
  if (missing.length) lines.push(`Could you also send me ${list(missing)}?`);
  if (note) lines.push(note);
  return lines.join(" ");
}
