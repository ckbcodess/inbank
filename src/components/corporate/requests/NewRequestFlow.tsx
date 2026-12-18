"use client";

/**
 * Business Requests → a new request, as one simple form (designer, 2026-12-18): pick the request, fill its fields from
 * dropdowns, optionally attach documents, submit. Each block appears once the one above it is done.
 * The company asks the bank to change how its internet banking is set up. Nothing changes until an Authoriser at the
 * company approves it and the bank completes it; the review says so before Submit. Fields come from `fieldsFor`, so a
 * category is data rather than a screen. Raised requests go into `lib/corporate/requests.ts`, which the Requests page and
 * the Tasks list both read.
 */

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import { FileText, Paperclip, Plus, X } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MiddleTruncate } from "@/components/corporate/onboarding/EnrolmentPage";
import { MAX_FILE_MB, toAttachedFile, withinSizeLimit } from "@/components/corporate/onboarding/LetterUpload";
import { businessAccounts } from "@/lib/corporate/accounts";
import { COMPANY_USERS, limitOf } from "@/lib/corporate/controls";
import {
  raiseRequest,
  REQUEST_CATEGORIES,
  type RequestCategory,
  type RequestFile,
} from "@/lib/corporate/requests";
import { can } from "@/lib/corporate/roles";
import { formatMoney } from "@/lib/mock-data";
import { useSession } from "@/lib/session-store";

type FieldType = "user" | "text" | "email" | "phone" | "select" | "money" | "account" | "textarea";

interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: readonly string[];
  optional?: boolean;
  placeholder?: string;
}

const ROLE_OPTIONS = ["Initiator", "Authoriser", "Viewer"] as const;

export function fieldsFor(category: RequestCategory, kind: string): FieldDef[] {
  switch (category) {
    case "limit":
      return [
        { key: "user", label: "User", type: "user" },
        { key: "type", label: "Limit Type", type: "select", options: ["Per Payment", "Daily"] },
        { key: "amount", label: "New Limit", type: "money", placeholder: "For example, 50,000" },
        { key: "reason", label: "Reason", type: "textarea", optional: true, placeholder: "For example, larger supplier payments from January" },
      ];
    case "user":
      return kind === "Add"
        ? [
            { key: "name", label: "Full Name", type: "text", placeholder: "For example, Efua Quaye" },
            { key: "email", label: "Email Address", type: "email", placeholder: "For example, efua@company.com" },
            { key: "phone", label: "Mobile Number", type: "phone" },
            { key: "role", label: "Role", type: "select", options: ROLE_OPTIONS },
          ]
        : [
            { key: "user", label: "User", type: "user" },
            { key: "reason", label: "Reason", type: "textarea", optional: true, placeholder: "For example, left the company" },
          ];
    case "role":
      return [
        { key: "user", label: "User", type: "user" },
        { key: "role", label: "New Role", type: "select", options: ROLE_OPTIONS },
      ];
    case "account":
      return kind === "Add"
        ? [{ key: "number", label: "Account Number", type: "text", placeholder: "For example, 1021000000000" }]
        : [{ key: "account", label: "Account", type: "account" }];
    case "contact":
      return kind === "Email"
        ? [
            { key: "user", label: "User", type: "user" },
            { key: "email", label: "New Email Address", type: "email", placeholder: "For example, name@company.com" },
          ]
        : [
            { key: "user", label: "User", type: "user" },
            { key: "phone", label: "New Mobile Number", type: "phone" },
          ];
    default:
      return [
        { key: "about", label: "What Is It About?", type: "text", placeholder: "For example, Change of registered address" },
        { key: "details", label: "Details", type: "textarea", placeholder: "Tell the bank what you need" },
      ];
  }
}

const asNumber = (v: string) => Number(String(v).replace(/[^0-9.]/g, "")) || 0;

function invalid(def: FieldDef, value: string | undefined): boolean {
  const v = (value ?? "").trim();
  if (def.optional) return false;
  if (!v) return true;
  if (def.type === "email") return !/^\S+@\S+\.\S+$/.test(v);
  if (def.type === "money") return asNumber(v) <= 0;
  if (def.type === "phone") return v.replace(/\D/g, "").length < 9;
  if (def.type === "account") return false;
  if (def.key === "number") return v.replace(/\D/g, "").length < 10;
  return false;
}

export default function NewRequestFlow() {
  const router = useRouter();
  const actor = useSession((s) => s.actor);
  const [category, setCategory] = useState<RequestCategory | "">("");
  const [kind, setKind] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [extras, setExtras] = useState<RequestFile[]>([]);
  const [busy, setBusy] = useState(false);
  const docInput = useRef<HTMLInputElement>(null);

  const info = REQUEST_CATEGORIES.find((c) => c.id === category);
  const kindReady = !info?.kinds || kind !== "";
  const fields = category && kindReady ? fieldsFor(category, kind) : [];
  const accounts = businessAccounts();
  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }));

  const detailsOk = !!info && kindReady && fields.every((f) => !invalid(f, values[f.key]));

  const rows = fields
    .filter((f) => (values[f.key] ?? "").trim() !== "")
    .map((f) => ({
      label: f.label,
      value: f.type === "money" ? formatMoney(asNumber(values[f.key]), "GHS", true) : (values[f.key] ?? "").trim(),
    }));
  const summary = rows
    .filter((r) => r.label !== "Reason" && r.label !== "Details")
    .map((r) => r.value)
    .join(" · ");

  const straight = actor ? can(actor, "straight-through") : false;

  function pickCategory(id: RequestCategory) {
    setCategory(id);
    setKind("");
    setValues({});
    setExtras([]);
  }

  function submit() {
    if (!actor || !category) return;
    setBusy(true);
    const request = raiseRequest({ category, kind, details: rows, summary, extras }, actor);
    toast.success(straight ? "Sent to the bank" : "Sent for approval", { description: request.reference });
    router.push("/business/tasks");
  }

  const fileOf = (f: File): RequestFile => {
    const a = toAttachedFile(f);
    return { name: a.name, size: a.size };
  };

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader title="New Request" backTo={{ href: "/business/tasks", label: "Tasks" }} />

      <div className="flex flex-col gap-6">
        <Field label="Request Type" htmlFor="req-category">
          <Select value={category} onValueChange={(v) => v && pickCategory(v as RequestCategory)}>
            <SelectTrigger id="req-category" aria-label="Request type">
              <SelectValue placeholder="Select request type" />
            </SelectTrigger>
            <SelectContent>
              {REQUEST_CATEGORIES.map((c) => (
                <SelectItem key={c.id} value={c.id} label={c.name}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {info?.kinds && (
          <Field label={category === "contact" ? "What To Change" : "Action"} htmlFor="req-kind">
            <Select
              value={kind}
              onValueChange={(v) => {
                if (!v) return;
                setKind(v);
                setValues({});
              }}
            >
              <SelectTrigger id="req-kind" aria-label="Action">
                <SelectValue placeholder="Choose one" />
              </SelectTrigger>
              <SelectContent>
                {info.kinds.map((k) => (
                  <SelectItem key={k} value={k} label={k}>
                    {k}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        {category && kindReady && (
          <div className="flex animate-in flex-col gap-6 fade-in-0 slide-in-from-top-2 duration-reveal ease-settle">
            {fields.map((f) => (
              <Field key={`${kind}-${f.key}`} label={f.label} htmlFor={`req-${f.key}`} optional={f.optional}>
                {f.type === "textarea" ? (
                  <Textarea id={`req-${f.key}`} value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} />
                ) : f.type === "phone" ? (
                  <PhoneInput id={`req-${f.key}`} value={values[f.key] ?? ""} onValueChange={(v) => set(f.key, v)} />
                ) : f.type === "user" || f.type === "account" || f.type === "select" ? (
                  <Select value={values[f.key] ?? ""} onValueChange={(v) => v && set(f.key, v)}>
                    <SelectTrigger id={`req-${f.key}`} aria-label={f.label}>
                      <SelectValue placeholder={f.type === "select" ? "Choose one" : f.type === "user" ? "Choose a user" : "Choose an account"} />
                    </SelectTrigger>
                    <SelectContent>
                      {f.type === "user" &&
                        COMPANY_USERS.map((u) => {
                          const text = category === "limit" ? `${u.name} · now ${formatMoney(limitOf(u), "GHS", true)}` : u.name;
                          return (
                            <SelectItem key={u.id} value={u.name} label={u.name}>
                              {text}
                            </SelectItem>
                          );
                        })}
                      {f.type === "account" &&
                        accounts.map((a) => (
                          <SelectItem key={a.id} value={a.name} label={a.name}>
                            {a.name}
                          </SelectItem>
                        ))}
                      {f.type === "select" &&
                        f.options?.map((o) => (
                          <SelectItem key={o} value={o} label={o}>
                            {o}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={`req-${f.key}`}
                    type={f.type === "email" ? "email" : "text"}
                    inputMode={f.type === "money" ? "decimal" : undefined}
                    className={f.type === "money" ? "tabular" : undefined}
                    value={values[f.key] ?? ""}
                    onChange={(e) => set(f.key, f.type === "money" ? e.target.value.replace(/[^0-9.,]/g, "") : e.target.value)}
                    placeholder={f.placeholder}
                  />
                )}
              </Field>
            ))}
          </div>
        )}

        {detailsOk && info && (
          <div className="flex animate-in flex-col gap-10 fade-in-0 slide-in-from-top-2 duration-reveal ease-settle">
            <Field label="Supporting Documents" optional>
  <div className="flex flex-col gap-2">
              <div className="overflow-hidden rounded-xl border border-field-border bg-field">
                {extras.length > 0 && (
                  <ul className="flex flex-col px-3">
                    {extras.map((f, i) => (
                      <li
                        key={`${f.name}-${i}`}
                        className="flex animate-in items-center gap-3 py-2 fade-in-0 duration-reveal ease-settle [&+li]:border-t [&+li]:border-border"
                      >
                        <FileText size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <MiddleTruncate text={f.name} />
                        </span>
                        <span className="tabular shrink-0 text-caption text-muted-foreground">{f.size}</span>
                        <SimpleTooltip content="Remove">
                          <Button variant="ghost" size="icon-lg" aria-label={`Remove ${f.name}`} onClick={() => setExtras((l) => l.filter((_, j) => j !== i))}>
                            <X size={16} aria-hidden="true" />
                          </Button>
                        </SimpleTooltip>
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  onClick={() => docInput.current?.click()}
                  className={cn(
                    "flex h-10 w-full cursor-pointer items-center gap-2 px-3 text-body text-muted-foreground outline-none transition-colors duration-hover hover:bg-muted/50 focus-visible:ring-1 focus-visible:ring-ring",
                    extras.length > 0 && "border-t border-field-border",
                  )}
                >
                  {extras.length > 0 ? <Plus size={16} aria-hidden="true" /> : <Paperclip size={16} aria-hidden="true" />}
                  {extras.length > 0 ? "Add Another" : "For example, Board Resolution"}
                </button>
                <input
                  ref={docInput}
                  type="file"
                  multiple
                  hidden
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const list = withinSizeLimit(Array.from(e.target.files ?? []));
                    if (list.length) setExtras((l) => [...l, ...list.map(fileOf)]);
                    e.target.value = "";
                  }}
                />
              </div>
    <p className="text-caption text-muted-foreground">{`PDF, Word or image, ${MAX_FILE_MB} MB max`}</p>
  </div>
            </Field>

            <div className="flex flex-col gap-3">
              <p className="text-body text-muted-foreground">
                {straight
                  ? "Goes to the bank under your name. Nothing changes until the bank completes it."
                  : "Needs approval from an Authoriser at your company, then the bank. Nothing changes until the bank completes it."}
              </p>
              <Button size="xl" className="w-full" loading={busy} onClick={submit}>
                {straight ? "Send to the Bank" : "Submit for Approval"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
