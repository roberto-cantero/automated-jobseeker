import type { Profile } from "./types.ts";

export type HoursVerdict = { ok: boolean; note?: string };

const ZONES: [RegExp, string][] = [
  [/^(est|edt|et|eastern)$/i, "America/New_York"],
  [/^(cst|cdt|ct|central)$/i, "America/Chicago"],
  [/^(mst|mdt|mt|mountain)$/i, "America/Denver"],
  [/^(pst|pdt|pt|pacific)$/i, "America/Los_Angeles"],
  [/^(gmt|bst|uk)$/i, "Europe/London"],
  [/^(cet|cest)$/i, "Europe/Berlin"],
  [/^(aest|aedt|aet)$/i, "Australia/Sydney"],
  [/^(sgt)$/i, "Asia/Singapore"],
  [/^(pht|manila)$/i, "Asia/Manila"],
];
const ZONE = "(est|edt|et|eastern|cst|cdt|ct|central|mst|mdt|mt|mountain|pst|pdt|pt|pacific|gmt|bst|uk|cet|cest|aest|aedt|aet|sgt|pht|manila)";
const WINDOW = new RegExp(`(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?\\s*(?:-|–|—|to|until)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\s*\\(?${ZONE}\\b`, "gi");
const US = "(?:us|u\\.s\\.|american|new york|est|edt|et|eastern|cst|central|pst|pacific)";
const US_HOURS = new RegExp(`\\b${US}\\.?\\s*(?:time ?zone|time)?\\s*(?:\\((?:est|et|pst|cst)\\)\\s*)?(?:business|working|work|office|day)?\\s*(?:hours|shift|schedule)\\b`, "i");
const NIGHT = /\b(graveyard|night ?shift)\b/i;
const OVERLAP = /(\d{1,2})\s*\+?\s*(?:-\s*\d+\s*)?hours?(?:\s+of)?\s+overlap/i;

const DAY = 1440;
/** Up to this much of the working day may fall in unavailable hours before we reject outright. */
const NEGOTIABLE_MINUTES = 60;
/** A US-morning overlap of this many hours still ends before the Applicant's night. */
const MAX_US_OVERLAP_HOURS = 4;

const mod = (n: number) => ((n % DAY) + DAY) % DAY;

function utcOffset(timeZone: string, at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")!.value;
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

function minutes(hour: string, minute: string | undefined, half: string | undefined): number {
  const h = Number(hour) % 12;
  return (half?.toLowerCase() === "pm" ? h + 12 : h) * 60 + Number(minute ?? 0);
}

function clock(hhmm: string): number {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

/** Minutes shared by two daily windows, either of which may cross midnight. */
function shared(aStart: number, aLength: number, bStart: number, bLength: number): number {
  const gap = mod(bStart - aStart);
  return Math.max(0, Math.min(aLength, gap + bLength) - gap) + Math.max(0, Math.min(aLength, gap - DAY + bLength));
}

/** Decides whether the hours a Posting asks for can be worked, checking winter and summer clocks. */
export function checkHours(text: string, unavailable: Profile["unavailable"], now: Date): HoursVerdict {
  const seasons = [0, 6].map((month) => new Date(Date.UTC(now.getUTCFullYear(), month, 15, 12)));
  const offStart = clock(unavailable.from);
  const offLength = mod(clock(unavailable.to) - offStart);

  const windows = [...text.matchAll(WINDOW)].map((m) => {
    const zone = ZONES.find(([pattern]) => pattern.test(m[7]!))![1];
    const end = minutes(m[4]!, m[5], m[6]);
    let start = minutes(m[1]!, m[2], m[3] ?? m[6]);
    // "9 - 5 pm" means 9 in the morning.
    if (!m[3] && start >= end) start = mod(start - 720);
    const length = mod(end - start);
    const lost = Math.max(...seasons.map((at) => {
      const local = mod(start - utcOffset(zone, at) + utcOffset(unavailable.timeZone, at));
      return shared(local, length, offStart, offLength);
    }));
    return { label: m[0].replace(/\($/, "").trim(), lost };
  });
  if (windows.length) {
    // Several windows are usually alternatives, so the most workable one decides.
    const best = windows.reduce((a, b) => (b.lost < a.lost ? b : a));
    if (best.lost > NEGOTIABLE_MINUTES) return { ok: false, note: `hours clash: ${best.label}` };
    return best.lost > 0 ? { ok: true, note: `hours slightly over: ${best.label}` } : { ok: true };
  }

  const overlap = OVERLAP.exec(text);
  if (overlap) {
    const hours = Number(overlap[1]);
    return hours > MAX_US_OVERLAP_HOURS ? { ok: false, note: `hours clash: ${hours}h overlap` } : { ok: true, note: `confirm which ${hours} hours must overlap` };
  }
  const phrase = US_HOURS.exec(text) ?? NIGHT.exec(text);
  if (phrase) return { ok: false, note: `hours clash: "${phrase[0].trim()}"` };
  return { ok: true, note: "hours not stated" };
}
