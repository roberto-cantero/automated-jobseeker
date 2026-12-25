import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { updateEmployerStore } from "../src/employer-store.ts";
import { HttpError } from "../src/web.ts";

const now = new Date("2026-12-25T00:00:00Z");
const profile = { country: "Philippines", placeNames: ["Philippines"], maxAgeDays: 30 };
const offer = (id: string, postedAt = "2026-12-20") => ({ company: "acme", title: `AI ${id}`, url: `https://jobs.lever.co/acme/${id}`, location: "Remote", postedAt });
const details = async (url: string) => ({ text: `AI ${url.at(-1)}`, descriptionPlain: "x", workplaceType: "remote", categories: { location: "Remote" } });
const sleep = async () => {};

test("remembers postings between runs, retries failures, and forgets old ones", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "store-")), "store.json");
  const first = await updateEmployerStore(path, [offer("1"), offer("2")], profile, now, { sleep, get: async (url) => {
    if (url.endsWith("2")) throw new HttpError(500);
    return details(url);
  } });
  assert.deepEqual([first.postings.length, first.waiting], [1, 1]);

  const second = await updateEmployerStore(path, [offer("1")], profile, now, { sleep, get: details });
  assert.deepEqual(second.postings.map((p) => p.title), ["AI 1", "AI 2"]);
  assert.ok(second.postings[0]!.postedAt instanceof Date);

  const later = await updateEmployerStore(path, [], profile, new Date("2027-02-01"), { sleep, get: details });
  assert.equal(later.postings.length, 0);
});

test("does not lose new offers if the run dies while reading them", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "store-")), "store.json");
  await assert.rejects(updateEmployerStore(path, [offer("1")], profile, now, { sleep, get: details, onSaved: () => { throw new Error("killed"); } }));
  const next = await updateEmployerStore(path, [], profile, now, { sleep, get: details });
  assert.equal(next.postings.length, 1);
});
