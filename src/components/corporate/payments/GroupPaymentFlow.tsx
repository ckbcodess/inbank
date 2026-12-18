"use client";

/**
 * To Group — one business payment to a few people at once: up to ten beneficiaries, each with their own amount, from one
 * account. The same pair as personal banking's To Group, with the company's saved beneficiaries and its own accounts in
 * place of payment groups. It goes down the approval path as one batch (the model and the task are the bulk transfer's),
 * so the code is asked once and an approver sees every line. More than ten, or a file of salaries, is Bulk Transfer.
 * A line pays on its own rail: GCB and wallets by their own, another bank by the method it was saved or added with.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, CircleMinus, ReceiptText, UserPlus } from "@/components/ui/icons";
import { SegmentedControl } from "@/components/ui/segmented-control";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import { ReviewSummary } from "@/components/ui/review-summary";
import TransactionOtpModal from "@/components/payments/TransactionOtpModal";
import { PaymentSuccessScreen } from "@/components/payments/PaymentSuccessScreen";
import { MemberAmountInput } from "@/components/payments/MemberAmountInput";
import { FromAccountSelector, InsufficientFundsAlert, NarrationInput, PAYMENT_METHODS, ProceedButton } from "@/components/payments/flows/shared";
import RecipientFields, { useRecipient } from "./RecipientFields";
import { isPapssBank } from "./papss-saved";
import { businessAccounts } from "@/lib/corporate/accounts";
import { destinationOf, GCB_BANK, listBeneficiaries, routeFor } from "@/lib/corporate/beneficiaries";
import { submitBatch, totals, type BulkLine } from "@/lib/corporate/bulk";
import { approvalPath, describePath, paymentLimitFor } from "@/lib/corporate/controls";
import { authoriseOwn, releasesOnSubmit } from "@/lib/corporate/payments";
import { canInitiate, paysWithoutApproval } from "@/lib/corporate/roles";
import { formatMoney } from "@/lib/mock-data";
import { roundMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";
import { cn } from "@/lib/utils";

/** The most people one group payment reaches. */
export const GROUP_MAX = 10;

interface Member {
  key: string;
  name: string;
  bank: string;
  account: string;
  /** Another bank only: how it is paid, and its sort code. */
  method?: string;
  sortCode?: string;
  amount: string;
}

type Step = "details" | "review" | "submitted";

const digits = (v: string) => v.replace(/\D/g, "");
const num = (v: string) => Number(v.replace(/[^0-9.]/g, "")) || 0;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
const railOf = (bank: string, method?: string) => {
  const kind = destinationOf(bank);
  return kind === "bank" ? method || "gip" : kind;
};
/** When the last of them lands: a group is only as fast as its slowest method. */
const arrivalOf = (rails: string[]) => {
  const slowest = ["ach", "ach-nrt"].find((id) => rails.includes(id));
  return PAYMENT_METHODS.find((m) => m.id === slowest)?.speed ?? "Instantly";
};

export default function GroupPaymentFlow() {
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const soleTrader = actor ? paysWithoutApproval(actor.role) : false;
  const limit = soleTrader ? undefined : paymentLimitFor(actor);

  const accounts = useMemo(() => businessAccounts().filter((a) => a.status === "Active"), []);
  // A PAPSS beneficiary pays across borders, so it never joins a group paid on GIP, GCB or wallet rails.
  const beneficiaries = useMemo(() => listBeneficiaries().filter((s) => s.status === "approved" && !isPapssBank(s.bank)), []);

  const [step, setStep] = useState<Step>("details");
  const swipeDirection = useStepSwipeDirection(step, ["details", "review", "submitted"]);
  const [fromId, setFromId] = useState(() => accounts[0]?.id ?? "");
  const [members, setMembers] = useState<Member[]>([]);
  const [reference, setReference] = useState("");
  const [adding, setAdding] = useState(false);
  // Equal amounts (designer, 2026-12-10): one figure typed once goes to everyone in the group.
  const [equal, setEqual] = useState(false);
  const [equalAmount, setEqualAmount] = useState("");
  const [otpOpen, setOtpOpen] = useState(false);
  const [submitted, setSubmitted] = useState<{ transactionId: string; released: boolean } | null>(null);

  const fromAccount = accounts.find((a) => a.id === fromId);

  const lines: BulkLine[] = members.map((m, i) => ({
    row: i + 1,
    name: m.name,
    bank: m.bank,
    account: m.account,
    sortCode: m.sortCode,
    rail: railOf(m.bank, m.method),
    amount: num(m.amount),
    reference,
  }));
  const { amount: sent, fees } = totals(lines);
  const total = roundMoney(sent + fees);
  const full = members.length >= GROUP_MAX;
  const overBalance = total > (fromAccount?.available ?? 0);
  const overLimit = limit !== undefined && sent > limit;
  const everyoneHasAmount = members.length > 0 && members.every((m) => num(m.amount) > 0);
  const valid = Boolean(fromAccount) && everyoneHasAmount && !overBalance && !overLimit;
  const ownRelease = releasesOnSubmit(actor, sent, fromAccount?.id);
  const direct = soleTrader || ownRelease;

  const inGroup = new Set(members.map((m) => `${m.bank}|${m.account}`));
  const add = (people: Omit<Member, "key" | "amount">[]) =>
    setMembers((all) =>
      [...all, ...people.filter((p) => !all.some((m) => m.bank === p.bank && m.account === p.account)).map((p) => ({ ...p, key: `${p.bank}|${p.account}`, amount: equal ? equalAmount : "" }))].slice(0, GROUP_MAX),
    );

  /** Every member gets the same figure. Switching on starts from the first member's amount; switching off keeps them. */
  function setEveryAmount(amount: string) {
    setMembers((all) => all.map((m) => ({ ...m, amount })));
  }
  function setEqualMode(next: boolean) {
    if (next) {
      const first = members[0]?.amount ?? "";
      setEqualAmount(first);
      setEveryAmount(first);
    }
    setEqual(next);
  }

  function confirm() {
    if (!fromAccount) return;
    const batch = submitBatch({
      name: reference.trim() || `Group payment to ${members.length} people`,
      accountId: fromAccount.id,
      lines,
      submittedBy: actor?.name ?? "An initiator",
      method: "group",
    });
    if (direct && actor && batch.approvalId) authoriseOwn(batch.approvalId, actor.name);
    setSubmitted({ transactionId: batch.transactionId ?? "", released: direct });
    setStep("submitted");
  }

  if (actor && !canInitiate(actor)) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-6">
        <PageHeader title="To Group" backTo={{ href: "/business/overview", label: "Home" }} />
        <p className="text-body leading-relaxed text-muted-foreground">Payments are prepared by initiators. You authorise them in Tasks.</p>
      </div>
    );
  }

  if (step === "submitted" && submitted && fromAccount) {
    const open = () => router.push(`/business/transactions/${submitted.transactionId}?from=success`);
    return (
      <PaymentSuccessScreen
        title={submitted.released ? "Payments on their way" : "Submitted for approval"}
        message={
          submitted.released
            ? `${formatMoney(sent, "GHS", true)} to ${members.length} people from ${fromAccount.name}.`
            : `${formatMoney(sent, "GHS", true)} to ${members.length} people is waiting for ${describePath(approvalPath(actor?.name))}.`
        }
        showSaveBeneficiary={false}
        customActionCards={[
          { id: "feedback", label: "Share Feedback", icon: Bell },
          submitted.released
            ? { id: "receipt", label: "View Receipt", icon: ReceiptText, onClick: open }
            : { id: "view", label: "View Payment", icon: ReceiptText, onClick: open },
        ]}
        onSecondaryAction={() => {
          setSubmitted(null);
          setMembers([]);
          setReference("");
          setEqual(false);
          setEqualAmount("");
          setStep("details");
        }}
        secondaryActionLabel="Send another"
        onPrimaryAction={() => router.push("/business/overview")}
        primaryActionLabel="Back to Home"
      />
    );
  }

  if (step === "review" && fromAccount) {
    return (
      <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
        <PageHeader title="Review Payment" backTo={{ href: "/business/payments/group", label: "Edit Payment", onClick: () => setStep("details") }} />
        <ReviewSummary
          details={[
            { label: "From", value: `${fromAccount.name} (∗∗∗${digits(fromAccount.number).slice(-4)})` },
            ...(reference ? [{ label: "Reference", value: reference }] : []),
            { label: "Payment Timing", value: "Immediate Transfer" },
            { label: direct ? "Arrives" : "Arrives Once Approved", value: arrivalOf(lines.map((l) => l.rail)) },
          ]}
          detailsExtra={<MembersRow members={members} summary={`${members.length} ${members.length === 1 ? "person" : "people"}`} />}
          breakdown={[
            { label: "Transfer Amount", value: formatMoney(sent, "GHS", true), tabular: true },
            ...(fees > 0 ? [{ label: "Fees", value: formatMoney(fees, "GHS", true), tabular: true }] : []),
          ]}
          total={formatMoney(total, "GHS", true)}
          totalLabel={direct ? "Total Debit" : "Total Once Approved"}
        />
        <p className="-mt-1 px-3 text-center text-caption text-muted-foreground">
          {direct
            ? "Clicking “Send Payment” authorizes GCB Bank PLC to initiate the transaction."
            : "Clicking “Submit for Approval” sends this payment to be approved before it is made."}
          {ownRelease && " You are also authorising it."}
        </p>
        <div className="flex w-full items-center gap-3 pt-1">
          <Button size="xl" variant="outline" className="flex-1" onClick={() => setStep("details")}>
            Back
          </Button>
          <Button size="xl" className="flex-1" onClick={() => setOtpOpen(true)}>
            {direct ? "Send Payment" : "Submit for Approval"}
          </Button>
        </div>
        <TransactionOtpModal
          open={otpOpen}
          onOpenChange={setOtpOpen}
          title="Confirm With Your Code"
          onSuccess={() => {
            setOtpOpen(false);
            confirm();
          }}
        />
      </StepSwipe>
    );
  }

  return (
    <StepSwipe stepKey={step} direction={swipeDirection} className="mx-auto flex w-full max-w-[560px] flex-col gap-8">
      <PageHeader title="To Group" backTo={{ href: "/business/payments", label: "Send & Pay" }} />

      {accounts.length === 0 ? (
        <p className="text-body text-muted-foreground">There is no active account to pay from. Contact your bank if this looks wrong.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <FromAccountSelector accounts={accounts} value={fromId} onChange={setFromId} />

          <Field label={`Beneficiaries (${members.length} of ${GROUP_MAX})`}>
            <div className="flex flex-col gap-1">
              {members.map((m) => (
                <div key={m.key} className="flex items-center gap-3 rounded-xl py-2">
                  <PayeeAvatar name={m.name} initials={initials(m.name)} size="md" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body text-foreground">{m.name}</span>
                    <span className="truncate text-caption text-muted-foreground">
                      {m.bank} · <span className="tabular">{m.account}</span>
                    </span>
                  </span>
                  {equal ? (
                    <span className="tabular shrink-0 text-body text-foreground">{formatMoney(num(m.amount), "GHS", true)}</span>
                  ) : (
                    <MemberAmountInput
                      name={m.name}
                      value={m.amount}
                      amount={num(m.amount)}
                      onChange={(v) => setMembers((all) => all.map((x) => (x.key === m.key ? { ...x, amount: v } : x)))}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${m.name}`}
                    title={`Remove ${m.name}`}
                    onClick={() => setMembers((all) => all.filter((x) => x.key !== m.key))}
                    className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors duration-hover hover:bg-muted hover:text-foreground"
                  >
                    <CircleMinus size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
              <Button variant="outline" size="md" className="mt-2 gap-2 self-start" disabled={full} onClick={() => setAdding(true)}>
                <UserPlus size={15} aria-hidden="true" />
                Add Beneficiary
              </Button>
              {full && <p className="text-caption text-muted-foreground">A group payment reaches up to {GROUP_MAX} people. Use Bulk Upload for more.</p>}
            </div>
          </Field>

          {members.length > 0 && (
            <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
              {members.length > 1 && (
                <Field label="Amounts">
                  <SegmentedControl
                    aria-label="Amounts"
                    fullWidth
                    value={equal ? "equal" : "different"}
                    onChange={(v) => setEqualMode(v === "equal")}
                    options={[
                      { value: "different", label: "Different Amounts" },
                      { value: "equal", label: "Equal Amounts" },
                    ]}
                  />
                </Field>
              )}
              {equal && (
                <Field label="Amount for Each Person">
                  <MemberAmountInput
                    name="each person"
                    value={equalAmount}
                    amount={num(equalAmount)}
                    onChange={(v) => {
                      setEqualAmount(v);
                      setEveryAmount(v);
                    }}
                  />
                </Field>
              )}

              <NarrationInput value={reference} onChange={setReference} label="Reference" placeholder="For example, October allowances" />

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-body">
                  <span className="text-muted-foreground">Total</span>
                  <span className="tabular text-foreground">{formatMoney(sent, "GHS", true)}</span>
                </div>
                {fees > 0 && (
                  <div className="flex items-center justify-between text-caption text-muted-foreground">
                    <span>Fees</span>
                    <span className="tabular">{formatMoney(fees, "GHS", true)}</span>
                  </div>
                )}
              </div>

              {overBalance && <InsufficientFundsAlert />}
              {overLimit && limit !== undefined && (
                <p className="text-caption text-muted-foreground">
                  Your limit for one payment is <span className="tabular">{formatMoney(limit, "GHS", true)}</span>. Your bank sets limits and can change them.
                </p>
              )}

              <ProceedButton disabled={!valid} onClick={() => setStep("review")} label="Review Payment" />
            </div>
          )}
        </div>
      )}

      <AddBeneficiary
        open={adding}
        onOpenChange={setAdding}
        accountsFrom={accounts.filter((a) => a.id !== fromId && a.currency === "GHS").map((a) => ({ name: a.name, bank: GCB_BANK, account: digits(a.number), note: "Your account" }))}
        beneficiaries={beneficiaries.map((s) => ({ name: s.name, bank: s.bank, account: s.account, method: s.method, sortCode: s.sortCode, note: s.bank }))}
        taken={inGroup}
        room={GROUP_MAX - members.length}
        onAdd={add}
      />
    </StepSwipe>
  );
}

interface Choice {
  name: string;
  bank: string;
  account: string;
  method?: string;
  sortCode?: string;
  note: string;
}

/**
 * Saved beneficiaries to tick, or someone new on the other side of the toggle, with labelled fields (Type, Bank or Mobile
 * Wallet, the number) as personal banking's "Add new contact" has. Either way they join the group and stay on the page.
 */
function AddBeneficiary({
  open,
  onOpenChange,
  accountsFrom,
  beneficiaries,
  taken,
  room,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountsFrom: Choice[];
  beneficiaries: Choice[];
  taken: Set<string>;
  room: number;
  onAdd: (people: Omit<Member, "key" | "amount">[]) => void;
}) {
  const [view, setView] = useState<"saved" | "new">("saved");
  const [picked, setPicked] = useState<string[]>([]);
  const recipient = useRecipient();
  const choices = [...accountsFrom, ...beneficiaries].filter((c) => !taken.has(`${c.bank}|${c.account}`));
  const keyOf = (c: Choice) => `${c.bank}|${c.account}`;

  function close() {
    onOpenChange(false);
    setPicked([]);
    setView("saved");
    recipient.reset();
  }

  const newReady = Boolean(recipient.name) && !taken.has(`${recipient.bank}|${recipient.account}`);

  return (
    <Modal
      open={open}
      onOpenChange={(o) => (o ? onOpenChange(true) : close())}
      title="Add Beneficiary"
      footer={
        <Button
          size="xl"
          className="w-full"
          disabled={view === "saved" ? picked.length === 0 : !newReady}
          onClick={() => {
            if (view === "saved") onAdd(choices.filter((c) => picked.includes(keyOf(c))).map(({ name, bank, account, method, sortCode }) => ({ name, bank, account, method, sortCode })));
            else onAdd([{ name: recipient.name, bank: recipient.bank, account: recipient.account, ...routeFor(recipient.bank, recipient.method, recipient.sortCode) }]);
            close();
          }}
        >
          Add
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <SegmentedControl
          options={[
            { value: "saved", label: "Saved" },
            { value: "new", label: "New" },
          ]}
          value={view}
          onChange={setView}
          aria-label="Saved or new beneficiary"
          fullWidth
        />
        {view === "saved" ? (
          choices.length === 0 ? (
            <p className="text-body text-muted-foreground">Everyone you have saved is already in this payment. Add someone new.</p>
          ) : (
            <ul className="custom-scrollbar scroll-fade flex max-h-[320px] flex-col overflow-y-auto overscroll-contain">
              {choices.map((c) => {
                const on = picked.includes(keyOf(c));
                const blocked = !on && picked.length >= room;
                return (
                  <li key={keyOf(c)}>
                    <label className={`flex items-center gap-3 rounded-xl py-2 ${blocked ? "opacity-50" : "cursor-pointer hover:bg-muted/50"}`}>
                      <Checkbox
                        checked={on}
                        disabled={blocked}
                        onCheckedChange={(v) => setPicked((all) => (v === true ? [...all, keyOf(c)] : all.filter((k) => k !== keyOf(c))))}
                      />
                      <PayeeAvatar name={c.name} initials={initials(c.name)} size="md" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-body text-foreground">{c.name}</span>
                        <span className="truncate text-caption text-muted-foreground">
                          {c.note} · <span className="tabular">{c.account}</span>
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <RecipientFields recipient={recipient} labelled />
        )}
      </div>
    </Modal>
  );
}

/** The review's Members row is a dropdown, as in personal banking: closed it counts the people, open it lists who gets what. */
function MembersRow({ members, summary }: { members: Member[]; summary: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-2 text-left"
      >
        <span className="shrink-0 text-body text-muted-foreground">Beneficiaries</span>
        <span className="flex min-w-0 items-center gap-2 text-body text-foreground">
          <span className="tabular truncate text-right">{summary}</span>
          <ChevronDown size={16} className={cn("shrink-0 text-muted-foreground transition-transform duration-hover", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className="custom-scrollbar scroll-fade flex max-h-[288px] flex-col overflow-y-auto overscroll-contain px-3 animate-in fade-in duration-hover ease-out">
          {members.map((m) => (
            <div key={m.key} className="flex items-center justify-between gap-4 py-2">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body text-foreground">{m.name}</span>
                <span className="tabular truncate text-caption text-muted-foreground">
                  {m.bank} · {m.account}
                </span>
              </span>
              <span className="tabular shrink-0 text-body text-foreground">{formatMoney(num(m.amount), "GHS", true)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
