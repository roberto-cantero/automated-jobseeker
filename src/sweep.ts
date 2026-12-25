import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Offer } from "./employer-boards.ts";

/** Broad on purpose: the description decides, but career-ops only sees titles. */
const TITLES = {
  positive: [
    "AI", "ML", "LLM", "Agentic", "Machine Learning", "Computer Vision", "Automation", "Automations", "Workflow", "n8n", "GoHighLevel", "RevOps",
    "Forward Deployed", "Solutions Engineer", "Implementation Engineer", "Integration Engineer", "Integrations Engineer", "GTM Engineer", "Internal Tools",
  ],
  negative: ["Intern", "Director", "VP", "Vice President", "Head of", "Account Executive", "Recruiter", "Counsel"],
};

type Options = {
  careerOpsDir: string;
  /** The private folder. career-ops keeps its progress and history inside it. */
  home: string;
  maxAgeDays: number;
  limitMs: number;
  sources?: string[];
};
type Report = { offers: Offer[]; stoppedEarly?: boolean; companiesScanned?: number; companiesAvailable?: number };

function sweepOne(source: string, { careerOpsDir, home, maxAgeDays, limitMs }: Options): Promise<Report> {
  const root = join(home, "career-ops", source);
  mkdirSync(root, { recursive: true });
  // JSON is valid YAML.
  writeFileSync(join(root, "portals.yml"), JSON.stringify({ title_filter: TITLES }, null, 2));
  const args = ["scan-ats-full.mjs", "--json", "--since", String(maxAgeDays), "--ats", source, "--resume-if-compatible"];
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: careerOpsDir, env: { ...process.env, CAREER_OPS_ROOT: root } });
    // Asked to stop, career-ops saves its place and prints what it has found.
    const timer = setTimeout(() => child.kill("SIGTERM"), limitMs);
    let out = "";
    let lastError = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (lastError = String(chunk).trim().split("\n").at(-1) || lastError));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        resolve(JSON.parse(out) as Report);
      } catch {
        reject(new Error(`career-ops exited ${code}: ${lastError.slice(0, 200)}`));
      }
    });
  });
}

/**
 * Runs career-ops' sweep of public employer boards, one process per applicant tracking system so that
 * each site keeps its own pace. A sweep too long for the time limit carries on in the next run.
 * career-ops reports each Offer only once, so the caller must store what it gets.
 */
export async function sweepEmployerBoards(options: Options) {
  const sources = options.sources ?? ["greenhouse", "lever", "ashby"];
  const reports = await Promise.allSettled(sources.map((source) => sweepOne(source, options)));
  const result = { offers: [] as Offer[], progress: [] as string[], failures: [] as string[] };
  for (const [i, report] of reports.entries()) {
    if (report.status === "rejected") {
      result.failures.push(`${sources[i]} boards: ${(report.reason as Error).message}`);
      continue;
    }
    const { offers, companiesScanned, companiesAvailable, stoppedEarly } = report.value;
    result.offers.push(...offers);
    result.progress.push(`${sources[i]}: ${companiesScanned} of ${companiesAvailable} boards${stoppedEarly ? ", continues next run" : ""}`);
  }
  return result;
}
