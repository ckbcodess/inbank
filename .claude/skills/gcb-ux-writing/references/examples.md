# Before and after: onboarding copy

Each row shows the copy as supplied, a proposed rewrite, and the rule behind it. Proposals are
drafts for the designer to accept or change. Where a rewrite depends on an open decision (see
SKILL.md), the reason says so.

## Onboarding: verify, register, set up

| Surface | Before | After | Why |
|---|---|---|---|
| Header | Let's Verify Your Account | Verify Your Account | "Let's" is casual. Header is a task, Title Case. |
| Body | We'll securely verify your account using your Ghana Card. | We will verify your account with your Ghana Card. | "Securely" is a claim the screen does not prove. Full form only, per the designer's rule. |
| Header | Selfie Match | Confirm Your Identity | "Match" is a game word. The header names the task. |
| Body | We'll match your selfie with your ID to verify you. | We will compare your selfie with your ID photo. | "To verify you" repeats the header. Say what the system does. |
| Header | Please Verify Your Details | Check Your Details | "Please" in a header reads as a request from a clerk. "Check" tells the person what to do. |
| Body | Update your title, email, and phone number. | Update any of these if they have changed. | The person may need none of them. Say so, so they do not feel they must edit. |
| Header | Create Your Password | Create Your Password | Already right. Title Case, task first. |
| Body | Choose a password you will remember. You will use it to log into the app. | Choose a password you can remember. You will use it to log in to the app. | "Log in" is the product term (CONSTITUTION §5). "Can remember" is calmer than "will remember", which sounds like a test. |
| Header | Your Virtual Account is Ready | Your Virtual Account Is Set Up | "Ready" implies it can be used, but the account has no money yet. "Set up" is true. Title Case on "Is". Also see the note below. |
| Body | Fund your virtual account to keep it ready for transactions anytime. | Fund your Virtual Account to make payments from it. | "Keep it ready anytime" is vague and reads as a promise. Say what funding does. Capitalise to match the product name (open, SKILL.md). |
| Header | How will you like to Register? | How do you want to register? | A question takes sentence case (CONSTITUTION §5). "Will you like to" is awkward. |
| Body | Select the option that best describes your relationship with GCB. | Select the option that best describes your relationship with GCB. | Already right. Direct and formal. |

## Decided: "Your Virtual Account Is Set Up"

The designer chose "Set Up" over "Ready" and "Open". The screen shows before funding (PRODUCT.md
"funds it afterwards"), and CONSTITUTION §1 rules out anything that implies use of an unfunded
account. The body then asks the person to fund it. The dashboard's "Your virtual account is ready"
(FirstRunWelcome.tsx) uses the old wording and needs the same change; logged as a Gap.

## Patterns these rewrites teach

- Drop "Let's", "Please" and "Ready" from headers. Name the task.
- Say what the system does, not what it promises ("compare", not "securely match").
- Do not repeat the header in the body.
- Say what to prepare or what to skip, so the person knows whether to act.
- Check that every status word matches real state.
