import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchDetails, type Offer } from "../src/employer-boards.ts";
import { HttpError } from "../src/web.ts";

const offer = (over: Partial<Offer>): Offer => ({ company: "acme", title: "AI Engineer", url: "https://job-boards.greenhouse.io/acme/jobs/12", location: "Remote", postedAt: "2026-12-20", ...over });
const profile = { country: "Philippines", placeNames: ["Philippines", "Asia"] };
const sleep = async () => {};

test("reads a Greenhouse posting: escaped description, company name, pay", async () => {
  const { postings } = await fetchDetails([offer({ location: "Remote - Asia" })], profile, { sleep, get: async (url) => {
    assert.equal(url, "https://boards-api.greenhouse.io/v1/boards/acme/jobs/12?pay_transparency=true");
    return { title: "AI Engineer", company_name: "Acme Inc.", content: "&lt;p&gt;Build &amp;amp; ship&lt;/p&gt;", location: { name: "Remote - Asia" }, pay_input_ranges: [{ min_cents: 6000000, max_cents: 9000000, currency_type: "USD" }] };
  } });
  assert.deepEqual(postings[0], {
    url: "https://job-boards.greenhouse.io/acme/jobs/12", title: "AI Engineer", company: "Acme Inc.", countries: ["Philippines"], remote: true,
    description: "Build & ship", postedAt: new Date("2026-12-20"), pay: { min: 60000, max: 90000, currency: "USD", period: "year" },
  });
});

test("reads a Lever posting, including its requirement lists, and knows it is on-site", async () => {
  const { postings } = await fetchDetails([offer({ url: "https://jobs.lever.co/acme/ab-1", location: "Philippines" })], profile, { sleep, get: async (url) => {
    assert.equal(url, "https://api.lever.co/v0/postings/acme/ab-1");
    return { text: "AI Engineer", descriptionPlain: "Intro.", lists: [{ text: "Needs", content: "<li>n8n</li>" }], additionalPlain: "End.", categories: { allLocations: ["Philippines"] }, workplaceType: "onsite", salaryRange: { min: 3000, max: 4000, currency: "USD", interval: "per-month-salary" } };
  } });
  assert.equal(postings[0]!.description, "Intro. Needs n8n End.");
  assert.equal(postings[0]!.remote, false);
  assert.deepEqual(postings[0]!.pay, { min: 3000, max: 4000, currency: "USD", period: "month" });
});

test("reads several Ashby postings from one request to the company's board", async () => {
  let calls = 0;
  const job = (id: string) => ({ jobUrl: `https://jobs.ashbyhq.com/Acme%20Co/${id}`, title: `Job ${id}`, location: "Remote", secondaryLocations: [{ location: "Asia" }], isRemote: true, descriptionPlain: "Text",
    compensation: { compensationTiers: [{ components: [{ compensationType: "Salary", interval: "1 YEAR", currencyCode: "USD", minValue: 50000, maxValue: 80000 }] }] } });
  const { postings } = await fetchDetails(["1", "2"].map((id) => offer({ company: "Acme%20Co", url: `https://jobs.ashbyhq.com/Acme%20Co/${id}` })), profile, { sleep, get: async (url) => {
    calls++;
    assert.equal(url, "https://api.ashbyhq.com/posting-api/job-board/Acme%20Co?includeCompensation=true");
    return { jobs: [job("1"), job("2")] };
  } });
  assert.equal(calls, 1);
  assert.equal(postings.length, 2);
  assert.deepEqual(postings[0]!.countries, ["Philippines"]);
  assert.equal(postings[0]!.pay!.max, 80000);
});

test("skips jobs elsewhere without a request, drops closed ones, and keeps failures to retry", async () => {
  const asked: string[] = [];
  const result = await fetchDetails([
    offer({ location: "Remote, US" }), offer({ url: "https://job-boards.greenhouse.io/acme/jobs/404" }), offer({ url: "https://job-boards.greenhouse.io/acme/jobs/500" }),
  ], profile, { sleep, get: async (url) => {
    asked.push(url);
    throw new HttpError(url.includes("/404") ? 404 : 500);
  } });
  assert.equal(result.elsewhere, 1);
  assert.equal(asked.length, 2);
  assert.deepEqual(result.retry.map((o) => o.url), ["https://job-boards.greenhouse.io/acme/jobs/500"]);
});

test("a location of just 'Remote' leaves the countries unstated", async () => {
  const { postings } = await fetchDetails([offer({})], profile, { sleep, get: async () => ({ title: "AI Engineer", content: "x", location: { name: "Remote" } }) });
  assert.equal(postings[0]!.countries, undefined);
});

test("reads a Greenhouse job hosted on the employer's own site, and reports links it cannot read", async () => {
  const asked: string[] = [];
  const { postings, unreadable } = await fetchDetails([
    offer({ company: "acme", url: "https://www.acme.com/careers?gh_jid=77#open" }), offer({ url: "https://jobs.unknown.example/1" }),
  ], profile, { sleep, get: async (url) => {
    asked.push(url);
    return { title: "AI Engineer", content: "x", location: { name: "Remote" } };
  } });
  assert.deepEqual(asked, ["https://boards-api.greenhouse.io/v1/boards/acme/jobs/77?pay_transparency=true"]);
  assert.equal(postings.length, 1);
  assert.equal(unreadable, 1);
});
