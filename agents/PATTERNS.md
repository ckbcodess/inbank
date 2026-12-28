# NIBS patterns

Reusable solutions, so the same problem is never solved two different ways. Before building, find the
pattern and open its reference code. If none fits, build the smallest new thing that does. Once it has
been used twice, propose it here through WORKING_LOG (`Candidate pattern`).

The rules these patterns sit on are in [CONSTITUTION.md](CONSTITUTION.md). Patterns show how those
rules are applied; they don't restate them.

Each pattern has the same fields: **When** · **Structure** · **Behavior** · **Do / Don't** · **Examples**.

---

## Screens

### 1. Page skeleton and route loading
- **When:** every customer and admin page.
- **Structure:**
  ```tsx
  <div className="flex flex-col gap-4">
    <PageHeader title="…" actions={…} backTo={/* detail pages only */} />
    <StateSwitcher … />          {/* prototype review affordance where the page has dev states */}
    {/* content: calm sections, or one rounded-2xl panel */}
  </div>
  ```
  Every route segment has a `loading.tsx` that renders one of the skeletons in
  `@/components/states/PageSkeletons`:
  - `ListPageSkeleton` (the default)
  - `HubPageSkeleton`
  - `DetailPageSkeleton`
  - `FormPageSkeleton`
  - `DashboardSkeleton`
- **Header gap:** `PageHeader` carries `data-page-header`, and `globals.css` gives it a margin of 40px (48px from
  `sm`) minus the root's gap, so the gap down to the first content is the same on every page. A title row built
  by hand (flows, card detail, `TransactionList`) or a skeleton's header bones puts `data-page-header` on its row
  instead. The row must be a direct child of the page's flex column, which uses a `gap-*` step from the scale.
- **Behavior:**
  - The shell stays put and only the content area swaps.
  - Skeletons copy the page's real structure, so nothing jumps when content arrives.
  - They pulse (stopped under reduced motion) and contain one sr-only "Loading".
- **Do:** give a new route that has its own layout its own `loading.tsx`.
- **Don't:**
  - leave a blank area while loading
  - use a spinner in place of a skeleton
  - add a description under a title that already explains itself
- **Examples:** `src/app/(customer)/**/loading.tsx`, `components/layout/PageHeader.tsx`.

### 2. List page
- **When:** a collection of objects (accounts, cards, transactions, beneficiaries, standing orders,
  approvals).
- **Structure:**
  - Sections: a 16px medium heading row, then `gap-3`, then the list.
  - The list sits in one `rounded-2xl` container with `p-2`.
  - Each row is the whole-row link: icon tile, then a flexible column (`min-w-0 truncate`) with the
    primary text at 14px over the meta at 12px muted, then a fixed column on the right (`shrink-0`,
    `.tabular`), then a chevron.
- **Behavior:**
  - Rows are separated by whitespace, with a rounded hover inset (`hover:bg-muted/50`). No dividers.
  - Every list handles **5 states** from `@/components/states/ListStates`:
    - `ListSkeleton`
    - `TrueEmptyState`: says what will appear here and offers a primary action
    - `FilteredEmptyState`: different copy and **always a reset action**
    - `ListErrorState`: retry, and reassurance that their money is unaffected
    - `PartialLoadFooter`
- **Do:**
  - Use `TileChip tone="onCard"` for icons on white lists.
  - Leave out search and filters when a list holds only a handful of items (for example 1–3 accounts).
- **Don't:**
  - show balances on the Accounts or Cards lists
  - reuse the true-empty copy for the filtered-empty state
  - nest a button inside a row link
  - fall back silently to empty on an error
- **Examples:** `accounts/page.tsx`, `transactions` (one list at every width, no table),
  `payments/standing`.

### 3. Data table
- **When:** the admin portal and genuinely tabular data. Customer lists use pattern 2.
- **Structure:** `overflow-x-auto` around `table.w-full.min-w-[720px].text-body`; muted
  `th.font-normal`; `tbody.divide-y` with rows `hover:bg-muted/50`; cells `px-3 py-3`.
- **Don't:** use `font-medium` on a header (muted colour carries it), or let the page scroll sideways.
- **Examples:** `admin/fee-concessions/page.tsx`.

### 4. Search and filter toolbar
- **Structure:** the search field, then one `FilterPanel` button beside it (or on the left, with
  `ExpandableSearch` on the right, when search is the collapsed icon). `AppliedFilters` sits under
  the row and renders nothing until a filter is on.
  - The search input has a 15px `Search` icon inside, `pl-8`, and an `aria-label`.
  - One `FilterGroup[]` per page drives both the panel and the chips. A group is `single` (one
    choice or Any) or `multi` (none means Any). Fields that need more, like a custom date range, go
    in `extra`.
  - From `sm` up: pin up to **3** high-frequency groups (`pinned: true`, typically Date, Status, and Account) inline
    beside Search; the rest collapse into one `Filters` button (whose badge counts only active unpinned filters). When
    no group sets `pinned`, 3 or fewer groups render inline and more than 3 collapse into `Filters`.
  - Below `sm`: **always** one `Filters` button opening a bottom `Sheet`. Single-group sheets apply and close on tap
    (2 taps total). Multi-group sheets open to compact **accordion** rows (no Back/Done drill-in) with a sticky
    **Apply** button and "Clear all filters" shown only when a draft filter is active.
  - The button shows how many groups are on. "Clear all filters" appears only when one is.
- **Don't:** put filter dropdowns or pills straight in the toolbar, or build a separate per-page mobile sheet.
- **Examples:** `components/TransactionList.tsx` (most groups, custom date range),
  `app/(customer)/locate-us/page.tsx` (small page), `components/ui/filter-panel.tsx`.
- **Behavior:** filters, tabs and periods live in the URL and update with `router.replace`, never
  `push`, so they don't become Back steps.

### 5. Detail page
- **When:** one object (a standing order, card, account, transaction).
- **Structure, top to bottom** (rule: CONSTITUTION §3; mock-ups in `prototype/product-hub-prototypes.html` and the
  2026-10-24 chat):
  1. the name, or short name, as the title (no purpose line unless the title can't explain itself)
  2. only if the object is a balance (account, wallet, loan, deposit, portfolio): a lead-in phrase over the figure,
     for example "You owe" over **GHS 1,200**, "Your deposit is worth" over **GHS 20,640**
  3. label/value rows separated by whitespace or a hairline. With no balance figure, the first row's value is 20px
     (a policy's Sum assured, a standing order's Amount)
  4. the actions
- **Behavior:**
  - Each fact appears once.
  - What needs the customer is a row: amber label, first among the rows, with its action as an underlined text link
    ("2 premiums missed · GHS 16 · Pay now", "Due 28 Oct · GHS 400 · Pay now"). The row replaces the plain one
    (don't also show "Next payment"). A special state of the whole object (for example "Paused. Nothing will be paid
    until you resume.") is one row too, not a line under a figure.
  - Normal status is silent. No "Active" line.
  - A destructive action (Cancel) is filled red; a recoverable one (Pause) is outline.
  - The single-column width is set per page: 440px for cards, 560px for accounts.
- **Don't:** write a sentence that repeats a panel row, or add tabs that hide the money actions.
- **Examples:** `payments/standing/[id]`, `accounts/[id]/page.tsx`, `cards/VirtualCardDetailsView.tsx`.

### 6. Dashboard: glance first, detail on demand
- **Structure:**
  - Above the fold sit the balance (the one loud number) and the **Needs attention** band.
  - Secondary breakdowns go in collapsed disclosures with a hairline teaser, such as an allocation bar.
- **Behavior:**
  - Needs attention only renders when real items exist (failed payments, expiring or blocked cards,
    dormant accounts, bills due). It holds about 4, and each row links to the fix.
  - Everything follows the selected account (`?account=`).
- **Do:**
  - Reuse `components/dashboard/v2/MinimalKit.tsx` (`BalanceHeadline`, `TrendChart`, `SectionHeader`,
    `Panel`, `AccountsDisclosure`, `AttentionBand`, `AllocationBar`) and `v2/parts.tsx`.
  - Derive the data from the ledger (`src/lib/dashboard-insights.ts`, `src/lib/insights.ts`).
- **Don't:** add count tiles ("5 accounts"), show a module twice, or use a hardcoded chart.
- **Examples:** the default layout is **Hero split** (`DEFAULT_DASHBOARD_LAYOUT`); see also
  `/overview`. The FX modal is the reference for calm: a muted label over one big number, a
  plain table, and the source as one footer line.

### 7. Phone scale (below `sm`, roughly 360–430px)
- The balance is the loudest thing on the screen.
  - The currency code sits at `0.6em`.
  - A seven-figure balance must fit on one line at 360px.
  - The greeting drops to 20px.
- Actions sit **under** the balance as an equal-column row (`MoneyActions variant="row"`), never as
  pills wrapping beside the greeting.
- Small stats group into one panel of rows rather than separate boxed tiles.
- Hub tiles stay two per row (`ActionTile compactOnMobile`): the label may wrap to two lines and the
  chevron is hidden.
- Hide anything that only works on a desktop (for example the app-download QR code).
- Header links get a taller hit area (`-my-2 py-2`).

## Flows and forms

### 8. Action hub and tiles
- **When:** choosing between destinations or actions (the Send & Pay hub, Account Details rows,
  request choosers).
- **Structure:**
  - `ActionTile` (`components/ui/action-tile.tsx`): the tile surface (`--tile`), a white chip, a 16px
    label, an optional second line, and a chevron. It renders a link when given `href`, otherwise a
    button.
  - Grids are `grid-cols-2 gap-3` (`gap-2` on phones).
  - `ToggleTile` has the same layout with a switch.
- **Behavior:**
  - Add a second line only where the name doesn't explain itself (Proxy, Group, PAPSS, GCB Pay,
    Cardless).
  - Recognition marks (network logos, the GCB eagle) sit before the chevron.
  - The Send & Pay hub uses duotone icons (`bareIcon`) as its one documented exception.
- **Don't:** hand-copy tile markup (17 copies were removed), or use an amber hover (tried, then
  reverted).
- **Examples:** `/payments`, `accounts/[id]`, `RequestFlow` chooser.

### 9. Chooser step
- **When:** a flow branches before any data is entered (which bank, which wallet, who it's for).
- **Structure:**
  - The header is a single question ("Which wallet do you want to send to?"), not a title plus a
    question.
  - The options are Title Case tiles. Self/other pairs read *Send to Myself / Send to Others*.
- **Behavior:**
  - A saved recipient picked from the quick-pick strip skips the chooser.
  - Back returns to the chooser.
  - The dashboard `MoneyActionPicker` drills into the choice and then deep-links (`?rail=`,
    `?category=`, `?from=`), so the flow never asks again. It shows at most 4 options, most used
    first, plus one "more" link.
- **Examples:** the Proxy, Group, Airtime and Internet choosers in `PaymentFlow`;
  `src/lib/payment-options.ts`.

### 10. Progressive-disclosure form (the Send & Pay pattern; every new form uses it)
- **When:** any form at all: transfers, beneficiaries, onboarding, settings, requests.
- **Behavior:**
  1. **One block at a time.** The next block fades in (`animate-in fade-in slide-in-from-top-2`) once
     the previous one is valid. A field that depends on a choice appears after that choice.
  2. **Finished blocks collapse** into `CollapsedDetailsBadge` with **Change** when the person moves
     on (for example, on focusing the amount).
  3. **Optional fields sit behind one text link** ("Add email or contact number"). If a value already
     exists, they stay open.
  4. **The amount comes after a valid recipient.** Charges, narration, category and schedule come
     after the amount. **Proceed** is always last and stays disabled until the form is valid.
  5. A choice that changes which fields apply hides the fields that no longer do.
  6. There is no silent default on a destination. A change of parent clears whatever depended on it.
- **Do:** use the shared pieces in `components/payments/flows/shared.tsx`:
  - `CollapsedDetailsBadge`
  - `ProceedButton`
  - `AmountInput`
  - `NarrationInput`
  - `FromAccountSelector`
  - `NetworkSelect`
  - `BankSelect`
  - `PaymentMethodSelect`

  Outside payments, use these shared controls:
  - `PhoneInput` (`ui/phone-input.tsx`) for every Ghana mobile field. The exception is a field that
    accepts either a phone or an account number.
  - `BranchCombobox`
  - `DeliveryModeFields` (branch pickup or doorstep delivery)
  - `CountryPicker`
  - `NewPasswordFields` (with `PASSWORD_RULES`)
  - `OtpInput`
  - `SelfieCapture`
- **Don't:** render every field at once (the Outside Ghana form showed 12 and had to be reworked).
- **Examples:** `InternationalWireFlow`, `WalletToBankFlow`, `OtherBankFlow`, standing-order creation.

### 11. Money-movement flow chassis
- **When:** anything that moves money or commits future money.
- **Structure:**
  - entry (chooser and progressive form)
  - **review**: a label/value panel with one line per row
  - **authorise** (pattern 12)
  - **outcome**: success, pending or failure
- **Behavior:**
  - Fees and arrival times come from `RAIL_FACTS`.
  - Foreign rails (`papss`, `swift`) share the foreign-currency handling.
  - Insufficient funds sits inline under the amount (`InsufficientFundsAlert`, or `InlineError` with the shortfall).
  - Every sum ends on `TotalRow` (`ui/total-row.tsx`): a 14px label and a 20px regular figure, on forms, reviews,
    receipts and invoices. `ReviewSummary` already uses it.
  - "Proceed to Pay" spins while the payment settles; there is no full-screen processing view.
- **Examples:** `components/payments/PaymentFlow.tsx`, `StandingOrderFlow.tsx`, `RequestFlow.tsx`.

### 12. Authorisation gate
- **Structure:**
  - The PIN is the default. "Request OTP via SMS instead" switches to a 6-digit code.
  - Under the code boxes, `OtpHelp` shows "Resend in 23s · Use a shortcode" (USSD `OTP_SHORTCODE`).
  - A summary of the payment always sits above the boxes (`AuthorisePanel`'s `summary` prop is
    required).
- **Behavior:**
  - A payment code doesn't auto-submit.
  - A wrong code or PIN clears the boxes, refocuses the first box and shows an `InlineError`
    underneath.
  - `000000` and `0000` trigger the demo errors.
- **Examples:** `useAuthorisation.ts`, `AuthorisePanel.tsx`, `TransactionPinModal.tsx`.

### 13. Quick pick and in-flow creation
- **Structure:**
  - Saved recipients or groups sit in a top strip (`RailBeneficiaryStrip`, with a CSS-mask fade
    on whichever side can still scroll).
  - Below it, a muted "Or enter new details" leads into manual entry.
  - Selectors offer `+ Create new …` inline, and the receipt offers "Save as beneficiary".
- **Behavior:**
  - Picking an item fills everything known, collapses the step into a verified badge, and moves focus
    to the amount.
  - Anything created inline goes into **the same store the management hub uses**
    (`groups-store`, `proxy-store`, `accounts-store`) and is selected immediately.
- **Don't:** squeeze avatars into the middle of a form, or keep a second list local to the page.
- **Examples:** the Group rail with `/beneficiaries?tab=groups`, `CreateGroupFlow`, `ProxyIdModal`.

### 14. "For myself" destinations
- **Behavior:**
  - Self options list the registered wallet or number **plus** every linked source
    (`useOwnDestination`, `OwnWalletPicker`).
  - "Link another…" opens the shared `LinkSourceAccountModal` (`mode="link"`) and selects what gets
    linked.
  - If a source is unlinked mid-flow, the flow falls back to the registered one and says so.
- **Deliberate exception:** a cardless "for self" code goes only to the registered number, because
  that is the security control.
- **Examples:** the wallet, airtime and internet "for myself" options; standing-order quick picks.

### 15. Linking a source of funds
- **MoMo:** a number → "Approve on your phone" pending screen → *I've approved it* → saved. Resend
  works once.
- **Card:** number, expiry and CVV, each formatted as typed (no cardholder name) → a 3-D Secure stand-in
  at `/register/verify-card` → the result comes back through `useCardLinkReturn()`.
- After funding or linking, `SaveSourcePrompt` asks "Save this wallet?" with *Not now / Save*.
- **Examples:** `LinkSourceAccountModal`, `src/lib/card-link.ts`, `QuickFundFlow`.

## Feedback and dialogs

### 16. Feedback
| Situation | Pattern |
|---|---|
| A system alert, success, or confirmation | Sonner `toast.*`, or `<AlertToast when message />`. A fixed id means repeats replace each other instead of stacking |
| An action that can be undone (Block, Remove) | A toast with **Undo** |
| A wrong value just typed in a field, code or PIN | `InlineError` or a field error underneath; a shake for a wrong PIN or password |
| A busy button | `<Button loading={busy}>Label</Button>`. Keep the label as a child (it holds the width) |
| Something disabled because of its state | One muted line of reason underneath |

### 17. Confirmation and compliance dialogs
- **Ordinary confirmation:**
  - The title names the thing ("Remove MTN MoMo?").
  - The body says what stops working.
  - The buttons are Cancel and a destructive confirm.
- **Compliance action** (suspend, deactivate, role change, trade cancellation): confirmation → a
  required reason → step-up MFA if needed → the change takes effect immediately → an immutable audit
  entry. Build it **once** and share it (`ComplianceActionDialog`).
- **Never gate stopping.** Pausing or cancelling a standing order needs no code.

### 18. Success and receipt
- **Structure:** `PaymentSuccessScreen` shows a proportionate tick, the amount, the receipt rows
  (including "Authorised"), and optional action cards (Save as beneficiary, Schedule, View receipt,
  Share feedback). Use `hideSchedule` straight after creating a schedule.
- **Tone:**
  - Relief, in proportion to the amount.
  - An empty state is an invitation, never a scolding.
  - An error reassures that nothing happened to their money.
- **Candidate:** a shared `SuccessState` pulled out of `PaymentSuccessScreen` (see WORKING_LOG).

### 19. Illustrated states
- Customer shell only, full-page or panel-sized states only. The admin portal and small in-card
  empties keep a plain icon. Toasts are never illustrated.
- **One illustration per situation, not per screen.** `no-results` and `load-error` are shared
  everywhere.
- Register each one as `<StateIllustration id="…" />` through `src/lib/state-illustrations.ts`. A
  screen keeps its icon until that id is set to `drawn: true`.
- The art spec (canvas sizes, safe area, light and dark, tone, the shared object kit) and the full
  inventory are in `docs/STATES.md`.

### 20. Back navigation
- Every in-app back arrow goes through `useContextualBack(parent)`, or through `PageHeader backTo` or
  `BackLink`, which use it.
  - It calls `router.back()` when the previous history entry is a NIBS page (`canGoBackInApp()`).
  - Otherwise it calls `router.replace(returnUrl ?? parent)`.
- **Don't:**
  - implement Back as a pushed `<Link href="/parent">`: it causes a ping-pong loop
  - leave a flow with `router.push(parent)`
  - trust `window.history.length`

## Prototype and copy

### 21. Dev Mode, demo tools and design explorations
- Page states (loaded, empty, filtered-empty, error, loading) and customer scenarios are switched
  from Dev Mode (`DevStateData`, with grouped options through `DevStateMenuItems`). Every new list or
  page wires its states there.
- When there are several design directions, ship them side by side behind a Dev Mode switch, persisted
  per browser (`nibs-*` keys). Once one is picked, **delete the others**; track the cleanup in
  WORKING_LOG.
- All scaffolding (the Demo hub, studios, tuners, state switchers) sits behind `SHOW_DEMO_TOOLS`.
- Tuner tools write settings to localStorage. Bake the chosen values into the code defaults
  (`HERO_WAVE_DEFAULTS`, `DEFAULT_EAGLE`) when they're final.

### 22. Copy and i18n
- Write English inline. Then run `npx tsx scripts/i18n-coverage.mts` and add a `[en, fr, es, zh]`
  row to the matching file in `src/lib/i18n/catalog/`. Changing an English string changes its key.
- **Keep a sentence in one text run.** `<p>Sent {amount} to {name}.</p>` works; splitting it around
  `<b>` doesn't.
- Never use `join(", ")` on translatable labels; give each label its own span.
- Write one full sentence per variant rather than splicing a word into a template.
- Wrap anything that must never be translated in `translate="no"`.
- `t(key, default)` calls are not checked by the coverage script, so check them yourself.
- Use real copy and realistic Ghanaian data: GHS amounts, local names, MoMo networks, real biller
  names. Never lorem ipsum or `[placeholder]`.
- Writing style:
  - Plain and short.
  - Questions as chooser headers.
  - Name the mechanism and the next step on bad news.
  - "Block", never "Freeze"; "Internet", not "Data Bundle"; "Proceed" on onboarding steps.

### 23. Personal and business share building blocks, not screens

Personal and business banking are separate apps (CONSTITUTION §10): each has its own screens, flows and
navigation, and neither links into the other. What they share are building blocks, and a block never reads which
app it is in; the screen that uses it passes where it leads.

- **Props, not profile checks.** `TransactionList` takes its `accounts`, `startHref` and `repeatHref`;
  `TransactionReceipt` takes `list`, `success`, `repeatHref`, `extraStates` and `renderBand`. Personal passes
  `/transactions`, `/payments`, `personalRepeatHref`; business passes `/business/...`, `businessRepeatHref` and
  its batch and trade failure panels. References: `(customer)/transactions/[id]/page.tsx` and
  `business/(app)/transactions/[id]/page.tsx`.
- **Field widgets are shared** (`components/payments/flows/shared`: `BankSelect`, `AmountInput`,
  `FromAccountSelector`, `resolveAccountName`...), and so is the one-time-code gate (`TransactionOtpModal`). The
  screen around them is each app's own. Reference: `components/corporate/payments/SupplierPaymentFlow.tsx`.
- **Business-only code lives in `lib/corporate/`, `components/corporate/` and `app/business/`**, and writes only
  `/business/*` paths. Lint rejects a personal path there (`eslint.config.mjs`).
- **Data stays in one ledger for the prototype.** Business rows live in `lib/corporate/ledger.ts`;
  `lib/mock-data.ts` assembles one ledger from both, and a screen asks for its own side
  (`accountsForProfile`, `transactionsForProfile`, `cardsForProfile`, or `lib/corporate/accounts.ts`).
- **Maker to approver:** a business payment is *submitted*, not sent. `lib/corporate/payments.ts` puts it in the
  approval queue and on the ledger as awaiting approval; `decideApproval` settles it.

When business needs a screen personal banking has (cards, beneficiaries, settings), build it under
`src/app/business/` from the building blocks. Do not reach into a personal page.

### 24. Product shelf, product page, item (Insure, Invest, Loans)
- **When:** any area where the bank offers products and the customer can hold several of them.
- **Shelf** (`InsureHome`, `InvestHome`, `LoansHome`): the products as cards or tiles, identical for every customer.
  Each carries one quiet line about what the customer holds ("2 policies", "1 deposit · 1 matures soon"), amber when it
  needs them. A lead figure above the shelf is allowed only for a single balance the customer opens the area to see,
  and only when there is something to show: Loans has "You owe"; Insure and Invest have none (Invest's total was
  dropped, since it mixed principal and cost). No list of holdings, no setup prompt.
- **Product page: two pages, never both** (`PlanPage`, `AdvanceProductPage`, `TermDepositProducts`, `SecurityProducts`). A
  customer is in one of two situations, so the page is one of two:
  - **Nothing held under this product (the pitch):** `ProductPitchBody` (`components/insure/ProductPitch.tsx`): a picture
    (`image` when supplied, else the flat scene from `PlanImage`, shown whole), the product's description, the benefits
    one under another (an icon in a neutral disc, then one muted sentence; no title-over-value form, designer 2026-11-11), and the price set into a dashed divider ("From **GHS 8.00** a month", "Up to **GHS
    20,000.00**", "Rates from **12.5%** a year"). The text sits on one left edge, never centred (designer, 2026-11-10).
    Then the action: one button that names the
    product (Apply for ...) or, for the gate, Create a Profile. Invest is the variant: its products are three kinds (Term Deposits,
    Treasury Bills, Bonds) and the instruments sit inside them, so a new investor sees the list of instruments straight
    away. About is a small info icon right after the title (`AboutSheet`, as `PageHeader`'s `badge`), opening a sheet. No details card; the facts are on the About page and in the buy flow's quote.
  - **One or more held (manage):** only the holdings (what needs the customer first, its problem in amber on the row),
    with a small action beside the heading (Apply for Another, Open Another, Buy Another), and an About row at the bottom
    that opens `ProductAboutBody`: the benefits over one list card of facts, ending on the price, set larger (designer, 2026-11-11). Where the action
    leads to a list (Invest), that list is its own page (`.../open`). However many are held, nothing else moves.
  The picture's height follows the viewport (22%, 120 to 315px) so the action stays above the fold. Highlights live in
  `lib/insurance-plans.ts` (plans), `components/loans/AdvanceInfo.tsx` and `lib/product-highlights.ts` (bills, bonds); Term
  Deposits' come from its offers.
- **Instrument (Invest):** no page of its own (designer, 2026-11-03). A row on a product's list opens its flow; a bill or bond that
  can't start yet (no securities account, market closed, account pending) opens a modal that says why (`gateFor`, `components/invest/offers.tsx`).
- **Header:** the back arrow and title sit inside the same centred column as the content, so they line up with it.
- **Item:** a detail page (§5). Back goes to the product page, not the shelf.
- **The gate** (insurance profile, securities account, a salary paid into GCB) appears only at the button, never as a
  prompt on the shelf, and keeps the chosen product: the profile flow takes `?next=` and `?label=`, and Invest stores the
  intent. Browsing never needs it.
- **Don't:** list the customer's items on the shelf, repeat a holding on the shelf and the page, or add a second button
  that opens a list the page could have shown.
- **Examples:** `components/insure/PlanPage.tsx` is the reference; `components/insure/PlanCards.tsx`
  (`ProductCard status`) and `components/ui/action-tile.tsx` (`descriptionTone`) carry the status line.
- **Mock-ups:** `prototype/product-hub-prototypes.html` (the shelf), `prototype/product-page-approaches-prototypes.html`
  (the page; direction 10).

### 25. How the designer decides (distilled from the 2026-12-09 session; read before polishing any screen)

These came from many small corrections in one sitting. They are the reasoning behind them, so apply them to new screens before being told.

**Nothing moves unless the person moved it.**
- Opening an editor, showing a reason, appearing a button or fixing a row must not change any size or position. Give the editor the shown cell's height and put it over its text. Put anything that appears and disappears (a reason, an Accept button) in a column reserved for it, at a fixed width, present from the first render. A row that has been flagged keeps its height after it is fixed.
- A row leaves a list only when the person lets it go (Accept), never because an edit just made it pass.

**The system never decides for the person.**
- A fix is shown, then accepted. Do not auto-apply, auto-clear or auto-advance, and block the way forward until the person has accepted (with a reason said below the button).
- A default is allowed when it is the most common answer and is visible as a preset (the network starts on MTN), and a smarter signal may move it (a number on another network). It is never hidden.

**Order fields by what the person knows first.** Pick the network, then type the number. Put the choice that narrows the rest above the free text.

**Say the rule once, where the eye already is.** A one-line hint ("Select any cell to edit it here") sits above the toolbar as plain page text, with space around it. Never squeeze it between a toolbar and a table, never pin it, never repeat it.

**Selection is read from the control itself.** A filter says what it holds ("Group: Status"). If the control is the answer, it shows it. One control per job: tiles replaced a dropdown, so the dropdown went.

**Reuse the same piece on every surface, and let one prop change the behaviour.** The home strip and Tasks share `TaskTile`; only the home strip rolls its numbers (`roll`). Surface-specific behaviour is a prop, not a copy.

**Motion earns its place, and waits for the stage.**
- Numbers roll only on arrival at the dashboard, never on a working page, never for 0, and wait until the first-load splash has started to leave (`whenAppBooted`).
- Hover is eased (reveal 400ms), never instant, and a glow takes the thing's own colour. It is only on things that are tappable. No glow where the count is zero.
- Any fix to banding or "looks terrible" starts by removing the clever thing (blur, mask) and asking what the person sees, not by adding another layer.

**Solid beats translucent for cards on a grey shell.** A card must be visibly a card in both themes: white in light, the card grey in dark, never the near-black page colour.

**Alignment is part of the meaning.** Amounts right-aligned with a right-aligned heading. A status column centred. If a layout change (block to flex) breaks an alignment, fix it in the same change.

**Make every reason an action.** Text that names a problem must open the thing at fault when tapped. Plain red text that does nothing reads as broken.

**Color follows the thing, and a surface follows its product.** Business keeps its own default (Smoke) and never inherits a personal-banking preference. Tuning values (an angle, a glow, a gradient end) are exposed in the Dev tools so the designer sets them by eye, then the values are pasted back into globals.css.

**Verify by looking, and say when you could not.** The designer finds layout shift, banding and misalignment by using the screen. Agents cannot run a browser here, so say "not viewed", name the likely cause, and ask for what they see instead of guessing at a fix.

## Engineering notes (each one has already caused a bug)

- **Next.js 15:** route `params` and `searchParams` are async (`await params`). `devIndicators: false`
  is deliberate, to keep screen captures clean.
- **Tailwind v4:** there is no `tailwind.config`; tokens live in `globals.css` under `@theme inline`.
  The radius scale sits in the plain `@theme` block instead, so `--radius-3xl` and the rest are real CSS
  variables and can be tuned live.
- **HugeIcons** goes in `experimental.optimizePackageImports`, never in `transpilePackages`. The barrel
  is 73MB.
- **StrictMode runs effects twice.** Don't read-and-clear storage in a mount effect. Peek on mount and
  clear on dismiss (see `FirstRunWelcome`).
- **Hydration:**
  - Read localStorage-backed state after mount, so the server and client markup match.
  - `useSyncExternalStore` stores use their defaults on the server.
- **Persisted mock data** is per browser (`nibs-standing-orders` and others). Seed changes don't reach
  a browser that already holds a saved copy until it is reset.
- **`RevealingAmount` / rolling numbers:**
  - Use them for first-render reveals only. A changing value can freeze on a garbage frame; use
    `formatMoney` for amounts that change.
  - Give them a line-height of at least ~1.2, or the digits get clipped.
- **`next/image`** lazy-loads even when the file is cached. Anything above the fold that a splash
  waits on needs `priority`.
- **`mix-blend-mode`** only blends inside its own stacking context. Put the layer it blends with
  inside the same z-index layer.
- **Dark gradients band.** Use opaque noise with an `overlay` blend at 15–30%, no `filter: blur()`, and
  animations that only translate.
- **Gradient borders:** a transparent border plus layered `padding-box` / `border-box` backgrounds.
  Never a masked overlay ring, which leaves a fringe at the corners.
- **Theme switching:**
  - The class on `<html>` is the truth.
  - Never decide the next theme from `resolvedTheme` or local state.
  - During a view transition, `theme-switching` freezes element transitions.
- **Base UI `Checkbox` inside a `<label>`** gets no accessible name. Pass `aria-label`.
- **A retail profile's `name` is the relationship** ("Personal Banking"), not a person. Use
  `accountHolderName()` (`src/lib/account-holder.ts`): it gives every holder for a joint account, the
  business name for a business, and the signed-in customer for retail.
- **`scrollbar-gutter: stable`** on `html` stops layout jumps when content height changes.
- **CSS variables don't work in SVG `fill` attributes.** Use a class, such as `.duo-fill`.
- **`npx tsc` can report stale `.next/types` routes** after a route is deleted. Ignore them.
