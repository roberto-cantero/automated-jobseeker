import { test } from "node:test";
import assert from "node:assert/strict";
import { buildShortlist } from "../src/shortlist.ts";
import type { Posting, Profile } from "../src/types.ts";

const now = new Date("2026-12-25T00:00:00Z");
const profile: Profile = {
  country: "Philippines", countryCode: "PH", placeNames: ["Philippines", "Manila", "Asia"],
  unavailable: { timeZone: "Asia/Manila", from: "01:30", to: "05:30" },
  payFloor: { amount: 2000, currency: "USD" },
  usdRates: { PHP: 1 / 64, GBP: 1.33 },
  maxYears: 4, comfortableYears: 2, maxAgeDays: 45,
  searches: ["ai automation"], skills: ["n8n", "gohighlevel", "python"],
  excludeCompanies: ["GigCo"],
};
const BUILD = "Build n8n workflows and AI agents.";
const posting = (over: Partial<Posting> = {}): Posting => ({
  url: "https://example.com/" + (over.title ?? "a") + (over.company ?? ""), title: "AI Automation Engineer", company: "Acme",
  countries: [], remote: true, description: BUILD, postedAt: new Date("2026-12-24T00:00:00Z"), ...over,
});
const only = (p: Posting) => {
  const { kept, rejected } = buildShortlist([p], profile, now);
  return kept[0] ? { kept: true, ...kept[0] } : { kept: false, reason: rejected[0]!.reason, confirm: [] as string[], lane: "" };
};

test("keeps a relevant posting open worldwide and asks to confirm unstated hours", () => {
  const r = only(posting());
  assert.equal(r.kept, true);
  assert.ok(r.confirm.includes("hours not stated"));
});

test("rejects a posting closed to the applicant's country", () => {
  assert.match(only(posting({ countries: ["United States"] })).reason!, /not open to Philippines/);
  assert.equal(only(posting({ countries: ["Philippines", "India"] })).kept, true);
});

for (const [text, kept] of [
  ["Schedule: 9 AM - 5 PM EST", false],
  ["8:00 AM – 5:00 PM or 9:00 AM – 6:00 PM ET (EST Timezone)", false],
  ["Willing to work between 8 AM - 5 PM CST", false],
  ["Hours: 9am-5pm PST", false],
  ["Standard US business hours", false],
  ["Must be available during EST working hours", false],
  ["This is a graveyard shift", false],
  ["Hours: 9am to 5pm GMT", true],
  ["Hours: 9:00 AM - 5:00 PM AEST", true],
  ["9am-6pm PHT dayshift", true],
  ["Requires 4 hours overlap with US business hours", true],
  ["Requires 6 hours of overlap with US business hours", false],
  ["8am-12pm EST overlap", true],
] as const) test(`hours: "${text}" is ${kept ? "kept" : "rejected"}`, () => {
  const r = only(posting({ description: `${BUILD} ${text}.` }));
  assert.equal(r.kept, kept);
  if (!kept) assert.match(r.reason!, /hours/);
});

test("rejects pay stated below the floor, whatever its currency or period", () => {
  const pay = (max: number, currency: string, period: "hour" | "month" | "year") => only(posting({ pay: { min: 0, max, currency, period } })).kept;
  assert.equal(pay(100_000, "PHP", "month"), false);
  assert.equal(pay(200_000, "PHP", "month"), true);
  assert.equal(pay(10, "USD", "hour"), false);
  assert.equal(pay(60_000, "GBP", "year"), true);
  assert.equal(pay(5, "XYZ", "month"), true, "an unknown currency is never grounds to reject");
});

test("rejects too many years required, marks a stretch, ignores company age", () => {
  const years = (t: string) => only(posting({ description: `${BUILD} ${t}` }));
  assert.match(years("5+ years of experience required").reason!, /5\+ years/);
  assert.ok(years("3 to 6+ years in RevOps or Automation Engineering").confirm.some((c) => /asks for 3\+ years/.test(c)));
  assert.equal(years("We have served clients for 15 years.").kept, true);
  assert.equal(years("2+ years of experience").confirm.some((c) => /years/.test(c)), false);
});

test("finds a bottleneck role hidden behind an ordinary title", () => {
  const r = only(posting({ title: "Operations Builder", description: "Sit with stakeholders, find bottlenecks, then build automations with Zapier and Claude." }));
  assert.equal(r.kept, true);
  assert.equal(r.lane, "bottleneck");
});

test("rejects quota-carrying sales, non-building roles and excluded companies", () => {
  assert.equal(only(posting({ title: "AI Solutions Specialist", description: `${BUILD} Carry a monthly sales quota.` })).kept, false);
  assert.equal(only(posting({ title: "Marketing Writer", description: "Write blog posts." })).kept, false);
  assert.equal(only(posting({ company: "GigCo" })).kept, false);
});

test("rejects sales, admin and AI-training jobs that only mention automation", () => {
  const description = "Work with stakeholders on pain points. We automate with Zapier, Claude and AI agents.";
  for (const title of ["Business Development Representative (BDR)", "Admin Manager", "Senior Software Engineer, AI Training", "Software Engineer (AI Task Creation)"])
    assert.equal(only(posting({ title, description })).kept, false, title);
});

test("a posting that explicitly has no quota is not treated as sales", () => {
  assert.equal(only(posting({ description: `${BUILD} There is no sales quota.` })).kept, true);
});

test("ranks better skill matches and fresher postings first, and drops duplicates", () => {
  const strong = posting({ title: "AI Automation Specialist", description: "n8n, GoHighLevel and Python automations." });
  const old = posting({ title: "AI Automation Developer", postedAt: new Date("2026-11-20T00:00:00Z") });
  const { kept } = buildShortlist([old, posting(), strong, { ...strong, url: "https://other.example/x" }], profile, now);
  assert.deepEqual(kept.map((k) => k.posting.title), ["AI Automation Specialist", "AI Automation Engineer", "AI Automation Developer"]);
});

test("a posting that does not say which countries is kept to confirm, below one that does", () => {
  const { kept } = buildShortlist([posting({ title: "AI Engineer", countries: undefined }), posting({ title: "AI Developer" })], profile, now);
  assert.deepEqual(kept.map((k) => k.posting.title), ["AI Developer", "AI Engineer"]);
  assert.ok(kept[1]!.confirm.includes("countries not stated"));
});

test("a restriction in the text rejects, unless the applicant's country is listed by the employer", () => {
  const description = `${BUILD} You must be based in the United States.`;
  assert.match(only(posting({ description, countries: undefined })).reason!, /not open to Philippines/);
  assert.match(only(posting({ description })).reason!, /not open to Philippines/);
  assert.equal(only(posting({ description, countries: ["Philippines"] })).kept, true);
});

test("rejects on-site jobs and flags ones that do not say", () => {
  assert.match(only(posting({ remote: false })).reason!, /not remote/);
  assert.ok(only(posting({ remote: undefined })).confirm.includes("remote not stated"));
});

test("spots an office requirement in the text when the employer never says remote", () => {
  for (const text of ["You'll work three days a week in the office.", "This is a hybrid role.", "2 days per week in our Manila office."])
    assert.match(only(posting({ remote: undefined, description: `${BUILD} ${text}` })).reason ?? "", /not remote/, text);
  assert.equal(only(posting({ remote: undefined, description: `${BUILD} We build hybrid search. Fully remote team.` })).kept, true);
  assert.equal(only(posting({ remote: true, description: `${BUILD} Some teams are hybrid roles.` })).kept, true);
});

test("recognises one posting on two sources, and a workable copy beats a rejected one", () => {
  const board = posting({ title: "AI Automation Engineer", company: "Paper Lantern, Inc.", countries: ["United States"], url: "https://a.example" });
  const other = posting({ title: "AI  Automation Engineer", company: "paper-lantern-inc", url: "https://b.example" });
  const { kept, rejected } = buildShortlist([board, other, { ...other, url: "https://c.example" }], profile, now);
  assert.deepEqual([kept.map((k) => k.posting.url), rejected.length], [["https://b.example"], 0]);
});

test("matches a company to its longer board name, but not two companies that share a title", () => {
  const same = [posting({ company: "Quill", url: "https://a.example" }), posting({ company: "quillcareer", url: "https://b.example" })];
  assert.equal(buildShortlist(same, profile, now).kept.length, 1);
  const different = [posting({ company: "Acme" }), posting({ company: "Zenith" })];
  assert.equal(buildShortlist(different, profile, now).kept.length, 2);
});

test("keeps only the best three postings from one employer", () => {
  const many = ["Finance", "Investing", "Banking", "Trading", "Payments"].map((team, i) =>
    posting({ title: `AI Engineer, ${team}`, company: "FloodCo", postedAt: new Date(Date.UTC(2026, 11, 24 - i)) }));
  const { kept, rejected } = buildShortlist(many, profile, now);
  assert.deepEqual(kept.map((k) => k.posting.title), ["AI Engineer, Finance", "AI Engineer, Investing", "AI Engineer, Banking"]);
  assert.deepEqual(new Set(rejected.map((r) => r.reason)), new Set(["better matches kept at this employer"]));
});
