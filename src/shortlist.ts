import { checkHours } from "./hours.ts";
import { statedRestriction } from "./place.ts";
import type { Kept, Lane, Pay, Posting, Profile, Shortlist } from "./types.ts";

const AI_TITLE = /\b(ai|ml|machine learning|automations?|n8n|agentic|llm|gohighlevel|ghl|forward deployed|computer vision|gtm engineer|revops|zapier)\b/i;
const ROLE_TITLE = /\b(engineer|developer|architect|specialist|consultant|builder|expert|operator|scientist|automations?|implementation|integrat\w*|residence)\b/i;
const ML_TITLE = /\b(ml|machine learning|computer vision|deep learning)\b/i;
const AUTOMATION_TITLE = /\b(automations?|n8n|zapier|gohighlevel|ghl|agentic|workflow)\b/i;
const OTHER_JOB = /\b(sales rep\w*|sales development|business development|admin\w*|ai training|task creation|account (exec\w*|manager)|recruit\w*|writer|teacher|tutor|annotat\w*|trainer|evaluator|bookkeep\w*|account(ant|ing)|nurse|designer|editor|virtual assistant|executive assistant|customer service|quality control|test automation|qa|sdet|vp|director|head of|influencer)\b/i;
const BUILDING = /\b(n8n|zapier|make\.com|gohighlevel|go high level|automat(?:e|es|ing|ions?)|ai agents?|llms?|rag|langchain|claude|openai|vapi)\b/gi;
const WITH_THE_BUSINESS = /\b(stakeholders?|business owners?|client[- ]facing|customer[- ]facing|discovery|with clients|business teams|bottlenecks?|pain points?|inefficien\w+|process mapping|business problems?)\b/gi;
const QUOTA = /\b(?<!no )(?<!no sales )(sales quota|quota[- ]carrying|carry a (?:\w+ )?quota|commission[- ]only)\b/i;
const YEARS = /(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?\+?\s*(?:years?|yrs)['’]?\s+(?:of\s+)?(?:[\w-]+\s+){0,3}?(?:experience|in|as|with|working|building)\b/gi;

const OFFICE = /\b(hybrid (?:role|position|work\w*|model|schedule|setup)|days? (?:a|per|each) week (?:in|at|from) (?:the|our)\b[^.]{0,20}\boffice|(?:in-office|on-?site) (?:role|position)|work(?:ing)? (?:on-?site|in[- ]office))\b/i;

const LANE_WEIGHT: Record<Lane, number> = { automation: 6, bottleneck: 6, "ai-engineer": 4, "ml-vision": 2 };
const PER_MONTH: Record<Pay["period"], number> = { hour: 160, day: 21.7, week: 4.33, month: 1, year: 1 / 12 };
const DAY_MS = 86_400_000;
/** Most employers that say only "Remote" mean remote within their own country. */
const UNSTATED_COUNTRY_PENALTY = 5;
/** Applying for more than this at one employer looks careless. */
const MAX_PER_COMPANY = 3;

const distinct = (text: string, pattern: RegExp) => new Set([...text.matchAll(pattern)].map((m) => m[0].toLowerCase())).size;
const mentions = (text: string, term: string) => new RegExp(`(?<![\\w])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w])`, "i").test(text);

function laneOf({ title, description }: Posting): Lane | undefined {
  if (OTHER_JOB.test(title)) return;
  const building = distinct(description, BUILDING);
  const business = distinct(description, WITH_THE_BUSINESS);
  const aiTitle = AI_TITLE.test(title);
  const roleTitle = ROLE_TITLE.test(title);
  if ((aiTitle || roleTitle) && building >= 2 && business >= 2) return "bottleneck";
  if (!aiTitle || !roleTitle) return;
  if (AUTOMATION_TITLE.test(title)) return "automation";
  return ML_TITLE.test(title) ? "ml-vision" : "ai-engineer";
}

function monthlyUsd(amount: number, currency: string, period: Pay["period"], rates: Profile["usdRates"]): number | undefined {
  const rate = currency === "USD" ? 1 : rates[currency];
  return rate === undefined ? undefined : amount * rate * PER_MONTH[period];
}

/** The most years any one requirement asks for, taking the low end of a range. */
function yearsRequired(text: string): number {
  return Math.max(0, ...[...text.matchAll(YEARS)].map((m) => Number(m[1])).filter((n) => n <= 15));
}

function judge(posting: Posting, profile: Profile, now: Date): Kept | string {
  const { description, countries, company, pay, remote } = posting;
  if (profile.excludeCompanies.some((name) => name.toLowerCase() === company.toLowerCase())) return "excluded company";
  const lane = laneOf(posting);
  if (!lane) return "not a target role";
  if (QUOTA.test(description)) return "sales quota or commission-only";
  if (remote === false || (remote === undefined && OFFICE.test(description))) return "not remote";
  if (countries?.length && !countries.includes(profile.country)) return `not open to ${profile.country}`;
  const restriction = countries?.length ? undefined : statedRestriction(description, profile.placeNames);
  if (restriction) return `not open to ${profile.country}: "${restriction}"`;

  const floor = monthlyUsd(profile.payFloor.amount, profile.payFloor.currency, "month", profile.usdRates);
  const top = pay?.max ? monthlyUsd(pay.max, pay.currency, pay.period, profile.usdRates) : undefined;
  if (floor !== undefined && top !== undefined && top < floor) return "stated pay below floor";

  const years = yearsRequired(description);
  if (years > profile.maxYears) return `asks for ${years}+ years`;
  const hours = checkHours(`${posting.title}. ${description}`, profile.unavailable, now);
  if (!hours.ok) return hours.note!;

  const confirm = [
    ...(countries ? [] : ["countries not stated"]),
    ...(remote === undefined ? ["remote not stated"] : []),
    ...(hours.note ? [hours.note] : []),
    ...(top === undefined ? ["pay not stated"] : []),
    ...(years > profile.comfortableYears ? [`asks for ${years}+ years`] : []),
  ];
  const skills = profile.skills.filter((skill) => mentions(description, skill));
  const age = Math.max(0, (now.getTime() - posting.postedAt.getTime()) / DAY_MS);
  const score = LANE_WEIGHT[lane] + skills.length * 1.5 + (top === undefined ? 0 : 2) - age / 7 - (countries ? 0 : UNSTATED_COUNTRY_PENALTY) - (years > profile.comfortableYears ? 1.5 : 0);
  return { posting, lane, score: Math.round(score * 10) / 10, skills, confirm };
}

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");
const companyKey = (name: string) => squash(name.toLowerCase().replace(/[\s,.-]+(inc|llc|ltd|limited|corp|gmbh|pty)\b\.?/g, ""));
/** Employer boards often use a longer or shorter web-address version of the company name. */
const sameCompany = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

/** Sorts Postings into those worth a Packet, best first, and those rejected with the reason. */
export function buildShortlist(postings: Posting[], profile: Profile, now: Date): Shortlist {
  type Entry = { company: string; posting: Posting; verdict: Kept | string };
  const byTitle = new Map<string, Entry[]>();
  for (const posting of postings) {
    const company = companyKey(posting.company);
    const title = squash(posting.title);
    const entries = byTitle.get(title) ?? [];
    byTitle.set(title, entries);
    const copy = entries.find((entry) => sameCompany(entry.company, company));
    // Of several copies, the first one the Applicant can take wins.
    if (copy && typeof copy.verdict === "object") continue;
    const verdict = judge(posting, profile, now);
    if (!copy) entries.push({ company, posting, verdict });
    else if (typeof verdict === "object") Object.assign(copy, { posting, verdict });
  }

  const result: Shortlist = { kept: [], rejected: [] };
  const candidates: Kept[] = [];
  for (const { posting, verdict } of [...byTitle.values()].flat()) {
    if (typeof verdict === "string") result.rejected.push({ posting, reason: verdict });
    else candidates.push(verdict);
  }
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    const company = companyKey(candidate.posting.company);
    const others = result.kept.filter((kept) => sameCompany(companyKey(kept.posting.company), company)).length;
    if (others < MAX_PER_COMPANY) result.kept.push(candidate);
    else result.rejected.push({ posting: candidate.posting, reason: "better matches kept at this employer" });
  }
  return result;
}
