# Business banking: how we got here and why

A reading guide to the decisions behind the business (corporate) side as it stands on `main`
(commit `9617a7b`, 2026-12-09). Built from `agents/WORKING_LOG.md`, git history and the last working
sessions. Where the log records no reason, it says so rather than inventing one. This is a summary, not
memory: the rules live in `agents/`.

---

## 1. The shape of the product

| Decision | Why |
|---|---|
| Business is its own surface at `/business/*`, never imported by personal or admin (lint-enforced) | Separate relationships, separate data, roles and copy. It can be lifted out whole, and no business control ever appears on a personal screen. |
| Personal vs Business chosen before login | A customer holding both picks the door they want, so no switcher lives inside either app. |
| MVP 1 scope (team kick-off, 2026-12-08): registration, account setup, authentication, single transfer, bulk upload, multiple approval levels, statements, transaction history, balances, analytics dashboard | Narrower than BRD v2 Phase 1 on purpose. Trade finance, standing orders and the company admin view are hidden behind `lib/launch.ts` flags, and their routes still open by URL. |
| Sidebar: Home, Tasks, Accounts, Send & Pay, Bulk Transfer, Beneficiaries, Transaction History | Exactly the MVP 1 list. Tasks was not on the list given and was kept, because approvals need a home. Beneficiaries was also kept by an agent (logged as a gap). |

## 2. Getting a business onto the platform

- **The business fills in the bank's form online and the letter is written from it.** It is not the paper
  form copied: details, accounts, people, letter. Account codes A to H went, because each person ticks
  accounts instead.
- **Verification stays in-house** (bank meeting). Staff check signatures and pull Flexcube details.
  Nothing is looked up from what the applicant types, so the form never implies a check that did not happen.
- **Six steps now,** with a Business Address step asking only the bank form's required parts (building number,
  street, post box, postal code, town, region). Ghana postal code is the first five characters of the
  GhanaPost address, checked on leaving the field.
- **"Business", never "company",** in copy, because sole proprietors use the same form.
- **Roles are checkboxes (Initiator, Authorizer) plus Viewer, which stands alone.** One person can hold both.
  New people start as Viewer (no power), so approval rights are ticked on purpose.
- **"Inputter" became "Initiator"** (designer override of BRD v2) and **there is no Reviewer role**, as on the
  bank's own form. Every payment goes Initiator, then one Authoriser. `approvalPath()` is where "two to
  sign" would go if the bank wants it.
- **Companies do not administer their own users.** User setup is GCB staff's, on the admin side. This removed
  `/business/administration` and the Administrator role.
- **Pause and resume (variation 3):** once "Your Details" is done the request saves at each step as a draft.
- **The reference stays off the customer's screens.** The bank calls them, and "Request Submitted" never says
  which person will call, because naming the relationship manager would reveal to anyone who typed account
  numbers that the company has one.
- **Desktop shell with steps down the left** (layout 2 of five explored). Phones keep the onboarding card.

## 3. Logging in

- Mobile number plus password, like personal (replacing email login). The business reset goes
  Mobile, then login PIN, then a 6-digit code by email, then a new password. Three wrong PINs pause resets and
  send the person to a branch.
- Business login is open in production; admin login and enrolment stay closed.

## 4. Tasks, approvals and what needs you

- **Approvals became Tasks** (`/business/tasks`): one page for everything waiting on the person. Under Home in
  the sidebar with a live count. A Viewer has none.
- **One status vocabulary everywhere:** Pending Review, Pending Approval, Processing, Completed, Returned,
  Failed, Reversed, Disputed. The verb is "Return", not "send back". One word per state means a badge, a
  filter, a receipt row and the home all say the same thing.
- **The Tasks page:** Incomplete and Completed as tabs with counts, status as a dropdown, and Group by
  (Status, Account, Urgency, None) offered only when it makes two sections or more. No Account filter,
  since grouping covers it and the control row overflowed. Filters, grouping and order live in the URL
  so a view can be shared and survives a refresh. Rows use hairlines here (an override of the no-dividers
  rule), because this is a worklist read top to bottom. The group chevron sits on the left.
- **Settling a task shows the outcome and opens the next one,** not the list. Previous and next stay in
  the approval dock.
- **Approval page, after eight explorations:** the path runs as a pipeline and the approver's own step is the
  form. The decision buttons live in a dock at the bottom of the screen. Return needs a reason, and
  the comment is optional. Comments show without a toggle, and approvers' notes sit in the payment tile.
- **A payment is held when the account cannot cover it** ("Not enough in Payroll"), and the button says why. A
  review step is not held, since it releases nothing.
- **An initiator's own payments waiting on an approver** are filed under Pending Approval but do not count
  towards "needs you", because they are not something the person does.
- **Every receipt state is one row above the receipt, never a band inside it.** Amber with an underlined
  action when there is something to do, quiet when it only informs.

## 5. Beneficiaries and Send & Pay

- Beneficiaries holds Suppliers and Groups. A new supplier or changed bank details need an Authoriser; a
  Super Admin or sole proprietor saves it approved. Pay Group opens Bulk Transfer filled in. Employees and
  payroll wait until we know who may see salaries.
- Pay a Supplier became **Send a Payment**, covering every local rail. Scheduling is one When step (Now, On a
  date, Repeat) inside every payment flow, approved before it is held.

## 6. The home

The home went through five versions this month. The thread running through them:

- **v3:** To Do, bars and Pending Approval, kept from retail's hero split.
- **v4:** Money In and Out in Mercury's style, and one task tile per kind across the top.
- **v5:** the Balances view (the first cross-account total) and Tasks filters in the URL.
- **Now:** fits above the fold.

Decisions inside that last step:

- **Tasks are tiles, one per kind.** For an approver the Pending Approval tile splits into **Total, Urgent
  and On hold**. Three counts answer "how much, how soon, what is stuck" without detail text, after the
  per-type cards were rejected as too busy. This is a trial and an override of "what needs you is a row".
- **Layout: Recent Transactions on the left, Money Movement over Spend by Category on the right.** Rows are
  `auto` and the shorter column stretches, so the panels end together. Re-fit after every change to a panel
  (a standing request).
- **Recent Transactions shows all accounts, ten a page, with Method dropped** and Account kept, so the list
  stays useful without the account selector at the top.
- **Money Movement:** paired bars (not stacked), money in in smoke and money out in amber, the net as the
  one figure with the period menu beside it, and a tooltip with the net. The two colours are tokens
  outside the five categorical ones, since they are a pair rather than a series. Comparison arrows stay
  neutral.
- **Spend by Category is a ring** (variation 3 of four), centre says Total Spend, hover shows one category,
  and there are no Details links. It sits on the same five-plus-Other palette, with colours fixed from the
  longest window.
- **Balances** (total current and available, then pending) is the second view of the money panel.

## 7. Bulk Transfer

A linear flow like the business request: Details, Payments, Check, Review, then code and success.

- **Step list down the left** (shared `StepRail`), compact bar below `xl`. The list is aligned with the content,
  not the page header.
- **Payments step:** one dotted drop zone, with the CSV template and "Add payment manually" as quiet links
  (the manual one stays after a file loads, so a stray payment can be added). The uploaded file is a white
  card inside the field with a soft layered shadow, named by its file name only and removed with an X. Nothing
  auto-advances to Check, so the person confirms what they loaded.
- **Check is wide** so the whole table shows (the shell is 1440px on this route); narrow steps are centred in
  a 560px column.
- **Every step's way forward is docked,** so buttons never move with the content. The dock follows the column.
- **Step swipe** shared with onboarding and the welcome flow. It is a timed curve, not a spring (a
  spring's tail shimmers). The page holds its height between steps, and each step carries its own width so
  one leaving is never stretched into the next one's layout.
- **Card grows in and shrinks out** with the upload and the X.

## 8. Rules that business deliberately bends

These are logged overrides, so a future reader knows they are decisions, not drift:

- Tasks tiles and strip against "what needs you is a row".
- Hairlines between Tasks rows.
- A spinner over the Recent Transactions pager instead of a skeleton.
- A centred spinner for the request form's first load.
- Initiator over BRD's Inputter, and no Reviewer role against BRD v2 FR-COR-05.

## 9. Still open

For the bank (none of these can be settled in the prototype):

- Whether groups need approval of their own, and whether supplier approval needs a one-time code.
- How a Super Admin is requested on the enrolment form.
- Whether to convert USD accounts into one total on Balances (needs a rate source the bank stands behind).
- One mobile used by two companies' users: what separates them?
- SWIFT trade finance is Must in the RTM but not in v2.

For design:

- Held filter on Tasks (the On hold tile opens the full approval list).
- Payments step cannot pick a saved supplier group (it starts only from Beneficiaries).
- The batch page does not show where the file is in its life (Uploaded to Processed).
- The Dev Mode "filled" bulk snapshot still starts at Check.
- `TransactionRow` is a clickable div, so keyboards cannot reach it.
- Preparers no longer see their own pending payments on the home.
- Cleanup: `pending-panel.tsx` and `todo-panel.tsx` are kept but unused.

Nothing from the 2026-12-09 sessions has been viewed in a browser.
