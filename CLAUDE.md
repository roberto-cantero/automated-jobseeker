# Automated Jobseeker

This repo is **public**. Never commit anything about the Applicant: resume, contact details, pay, hours, employers applied to, or generated Packets. All of that lives in `JOBSEEKER_HOME` (default `~/jobseeker-private`).

- `npm test` and `npm run typecheck` must pass before committing.
- Node runs the TypeScript directly; there is no build step and no runtime dependency.

## Agent skills

### Issue tracker

Specs and tickets are markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root. See `docs/agents/domain.md`.
