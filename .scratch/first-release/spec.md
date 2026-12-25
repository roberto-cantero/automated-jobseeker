# Spec: first release

## Problem Statement

The Applicant wants a well-paid remote AI automation role. Most remote postings are closed to their country or need hours they cannot work, and boards do not say so until deep in the description. Employers are flooded with generic AI-written applications, so more volume and better prose no longer help.

## Solution

Each day the Applicant gets a short list of Postings they can really take, each with a finished Packet built only from Facts, and for the best ones a Demo. They spend up to 30 minutes giving Approvals. The system sends what it may, leaves the Final Click on Gated Sites, follows up once, and shifts effort to what earns replies.

## User Stories

1. As the Applicant, I want postings closed to my country removed, so that I never prepare for a job I cannot hold.
2. As the Applicant, I want required hours compared with mine in winter and summer, so that a clock change does not break a job I accepted.
3. As the Applicant, I want jobs stating pay below my floor removed and unstated pay flagged, so that I ask early.
4. As the Applicant, I want descriptions read, not just titles, so that Bottleneck Roles with odd titles are found.
5. As the Applicant, I want to see why each Posting was rejected, so that I can correct the rules.
6. As the Applicant, I want a failed source reported, so that a quiet day is not mistaken for no jobs.
7. As the Applicant, I want new Postings separated from ones I have seen, so that my review stays short.
8. As the Applicant, I want employers' own boards searched, so that I find jobs aggregators miss.
9. As the Applicant, I want every number about me confirmed once and stored as a Fact, so that I can defend anything I sent.
10. As the Applicant, I want a Packet blocked if it says something no Fact supports, so that nothing is invented.
11. As the Applicant, I want notes under 150 words in my own voice, so that they read as mine.
12. As the Applicant, I want knockout questions answered honestly, so that no offer is later withdrawn.
13. As the Applicant, I want one screen to approve, edit or skip today's Packets, so that 30 minutes is enough.
14. As the Applicant, I want approved Packets filled in and sent on employers' own forms, so that I do not retype anything.
15. As the Applicant, I want Gated Sites opened with everything ready, so that only the Final Click is left.
16. As the Applicant, I want a Demo for the best two or three Postings a week, so that I show the work instead of describing it.
17. As the Applicant, I want a short email drafted to the hiring person the same day, so that my Packet is seen.
18. As the Applicant, I want one follow-up drafted that adds something new, so that I am remembered without nagging.
19. As the Applicant, I want replies compared by Lane, source and Packet version, so that effort moves to what works.
20. As the Applicant, I want my personal data kept out of the public repo, so that employers see my work and not my search.
21. As a hiring manager, I want to see how this was built, so that I can judge the Applicant's skill directly.

## Implementation Decisions

- One module turns Postings and a profile into a shortlist: kept Postings with a score and things to confirm, and rejected ones with a single reason. Sources only produce Postings.
- Hours are compared as time windows in both seasons. When a Posting offers alternatives, the most workable decides. Up to one hour of clash is flagged; more is rejected.
- Missing information is never grounds to reject. It becomes something to confirm.
- Sources are read through official APIs, slowly, honouring rate limits.
- Personal data is read from and written to a private folder with its own private repo.
- Writing runs on the Applicant's existing Claude plan. No paid API.
- Sending happens from the Applicant's own computer.

## Testing Decisions

- Test what goes in and what comes out, never how a rule is written.
- Two seams: the shortlist function, and each source with its network call replaced. Sending will add one: a local copy of a form.
- Every wrong result found on live data becomes a test before it is fixed.

## Out of Scope

- Solving or avoiding human checks, and bots on sites that prohibit them.
- Unattended sending.
- Freelance gigs and AI-training platforms.
