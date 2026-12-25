# automated-jobseeker

An agent that finds remote jobs one person can realistically win, prepares a strong application for each, and learns from the replies. It aims for proof over volume: fewer, better applications, each approved by a human.

## What works today

`npm run shortlist` reads recent postings from [Himalayas](https://himalayas.app), reads each description (not just the title), and drops the ones the applicant cannot take: closed to their country, outside their working hours in winter or summer, below their pay floor, or asking for far more experience. It ranks the rest and lists what still needs confirming.

## Set up

Needs Node 22.18 or newer.

```bash
mkdir -p ~/jobseeker-private && cp examples/profile.example.json ~/jobseeker-private/profile.json
```

Edit that file, then run:

```bash
npm run shortlist
```

Results are written to `~/jobseeker-private/shortlist.md`. Personal data stays in that folder, never in this repo.

## Where it is going

See the [spec](.scratch/first-release/spec.md), its [tickets](.scratch/first-release/issues), the [glossary](GLOSSARY.md) and the [decisions](docs/adr).
