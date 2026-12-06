# Business banking: dashboard and feature plan

Direction only, nothing built. Source: `Corporate_Banking_RTM_Matrix.xlsx` (RTM v1.0, 2026-12-04) read against
PRODUCT.md, the WORKING_LOG and the code under `/business`. Written 2026-12-06.

---

## 1. What the matrix changes

The RTM is newer than parts of PRODUCT.md. Seven places disagree with what the prototype does today. Each needs a
call before the matching work starts.

| # | RTM says | Prototype today | Recommendation |
|---|---|---|---|
| 1 | Client self-administration is **disabled** (FR-ADM-01, "Excluded"). The Super Admin delegates roles by sending the bank a request letter | Option C: the company's admin adds users and changes access, approved by a second person (`/business/administration`) | Follow the bank. Turn Administration into **Company**: a read-only view of people, roles, limits and accounts, plus **Request a Change**, which reuses the enrolment letter generator. **Decided 2026-12-06** |
| 2 | SWIFT trade finance is **Active, Must** (FR-COR-12), with the USD 200k advance-payment rule (FR-COR-12a). Trade Inquiry is disabled | PRODUCT marks Trade `[NOT IN v2]` and holds it | Bring Trade back, reshaped around the document checklist and the 200k rule (§4.6). Leave Trade Inquiry out |
| 3 | Scheduled and recurring payments (FR-COR-31) | A separate Standing Orders area | Fold standing orders into one **When** step on every payment flow: Now, On a date, Repeat. Scheduled payments get their own list, not a separate creation path. **Decided 2026-12-06** |
| 4 | Six roles: Viewer, Initiator, Reviewer, Authoriser, Sole Proprietor, **Super Admin (combined)** | Five, one per person. Admin holds no payment role. No Viewer | Model a person as a **set of capabilities**, not a single role. The Super Admin is Initiator + Authoriser + Viewer of everything. This also closes the open gap on combined roles at activation |
| 5 | Dual Initiator + Authoriser: **one OTP executes straight through** (FR-COR-07) | Every company payment goes to a second person | Add straight-through for anyone holding both, unless the mandate says "two to sign". The review screen says so before the code: "You can authorise this yourself. It leaves when you enter the code." |
| 6 | Bulk on the legacy engine is Notepad `.txt` only, no CSV, and MoMo bulk is unsupported until the revamp (FR-COR-15, -15a, -16) | Bulk stub with GIP, ACH and NRT | Design for the revamp the BRD asks for (mixed rails including MoMo), but accept the bank's `.txt` layout as one of the formats so legacy users can bring their existing files. Ask the bank which engine Phase 1 runs on |
| 7 | Term Deposits and Direct Loans are on the old menu but inactive; Loans are view-only (OS-05, FR-RET-14) | Business and SME loans sit on the personal Loans page | Show loans view-only inside Accounts. Don't show inactive features at all (permissions hide, they don't disable) |

Smaller facts to bring in: unset limits default to GHS 10,000 (FR-COR-08); a quick statement covers up to three
months, longer needs a formal request (FR-COR-36); single transfers cost about 15 against about 2 per bulk line
(FR-COR-25; the unit "CBITs" needs confirming); accounts across Customer IDs can merge into one group if the
signatories match (FR-COR-13); ERP batches always go through approval (FR-COR-40).

## 2. The dashboard

### The moment
A finance officer, accountant or director opens it at the start of the day, or because a phone buzzed with "a
payment is waiting". Not dread like personal banking: **responsibility**. Two questions, in this order:

1. What can the company spend?
2. What is waiting on me, and what will happen if I don't act?

### One dashboard, composed by capability
Don't build six dashboards. Build one page whose rows appear only when the person's capabilities give them a
reason. That keeps every role on the same mental map, and a person who gains a capability just gets an extra
row.

```
Greeting · Company name · what you can do         [Send a Payment] [Pay in Bulk]   ← initiators only

HERO   Available across 6 accounts
       GHS 4,812,300.00   (eye)
       Foreign currency counted in GHS at today's rate

NEEDS YOU   (amber rows, first, only when something exists)
  3 payments to authorise · GHS 482,000                          Authorise
  1 payment sent back to you · "wrong invoice number"            Fix
  2 scheduled for tomorrow aren't approved yet, so they won't run  Review
  Bulk payroll: 4 lines failed · GHS 12,400                      Fix lines
  Advance payment documents due for Shanghai Textiles            Upload

COMING UP          next 7 days, scheduled and recurring, with approval status
IN PROGRESS        payments and batches on their way through approval (who holds them now)
RECENT ACTIVITY    money in and out
ACCOUNTS           grouped by company when a group spans more than one Customer ID
```

### What each person sees

| Panel | Viewer | Initiator | Reviewer | Authoriser | Super Admin | Sole Proprietor |
|---|---|---|---|---|---|---|
| Hero: available cash (their visible accounts only) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Payment buttons in the header | | ✓ | | | ✓ | ✓ (no Bulk if one account) |
| Needs you: to review / to authorise | | | ✓ | ✓ | ✓ | |
| Needs you: sent back, failed lines, trade documents | | ✓ | | | ✓ | ✓ |
| Needs you: unapproved scheduled payments | | | ✓ | ✓ | ✓ | |
| Today's limit left (a line under the queue) | | ✓ | | ✓ | ✓ | ✓ |
| Coming up | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| In progress | ✓ (read-only) | ✓ (theirs) | ✓ | ✓ | ✓ (all) | |
| Recent activity, accounts | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Access requests in flight | | | | | ✓ | |

### The calls
1. **Needs-you rows are grouped by kind, not listed one per payment.** "3 payments to authorise · GHS 482,000"
   scales to fifty payments; a list of three doesn't. The row opens the filtered queue. *Trade-off:* one more tap
   to a single payment; an urgent one can still lead its row ("including 1 urgent").
2. **Unapproved scheduled payments are the most valuable warning on the page.** FR-COR-31 says they silently won't
   run. Say it the day before, to the people who can approve them. Derived from the schedule and the approval
   queue, nothing invented.
3. **Coming up checks cash against what's scheduled.** Funds are checked at execution, so warn early: "Payroll on
   the 28th needs GHS 310,000 from Operating Account; GHS 220,000 is there today." Neutral wording, an amber row
   only when it won't cover. *Trade-off:* needs per-account scheduled totals in the mock ledger.
4. **Today's limit left sits under the queue, not in a tile.** An authoriser who can't release because the daily
   limit ran out needs to know before opening the payment. One caption line: "GHS 1.2M of your GHS 5M left today".
5. **The Viewer gets a calm page, not an empty one.** Hero, coming up, in progress (read-only, so they can answer
   "has the supplier been paid?"), activity, accounts, and Statement in the header where others have payment
   buttons.
6. **No charts on Home.** Business spend analysis (FR-COR-45) answers a different question on a different visit.
   It goes in Reports when that exists.
7. **Phone width shows the hero and Needs you first.** That's the web on a phone; the Approval App is a separate
   product (§4.9).

### Copy
- Hero lead-in: "Available across 6 accounts" / "Available in Operating Account"
- Sent back: "Sent back by Ama Owusu: wrong invoice number" → **Fix**
- Scheduled not approved: "2 payments for tomorrow aren't approved yet. They won't run until they are." → **Review**
- Cash short: "Payroll on 28 Dec needs GHS 310,000. Operating Account has GHS 220,000 today." → **Move money**
- Limit: "GHS 1,200,000 of your GHS 5,000,000 daily limit left"
- Empty Needs you: no row at all. Normal state is silent.
- Viewer, nothing in progress: "Nothing is on its way through approval."

### Gate check
- **In control?** Yes. The two questions are answered above the fold, and every warning names the account, the
  amount and the date.
- **Without judgment?** Yes. Sent-back and failed lines say why and offer the fix in the same row. Nothing is red.
- **Lighter?** Yes, with one caveat: grouping the queue adds a tap for a single urgent payment. Accepted.

### Cut
Net worth chart (no action today), spend-by-category tiles (Reports), promotions or loan offers (never on a money
screen), Trade Inquiry and Term Deposits links (inactive), "Active" badges on accounts.

## 3. Navigation

```
Home
Accounts          balances, statements (3-month quick download, longer by request), loans view-only, mandate
Send & Pay        Send a Payment · Pay in Bulk · Taxes & SSNIT · Pay Abroad (PAPSS) · Between Own Accounts (FX) · Scheduled
Cards & Cash      Virtual cards · Cash tokens (cardless)
Trade             if eligible: advance and open-account payments, documents
Approvals         one queue for everything: payments, batches, ERP batches, trade, cards, cash tokens
Transactions      the ledger, plus batches with line status
Recipients        saved beneficiaries and groups
Company           people, roles, limits, accounts (read-only) and Request a Change
```

Send & Pay, Cards & Cash and Trade appear only for initiators. Approvals only for reviewers and authorisers. Company
for everyone, with Request a Change for the Super Admin only.

## 4. How each feature ties in

Speed comes from building **five shared engines once** and making every feature a thin layer on top. The rule:
no feature gets its own approval, its own upload, its own recipient list or its own schedule.

| Engine | Already exists | Used by |
|---|---|---|
| **A. Capabilities and limits** (who may do what, per account, per day) | `roles.ts`, `controls.ts` (single role, user + company limit) | Every screen |
| **B. Approval chain** (review levels → authorise → OTP → release; send back with comment; straight-through for dual roles) | `approvals.ts`, `ApprovalTrail` | Single, bulk, scheduled, statutory, PAPSS, FX, trade, cards, cash tokens, ERP batches |
| **C. File intake** (upload or type lines → validate → fix in place → error report download → submit valid lines) | `bulk.ts` (stub), `people-list.ts` (CSV) | Bulk payments, cash tokens, virtual card top-ups |
| **D. Recipient store** (name resolved before amount, saved and grouped under maker-checker) | Personal beneficiaries; business has none (recent suppliers only) | Every payment, bulk groups |
| **E. When** (Now / On a date / Repeat, approved ahead, funds checked at run time) | Standing order form | Every payment rail |

### 4.1 Send a Payment (FR-COR-25)
One flow for every local rail: GCB account, GIP, ACH, NRT, Express, MoMo. Pick a recipient or type a number → the
name resolves → amount → rail picked automatically by speed and cost, with the fee shown and a one-line nudge when
the same payment would cost less in a batch → When → review → submit. Replaces Pay a Supplier.

### 4.2 Pay in Bulk (FR-COR-15, -15a, -16)
Engine C over engine B. Accept the bank's `.txt` layout and a CSV or Excel template. Mixed rails per line. Valid
lines go forward; invalid ones stay on screen to fix, with the downloadable error file the bank already uses. The
batch page shows line status through to the rail. **Repeat last month's payroll** is the biggest time-saver here
and is a known gap.

### 4.3 Taxes & SSNIT (FR-COR-26)
A payment flow with a different "recipient": GRA reference or SSNIT employer number, looked up before the amount.
Supporting document attached on the review step (the role matrix asks for it). Same approval chain.

### 4.4 Pay Abroad: PAPSS (FR-COR-28)
Reuse the personal PAPSS flow's rules (local amount, rate, total GHS debit, all carried to the receipt), inside the
business shell. Screening status shows on the record, never as a scare on the form.

### 4.5 Between Own Accounts (FR-COR-12b)
Own FX ↔ local only, at the bank's rate. Same-currency and same-account options are filtered out, not reported.
Third-party FX is Phase 2, so it doesn't appear.

### 4.6 Trade (FR-COR-12, -12a)
Two doors: **Pay for Goods** (Advance or Open Account) and **Pay for Services**. The flow asks for the documents
the type needs (Open: bill of lading, bill of entry, invoice, IDF; Advance: proforma and IDF). The 200k rule is
shown as a running figure before the amount, never as a rejection after it: "USD 140,000 of advance payments is
waiting on shipping documents. You can send up to USD 60,000 more in advance." Outstanding documents become a
Needs-you row on Home.

### 4.7 Cash tokens (FR-COR-32)
Single token or a CSV batch (engine C) → approval → the token goes to the recipient by SMS. The list shows issued,
redeemed and expired. Open question OI-10 (what happens to expired funds) must be answered before the copy is.

### 4.8 Virtual cards (FR-COR-34)
Create a card for a named employee, top up singly or in bulk (engine C). Card details go to the designated person,
never shown to the initiator. Reuse the personal card sheet.

### 4.9 Approval App (FR-COR-02)
The web Approvals queue is the spec. Same rows, same limits, same restatement above the code. Design the web queue
phone-first so the app is a re-skin, not a second design.

### 4.10 ERP host-to-host (FR-COR-37, -39, -40)
No screen of its own for customers. ERP batches arrive in Approvals with a source ("From SAP · Batch 2026-1206-04")
and follow engine B. Batch and line status live on the batch page. Setup is bank-side (`/admin`).

### 4.11 Accounts, statements, loans (FR-COR-10, -13, -36, FR-RET-14)
Per-user account visibility filters every list and total, including the hero. Group profiles across Customer IDs
group accounts by company. Statement download offers up to three months, then a **Request a Longer Statement**
form. Loans show balance and next repayment, read-only.

### 4.12 Company (FR-COR-04, -08, FR-ADM-01)
Read-only: people, their capabilities, limits and accounts; the mandate explained in place. The Super Admin gets
Request a Change, which writes the letter (reuse `request-letter.ts`) and tracks it until the bank applies it.

## 5. Build order

Ordered by what unblocks the most, not by menu position.

1. **Foundation.** Capabilities (engine A) with Viewer and Super Admin, straight-through for dual roles, account
   visibility per user, the 10,000 default, per-account daily limits. Then rebuild **Home** on it. Everything
   after this inherits roles for free.
2. **Send a Payment + Recipients + When** (engines B, D, E). Replaces Pay a Supplier and Standing Orders. Covers the
   largest number of daily payments.
3. **Pay in Bulk** (engine C). The biggest saving for customers (about 2 per line against 15) and the busiest
   approver screen. Batch page with line status.
4. **Taxes & SSNIT, Pay Abroad, Between Own Accounts.** Thin layers on 2, roughly a day each.
5. **Cards & Cash.** Thin layers on 3.
6. **Trade.** Its own document logic; reuses B.
7. **Company and statements.** Request a Change, longer statement request, loans view-only, group view.
8. **ERP batch source** in Approvals and the batch page.

## 6. Decisions needed

Decided:
1. ~~Client self-administration~~: Company is read-only with Request a Change (designer, 2026-12-06). Option C's
   screens are retired when the Company page lands.

2. ~~Standing orders~~: one When step in every payment flow (designer, 2026-12-06). The Scheduled list replaces
   Standing Orders.

3. ~~Pay a Supplier~~: becomes Send a Payment, matching the Home button, and covers every local rail
   (designer, 2026-12-06).

From the bank:
4. Does Phase 1 run bulk on the legacy `.txt` engine or the revamp? MoMo bulk depends on it.
5. Is Trade in Phase 1? The RTM and BRD v2 disagree.
6. What unit is "CBITs", and are bulk fees per line?
7. With dual Initiator + Authoriser, does straight-through apply when the mandate says two must sign?
8. What happens to the money on an expired cash token (OI-10)?
