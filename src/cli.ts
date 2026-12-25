import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { updateEmployerStore } from "./employer-store.ts";
import { fetchHimalayas } from "./himalayas.ts";
import { buildShortlist } from "./shortlist.ts";
import { sweepEmployerBoards } from "./sweep.ts";
import type { Kept, Profile } from "./types.ts";

// Everything personal lives here, outside this public repo.
const home = process.env.JOBSEEKER_HOME ?? join(homedir(), "jobseeker-private");
const profilePath = join(home, "profile.json");
if (!existsSync(profilePath)) {
  console.error(`No profile at ${profilePath}. Copy examples/profile.example.json there and edit it.`);
  process.exit(1);
}
const profile = JSON.parse(readFileSync(profilePath, "utf8")) as Profile;
const seenPath = join(home, "seen.json");
const seen = new Set<string>(existsSync(seenPath) ? JSON.parse(readFileSync(seenPath, "utf8")) : []);

const now = new Date();
const careerOpsDir = process.env.CAREER_OPS_DIR ?? join(homedir(), "career-ops");
const minutes = Number(process.env.SWEEP_MINUTES ?? 8);

const noSweep = { offers: [], progress: [], failures: existsSync(careerOpsDir) ? [] : [`employer boards: career-ops not found at ${careerOpsDir}`] };
const willSweep = minutes > 0 && existsSync(careerOpsDir);
if (willSweep) console.log(`Reading job boards, up to ${minutes} minutes...`);
const [himalayas, sweep] = await Promise.all([
  fetchHimalayas(profile.searches, profile.countryCode, { now, maxAgeDays: profile.maxAgeDays }),
  willSweep ? sweepEmployerBoards({ careerOpsDir, home, maxAgeDays: profile.maxAgeDays, limitMs: minutes * 60_000 }) : noSweep,
]);
const employers = await updateEmployerStore(join(home, "employer-boards.json"), sweep.offers, profile, now);
const failures = [...himalayas.failures, ...sweep.failures, ...(employers.waiting ? [`${employers.waiting} employer postings could not be read, will retry next run`] : []), ...(employers.unreadable ? [`${employers.unreadable} employer postings are on sites this tool cannot read`] : [])];

// Employers' own pages come first: applying there is better than through an aggregator.
const postings = [...employers.postings, ...himalayas.postings];
const { kept, rejected } = buildShortlist(postings, profile, now);

const pay = ({ posting: { pay } }: Kept) => (pay ? `${pay.currency} ${pay.min || "?"}-${pay.max}/${pay.period}` : "not stated");
const row = (k: Kept) => {
  const age = Math.floor((now.getTime() - k.posting.postedAt.getTime()) / 86_400_000);
  const cell = (text: string) => text.replace(/[|\n]/g, " ");
  return `| ${k.score} | [${cell(k.posting.title)}](${k.posting.url}) | ${cell(k.posting.company)} | ${k.lane} | ${pay(k)} | ${age}d | ${k.confirm.map(cell).join("; ")} |`;
};
const table = (items: Kept[]) => ["| Score | Posting | Company | Lane | Pay | Age | Confirm |", "|---|---|---|---|---|---|---|", ...items.map(row)].join("\n");
const fresh = kept.filter((k) => !seen.has(k.posting.url));
const known = kept.filter((k) => seen.has(k.posting.url));
const reasons = Object.entries(Object.groupBy(rejected, (r) => r.reason.replace(/:.*/, "").replace(/\d+\+/, "too many"))).map(([reason, list]) => `- ${reason}: ${list!.length}`);

mkdirSync(home, { recursive: true });
writeFileSync(join(home, "shortlist.md"), [
  `# Shortlist, ${now.toISOString().slice(0, 10)}`, `## New (${fresh.length})`, table(fresh), `## Seen before (${known.length})`, table(known),
  "## Rejected", [...reasons, `- new employer postings located elsewhere: ${employers.elsewhere}`].join("\n"),
  ...(sweep.progress.length ? ["## Employer boards read", sweep.progress.map((line) => `- ${line}`).join("\n")] : []), ...(failures.length ? ["## Problems this run", failures.map((f) => `- ${f}`).join("\n")] : []),
].join("\n\n") + "\n");
writeFileSync(join(home, "shortlist.json"), JSON.stringify({ kept, rejected: rejected.map((r) => ({ url: r.posting.url, title: r.posting.title, company: r.posting.company, reason: r.reason })) }, null, 1));
writeFileSync(seenPath, JSON.stringify([...new Set([...seen, ...kept.map((k) => k.posting.url)])]));
console.log(`${postings.length} postings read, ${kept.length} kept (${fresh.length} new), ${rejected.length} rejected.`);
for (const line of sweep.progress) console.log(`  ${line}`);
if (failures.length) console.error(`Problems: ${failures.join("; ")}`);
console.log(`Open ${join(home, "shortlist.md")}`);
if (!postings.length) process.exit(1);
