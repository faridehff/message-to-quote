export interface Service {
  id: string;
  name: string;
  pattern: string;
  min: number;
  max: number;
  hours: number;
  ask: string[];
}

export interface Availability {
  earliest: number | null;
  latest: number | null;
  weekdays: number[];
  inDays: number | null;
}

/** Facts read from a message. Never contains a price: prices come from the price book. */
export interface Enquiry {
  name: string | null;
  postcode: string | null;
  serviceIds: string[];
  availability: Availability;
  urgent: boolean;
  gasSmell: boolean;
  /** They also want work that is not in the price book, so the price is incomplete. */
  unlistedWork: boolean;
  /** "backup" means the AI failed and keyword rules were used instead. */
  readBy: "ai" | "rules" | "backup";
}

/** Swap in an AI model by implementing this one function. */
export type Extractor = (text: string, services: Service[]) => Promise<Enquiry>;

export interface Slot { start: Date; end: Date }
export interface Booking extends Slot { title: string }
export interface Hours { workingDays: number[]; opens: number; closes: number }

export type DraftStatus = "pending" | "sent" | "booked" | "rejected" | "superseded";

export interface Draft {
  id: number;
  sender: string;
  source: string;
  enquiry: Enquiry;
  services: Service[];
  min: number | null;
  max: number | null;
  slot: Slot | null;
  options: Slot[];
  note: string;
  reply: string;
  status: DraftStatus;
}

export interface Message { sender: string; from: "customer" | "business"; text: string }
