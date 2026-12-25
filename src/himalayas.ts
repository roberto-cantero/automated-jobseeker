import type { Pay, Posting } from "./types.ts";
import { patientReader, plainText, type Web } from "./web.ts";

type Raw = {
  guid: string; title: string; companyName: string; locationRestrictions?: string[]; description?: string; pubDate: number;
  minSalary?: number | null; maxSalary?: number | null; currency?: string | null; salaryPeriod?: string;
};

const SEARCH = "https://himalayas.app/jobs/api/search";
const PAGE_SIZE = 20;
const MAX_PAGES = 15;
const PAUSE_MS = 500;
const PERIODS: Record<string, Pay["period"]> = { hourly: "hour", daily: "day", weekly: "week", monthly: "month", annual: "year" };
function toPosting(raw: Raw): Posting {
  const period = PERIODS[raw.salaryPeriod ?? ""];
  const pay = raw.maxSalary && raw.currency && period ? { min: raw.minSalary ?? 0, max: raw.maxSalary, currency: raw.currency, period } : undefined;
  return {
    url: raw.guid, title: raw.title, company: raw.companyName, countries: raw.locationRestrictions ?? [], remote: true,
    description: plainText(raw.description ?? ""), postedAt: new Date(raw.pubDate * 1000), ...(pay && { pay }),
  };
}

type Options = {
  now: Date;
  /** Postings older than this are left out, and paging stops at a page made up only of them. */
  maxAgeDays: number;
} & Web;

/** Runs each search against Himalayas' public API, newest first, one request at a time. */
export async function fetchHimalayas(searches: string[], countryCode: string, options: Options) {
  const { now, maxAgeDays } = options;
  const { read, sleep } = patientReader(options);
  const oldest = now.getTime() - maxAgeDays * 86_400_000;
  const byUrl = new Map<string, Posting>();
  const failures: string[] = [];

  for (const q of searches) {
    try {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const { jobs = [] } = await read<{ jobs?: Raw[] }>(`${SEARCH}?${new URLSearchParams({ q, country: countryCode, page: String(page), sort: "recent" })}`);
        const recent = jobs.filter((job) => job.pubDate * 1000 >= oldest);
        for (const job of recent) if (!byUrl.has(job.guid)) byUrl.set(job.guid, toPosting(job));
        await sleep(PAUSE_MS);
        if (jobs.length < PAGE_SIZE || recent.length === 0) break;
      }
    } catch (error) {
      failures.push(`${q}: ${(error as Error).message}`);
    }
  }
  return { postings: [...byUrl.values()], failures };
}
