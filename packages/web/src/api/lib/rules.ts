import type { ExtractedEvent } from "./extract";
import type { Candidate } from "./parsers";
import { todayInNashville } from "./time";

/**
 * Reads events with plain rules. No AI, no key, no cost.
 *
 * Same promise as the AI path: a food claim must quote the words it came from,
 * and a missing date stays missing.
 */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const TEXT_DATE = new RegExp(`\\b(${MONTH_RE})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d{2}))?`, "i");
const NUMERIC_DATE = /\b(\d{1,2})\/(\d{1,2})\/((?:20)?\d{2})\b/;
const CLOCK = /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?\s?m\b\.?/gi;
/** The first half of "7-9pm", which borrows its am/pm from the second half. */
const CLOCK_RANGE =
  /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(?:-|–|—|to)\s*(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?\s?m\b/i;

const two = (n: number) => String(n).padStart(2, "0");
const minutes = (h: number, m: number, half: string) => ((h % 12) + (half === "p" ? 12 : 0)) * 60 + m;
const clock = (total: number) => `${two(Math.floor(total / 60))}:${two(total % 60)}`;

/** First date in the text as YYYY-MM-DD. A date with no year is its next occurrence. */
export function findDay(text: string, today = todayInNashville()): string | null {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) return iso[0];
  let year: number | null = null;
  let month = 0;
  let day = 0;
  const named = TEXT_DATE.exec(text);
  const numeric = named ? null : NUMERIC_DATE.exec(text);
  if (named) {
    month = MONTHS.indexOf(named[1]!.slice(0, 3).toLowerCase()) + 1;
    day = Number(named[2]);
    year = named[3] ? Number(named[3]) : null;
  } else if (numeric) {
    month = Number(numeric[1]);
    day = Number(numeric[2]);
    year = Number(numeric[3]) < 100 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
  } else return null;
  const valid = new Date(Date.UTC(year ?? 2028, month - 1, day));
  if (month < 1 || valid.getUTCMonth() !== month - 1) return null;
  if (year === null) {
    const thisYear = Number(today.slice(0, 4));
    year = `${thisYear}-${two(month)}-${two(day)}` < today ? thisYear + 1 : thisYear;
  }
  return `${year}-${two(month)}-${two(day)}`;
}

function findTimes(text: string): { start: number | null; end: number | null } {
  const range = CLOCK_RANGE.exec(text);
  if (range) {
    const half = range[5]!.toLowerCase();
    const end = minutes(Number(range[3]), Number(range[4] ?? 0), half);
    let start = minutes(Number(range[1]), Number(range[2] ?? 0), half);
    if (start > end) start -= 12 * 60; // 11-1pm
    return { start: start < 0 ? start + 24 * 60 : start, end };
  }
  const found = [...text.matchAll(CLOCK)].map((m) =>
    minutes(Number(m[1]), Number(m[2] ?? 0), m[3]!.toLowerCase()),
  );
  if (found.length === 0 && /\bnoon\b/i.test(text)) return { start: 12 * 60, end: null };
  return { start: found[0] ?? null, end: found[1] ?? null };
}

/** A timestamp from a feed: either local ("2026-08-26 18:00:00") or with a zone. */
function feedTime(value: string | null): string | null {
  if (!value) return null;
  const local = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?)?$/.exec(value.trim());
  if (local) return `${local[1]}T${local[2] ?? "00:00"}`;
  const zoned = new Date(value);
  return Number.isNaN(zoned.getTime()) ? null : zoned.toISOString();
}

type FoodRule = { re: RegExp; type: string; value: number; strong?: boolean };
/** Order matters: the most filling, most specific match is checked first. */
const FOOD: FoodRule[] = [
  { re: /\b(?:cookout|bbq|barbe(?:cue|que)|crawfish boil|fish fry|potluck)\b/i, type: "cookout", value: 4, strong: true },
  { re: /\bpizza\b/i, type: "pizza", value: 4, strong: true },
  { re: /\btacos?\b/i, type: "tacos", value: 4, strong: true },
  { re: /\b(?:buffet|banquet)\b/i, type: "buffet", value: 4 },
  { re: /\b(?:free|catered|complimentary) (?:food|meals?|lunch|dinner|breakfast|brunch)\b/i, type: "free meal", value: 4, strong: true },
  { re: /\b(?:lunch(?:eon)?|dinner|supper|brunch|breakfast)\b/i, type: "meal", value: 4 },
  { re: /\b(?:catered|catering|heavy appetizers|food trucks?|sandwiches|bagels?|pancakes?|waffles?)\b/i, type: "light meal", value: 3 },
  { re: /\bfood\b/i, type: "food", value: 3 },
  { re: /\b(?:refreshments|snacks?|light bites|appetizers|hors d['’]?oeuvres|donuts?|doughnuts?|cookies|cupcakes?|cake|ice cream|popcorn|desserts?|popsicles?|s['’]mores|treats)\b/i, type: "snacks", value: 2, strong: true },
  { re: /\breception\b/i, type: "reception", value: 2 },
  { re: /\b(?:coffee (?:hour|chat|social|break|and)|free coffee|hot chocolate|hot cocoa|boba|lemonade)\b/i, type: "drinks", value: 1, strong: true },
];
const FOOD_PROVIDED =
  /\b(?:free|provided|served|serving|included|complimentary|catered|enjoy|join us for|will be available|while supplies last|on us)\b/i;
/** Food words that don't mean there is something to eat. */
const NOT_FOOD =
  /\b(?:no food|not (?:be )?(?:provided|served|included)|without food|food (?:drive|insecurity|bank|pantry|security|science|studies|systems?|justice|policy|safety|industry|allerg\w*|for thought)|canned food|cookbook|cooking class|bring (?:your|a) (?:own )?(?:lunch|dinner|food|snacks?)|brown[- ]bag|byo\w*|(?:food|lunch|dinner|meals?|snacks?|concessions)\b[^.]{0,40}\b(?:for purchase|for sale|available to buy|on your own)|on your own for (?:lunch|dinner)|(?:before|after|during) (?:lunch|dinner)|lunch break|pizza (?:hut|box)|cookies? (?:policy|settings|preferences|consent)|reception (?:desk|area))\b/i;

function sentences(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The matched words plus a little context, always verbatim. */
function quote(sentence: string, at: number, length: number): string {
  if (sentence.length <= 110) return sentence;
  const from = Math.max(0, at - 45);
  const to = Math.min(sentence.length, at + length + 45);
  const start = from === 0 ? 0 : sentence.indexOf(" ", from) + 1;
  const cut = to === sentence.length ? to : sentence.lastIndexOf(" ", to);
  return sentence.slice(Math.min(start, at), Math.max(cut, at + length)).trim();
}

export function findFood(title: string, body: string) {
  let best: { type: string; value: number; confidence: number; evidence: string } | null = null;
  const parts = [{ text: title, inTitle: true }, ...sentences(body).map((text) => ({ text, inTitle: false }))];
  for (const { text, inTitle } of parts) {
    if (NOT_FOOD.test(text)) continue;
    for (const rule of FOOD) {
      const m = rule.re.exec(text);
      if (!m) continue;
      let confidence = rule.strong ? 0.75 : inTitle ? 0.65 : 0.45;
      if (FOOD_PROVIDED.test(text)) confidence = rule.type === "reception" ? 0.6 : 0.9;
      const hit = {
        type: ["meal", "food", "free meal", "snacks"].includes(rule.type) ? m[0].toLowerCase() : rule.type,
        value: rule.value,
        confidence,
        evidence: quote(text, m.index, m[0].length),
      };
      if (!best || hit.confidence * (hit.value + 1) > best.confidence * (best.value + 1)) best = hit;
      break;
    }
  }
  return best;
}

function isFree(text: string, cost: string | null): boolean {
  if (cost) {
    if (/free|^\$?0(?:\.00)?$/i.test(cost.trim())) return true;
    if (/\d/.test(cost)) return false;
  }
  if (/\b(?:free admission|admission is free|free and open|free event|free to attend|no cost)\b/i.test(text)) return true;
  return !sentences(text).some(
    (s) =>
      /\$\s?[1-9]/.test(s) && !/\b(?:prize|win|raffle|gift card|scholarship|raise[ds]?|grant|award|million|billion)\b/i.test(s),
  );
}

function eligibilityOf(text: string): ExtractedEvent["eligibility"] {
  if (/\b(?:by invitation|invitation[- ]only|invite[- ]only|invited guests)\b/i.test(text)) return "invite_only";
  if (/\b(?:open to the public|public (?:is |are )?(?:welcome|invited)|free and open|open to (?:everyone|all)(?! \w*\s?(?:students|faculty|staff))|everyone is welcome|all are welcome|community is (?:welcome|invited))\b/i.test(text)) return "public";
  if (/\b(?:community only|(?:current|enrolled|registered) \w*\s?students only|students,? (?:and )?faculty,?(?: and|,)? staff only|(?:for|open to) (?:vanderbilt|belmont|lipscomb|trevecca|fisk|tsu|mtsu) (?:students|faculty|staff|community)|(?:student )?id required|employees only|staff only|members only)\b/i.test(text)) return "school_only";
  if (/\b(?:(?:all|college|any) students|open to students|students (?:are )?welcome)\b/i.test(text)) return "students_welcome";
  return "unknown";
}

function rate(text: string, levels: Array<[RegExp, number]>): number {
  return levels.find(([re]) => re.test(text))?.[1] ?? 0;
}
const ACADEMIC: Array<[RegExp, number]> = [
  [/\b(?:lecture|seminar|colloquium|symposium|dissertation|thesis defense|keynote)\b/i, 4],
  [/\b(?:workshop|tutoring|study (?:session|hall|break|group)|research|office hours|panel|conference|training|info(?:rmation)? session|academics?)\b/i, 3],
  [/\b(?:talk|discussion|exhibit(?:ion)?|book club|speaker)\b/i, 2],
];
const NETWORKING: Array<[RegExp, number]> = [
  [/\b(?:networking|career fair|job fair|recruit(?:ing|ers?|ment)|employers?|mixer)\b/i, 5],
  [/\b(?:career|alumni|internships?|meet and greet|social hour|involvement fair|org(?:anization)? fair)\b/i, 3],
  [/\b(?:social|club|reception|welcome back|conference)\b/i, 2],
];

function field(raw: string, name: string): string | null {
  return new RegExp(`^${name}: (.+)$`, "m").exec(raw)?.[1]?.trim() || null;
}

/** Turns one parsed record into an event. Returns null when there is no usable title. */
export function eventFromCandidate(candidate: Candidate): ExtractedEvent | null {
  const raw = candidate.rawText;
  const title = (candidate.title ?? field(raw, "TITLE") ?? "").replace(/\s+/g, " ").trim();
  if (title.length < 3) return null;
  const description = /^DESCRIPTION: ([\s\S]*)$/m.exec(raw)?.[1]?.trim() ?? "";
  const extras = [field(raw, "CATEGORIES"), field(raw, "CATEGORY"), field(raw, "TYPE")].filter(Boolean).join(". ");
  const everything = `${title}\n${extras}\n${description}`;

  const date = field(raw, "DATE");
  const time = field(raw, "TIME");
  const start = field(raw, "START");
  let startsAtIso = feedTime(start);
  let endsAtIso = feedTime(field(raw, "END"));
  const span = /^(\d{2}:\d{2}) - (\d{2}:\d{2}|\?)$/.exec(time ?? "");
  if (!startsAtIso && date) {
    if (/^\d{4}-\d{2}-\d{2}/.test(date)) {
      startsAtIso = `${date.slice(0, 10)}T${span?.[1] ?? "00:00"}`;
      if (span && span[2] !== "?") endsAtIso = `${date.slice(0, 10)}T${span[2]}`;
    } else if (/\d{2}:\d{2}:\d{2}\s+(?:[+-]\d{4}|[A-Z]{2,4})$/.test(date)) {
      startsAtIso = feedTime(date);
    }
  }
  if (!startsAtIso) {
    const where = [date, time].filter(Boolean).join(" ") || description;
    const day = findDay(where);
    if (day) {
      const times = findTimes(where);
      startsAtIso = `${day}T${times.start === null ? "00:00" : clock(times.start)}`;
      if (times.end !== null && times.start !== null && times.end > times.start) endsAtIso ??= `${day}T${clock(times.end)}`;
    }
  }

  const food = findFood(title, description);
  const firstLine = sentences(description).find((s) => s.length > 20 && s !== title) ?? "";
  return {
    title,
    summary: firstLine.length > 220 ? `${firstLine.slice(0, firstLine.lastIndexOf(" ", 217))}…` : firstLine,
    startsAtIso,
    endsAtIso,
    timeText: field(raw, "ALL_DAY") ? "All day" : start ? date : date && !/[+-]\d{4}$/.test(date) ? [date, time].filter(Boolean).join(", ") : null,
    location: field(raw, "LOCATION")?.slice(0, 160) ?? null,
    detailUrl: candidate.detailUrl,
    hasFood: food !== null,
    foodType: food?.type ?? null,
    foodEvidence: food?.evidence ?? null,
    foodConfidence: food?.confidence ?? 0,
    foodValue: food?.value ?? 0,
    isFree: isFree(everything, field(raw, "COST") ?? field(raw, "PRICE")),
    eligibility: eligibilityOf(everything),
    registrationRequired:
      /\b(?:registration (?:is )?required|must register|register (?:now|here|by|at|online|to attend)|rsvp|sign up (?:here|by|to)|registration closes)\b/i.test(everything) &&
      !/\bno (?:registration|rsvp)\b/i.test(everything),
    academicValue: rate(everything, ACADEMIC),
    networkingValue: rate(everything, NETWORKING),
  };
}

const CAMPUSES = ["Vanderbilt", "Belmont", "Lipscomb", "Trevecca", "Fisk", "TSU", "Meharry", "MTSU"];

/** Reads one pasted flyer or page. A person still checks it before it goes live. */
export function draftFromText(text: string, pageTitle: string | null) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const title =
    pageTitle ?? lines.find((l) => l.length >= 5 && l.length <= 120 && !/^https?:/.test(l)) ?? lines[0]?.slice(0, 90) ?? "";
  const event = eventFromCandidate({ title, detailUrl: null, rawText: `TITLE: ${title}\nDESCRIPTION: ${text}` });
  const when = lines.find((l) => TEXT_DATE.test(l) || NUMERIC_DATE.test(l)) ?? null;
  const org =
    CAMPUSES.find((c) => new RegExp(`\\b${c}\\b`, "i").test(text)) ??
    (/tennessee state/i.test(text) ? "TSU" : "Unknown");
  const place =
    lines.map((l) => /^(?:where|location|place)\s*[:\-–]\s*(.+)$/i.exec(l)?.[1]).find(Boolean) ??
    lines.map((l) => /\b(?:in|at) (?:the )?([A-Z][\w.'’&-]*(?: [A-Z0-9][\w.'’&-]*)* (?:Hall|Center|Building|Lobby|Library|Room|Chapel|Commons|Quad|Lawn|Auditorium)(?: \d+\w?)?)/.exec(l)?.[1]).find(Boolean) ??
    null;
  const isEvent = Boolean(event && (event.startsAtIso || event.hasFood));
  const missing = [!event?.startsAtIso && "date", !place && "location", org === "Unknown" && "campus"].filter(
    (m): m is string => Boolean(m),
  );
  return {
    ...(event ?? eventFromCandidate({ title: "Untitled tip", detailUrl: null, rawText: "" })!),
    isEvent,
    rejectReason: isEvent ? null : "No date and no mention of food, so this doesn't look like an event.",
    org,
    location: place,
    timeText: when?.slice(0, 160) ?? null,
    missing,
  };
}
