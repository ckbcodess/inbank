---
name: gcb-ux-writing
description: >-
  Write and review UX copy for GCB's NIBS prototype: screen titles and headers, onboarding steps,
  empty, loading, error, declined and pending states, buttons and labels, and marketing copy. Use
  whenever you write, rewrite or review customer-facing text for GCB, including "write the header
  for", "what should this say", "rewrite this error", "onboarding copy", "empty state", "promo copy",
  "button label". Voice is calm, direct and formal: never cute, never casual, never legalistic. Use
  alongside fintech-ux for money surfaces, and always within agents/CONSTITUTION.md §1, §5 and §9.
  Do NOT use for Ransford's personal or social writing (ransford-voice), or for formal GCB documents
  such as letters, policies or the BRD.
---

# GCB UX writing

Copy is part of the interface. A header, a button label or an error line changes whether a
person understands what is happening to their money. Write it to be read once, understood
immediately, and acted on without a second question.

Read first: `agents/CONSTITUTION.md` §1 (principles), §5 (type and casing), §9 (interaction).
For a money surface, also run the `fintech-ux` three gates. For a header or flow title, check
`agents/PATTERNS.md` §1 and the flow patterns before writing.

## Voice

Three words, each with one rule.

- **Calm.** Short sentences. State what is happening, not how urgent it feels. No exclamation
  marks, no emoji, no "Oops", no "Almost there!".
- **Direct.** Lead with the action or the fact. Buttons are verb phrases with an object
  ("Verify account", "Fund account"). No hedging ("you might want to", "should be able to").
- **Formal.** Full forms everywhere: no contractions in any customer copy ("do not", "we will",
  "it is"). Never "Let's", "Hey", "Good news".

Never:

- **Cute.** No playful names for steps or features, no puns, no personality in error text.
  A step called "Selfie Match" becomes a check the person understands: "Confirm your identity".
- **Casual.** No slang, no "You're all set", no "No worries", no "Heads up".
- **Legalistic.** No "pursuant to", "hereinafter", "the customer shall", "in accordance with".
  Put the fact in plain words. Terms and legal wording belong behind a link, not on the line.

Casing and terms (full rules in CONSTITUTION §5):

- Questions, descriptions, placeholders and micro-labels: sentence case.
- Headers and option labels: Title Case.
- "Log in" and "log out", never "sign in" or "sign out".

## Before you write

Settle five things: which surface it is (header, step, screen, state, marketing), who reads it
(new retail customer, migrating customer, SME owner, business user), what they have just done,
what they can do next, and whether money moves. If money moves, run the three gates and name any
"no" out loud in your reply.

## Surface rules

### Headers (page titles, step headers, dialog titles)

- One line. Name what the screen is for. Ask a question only when the screen asks the person to
  choose ("Which account do you want to pay from?").
- Do not add a subtitle that repeats the header. Add body text only when it gives a fact the person
  needs.
- Onboarding headers name the task, not a feeling. "Verify your account", not "Let's get you started".

### Onboarding

- One job per step. The header states the task. The body says what they will need or what
  happens next, in one sentence.
- Tell them what to prepare before the step starts ("Have your Ghana Card ready."), not during it.
- The primary button names the next step. Use "Continue" only when no better name exists.
- Never ask again for something already chosen. Offer Back instead.
- Status must match reality. Say "set up" only when the account is set up, and say "funded" only
  when it holds money.

### Marketing copy

- In the app: never on the balance surface, never above the dashboard fold, never inside a
  payment or balance screen (CONSTITUTION §1).
- Every rate, fee, eligibility or arrival claim carries its condition in the same sentence or a
  linked disclosure. No "best" or "fastest" without a source.
- Be specific: "Transfers to GCB accounts arrive instantly", not "Fast, easy banking".
- Never sell with fear or urgency ("Don't miss out").
- External marketing copy needs bank approval before it is published. Flag it; do not publish it.
  Approver: open question.

### Screens (labels, helper text, placeholders)

- Labels come from `Field` (Title Case, from the component). Placeholders carry examples and
  limits. Nothing sits under a field except an error (CONSTITUTION §9).
- Errors say what is wrong and what to do: "Enter a phone number with 10 digits", not "Invalid input".
- Option labels are concrete nouns in Title Case.

### States

Every state answers two questions: what happened, and what the person can do next. Bad news
always comes with a next step.

- **Empty.** Say what will appear here and how to add the first one. Never "Nothing to see here".
- **Loading.** Use a content-shaped skeleton. Add a line of copy only when the wait is long, and
  say what is happening: "Checking your account details".
- **System error.** "We could not load your transactions. Try again, or check your connection."
  Name the retry.
- **Declined or failed payment.** Give the reason in plain words, state whether money moved, and
  give the way forward: "This payment did not go through. No money left your account. Check your
  balance or choose another account."
- **Pending.** Name what is pending and when the person will hear back. Never "Your transfer is
  being processed!".
- **Success.** One line, no celebration, sized to the moment (CONSTITUTION §1: warmth matches the
  moment). "Transfer sent to Abena Owusu."
- **Verification in progress.** Say what the person must do now, roughly how long it takes, and
  what happens after.

## Checks before you hand off

1. **Voice.** Would a cute, casual or legalistic reader find a line to quote back as a joke? If
   so, rewrite it.
2. **Casing.** Questions in sentence case, headers in Title Case, no all caps, no "sign in".
3. **One source per fact.** Amounts, fees and arrival times match the picker, review and receipt.
4. **Honest status.** Every "ready", "set up", "verified" and "funded" is backed by real state.
5. **Length.** The header fits one line at 375px wide with no truncation.
6. **Translation.** Every customer-facing string gets FR, ES and ZH rows. Run
   `npx tsx scripts/i18n-coverage.mts`. Customer data (names, merchants, references, amounts) is
   never translated.
7. **Money surfaces.** The three gates are answered and any "no" is named.

## Vocabulary (provisional)

- Log in, log out, logged in, login (noun).
- Virtual Account: capitalisation open. The header uses Title Case; the body lowercases it (see open decisions).
- Account state on an unfunded account: "set up", never "ready" (CONSTITUTION §1).
- Payee, recipient, beneficiary: one term per flow, not decided.

## Open decisions

- Who approves external marketing copy.
- "Virtual Account" capitalisation, and whether it is a product name.
- The approved vocabulary list (provisional above).

## Examples

Before-and-after rewrites of the onboarding copy are in
[references/examples.md](references/examples.md). Add to that file when a rewrite teaches
something the rules above do not already cover.
