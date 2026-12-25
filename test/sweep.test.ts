import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sweepEmployerBoards } from "../src/sweep.ts";

const offer = `{company:"acme",title:"AI Engineer",url:"https://jobs.lever.co/acme/1",location:"Remote",postedAt:"2026-12-20"}`;
const run = (script: string, limitMs = 5000) => {
  const careerOpsDir = mkdtempSync(join(tmpdir(), "career-ops-"));
  const home = mkdtempSync(join(tmpdir(), "home-"));
  writeFileSync(join(careerOpsDir, "scan-ats-full.mjs"), script);
  return sweepEmployerBoards({ careerOpsDir, home, maxAgeDays: 14, limitMs, sources: ["lever"] }).then((result) => ({ ...result, home }));
};

test("returns what career-ops found, giving it a private folder and title filter", async () => {
  const { offers, failures, home } = await run(`
    import { readFileSync } from "node:fs";
    const filter = readFileSync(process.env.CAREER_OPS_ROOT + "/portals.yml", "utf8");
    if (!filter.includes("Automation") || !process.argv.includes("--resume-if-compatible") || !process.argv.join(" ").includes("--since 14 --ats lever")) process.exit(3);
    console.log(JSON.stringify({ offers: [${offer}], companiesScanned: 5, companiesAvailable: 5 }));`);
  assert.deepEqual(failures, []);
  assert.equal(offers[0]!.title, "AI Engineer");
  assert.ok(readFileSync(join(home, "career-ops", "lever", "portals.yml"), "utf8"));
});

test("stops at the time limit and keeps what was found so far", async () => {
  const { offers, progress } = await run(`
    process.on("SIGTERM", () => { console.log(JSON.stringify({ stoppedEarly: true, offers: [${offer}], companiesScanned: 2, companiesAvailable: 9 })); process.exit(0); });
    setInterval(() => {}, 1000);`, 700);
  assert.equal(offers.length, 1);
  assert.deepEqual(progress, ["lever: 2 of 9 boards, continues next run"]);
});

test("reports a crash instead of looking like a quiet day", async () => {
  const { offers, failures } = await run(`console.error("boom"); process.exit(1);`);
  assert.deepEqual(offers, []);
  assert.match(failures[0]!, /^lever boards: .*boom/);
});
