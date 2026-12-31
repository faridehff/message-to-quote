import type { Availability, Enquiry, Service } from "./types.ts";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const NOT_NAMES = new Set(["thanks", "thank", "cheers", "please", "hello", "asap", "urgent", "today", "tomorrow", "yes", "no", "ok", ...DAYS]);

/** Customers write "after 4" and mean 16:00. */
function toHour(raw: string, suffix: string | undefined): number {
  const hour = Number(raw);
  if (suffix === "pm") return hour < 12 ? hour + 12 : hour;
  if (suffix === "am") return hour % 12;
  return hour >= 1 && hour <= 7 ? hour + 12 : hour;
}

function findAvailability(text: string): Availability {
  const lower = text.toLowerCase();
  const after = lower.match(/\b(?:after|from)\s+(\d{1,2})(?::\d{2})?\s*(am|pm)?\b/);
  const before = lower.match(/\b(?:before|until)\s+(\d{1,2})(?::\d{2})?\s*(am|pm)?\b/);
  let earliest = after ? toHour(after[1]!, after[2]) : null;
  let latest = before ? toHour(before[1]!, before[2]) : null;
  if (/\bmornings?\b/.test(lower)) latest ??= 12;
  if (/\bafternoons?\b/.test(lower)) earliest ??= 12;
  if (/\bevenings?\b/.test(lower)) earliest ??= 17;
  const weekdays = DAYS.flatMap((day, i) => (new RegExp(`\\b${day}s?\\b`).test(lower) ? [i] : []));
  if (/\bweekends?\b/.test(lower)) weekdays.push(0, 6);
  const inDays = /\btomorrow\b/.test(lower) ? 1 : /\btoday\b/.test(lower) ? 0 : null;
  return { earliest, latest, weekdays: [...new Set(weekdays)], inDays };
}

function findName(text: string): string | null {
  const stated = text.match(/\b(?:my name is|my name's|this is|it's)\s+([A-Z][a-z]+)\b/);
  // A capitalised word alone at the end of a line is usually a sign-off.
  const signedOff = text.match(/(?:^|[.,!?\n]|\b(?:thanks|cheers))\s*([A-Z][a-z]+)\s*[.!]?\s*(?:\n|$)/);
  const name = stated?.[1] ?? signedOff?.[1] ?? null;
  return name && !NOT_NAMES.has(name.toLowerCase()) ? name : null;
}

/** Offline baseline: keyword and pattern matching, no AI. */
export async function extractWithRules(text: string, services: Service[]): Promise<Enquiry> {
  const postcode = text.match(/\b([A-Z]{1,2}\d[A-Z\d]?)(?:\s*(\d[A-Z]{2}))?\b/i);
  return {
    name: findName(text),
    postcode: postcode ? [postcode[1], postcode[2]].filter(Boolean).join(" ").toUpperCase() : null,
    serviceIds: services.filter((s) => new RegExp(s.pattern, "i").test(text)).map((s) => s.id),
    availability: findAvailability(text),
    urgent: /\b(urgent|asap|emergency|burst|flood(ing|ed)?|pouring|everywhere)\b/i.test(text),
    gasSmell: /\b(smell(s|ing)?( of| like)? gas|gas (smell|leak))\b/i.test(text),
    unlistedWork: false, // Keyword rules cannot tell.
    readBy: "rules",
  };
}
