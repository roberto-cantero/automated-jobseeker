# Build beside career-ops, not inside it

[career-ops](https://github.com/santifer/career-ops) (MIT) already covers scanning thousands of employer boards, scoring, tailoring and tracking, so we use it unmodified and exchange files with it. Country and hours eligibility, Demos, sending and the learning loop live here. Sending cannot be a career-ops plugin: its plugin rules exclude it, and its acceptable-use policy rejects sending without human review, which ADR 0002 satisfies.

## Considered Options

- **Fork it**: rejected. It changes daily, and a fork would rot.
- **Write everything ourselves**: rejected. Months of work already done well elsewhere.
