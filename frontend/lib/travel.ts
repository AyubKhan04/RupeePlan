// Travel planner types and helpers.
export type Level = "budget" | "mid" | "comfort";

export interface TripForm {
  origin: string;
  stops: { city: string; days: number }[];
  people: number;
  level: Level;
  month: number;
}

export interface Place { id: string; name: string; state: string; best_months: number[] }

export interface LegOption {
  mode: "train" | "bus" | "flight" | "cab";
  class: string | null;
  per_person: number;
  hours: number;
  km: number;
  connect_km?: number;
  recommended: boolean;
  /** Set when the fare came from a live price service instead of our estimate. */
  live?: { date: string; source: string };
}

export interface TripResult {
  people: number; level: Level; month: number; rooms: number; days: number;
  legs: { from: string; to: string; options: LegOption[]; chosen: string | null; total: number; hours: number | null }[];
  places: {
    city: string; days: number; season: "best" | "peak" | "ok" | "avoid"; avoid_reason: "monsoon" | "hot" | "snow" | null;
    best_months: number[]; room_rate: number; rooms: number; gst_pct: number;
    items: Record<"stay" | "food" | "local" | "sights" | "hotel_tax" | "extras", number>; total: number;
  }[];
  totals: { travel: number; places: number; buffer: number; buffer_pct: number; total: number; per_person: number; per_day: number; per_person_day: number };
  hidden: { hotel_tax: number; extras: number; booking_fees: number; buffer: number };
  split: { per_person: number; shared_per_person: number; own_per_person: number; per_room: number | null };
  day_plan: { day: number; city: string; travel_from: string | null; travel_hours?: number; highlight: string | null; depart: boolean }[];
  updated_on: string;
}

/** Keep only a well-formed trip (from storage, a code or a file). */
export function sanitizeTrip(input: unknown, known?: Set<string>): TripForm | null {
  if (!input || typeof input !== "object") return null;
  const t = input as Record<string, unknown>;
  const ok = (id: unknown) => typeof id === "string" && /^[a-z_]{2,40}$/.test(id) && (!known || known.has(id));
  if (!ok(t.origin) || !Array.isArray(t.stops)) return null;
  const stops = t.stops
    .filter((s): s is { city: string; days: number } => !!s && typeof s === "object" && ok((s as { city: unknown }).city) && Number.isInteger((s as { days: unknown }).days))
    .map((s) => ({ city: s.city, days: Math.min(15, Math.max(1, s.days)) }))
    .slice(0, 5);
  if (!stops.length) return null;
  const people = Number.isInteger(t.people) ? Math.min(20, Math.max(1, t.people as number)) : 2;
  const level = (["budget", "mid", "comfort"] as const).includes(t.level as Level) ? (t.level as Level) : "mid";
  const month = Number.isInteger(t.month) && (t.month as number) >= 1 && (t.month as number) <= 12 ? (t.month as number) : new Date().getMonth() + 1;
  return { origin: t.origin as string, stops, people, level, month };
}

export const LINKS = {
  train: "https://www.irctc.co.in/nget/train-search",
  bus: "https://www.redbus.in/",
  flight: "https://www.google.com/travel/flights",
  hotel: "https://www.google.com/travel/hotels",
};
