import { readLocation } from "./place.ts";
import type { Pay, Posting, Profile } from "./types.ts";
import { decodeEntities, HttpError, patientReader, plainText, type Web } from "./web.ts";

/** A title and location found on an employer's own board, before its description is read. */
export type Offer = { company: string; title: string; url: string; location: string | null; postedAt: string | null };

type Details = { title: string; company?: string; description: string; locations: string[]; remote: boolean | undefined; pay?: Pay };
type Read = <T>(url: string) => Promise<T>;
type Board = { serves: (url: URL) => boolean; read: (url: URL, read: Read, company: string) => Promise<Details | undefined> };

const PAUSE_MS = 150;

const range = (min: number | null | undefined, max: number | null | undefined, currency: string | undefined, period: Pay["period"] | undefined) =>
  max && currency && period ? { pay: { min: min ?? 0, max, currency, period } } : {};

const greenhouse: Board = {
  // Many employers show Greenhouse jobs on their own site, with the job number in the link.
  serves: (url) => /(^|\.)greenhouse\.io$/.test(url.hostname) || url.searchParams.has("gh_jid"),
  async read(url, read, company) {
    type Job = { title: string; company_name?: string; content?: string; location?: { name?: string }; pay_input_ranges?: { min_cents: number; max_cents: number; currency_type: string }[] };
    const id = url.searchParams.get("gh_jid") ?? url.pathname.split("/").at(-1);
    const job = await read<Job>(`https://boards-api.greenhouse.io/v1/boards/${company}/jobs/${id}?pay_transparency=true`);
    const pay = job.pay_input_ranges?.[0];
    const max = (pay?.max_cents ?? 0) / 100;
    const location = job.location?.name ?? "";
    return {
      title: job.title, ...(job.company_name && { company: job.company_name }), description: plainText(decodeEntities(job.content ?? "")),
      locations: [location], remote: /\b(remote|anywhere|distributed)\b/i.test(`${location} ${job.title}`) || undefined,
      // Greenhouse does not say whether a range is hourly or yearly, but the size gives it away.
      ...range((pay?.min_cents ?? 0) / 100, max, pay?.currency_type, max > 1000 ? "year" : "hour"),
    };
  },
};

const LEVER_PERIODS: Record<string, Pay["period"]> = { "per-hour-wage": "hour", "per-day-wage": "day", "per-week-salary": "week", "per-month-salary": "month", "per-year-salary": "year" };
const lever: Board = {
  serves: (url) => url.hostname === "jobs.lever.co",
  async read(url, read) {
    type Job = {
      text: string; descriptionPlain?: string; additionalPlain?: string; lists?: { text: string; content: string }[]; workplaceType?: string;
      categories?: { location?: string; allLocations?: string[] }; salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
    };
    const [, company, id] = url.pathname.split("/");
    const job = await read<Job>(`https://api.lever.co/v0/postings/${company}/${id}`);
    const pay = job.salaryRange;
    return {
      title: job.text,
      description: plainText([job.descriptionPlain, ...(job.lists ?? []).flatMap((list) => [list.text, list.content]), job.additionalPlain].join(" ")),
      locations: job.categories?.allLocations ?? [job.categories?.location ?? ""],
      remote: job.workplaceType === "remote" ? true : job.workplaceType === "onsite" || job.workplaceType === "hybrid" ? false : undefined,
      ...range(pay?.min, pay?.max, pay?.currency, LEVER_PERIODS[pay?.interval ?? ""]),
    };
  },
};

const ASHBY_PERIODS: Record<string, Pay["period"]> = { "1 HOUR": "hour", "1 DAY": "day", "1 WEEK": "week", "1 MONTH": "month", "1 YEAR": "year" };
const ashby: Board = {
  serves: (url) => url.hostname === "jobs.ashbyhq.com",
  async read(url, read) {
    type Component = { compensationType: string; interval: string; currencyCode?: string; minValue?: number | null; maxValue?: number | null };
    type Job = {
      jobUrl: string; title: string; location?: string; secondaryLocations?: { location: string }[]; isRemote?: boolean | null; workplaceType?: string | null;
      descriptionPlain?: string; compensation?: { compensationTiers?: { components?: Component[] }[] };
    };
    const [, company, id] = url.pathname.split("/");
    // Ashby only serves whole boards, so the reader below remembers each one.
    const board = await read<{ jobs?: Job[] }>(`https://api.ashbyhq.com/posting-api/job-board/${company}?includeCompensation=true`);
    const job = board.jobs?.find((candidate) => candidate.jobUrl.endsWith(`/${id}`));
    if (!job) return undefined;
    const pay = job.compensation?.compensationTiers?.flatMap((tier) => tier.components ?? []).find((c) => c.compensationType === "Salary" && c.maxValue);
    return {
      title: job.title, description: plainText(job.descriptionPlain ?? ""),
      locations: [job.location ?? "", ...(job.secondaryLocations ?? []).map((l) => l.location)],
      remote: job.workplaceType === "OnSite" || job.workplaceType === "Hybrid" ? false : (job.isRemote ?? undefined),
      ...range(pay?.minValue, pay?.maxValue, pay?.currencyCode, ASHBY_PERIODS[pay?.interval ?? ""]),
    };
  },
};

const BOARDS = [lever, ashby, greenhouse];

export type DetailsResult = { postings: Posting[]; /** Not open to the Applicant, judged by location alone. */ elsewhere: number; /** Could not be read this time. */ retry: Offer[]; /** Links to sites we do not know how to read. */ unreadable: number };

/** Reads the full description of each Offer that might be open to the Applicant. */
export async function fetchDetails(offers: Offer[], profile: Pick<Profile, "country" | "placeNames">, web: Web = {}): Promise<DetailsResult> {
  const { read, sleep } = patientReader(web);
  const boards = new Map<string, Promise<unknown>>();
  const readOnce: Read = <T>(url: string) => {
    if (!boards.has(url)) boards.set(url, sleep(PAUSE_MS).then(() => read(url)));
    return boards.get(url) as Promise<T>;
  };

  const result: DetailsResult = { postings: [], elsewhere: 0, retry: [], unreadable: 0 };
  for (const offer of offers) {
    if (readLocation(offer.location ?? "", profile.placeNames) === "elsewhere") {
      result.elsewhere++;
      continue;
    }
    const url = new URL(offer.url);
    const board = BOARDS.find((candidate) => candidate.serves(url));
    if (!board) {
      result.unreadable++;
      continue;
    }
    try {
      const details = await board.read(url, readOnce, offer.company);
      if (!details) continue;
      const places = details.locations.map((location) => readLocation(location, profile.placeNames));
      if (places.length && places.every((place) => place === "elsewhere")) {
        result.elsewhere++;
        continue;
      }
      result.postings.push({
        url: offer.url, title: details.title, company: details.company ?? decodeURIComponent(offer.company),
        countries: places.includes("open") ? [profile.country] : undefined, remote: details.remote,
        description: details.description, postedAt: new Date(offer.postedAt ?? Date.now()), ...(details.pay && { pay: details.pay }),
      });
    } catch (error) {
      // 404 and 410 mean the job was taken down. Anything else is worth another try tomorrow.
      if (!(error instanceof HttpError && [404, 410].includes(error.status))) result.retry.push(offer);
    }
  }
  return result;
}
