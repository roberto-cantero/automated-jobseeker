import type { Pay, Posting } from "./types.ts";

type Raw = {
  guid: string; title: string; companyName: string; locationRestrictions?: string[]; description?: string; pubDate: number;
  minSalary?: number | null; maxSalary?: number | null; currency?: string | null; salaryPeriod?: string;
};

const SEARCH = "https://himalayas.app/jobs/api/search";
const PAGE_SIZE = 20;
const MAX_PAGES = 15;
const MAX_RETRIES = 3;
const PAUSE_MS = 500;
const PERIODS: Record<string, Pay["period"]> = { hourly: "hour", daily: "day", weekly: "week", monthly: "month", annual: "year" };
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function plainText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) =>
      dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name] ?? whole))
    .replace(/\s+/g, " ")
    .trim();
}

function toPosting(raw: Raw): Posting {
  const period = PERIODS[raw.salaryPeriod ?? ""];
  const pay = raw.maxSalary && raw.currency && period ? { min: raw.minSalary ?? 0, max: raw.maxSalary, currency: raw.currency, period } : undefined;
  return {
    url: raw.guid, title: raw.title, company: raw.companyName, countries: raw.locationRestrictions ?? [],
    description: plainText(raw.description ?? ""), postedAt: new Date(raw.pubDate * 1000), ...(pay && { pay }),
  };
}

export class HttpError extends Error {
  status: number;
  retryAfterSeconds: number | undefined;
  constructor(status: number, retryAfterSeconds?: number) {
    super(`HTTP ${status}`);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new HttpError(response.status, Number(response.headers.get("retry-after")) || undefined);
  return response.json();
}

type Options = {
  now: Date;
  /** Postings older than this are left out, and paging stops at a page made up only of them. */
  maxAgeDays: number;
  get?: (url: string) => Promise<unknown>;
  sleep?: (ms: number) => Promise<unknown>;
};

/** Runs each search against Himalayas' public API, newest first, one request at a time. */
export async function fetchHimalayas(searches: string[], countryCode: string, options: Options) {
  const { now, maxAgeDays, get = fetchJson, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = options;
  const oldest = now.getTime() - maxAgeDays * 86_400_000;
  const byUrl = new Map<string, Posting>();
  const failures: string[] = [];

  const getPatiently = async (url: string) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return (await get(url)) as { jobs?: Raw[] };
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 429 || attempt > MAX_RETRIES) throw error;
        await sleep((error.retryAfterSeconds ?? attempt * 5) * 1000);
      }
    }
  };

  for (const q of searches) {
    try {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const { jobs = [] } = await getPatiently(`${SEARCH}?${new URLSearchParams({ q, country: countryCode, page: String(page), sort: "recent" })}`);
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
