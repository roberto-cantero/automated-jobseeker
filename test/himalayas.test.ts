import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchHimalayas } from "../src/himalayas.ts";
import { HttpError } from "../src/web.ts";

const now = new Date(1798160000 * 1000);
const noWait = { now, maxAgeDays: 30, sleep: async () => {} };
const raw = (n: number, pubDate = 1798054267) => ({ guid: `https://himalayas.app/j/${n}`, title: `Job ${n}`, companyName: "Acme", locationRestrictions: ["Philippines"], description: "<p>Build &amp; run n8n</p><li>Python</li>", pubDate, minSalary: 3500, maxSalary: 5000, currency: "USD", salaryPeriod: "monthly" });

test("reads every page of every search once and converts postings", async () => {
  const pages: Record<string, unknown[]> = { "a|1": Array.from({ length: 20 }, (_, i) => raw(i)), "a|2": [raw(20)], "b|1": [raw(3)] };
  const { postings, failures } = await fetchHimalayas(["a", "b"], "PH", { ...noWait, get: async (url) => {
    const q = new URL(url).searchParams;
    assert.equal(q.get("country"), "PH");
    return { jobs: pages[`${q.get("q")}|${q.get("page")}`] ?? [] };
  } });
  assert.equal(postings.length, 21);
  assert.deepEqual(failures, []);
  assert.equal(postings[0]!.description, "Build & run n8n Python");
  assert.deepEqual(postings[0]!.pay, { min: 3500, max: 5000, currency: "USD", period: "month" });
  assert.equal(postings[0]!.postedAt.getTime(), 1798054267000);
});

test("reports a failed search and still returns the others", async () => {
  const { postings, failures } = await fetchHimalayas(["bad", "good"], "PH", { ...noWait, get: async (url) => {
    if (url.includes("q=bad")) throw new HttpError(500);
    return { jobs: [raw(1)] };
  } });
  assert.equal(postings.length, 1);
  assert.deepEqual(failures, ["bad: HTTP 500"]);
});

test("leaves old postings out, and stops only when a whole page is too old", async () => {
  // "Recent" order is approximate: one stray old posting must not hide the fresh pages after it.
  const old = 1790000000;
  const pages = [
    Array.from({ length: 20 }, (_, i) => raw(i, i === 3 ? old : undefined)),
    Array.from({ length: 20 }, (_, i) => raw(20 + i)),
    Array.from({ length: 20 }, (_, i) => raw(40 + i, old)),
    Array.from({ length: 20 }, (_, i) => raw(60 + i)),
  ];
  let calls = 0;
  const { postings } = await fetchHimalayas(["a"], "PH", { ...noWait, get: async () => ({ jobs: pages[calls++] }) });
  assert.equal(calls, 3);
  assert.equal(postings.length, 39);
});

test("waits as told when rate limited, then carries on", async () => {
  const waits: number[] = [];
  let calls = 0;
  const { postings, failures } = await fetchHimalayas(["a"], "PH", { ...noWait, sleep: async (ms) => void waits.push(ms), get: async () => {
    if (++calls === 1) throw new HttpError(429, 7);
    return { jobs: [raw(1)] };
  } });
  assert.equal(postings.length, 1);
  assert.deepEqual(failures, []);
  assert.ok(waits.includes(7000));
});
