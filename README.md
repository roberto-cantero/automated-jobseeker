# automated-jobseeker

An agent that finds remote jobs one person can realistically win, prepares a strong application for each, and learns from the replies. It aims for proof over volume: fewer, better applications, each approved by a human.

## What works today

`npm run shortlist` reads recent postings from two kinds of source:

- **Employers' own job boards**, about 16,000 of them on Greenhouse, Lever and Ashby, swept with [career-ops](https://github.com/santifer/career-ops).
- **[Himalayas](https://himalayas.app)**, a remote job board that lists which countries each job accepts.

It reads each description, not just the title, and drops jobs the applicant cannot take: closed to their country, on-site, outside their working hours in winter or summer, below their pay floor, or asking for far more experience. It ranks the rest, merges duplicates, keeps at most three per employer, and lists what still needs confirming.

## Set up

Needs Node 22.19 or newer. Clone career-ops next to your home folder:

```bash
git clone https://github.com/santifer/career-ops ~/career-ops && cd ~/career-ops && npm ci --omit=dev
```

Create your private profile, then edit it:

```bash
mkdir -p ~/jobseeker-private && cp examples/profile.example.json ~/jobseeker-private/profile.json
```

Run it:

```bash
npm run shortlist
```

Results are written to `~/jobseeker-private/shortlist.md`. Personal data stays in that folder, never in this repo.

| Setting | Default | Meaning |
|---|---|---|
| `SWEEP_MINUTES` | `8` | Time limit for employer boards. An unfinished sweep continues next run. `0` skips them. |
| `JOBSEEKER_HOME` | `~/jobseeker-private` | The private folder |
| `CAREER_OPS_DIR` | `~/career-ops` | Where career-ops is |

## Where it is going

See the [spec](.scratch/first-release/spec.md), its [tickets](.scratch/first-release/issues), the [glossary](GLOSSARY.md) and the [decisions](docs/adr).
