# Automated Jobseeker

Finds remote jobs one applicant can realistically win, prepares a strong application for each, and learns from the replies.

## Language

### Finding work

**Applicant**:
The one person this system applies on behalf of.
_Avoid_: User, candidate

**Posting**:
A single advertised job at a single company, however many boards list it.
_Avoid_: Listing, job, opening, lead

**Eligible**:
Describes a **Posting** the **Applicant** can legally and practically take: open to their country, workable in their hours, and not stating pay below their floor.
_Avoid_: Qualified, matching

**Fit Bar**:
The minimum match between an **Eligible** **Posting** and the **Applicant**'s real experience for it to be worth applying to.
_Avoid_: Score, threshold, cutoff

**Coverage**:
The share of **Postings** above the **Fit Bar** that were applied to. This is what "quantity" means here, not a fixed number per day.
_Avoid_: Volume, quota

**Lane**:
The kind of role a **Posting** is: automation, **Bottleneck Role**, AI engineer, or ML and vision. Lanes set the order of preference.
_Avoid_: Category, track

**Bottleneck Role**:
A role where the person talks to a business, finds what slows it down, and builds the fix themselves. It goes by many titles, so it is recognised by its description.
_Avoid_: Forward deployed engineer, solutions engineer, consultant

### Applying

**Packet**:
Everything needed to apply to one **Posting**: tailored resume, answers, cover note and any **Demo**.
_Avoid_: Application (before it is sent), bundle

**Application**:
A **Packet** that has been sent to the employer.
_Avoid_: Submission

**Approval**:
The **Applicant**'s yes to one **Packet** after reading it. Every **Packet** needs one, whoever sends it.
_Avoid_: Final Click, review

**Gated Site**:
A site that prohibits automated applications, or that asks the visitor to prove they are human.
_Avoid_: Blocked site, protected site

**Final Click**:
The **Applicant** personally sending a **Packet** that is ready to go. Always required on a **Gated Site**.
_Avoid_: Manual apply, approval

### Standing out

**Fact**:
A statement about the **Applicant** that they have personally confirmed is true and can explain in an interview.
_Avoid_: Claim, bullet, achievement

**Demo**:
A small working automation built for one **Posting**, solving a problem that **Posting** describes.
_Avoid_: Portfolio piece, sample, proof of concept
