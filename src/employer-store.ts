import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fetchDetails, type Offer } from "./employer-boards.ts";
import type { Posting, Profile } from "./types.ts";
import type { Web } from "./web.ts";

type Store = { postings: Posting[]; waiting: Offer[] };

function load(path: string): Store {
  if (!existsSync(path)) return { postings: [], waiting: [] };
  const store = JSON.parse(readFileSync(path, "utf8")) as Store;
  return { ...store, postings: store.postings.map((posting) => ({ ...posting, postedAt: new Date(posting.postedAt) })) };
}

function save(path: string, store: Store) {
  writeFileSync(`${path}.tmp`, JSON.stringify(store));
  renameSync(`${path}.tmp`, path);
}

/** Adds new Offers to the stored employer Postings, reads their details, and drops ones that are too old. */
export async function updateEmployerStore(
  path: string, offers: Offer[], profile: Pick<Profile, "country" | "placeNames" | "maxAgeDays">, now: Date, web: Web & { onSaved?: () => void } = {},
) {
  const oldest = now.getTime() - profile.maxAgeDays * 86_400_000;
  const store = load(path);
  const postings = store.postings.filter((posting) => posting.postedAt.getTime() >= oldest);
  const known = new Set(postings.map((posting) => posting.url));
  const waiting = [...new Map([...store.waiting, ...offers].map((offer) => [offer.url, offer])).values()]
    .filter((offer) => !known.has(offer.url) && !(offer.postedAt && new Date(offer.postedAt).getTime() < oldest));
  // career-ops never reports an Offer twice, so write them down before anything can go wrong.
  save(path, { postings, waiting });
  web.onSaved?.();

  const { postings: read, elsewhere, retry, unreadable } = await fetchDetails(waiting, profile, web);
  postings.push(...read);
  save(path, { postings, waiting: retry });
  return { postings, elsewhere, waiting: retry.length, unreadable };
}
