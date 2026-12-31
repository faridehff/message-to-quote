import type { Availability, Booking, Hours, Slot } from "./types.ts";

export function at(day: Date, inDays: number, hour: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + inDays, hour);
}

export function overlaps(a: Slot, b: Slot): boolean {
  return a.start < b.end && b.start < a.end;
}

/** First free slots in the next two weeks, at most one per day. */
export function findSlots(
  now: Date, hours: number, wants: Availability, urgent: boolean, open: Hours, busy: Slot[], limit = 5,
): Slot[] {
  const found: Slot[] = [];
  for (let day = 0; day <= 14 && found.length < limit; day++) {
    if (wants.inDays !== null ? day !== wants.inDays : day === 0 && !urgent) continue;
    const weekday = at(now, day, 0).getDay();
    if (!open.workingDays.includes(weekday)) continue;
    if (wants.weekdays.length > 0 && !wants.weekdays.includes(weekday)) continue;
    const from = Math.max(open.opens, wants.earliest ?? 0);
    const until = Math.min(open.closes, wants.latest ?? 24);
    for (let hour = from; hour + hours <= until; hour++) {
      const slot = { start: at(now, day, hour), end: at(now, day, hour + hours) };
      if (slot.start <= now || busy.some((b) => overlaps(slot, b))) continue;
      found.push(slot);
      break;
    }
  }
  return found;
}

export function describeSlot(slot: Slot): string {
  const time = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:00`;
  const day = slot.start.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return `${day}, ${time(slot.start)} to ${time(slot.end)}`;
}
