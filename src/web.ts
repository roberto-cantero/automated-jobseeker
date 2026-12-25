export class HttpError extends Error {
  status: number;
  retryAfterSeconds: number | undefined;
  constructor(status: number, retryAfterSeconds?: number) {
    super(`HTTP ${status}`);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type Web = {
  get?: (url: string) => Promise<unknown>;
  sleep?: (ms: number) => Promise<unknown>;
};

const MAX_RETRIES = 3;

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new HttpError(response.status, Number(response.headers.get("retry-after")) || undefined);
  return response.json();
}

/** A JSON reader that waits and tries again when a site asks it to slow down. */
export function patientReader({ get = fetchJson, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }: Web) {
  const read = async <T>(url: string): Promise<T> => {
    for (let attempt = 1; ; attempt++) {
      try {
        return (await get(url)) as T;
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 429 || attempt > MAX_RETRIES) throw error;
        await sleep((error.retryAfterSeconds ?? attempt * 5) * 1000);
      }
    }
  };
  return { read, sleep };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, dec, hex, name) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name] ?? whole));
}

export function plainText(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
