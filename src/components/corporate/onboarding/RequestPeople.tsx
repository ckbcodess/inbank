"use client";

/**
 * The authorised users on the business's online request (/business/register/company). The bank's form has three
 * tables (viewers, initiators, authorisers) cross-referenced to account codes A to H; here it is one list. One person
 * can hold both Initiator and Authorizer (written in both of the form's tables), and then says whether they can
 * initiate and authorize the same transaction (bank call, 2026-12-18); without it nobody approves their own payment
 * (BRL-04). Adding or editing someone opens a dialog with what the
 * form asks: name, email, mobile number, date of birth, then role and accounts, and for anyone who acts, their services and
 * a limit for one payment (designer, 2026-11-26, from prototype/corporate-form-prototype.html). The mobile number is
 * what the user logs in with (designer, 2026-12-07).
 *
 * Everyone picks their accounts, viewers included, so a viewer can be limited to some of the business's accounts
 * (designer, 2026-12-10). Authorisers must sign for the business (BRL-03); the applicant says so by choosing the role
 * and staff check it against the mandate.
 */

import { useRef, useState } from "react";
import { FillGuide, ListProblems, ListRow, ListRows, ListSection } from "./ListReview";
import { CSV_ACCEPT } from "@/lib/csv";
import { toast } from "sonner";
import {
  AlertCircle,
  ChevronRight,
  FileSpreadsheet,
  Plus,
  Upload,
} from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateOfBirthInput } from "@/components/ui/date-of-birth-input";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PhoneInput } from "@/components/ui/phone-input";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import {
  CORPORATE_SERVICES,
  DEFAULT_USER_LIMIT,
  MAX_USER_LIMIT,
  SAME_TRANSACTION_LABEL,
  approvesPayments,
  authorizesOwn,
  holdsBothSides,
  isPaymentService,
  lastFour,
  preparesPayments,
  roleActs,
  roleLabel,
  serviceCodes,
  withViewing,
  type BusinessKind,
  type CorporateAppRole,
  type CorporateService,
  type CorporateUserDraft,
  type EnrolledAccountSummary,
} from "@/lib/corporate-enrolment";
import {
  downloadPeopleTemplate,
  peopleFillGuide,
  readPeopleFile,
  type PeopleListResult,
} from "@/lib/corporate/people-list";
import {
  displayDateOfBirth,
  isCompleteDateOfBirth,
  parseDateOfBirth,
} from "@/lib/date-of-birth";
import { displayInternationalPhone, isCompletePhone } from "@/lib/phone";
import { formatMoney } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { FluidHoverList } from "@/components/ui/fluid-hover";

/** The form's roles, each with its one line. One person can tick Initiator and Authorizer both (designer, 2026-12-01). */
const REQUEST_ROLES: { role: CorporateAppRole; line: string }[] = [
  {
    role: "Initiator",
    line: "May prepare payments for approval by an authoriser.",
  },
  {
    role: "Authorizer",
    line: "May approve payments prepared by others.",
  },
  {
    role: "Viewer",
    line: "May view balances, statements and transaction history on the accounts ticked below.",
  },
];

/** Which accounts, in a few words: "All accounts" or "•••• 7890". Services stay in the dialog, so the row doesn't
 *  clip (designer, 2026-11-26). */
function accessLine(
  user: CorporateUserDraft,
  accounts: readonly EnrolledAccountSummary[],
): string {
  const theirs = accounts.filter((a) => user.accountIds.includes(a.id));
  return theirs.length === accounts.length
    ? "All accounts"
    : theirs.map((a) => lastFour(a.number)).join(", ");
}

type Open = { user: CorporateUserDraft; isNew: boolean } | null;

export default function RequestPeople({
  users,
  onUsersChange,
  accounts,
  kind,
  allowedServices,
}: {
  users: CorporateUserDraft[];
  onUsersChange: (users: CorporateUserDraft[]) => void;
  /** The accounts typed on the previous screen. */
  accounts: EnrolledAccountSummary[];
  kind: BusinessKind;
  /** Services selected for the business; per-user checkboxes are filtered to these. */
  allowedServices?: CorporateService[];
}) {
  const [open, setOpen] = useState<Open>(null);
  /** What a chosen file holds, shown for review before anyone is added. */
  const [review, setReview] = useState<PeopleListResult | null>(null);
  const [uploading, setUploading] = useState(false);

  /** Reads a chosen file. A file that can't be read stays in the upload dialog with the reason; one that can goes to
   *  the review. */
  async function readList(file: File): Promise<string | undefined> {
    const result = await readPeopleFile(file, accounts, users);
    if ("problem" in result) return result.problem;
    setUploading(false);
    setReview(result);
  }

  const blank = (
    known: Partial<CorporateUserDraft> = {},
  ): CorporateUserDraft => ({
    id: `u-added-${Date.now()}`,
    name: "",
    email: "",
    // Viewer by default: Account Viewing only, and no approval power until someone ticks Initiator or Authorizer.
    roles: ["Viewer"],
    limit: 0,
    // With one account there is nothing to choose, so it's ticked.
    accountIds: accounts.length === 1 ? [accounts[0].id] : [],
    services: withViewing([], allowedServices),
    ...known,
  });

  const add = (known: Partial<CorporateUserDraft> = {}) =>
    setOpen({ user: blank(known), isNew: true });

  const hasInitiator = users.some((u) => preparesPayments(u.roles));
  const hasAuthoriser = users.some((u) => approvesPayments(u.roles));
  // What needs them is a row, first, with its action (CONSTITUTION §3).
  // One line, no lecture (designer, 2026-11-26).
  const needs =
    hasInitiator && !hasAuthoriser
      ? "An authoriser is required to approve payments."
      : hasAuthoriser && !hasInitiator && kind !== "sole"
        ? "An initiator is required to prepare payments."
        : null;

  return (
    <div className="flex flex-col gap-4">
      {needs && (
        <div className="animate-in fade-in-0 slide-in-from-top-1 duration-reveal ease-settle flex items-center gap-3 py-2 text-warning-text">
          <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-body">{needs}</p>
          <button
            type="button"
            onClick={() => add()}
            className="shrink-0 cursor-pointer text-body text-foreground underline underline-offset-4"
          >
            Add
          </button>
        </div>
      )}

      {users.length > 0 && (
        <FluidHoverList className="flex flex-col">
          {users.map((u) => (
            <li key={u.id} className="-mx-2 animate-in fade-in-0 slide-in-from-top-1 duration-reveal ease-settle">
              <button
                type="button"
                onClick={() => setOpen({ user: u, isNew: false })}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left transition-transform duration-hover active:scale-[0.99]"
              >
                <PayeeAvatar name={u.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-foreground">
                    {u.name}
                  </span>
                  <span className="tabular block truncate text-caption text-muted-foreground">
                    {accessLine(u, accounts)}
                    {/* Said on the row, so the choice is never hidden inside the dialog. */}
                    {authorizesOwn(u) && " · Approves own transactions"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-caption">
                  <span className="block text-body text-foreground">
                    {roleLabel(u.roles)}
                  </span>
                  {roleActs(u.roles) && (
                    <span className="tabular block text-muted-foreground">
                      {formatMoney(u.limit, "GHS", true)}
                    </span>
                  )}
                </span>
                <ChevronRight
                  size={16}
                  className="shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </FluidHoverList>
      )}

      {/* Add a User opens the form; Upload a List is its own button and dialog for many users from the CSV template
          (designer, 2026-11-26). */}
      <div className="flex flex-wrap items-center gap-2 pt-4">
        <Button variant="outline" size="md" onClick={() => add()}>
          <Plus size={15} aria-hidden="true" />
          Add a User
        </Button>
        <Button variant="outline" size="md" onClick={() => setUploading(true)}>
          <Upload size={15} aria-hidden="true" />
          Upload a List
        </Button>
      </div>

      {review && (
        <ReviewListDialog
          review={review}
          onClose={() => setReview(null)}
          onAdd={(people) => {
            onUsersChange([...users, ...people]);
            toast.success(people.length === 1 ? "1 user has been added" : `${people.length} users have been added`);
            setReview(null);
          }}
        />
      )}

      {uploading && (
        <UploadListDialog
          accounts={accounts}
          onClose={() => setUploading(false)}
          onFile={readList}
        />
      )}

      {open && (
        <PersonDialog
          key={open.user.id}
          initial={open.user}
          isNew={open.isNew}
          accounts={accounts}
          kind={kind}
          allowedServices={allowedServices}
          taken={users
            .filter((u) => u.id !== open.user.id)
            .map((u) => u.email.trim().toLowerCase())}
          onClose={() => setOpen(null)}
          onSave={(user) => {
            onUsersChange(
              open.isNew
                ? [...users, user]
                : users.map((u) => (u.id === user.id ? user : u)),
            );
            setOpen(null);
          }}
          onRemove={() => {
            const before = users;
            onUsersChange(users.filter((u) => u.id !== open.user.id));
            setOpen(null);
            toast.success(`${open.user.name} has been removed`, {
              action: { label: "Undo", onClick: () => onUsersChange(before) },
            });
          }}
        />
      )}
    </div>
  );
}

/* ── One person ─────────────────────────────────────────────────────────────── */

function PersonDialog({
  initial,
  isNew,
  accounts,
  kind,
  allowedServices,
  taken,
  onClose,
  onSave,
  onRemove,
}: {
  initial: CorporateUserDraft;
  isNew: boolean;
  accounts: EnrolledAccountSummary[];
  kind: BusinessKind;
  allowedServices?: CorporateService[];
  /** Other people's emails. Email is a login, so two people can't share one. */
  taken: string[];
  onClose: () => void;
  onSave: (user: CorporateUserDraft) => void;
  onRemove: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [mobile, setMobile] = useState(initial.mobile ?? "");
  const [mobileCountry, setMobileCountry] = useState("GH");
  const [birth, setBirth] = useState(
    initial.dateOfBirth ? displayDateOfBirth(initial.dateOfBirth) : "",
  );
  const [identityDocument, setIdentityDocument] = useState(initial.identityDocument ?? "");
  const [identityType, setIdentityType] = useState<"ghana-card" | "passport" | "">(initial.identityType ?? "");
  const [roles, setRoles] = useState<CorporateAppRole[]>(initial.roles);
  // Off unless ticked: ticking it removes the second pair of eyes, so it is a choice the applicant makes.
  const [selfAuthorises, setSelfAuthorises] = useState(Boolean(initial.selfAuthorises));
  const [services, setServices] = useState(initial.services);
  const [accountIds, setAccountIds] = useState(initial.accountIds);
  // Empty means the bank's default, which the placeholder says.
  const [limit, setLimit] = useState(
    roleActs(initial.roles) && initial.limit
      ? `${initial.limit.toLocaleString("en-GB")}.00`
      : "",
  );
  // The ".00" stays on while typing, with the caret held in front of it: digits go into the cedis and Backspace takes
  // the last one off.
  const limitRef = useRef<HTMLInputElement>(null);
  const keepCaretBeforeCents = () => {
    const el = limitRef.current;
    if (!el || !el.value.endsWith(".00") || el.selectionStart !== el.selectionEnd) return;
    const end = el.value.length - 3;
    if ((el.selectionStart ?? 0) > end) el.setSelectionRange(end, end);
  };

  const dateOfBirth = parseDateOfBirth(birth);
  const birthError =
    isCompleteDateOfBirth(birth) && !dateOfBirth
      ? "Please enter a valid date, day first."
      : "";
  const emailError = taken.includes(email.trim().toLowerCase())
    ? "This email address is already used by another user."
    : "";
  const mobileError =
    mobile && !isCompletePhone(mobile, mobileCountry) ? "Please enter a complete mobile number." : "";
  const acts = roleActs(roles);
  // Coming-soon services (Trade, Term Deposits) can't be given to anyone yet.
  const offered = CORPORATE_SERVICES.filter((s) => !s.soon && (!allowedServices || allowedServices.includes(s.id)));
  // A sole proprietor approves their own payments by definition, so the question is only for a company.
  const asksSameTransaction = holdsBothSides(roles) && kind !== "sole";
  const paysAtAll = offered.some((s) => isPaymentService(s.id));
  const viewing = offered.some((s) => s.id === "viewing");
  const limitValue = Number(limit.split(".")[0].replace(/\D/g, ""));
  // Said under the field as soon as it is typed; Save waits until it is brought down.
  const limitError =
    acts && limitValue > MAX_USER_LIMIT ? `The global limit is ${formatMoney(MAX_USER_LIMIT, "GHS", true)}.` : "";

  const problem = !name.trim()
    ? "Enter the Full Name"
    : !email.includes("@") || emailError
      ? "Enter the Email Address"
      : !mobile || mobileError
        ? "Enter the Mobile Number"
      : !dateOfBirth
        ? "Enter the Date of Birth"
      : !identityType || !identityDocument.trim() || (identityType === "ghana-card" && !/^GHA-\d{9}-\d$/.test(identityDocument))
          ? "Enter the Passport or Ghana Card Number"
        : acts && !services.some(isPaymentService)
            ? "Select a Service"
            : accountIds.length === 0
              ? "Select an Account"
              : limitError
                ? "Lower the Limit"
                : "";

  function save() {
    if (problem) return;
    onSave({
      ...initial,
      name: name.trim(),
      email: email.trim(),
      mobile: displayInternationalPhone(mobile, mobileCountry),
      dateOfBirth,
      identityDocument: identityDocument.trim(),
      identityType: identityType as "ghana-card" | "passport",
      roles,
      selfAuthorises: asksSameTransaction ? selfAuthorises : undefined,
      isFromMandate: approvesPayments(roles),
      // Viewers see only the accounts ticked here, and act on none. Everyone holds Account Viewing.
      services: withViewing(acts ? services : [], allowedServices),
      accountIds,
      limit: acts ? limitValue || DEFAULT_USER_LIMIT : 0,
    });
  }

  const toggle = <T,>(list: T[], item: T, on: boolean) =>
    on ? [...list, item] : list.filter((x) => x !== item);

  // Everyone views, so Viewer is held only when it is all they hold.
  const toggleRole = (current: CorporateAppRole[], item: CorporateAppRole, on: boolean): CorporateAppRole[] => {
    const next = toggle(current.filter((x) => x !== "Viewer"), item, on);
    return next.length ? next : ["Viewer"];
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? "Add a User" : `Edit ${initial.name}`}
      bodyClassName="gap-6"
      footer={
        <>
          {!isNew && (
            <Button
              variant="ghost"
              size="md"
              onClick={onRemove}
              className="sm:mr-auto"
            >
              Remove
            </Button>
          )}
          <Button variant="outline" size="md" onClick={onClose}>
            Cancel
          </Button>
          {/* While something is missing, the button says what. */}
          <Button size="md" disabled={Boolean(problem)} onClick={save}>
            {problem || (isNew ? "Add User" : "Save Changes")}
          </Button>
        </>
      }
    >
      <>
        <div className="flex flex-col gap-4">
          <Field label="Full Name" htmlFor="personName">
            <Input
              id="personName"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus={isNew}
            />
          </Field>
          <Field label="Email Address" htmlFor="personEmail" error={emailError}>
            <Input
              id="personEmail"
              type="email"
              autoComplete="off"
              placeholder="name@company.com"
              value={email}
              aria-invalid={Boolean(emailError)}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Mobile Number" htmlFor="personMobile" error={mobileError}>
            <PhoneInput
              id="personMobile"
              value={mobile}
              onValueChange={setMobile}
              country={mobileCountry}
              onCountryChange={(code) => {
                setMobileCountry(code);
                setMobile("");
              }}
            />
          </Field>
          <Field label="Date of Birth" htmlFor="personBirth" error={birthError}>
            <DateOfBirthInput
              id="personBirth"
              value={birth}
              onValueChange={setBirth}
              aria-invalid={Boolean(birthError)}
            />
          </Field>
          <Field label="ID Type" htmlFor="personIdentityType">
            <Select value={identityType} onValueChange={(value) => {
              const type = value as "ghana-card" | "passport" | "";
              setIdentityType(type);
              setIdentityDocument("");
            }}>
              <SelectTrigger id="personIdentityType"><SelectValue placeholder="Select ID type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ghana-card">Ghana Card</SelectItem>
                <SelectItem value="passport">Passport</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {identityType && <Field label={identityType === "ghana-card" ? "Ghana Card Number" : "Passport Number"} htmlFor="personIdentityDocument">
            <Input id="personIdentityDocument" autoComplete="off" value={identityDocument}
              onChange={(e) => {
                if (identityType === "ghana-card") {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setIdentityDocument(digits.length > 9 ? `GHA-${digits.slice(0, 9)}-${digits.slice(9)}` : digits.length > 0 ? `GHA-${digits}` : "");
                } else {
                  setIdentityDocument(e.target.value.replace(/[^a-z\d]/gi, "").toUpperCase().slice(0, 20));
                }
              }}
              placeholder={identityType === "ghana-card" ? "GHA-XXXXXXXXX-X" : "Enter passport number"} />
          </Field>}
        </div>

        {/* Checkboxes, so one person can hold both Initiator and Authorizer (designer, 2026-12-01). Each keeps its one
          line, so the roles are explained where they're ticked. */}
        <Field label="Roles">
          <div className="flex flex-col gap-1">
            {/* A view-only business (Account Viewing alone) has nothing to prepare or approve, so only Viewer shows. */}
            {REQUEST_ROLES.filter((r) => r.role === "Viewer" || paysAtAll).map((r) => {
              // Always on: nobody can be added without it.
              const fixed = r.role === "Viewer";
              return (
                <label
                  key={r.role}
                  className={cn(
                    "-mx-2 flex items-center gap-3 rounded-xl px-2 py-2",
                    !fixed && "cursor-pointer transition-colors duration-hover hover:bg-muted/50",
                  )}
                >
                  <Checkbox
                    checked={fixed || roles.includes(r.role)}
                    disabled={fixed}
                    className={cn(
                      fixed &&
                        "cursor-not-allowed data-checked:border-muted-foreground/40 data-checked:bg-muted-foreground/40 data-checked:text-background dark:data-checked:bg-muted-foreground/40",
                    )}
                    onCheckedChange={(on) => setRoles(toggleRole(roles, r.role, Boolean(on)))}
                  />
                  <span className="flex min-w-0 flex-1 flex-col whitespace-normal">
                    <span className="text-body text-foreground">{r.role}</span>
                    <span className="text-caption text-muted-foreground">{r.line}</span>
                  </span>
                </label>
              );
            })}
          </div>
          {/* Only for someone who both prepares and approves. The consequence is in the option itself, since nothing
              may sit under a field (CONSTITUTION §9). Off unless ticked. */}
          {asksSameTransaction && (
            <label className="animate-in fade-in-0 slide-in-from-top-1 duration-reveal ease-settle -mx-2 mt-1 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-hover hover:bg-muted/50">
              <Checkbox checked={selfAuthorises} onCheckedChange={(on) => setSelfAuthorises(Boolean(on))} />
              <span className="flex min-w-0 flex-1 flex-col whitespace-normal">
                <span className="text-body text-foreground">{SAME_TRANSACTION_LABEL}</span>
                <span className="text-caption text-muted-foreground">
                  Their payments go straight through with no second check. If left unticked, another person must
                  authorize any transaction they start.
                </span>
              </span>
            </label>
          )}
          <p className="text-caption text-muted-foreground">Every user is a viewer by default.</p>
        </Field>

        <Field label="Accounts">
          <div className="flex flex-col gap-1">
            {accounts.length > 1 && (() => {
              const allSelected = accounts.every((a) => accountIds.includes(a.id));
              const someSelected = !allSelected && accounts.some((a) => accountIds.includes(a.id));
              return (
                <label className="-mx-2 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-hover hover:bg-muted/50">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={(on) =>
                      setAccountIds(on ? accounts.map((a) => a.id) : [])
                    }
                  />
                  <span className="text-body font-medium text-foreground">Select all</span>
                </label>
              );
            })()}
            {accounts.map((a) => (
              <label
                key={a.id}
                className="-mx-2 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-hover hover:bg-muted/50"
              >
                <Checkbox
                  checked={accountIds.includes(a.id)}
                  onCheckedChange={(on) =>
                    setAccountIds(toggle(accountIds, a.id, Boolean(on)))
                  }
                />
                <span className="tabular text-body text-foreground">
                  {a.number}
                </span>
              </label>
            ))}
          </div>
        </Field>

        {/* Everyone sees Services: Account Viewing is held by every user, ticked and fixed like Viewer above. A viewer
            sees only that; anyone who acts also picks the payment services. */}
        {(acts || viewing) && (
          <Field label="Services">
            <div className="flex flex-col gap-1">
              {offered
                .filter((s) => acts || s.id === "viewing")
                .map((s) => {
                  const fixed = s.id === "viewing";
                  return (
                    <label
                      key={s.id}
                      className={cn(
                        "-mx-2 flex items-center gap-3 rounded-xl px-2 py-2",
                        !fixed && "cursor-pointer transition-colors duration-hover hover:bg-muted/50",
                      )}
                    >
                      <Checkbox
                        checked={fixed || services.includes(s.id)}
                        disabled={fixed}
                        className={cn(
                          fixed &&
                            "cursor-not-allowed data-checked:border-muted-foreground/40 data-checked:bg-muted-foreground/40 data-checked:text-background dark:data-checked:bg-muted-foreground/40",
                        )}
                        onCheckedChange={(on) => setServices(toggle(services, s.id, Boolean(on)))}
                      />
                      {/* The code the letter ticks for it. */}
                      <span className="min-w-0 flex-1 text-body text-foreground">{s.label}</span>
                      <span className="text-caption text-muted-foreground">{s.code}</span>
                    </label>
                  );
                })}
            </div>
            {viewing && <p className="text-caption text-muted-foreground">Every user has Account Viewing.</p>}
          </Field>
        )}

        {acts && (
          <>
            <Field label="Limit for One Payment (GHS)" htmlFor="personLimit" error={limitError}>
              <Input
                id="personLimit"
                inputMode="numeric"
                className="tabular"
                placeholder={`${formatMoney(DEFAULT_USER_LIMIT, "GHS", true)} if left empty`}
                ref={limitRef}
                value={limit}
                aria-invalid={Boolean(limitError)}
                // Whole cedis with thousands separators and ".00". Only what is before the point is read, so the
                // cents' zeros are never taken for more digits.
                onChange={(e) => {
                  const el = e.target;
                  // The caret's place counted from the end, which survives a separator coming or going; never past
                  // the ".00".
                  const fromEnd = Math.max(el.value.length - (el.selectionStart ?? el.value.length), 3);
                  let digits = el.value.split(".")[0].replace(/\D/g, "");
                  // Backspace on a thousands separator: it would only come straight back, so take the digit before it.
                  const backspace = (e.nativeEvent as InputEvent).inputType === "deleteContentBackward";
                  if (backspace && digits === limit.split(".")[0].replace(/\D/g, "")) {
                    const before = el.value.slice(0, el.selectionStart ?? 0).replace(/\D/g, "").length;
                    if (before > 0) digits = digits.slice(0, before - 1) + digits.slice(before);
                  }
                  // Not clamped: an amount over the global limit stays as typed, and the error says why. Twelve
                  // digits at most, so a held key can't run off the field.
                  const next = digits ? `${Number(digits.slice(0, 12)).toLocaleString("en-GB")}.00` : "";
                  // Written to the field and the caret placed here, in the same keystroke: React then finds the
                  // field already matching and leaves both alone. Placing the caret later, after React had reset the
                  // text (which it does even when the value comes out unchanged), made it jump to the end and back.
                  el.value = next;
                  if (next) {
                    const at = Math.max(0, next.length - fromEnd);
                    el.setSelectionRange(at, at);
                  }
                  setLimit(next);
                }}
                onFocus={() => requestAnimationFrame(keepCaretBeforeCents)}
                onSelect={keepCaretBeforeCents}
              />
            </Field>
          </>
        )}
      </>
    </Modal>
  );
}

/* ── Reviewing a chosen list ─────────────────────────────────────────────────────────── */

/** What a chosen file holds, shown before anyone is added: the users it adds and the rows it can't. */
export function ReviewListDialog({
  review,
  onClose,
  onAdd,
}: {
  review: PeopleListResult;
  onClose: () => void;
  /** Called with the users to add; the caller adds them and closes. */
  onAdd: (people: CorporateUserDraft[]) => void;
}) {
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Review the List"
      bodyClassName="gap-8"
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            size="md"
            disabled={review.people.length === 0}
            onClick={() => onAdd(review.people)}
          >
            {review.people.length === 0
              ? "No Users to Add"
              : review.people.length === 1
                ? "Add 1 User"
                : `Add ${review.people.length} Users`}
          </Button>
        </>
      }
    >
      {review.people.length === 0 ? (
        <p className="text-body text-muted-foreground">Nobody in this file can be added yet.</p>
      ) : (
        <ListSection title={review.people.length === 1 ? "1 User to Add" : `${review.people.length} Users to Add`}>
          <ListRows>
            {review.people.map((u) => (
              <ListRow key={u.id}>
                <span className="min-w-0">
                  <span className="block truncate text-body font-medium text-foreground">{u.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{u.email}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-body text-foreground">{roleLabel(u.roles)}</span>
                  {/* What they'll get, before anyone is added: the file doesn't ask, so it's said here. */}
                  {roleActs(u.roles) ? (
                    <span className="tabular block text-caption text-muted-foreground">
                      {`${formatMoney(u.limit, "GHS", true)} · ${serviceCodes(u.services)}`}
                    </span>
                  ) : (
                    u.services.length > 0 && (
                      <span className="block text-caption text-muted-foreground">{serviceCodes(u.services)}</span>
                    )
                  )}
                </span>
              </ListRow>
            ))}
          </ListRows>
        </ListSection>
      )}
      <ListProblems problems={review.problems} />
    </Modal>
  );
}

/* ── Many users from a spreadsheet ──────────────────────────────────────────────────── */

/** Upload a List: a drop zone and the template. The file is read and reviewed before anyone is added. */
export function UploadListDialog({
  accounts,
  onClose,
  onFile,
  initialProblem,
}: {
  /** The request's accounts: the guide names their last four digits for the Accounts column. */
  accounts: readonly EnrolledAccountSummary[];
  onClose: () => void;
  /** Reads the file. Returns why it was refused, which the dialog shows under the drop zone, or nothing when the
   *  caller has moved on to the review. */
  onFile: (file: File) => Promise<string | undefined>;
  /** Opens already showing a refused file. The upload sandbox (`/sandbox/upload-modals`) uses it; the app does not. */
  initialProblem?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(initialProblem ?? null);
  // A refused file says why under the drop zone (CONSTITUTION §9: an error about what was just given sits inline),
  // and the next file clears it.
  const onList = async (file: File) => {
    setProblem(null);
    setProblem((await onFile(file)) ?? null);
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Upload a List"
      bodyClassName="gap-4"
      footer={
        <Button variant="outline" size="md" onClick={onClose}>
          Cancel
        </Button>
      }
    >
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files[0];
          if (dropped) void onList(dropped);
        }}
        className={cn(
          // A 2px dashed control stroke, so the drop area reads as one before anything is dragged over it.
          "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-hover",
          dragging
            ? "border-primary bg-primary/10"
            : "border-control-border hover:border-muted-foreground hover:bg-muted/50",
        )}
      >
        <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
          <FileSpreadsheet size={18} aria-hidden="true" />
        </span>
        <span className="text-body font-medium text-foreground">
          Upload a CSV File
        </span>
        <span className="text-caption text-muted-foreground">
          Drag a file here or click to browse
        </span>
        <input
          type="file"
          accept={CSV_ACCEPT}
          aria-label="Choose a list of users"
          className="sr-only"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            e.target.value = "";
            if (chosen) void onList(chosen);
          }}
        />
      </label>
      {problem && (
        <p role="alert" className="text-body leading-relaxed text-warning-text">
          {problem}
        </p>
      )}
      <p className="text-center text-caption">
        <button
          type="button"
          onClick={downloadPeopleTemplate}
          className="cursor-pointer text-foreground underline underline-offset-4"
        >
          Download the CSV template
        </button>
      </p>

      <FillGuide
        rows={peopleFillGuide(accounts)}
        note="Services aren't in the file. Everyone gets Account Viewing, and initiators and authorizers every payment service too; change anyone's after uploading."
      />
    </Modal>
  );
}
