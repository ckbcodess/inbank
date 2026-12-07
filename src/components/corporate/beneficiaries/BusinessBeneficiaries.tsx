"use client";

/**
 * Business Beneficiaries: Suppliers and Groups (designer, 2026-12-07). Initiators add and change; an Authoriser
 * approves a new supplier or new bank details here, reached from Tasks (`?review=<id>`). "Pay Group" opens Bulk
 * Transfer filled in. Store and rules: `lib/corporate/beneficiaries.ts`.
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "@/components/ui/icons";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ListCard } from "@/components/ui/list-card";
import { SearchField } from "@/components/ui/search-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { FilteredEmptyState, TrueEmptyState } from "@/components/states/ListStates";
import GroupDialog from "./GroupDialog";
import SupplierDialog from "./SupplierDialog";
import { findSupplier, listGroups, listSuppliers, type Supplier, type SupplierGroup } from "@/lib/corporate/beneficiaries";
import { useControlsVersion } from "@/lib/corporate/controls";
import { canInitiate } from "@/lib/corporate/roles";
import { formatMoney } from "@/lib/mock-data";
import { sumMoney } from "@/lib/money";
import { useSession } from "@/lib/session-store";

type Tab = "suppliers" | "groups";

const ROW = "flex w-full min-w-0 items-center gap-3 rounded-xl px-2 py-3 text-left sm:px-3";

export default function BusinessBeneficiaries() {
  const actor = useSession((s) => s.actor);
  useControlsVersion();
  const router = useRouter();
  const params = useSearchParams();
  const initiates = canInitiate(actor);

  const [tab, setTab] = useState<Tab>(params.get("tab") === "groups" ? "groups" : "suppliers");
  const [query, setQuery] = useState("");
  // The supplier whose dialog is open; "new" adds one. `?review=` arrives from Tasks.
  const [openSupplier, setOpenSupplier] = useState<string | null>(params.get("review"));
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const suppliers = listSuppliers();
  const groups = listGroups();
  const q = query.trim().toLowerCase();
  const shownSuppliers = suppliers.filter((s) => !q || s.name.toLowerCase().includes(q) || s.account.includes(q));
  const shownGroups = groups.filter(
    (g) => !q || g.name.toLowerCase().includes(q) || g.members.some((m) => findSupplier(m.supplierId)?.name.toLowerCase().includes(q)),
  );
  const supplier = openSupplier && openSupplier !== "new" ? findSupplier(openSupplier) : undefined;

  const add = () => (tab === "suppliers" ? setOpenSupplier("new") : setOpenGroup("new"));
  const addButton = (
    <Button onClick={add}>
      <Plus size={15} aria-hidden="true" />
      {tab === "suppliers" ? "Add Supplier" : "New Group"}
    </Button>
  );

  function closeSupplier() {
    setOpenSupplier(null);
    if (params.get("review")) router.replace("/business/beneficiaries");
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Beneficiaries" actions={initiates ? addButton : undefined} />

      <div className="flex">
        <SegmentedControl
          aria-label="Suppliers or groups"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setQuery("");
          }}
          options={[
            { value: "suppliers", label: "Suppliers", count: suppliers.length },
            { value: "groups", label: "Groups", count: groups.length },
          ]}
        />
      </div>

      <div className="flex h-(--control-md) w-full">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={tab === "suppliers" ? "Search by name or account number" : "Search by group or supplier"}
          clearLabel="Clear search"
        />
      </div>

      {tab === "suppliers" &&
        (shownSuppliers.length === 0 ? (
          q ? (
            <FilteredEmptyState onReset={() => setQuery("")} description="No suppliers match your search." />
          ) : (
            <TrueEmptyState
              illustration="empty-people"
              title="No suppliers saved yet"
              description="Save the businesses you pay, and pick them when you pay."
              action={initiates ? addButton : undefined}
            />
          )
        ) : (
          <ListCard>
            {shownSuppliers.map((s) => (
              <li key={s.id}>
                <SupplierRow supplier={s} onOpen={() => setOpenSupplier(s.id)} />
              </li>
            ))}
          </ListCard>
        ))}

      {tab === "groups" &&
        (shownGroups.length === 0 ? (
          q ? (
            <FilteredEmptyState onReset={() => setQuery("")} description="No groups match your search." />
          ) : (
            <TrueEmptyState
              illustration="empty-groups"
              title="No groups yet"
              description="Put suppliers you pay together in a group, with an amount for each."
              action={initiates ? addButton : undefined}
            />
          )
        ) : (
          <ListCard>
            {shownGroups.map((g) => (
              <li key={g.id} className="flex items-center gap-2">
                <GroupRow group={g} onOpen={initiates ? () => setOpenGroup(g.id) : undefined} />
              </li>
            ))}
          </ListCard>
        ))}

      <Dialog open={openSupplier === "new" || Boolean(supplier)} onOpenChange={(o) => !o && closeSupplier()}>
        <DialogContent size="md">
          {actor && openSupplier !== null && <SupplierDialog key={openSupplier} actor={actor} supplier={supplier} onClose={closeSupplier} />}
        </DialogContent>
      </Dialog>

      <Dialog open={openGroup !== null} onOpenChange={(o) => !o && setOpenGroup(null)}>
        <DialogContent size="md">
          {openGroup !== null && (
            <GroupDialog
              key={openGroup}
              group={groups.find((g) => g.id === openGroup)}
              onClose={() => setOpenGroup(null)}
              onSaved={() => toast.success("Group saved")}
            />
          )}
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

function SupplierRow({ supplier, onOpen }: { supplier: Supplier; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={`${ROW} cursor-pointer transition-colors duration-hover hover:bg-muted/50`}>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body text-foreground">{supplier.name}</span>
        <span className="tabular truncate text-caption text-muted-foreground">{`${supplier.bank} · ${supplier.account}`}</span>
      </span>
      {supplier.status !== "approved" && (
        <span className="shrink-0 text-caption text-warning-text">
          {supplier.status === "pending" ? "Waiting for approval" : "Returned"}
        </span>
      )}
    </button>
  );
}

function GroupRow({ group, onOpen }: { group: SupplierGroup; onOpen?: () => void }) {
  const count = group.members.length;
  const total = sumMoney(group.members.map((m) => m.amount));
  const waiting = group.members.some((m) => findSupplier(m.supplierId)?.status !== "approved");
  const body = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="truncate text-body text-foreground">{group.name}</span>
      <span className="tabular truncate text-caption text-muted-foreground">
        {`${count} ${count === 1 ? "supplier" : "suppliers"} · ${formatMoney(total, "GHS", true)}`}
      </span>
    </span>
  );

  if (!onOpen) return <span className={ROW}>{body}</span>;
  const reason = count === 0 ? "No suppliers in this group" : waiting ? "A supplier needs approval" : "";
  return (
    <>
      <button type="button" onClick={onOpen} className={`${ROW} cursor-pointer transition-colors duration-hover hover:bg-muted/50`}>
        {body}
      </button>
      {reason ? (
        <span className="shrink-0 pr-2 text-caption text-muted-foreground">{reason}</span>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="mr-2 shrink-0"
          nativeButton={false}
          render={<Link href={`/business/payments/bulk?group=${group.id}`} />}
        >
          Pay Group
        </Button>
      )}
    </>
  );
}
