"use client";

/**
 * Business Beneficiaries: the same page as personal banking's (two tabs, search with a type filter, avatar rows whose
 * Send, Edit and Remove show on hover, a sheet per beneficiary and per group), on the company's own store
 * (`lib/corporate/beneficiaries.ts`). Business adds maker-checker: an initiator's new beneficiary or new bank details
 * wait for an Authoriser, who reviews and decides from its task in Tasks. Sending to a group
 * opens Bulk Transfer filled in.
 */

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ChevronRight, Pencil, Plus, Send, Trash2 } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ListCard } from "@/components/ui/list-card";
import { PayeeAvatar } from "@/components/ui/payee-avatar";
import { SearchField } from "@/components/ui/search-field";
import { AppliedFilters, FilterPanel, type FilterGroup } from "@/components/ui/filter-panel";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { FilteredEmptyState, TrueEmptyState } from "@/components/states/ListStates";
import BeneficiaryDetailSheet from "./BeneficiaryDetailSheet";
import BeneficiaryDialog, { type BeneficiaryStep } from "./BeneficiaryDialog";
import GroupDetailSheet from "./GroupDetailSheet";
import GroupDialog from "./GroupDialog";
import {
  DESTINATION_LABEL,
  destinationOf,
  findBeneficiary,
  listBeneficiaries,
  listGroups,
  payHref,
  removeGroup,
  type Beneficiary,
  type BeneficiaryGroup,
  type Destination,
} from "@/lib/corporate/beneficiaries";
import { railLabel } from "@/lib/corporate/bulk";
import { useControlsVersion } from "@/lib/corporate/controls";
import { canInitiate } from "@/lib/corporate/roles";
import { formatMoney } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";

type Tab = "beneficiaries" | "groups";
type TypeFilter = "all" | Destination;

const KINDS: Destination[] = ["gcb", "bank", "momo"];

/** Send, Edit and Remove show on hover or focus, and always on touch (the same strip as personal banking's rows). */
const ACTIONS =
  "hidden shrink-0 items-center gap-2 text-muted-foreground [&>*]:shrink-0 [@media(hover:hover)]:flex transition-[width,opacity,margin] duration-reveal ease-settle focus-within:opacity-100 [@media(hover:hover)]:w-0 [@media(hover:hover)]:overflow-hidden [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:ml-2 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:ml-2";
/** The strip is as wide as the icons in it: three when the row can be paid, two when it can't. */
const STRIP_3 = "[@media(hover:hover)]:group-hover:w-[92px] [@media(hover:hover)]:focus-within:w-[92px]";
const STRIP_2 = "[@media(hover:hover)]:group-hover:w-[60px] [@media(hover:hover)]:focus-within:w-[60px]";
const ACTION_BUTTON = "flex size-6 cursor-pointer items-center justify-center rounded-lg transition-colors hover:bg-muted/60 hover:text-foreground";
const ROW = "group flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-3 sm:px-3";

/** What the dialog is open on: a beneficiary id (or "new") and the step. */
interface Open {
  id: string;
  step: BeneficiaryStep;
}

export default function BusinessBeneficiaries() {
  const actor = useSession((s) => s.actor);
  useControlsVersion();
  const params = useSearchParams();
  const initiates = canInitiate(actor);

  const [tab, setTab] = useState<Tab>(params.get("tab") === "groups" ? "groups" : "beneficiaries");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Open | null>(null);
  const [groupSheet, setGroupSheet] = useState<string | null>(null);
  const [groupDialog, setGroupDialog] = useState<string | null>(null);
  const [removeGroupId, setRemoveGroupId] = useState<string | null>(null);

  const beneficiaries = listBeneficiaries();
  const groups = listGroups();
  const q = query.trim().toLowerCase();

  // The filter only offers kinds that exist.
  const kindsPresent = KINDS.filter((k) => beneficiaries.some((b) => destinationOf(b.bank) === k));
  const shown = beneficiaries.filter(
    (b) =>
      (typeFilter === "all" || destinationOf(b.bank) === typeFilter) &&
      (!q || b.name.toLowerCase().includes(q) || b.account.includes(q) || b.bank.toLowerCase().includes(q)),
  );
  const shownGroups = groups.filter(
    (g) => !q || g.name.toLowerCase().includes(q) || g.members.some((m) => findBeneficiary(m.beneficiaryId)?.name.toLowerCase().includes(q)),
  );

  const sheetBeneficiary = sheetId ? (findBeneficiary(sheetId) ?? null) : null;
  const dialogBeneficiary = dialog && dialog.id !== "new" ? findBeneficiary(dialog.id) : undefined;
  const sheetGroup = groupSheet ? (groups.find((g) => g.id === groupSheet) ?? null) : null;
  const removingGroup = removeGroupId ? groups.find((g) => g.id === removeGroupId) : undefined;

  const hasFilters = q !== "" || typeFilter !== "all";
  const add = () => (tab === "beneficiaries" ? setDialog({ id: "new", step: "edit" }) : setGroupDialog("new"));
  const addButton = (
    <Button onClick={add} className="shrink-0">
      <Plus size={15} aria-hidden="true" />
      {tab === "beneficiaries" ? "Add beneficiary" : "Add new group"}
    </Button>
  );

  function closeSheet() {
    setSheetId(null);
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Beneficiaries" actions={initiates ? addButton : undefined} />

      <div className="flex items-center justify-between">
        <SegmentedControl
          aria-label="Beneficiaries or groups"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setTypeFilter("all");
            setQuery("");
          }}
          options={[
            { value: "beneficiaries", label: "Beneficiaries", count: beneficiaries.length },
            { value: "groups", label: "Groups", count: groups.length },
          ]}
        />
      </div>

      <div className="flex flex-col">
        <div className="flex w-full items-center gap-2">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={tab === "beneficiaries" ? "Search by name or number" : "Search by group or member"}
            clearLabel="Clear search query"
          />
          {tab === "beneficiaries" && kindsPresent.length > 1 && (
            <FilterPanel
              groups={[
                {
                  id: "type",
                  label: "Type",
                  kind: "single",
                  value: typeFilter,
                  anyValue: "all",
                  anyLabel: "All types",
                  options: kindsPresent.map((k) => ({ value: k, label: DESTINATION_LABEL[k].many })),
                  onChange: (v) => setTypeFilter(v as TypeFilter),
                },
              ] satisfies FilterGroup[]}
              onClear={() => setTypeFilter("all")}
            />
          )}
        </div>
        {tab === "beneficiaries" && kindsPresent.length > 1 && (
          <AppliedFilters
            groups={[
              {
                id: "type",
                label: "Type",
                kind: "single",
                value: typeFilter,
                anyValue: "all",
                anyLabel: "All types",
                options: kindsPresent.map((k) => ({ value: k, label: DESTINATION_LABEL[k].many })),
                onChange: (v) => setTypeFilter(v as TypeFilter),
              },
            ] satisfies FilterGroup[]}
            layout="row"
          />
        )}
      </div>

      {tab === "beneficiaries" &&
        (shown.length === 0 ? (
          hasFilters ? (
            <FilteredEmptyState
              onReset={() => {
                setQuery("");
                setTypeFilter("all");
              }}
              description="No beneficiaries match your search or type."
            />
          ) : (
            <TrueEmptyState
              illustration="empty-people"
              title="No beneficiaries saved yet"
              description="Save the accounts and wallets you pay, and pick them when you pay."
              action={initiates ? addButton : undefined}
            />
          )
        ) : (
          <ListCard>
            {shown.map((b) => (
              <BeneficiaryRow
                key={b.id}
                beneficiary={b}
                initiates={initiates}
                onOpen={() => setSheetId(b.id)}
                onEdit={() => setDialog({ id: b.id, step: "edit" })}
                onRemove={() => setDialog({ id: b.id, step: "remove" })}
              />
            ))}
          </ListCard>
        ))}

      {tab === "groups" &&
        (shownGroups.length === 0 ? (
          q ? (
            <FilteredEmptyState onReset={() => setQuery("")} description="No payment groups match your search query." />
          ) : (
            <TrueEmptyState
              illustration="empty-groups"
              title="No payment groups created"
              description="Put beneficiaries you pay together in a group, with an amount for each."
              action={initiates ? addButton : undefined}
            />
          )
        ) : (
          <ListCard>
            {shownGroups.map((g) => (
              <GroupRow
                key={g.id}
                group={g}
                initiates={initiates}
                onOpen={() => setGroupSheet(g.id)}
                onEdit={() => setGroupDialog(g.id)}
                onDelete={() => setRemoveGroupId(g.id)}
              />
            ))}
          </ListCard>
        ))}

      <BeneficiaryDetailSheet
        beneficiary={sheetBeneficiary}
        actor={actor}
        open={Boolean(sheetBeneficiary)}
        onOpenChange={(o) => !o && closeSheet()}
        onEdit={(b) => setDialog({ id: b.id, step: "edit" })}
        onRemove={(b) => setDialog({ id: b.id, step: "remove" })}
      />

      <GroupDetailSheet
        group={sheetGroup}
        initiates={initiates}
        open={Boolean(sheetGroup)}
        onOpenChange={(o) => !o && setGroupSheet(null)}
        onEdit={(g) => setGroupDialog(g.id)}
        onDelete={(g) => setRemoveGroupId(g.id)}
      />

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent size="md">
          {actor && dialog && (dialog.id === "new" || dialogBeneficiary) && (
            <BeneficiaryDialog
              key={`${dialog.id}-${dialog.step}`}
              actor={actor}
              beneficiary={dialogBeneficiary}
              step={dialog.step}
              onClose={() => setDialog(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={groupDialog !== null} onOpenChange={(o) => !o && setGroupDialog(null)}>
        <DialogContent size="md">
          {groupDialog !== null && (
            <GroupDialog
              key={groupDialog}
              group={groups.find((g) => g.id === groupDialog)}
              onClose={() => setGroupDialog(null)}
              onSaved={() => toast.success("Group saved")}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removingGroup)} onOpenChange={(o) => !o && setRemoveGroupId(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Delete Payment Group</DialogTitle>
          </DialogHeader>
          <div className="px-4 py-4 text-body text-muted-foreground sm:px-5">
            Are you sure you want to delete <span className="text-foreground">{removingGroup?.name}</span>? Its members stay in your beneficiaries.
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRemoveGroupId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (removingGroup) {
                  removeGroup(removingGroup.id);
                  toast.info(`Payment group "${removingGroup.name}" has been deleted.`);
                }
                setRemoveGroupId(null);
              }}
            >
              Delete Group
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The dialogs' shared frame. */
export function DialogFrame({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <DialogBody className="gap-4">{children}</DialogBody>
      {footer && <DialogFooter>{footer}</DialogFooter>}
    </>
  );
}

function BeneficiaryRow({
  beneficiary: b,
  initiates,
  onOpen,
  onEdit,
  onRemove,
}: {
  beneficiary: Beneficiary;
  initiates: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const payable = initiates && b.status === "approved";
  // Only the exception is marked: a tick on every row says nothing.
  const flag = b.status === "pending" ? "Waiting for approval" : b.status === "returned" ? "Returned" : "";

  return (
    <li onClick={onOpen} className={ROW}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <PayeeAvatar name={b.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-body font-medium leading-snug text-foreground">{b.name}</span>
            {flag && (
              <Badge variant="warning" className="px-2 py-0 text-caption">
                {flag}
              </Badge>
            )}
          </div>
          <div className="mt-0.5 text-caption text-muted-foreground tabular">{`${b.bank} · ${b.account}${b.method ? ` · ${railLabel(b.method)}` : ""}`}</div>
        </div>
      </div>

      {initiates && (
        <div className={`${ACTIONS} ${payable ? STRIP_3 : STRIP_2}`} onClick={(e) => e.stopPropagation()}>
          {payable && (
            <SimpleTooltip content={`Send to ${b.name}`}>
              <Link href={payHref(b)} className={ACTION_BUTTON} aria-label={`Send to ${b.name}`}>
                <Send size={15} />
              </Link>
            </SimpleTooltip>
          )}
          <SimpleTooltip content={`Edit ${b.name}`}>
            <button type="button" onClick={onEdit} className={ACTION_BUTTON} aria-label={`Edit ${b.name}`}>
              <Pencil size={15} />
            </button>
          </SimpleTooltip>
          <SimpleTooltip content={`Remove ${b.name}`}>
            <button
              type="button"
              onClick={onRemove}
              className={`${ACTION_BUTTON} hover:bg-destructive/10 hover:text-destructive`}
              aria-label={`Remove ${b.name}`}
            >
              <Trash2 size={15} />
            </button>
          </SimpleTooltip>
        </div>
      )}
      <ChevronRight size={18} className="shrink-0 text-muted-foreground [@media(hover:hover)]:hidden" aria-hidden />
    </li>
  );
}

function GroupRow({
  group: g,
  initiates,
  onOpen,
  onEdit,
  onDelete,
}: {
  group: BeneficiaryGroup;
  initiates: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const count = g.members.length;
  const total = sumMoney(g.members.map((m) => m.amount));
  const waiting = g.members.some((m) => findBeneficiary(m.beneficiaryId)?.status !== "approved");
  const payable = initiates && count > 0 && !waiting;

  return (
    <li onClick={onOpen} className={ROW}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <PayeeAvatar name={g.name} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-body leading-snug text-foreground">{g.name}</span>
          <span className="mt-0.5 text-caption leading-normal text-muted-foreground tabular">
            {count} {count === 1 ? "member" : "members"}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-4 sm:gap-5 [@media(hover:hover)]:gap-0">
        <div className="flex flex-col text-right">
          <span className="text-body leading-snug text-foreground tabular">{formatMoney(total, "GHS", true)}</span>
          <span className="mt-0.5 text-caption leading-normal text-muted-foreground">Custom split</span>
        </div>

        {initiates && (
          <div className={`${ACTIONS} ${payable ? STRIP_3 : STRIP_2}`} onClick={(e) => e.stopPropagation()}>
            {payable && (
              <SimpleTooltip content={`Send to ${g.name}`}>
                <Link href={`/business/payments/bulk?group=${g.id}`} className={ACTION_BUTTON} aria-label={`Send to ${g.name}`}>
                  <Send size={15} />
                </Link>
              </SimpleTooltip>
            )}
            <SimpleTooltip content={`Edit ${g.name}`}>
              <button type="button" onClick={onEdit} className={ACTION_BUTTON} aria-label={`Edit ${g.name}`}>
                <Pencil size={15} />
              </button>
            </SimpleTooltip>
            <SimpleTooltip content={`Delete ${g.name}`}>
              <button
                type="button"
                onClick={onDelete}
                className={`${ACTION_BUTTON} hover:bg-destructive/10 hover:text-destructive`}
                aria-label={`Delete ${g.name}`}
              >
                <Trash2 size={15} />
              </button>
            </SimpleTooltip>
          </div>
        )}
      </div>
      <ChevronRight size={18} className="shrink-0 text-muted-foreground [@media(hover:hover)]:hidden" aria-hidden />
    </li>
  );
}
