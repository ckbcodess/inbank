"use client";

/**
 * The business dashboard's Send Money drill-down, as personal banking's picker is (`MoneyActionPicker`): one tap answers
 * "where to?", and the flow opens with that choice made. The four ways to send are the business Send & Pay hub's own
 * (To Bank, To Wallet, To Group, PAPSS Payments), so a rail added there shows up here too. A bottom sheet on a phone,
 * a small dialog on desktop.
 */

import { Building2, Globe, Users, Wallet } from "@/components/ui/icons";
import { ActionTile } from "@/components/ui/action-tile";
import { Modal } from "@/components/ui/dialog";
import { withFrom } from "@/lib/payment-options";

const SEND_TO = [
  { id: "bank", title: "To Bank", href: "/business/payments/bank", icon: Building2 },
  { id: "wallet", title: "To Wallet", href: "/business/payments/wallet", icon: Wallet },
  { id: "group", title: "To Group", hint: "Up to 10 beneficiaries", href: "/business/payments/group", icon: Users },
  { id: "papss", title: "PAPSS Payments", href: "/business/payments/papss", icon: Globe },
] as const;

export function SendPicker({
  open,
  onOpenChange,
  accountId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountId: string;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Send money to…" size="sm" bodyClassName="gap-3 pb-4">
      <ul className="flex flex-col gap-3">
        {SEND_TO.map((o) => (
          <li key={o.id}>
            <ActionTile
              variant="modal"
              href={withFrom(o.href, accountId)}
              onClick={() => onOpenChange(false)}
              icon={o.icon}
              title={o.title}
              description={"hint" in o ? o.hint : undefined}
            />
          </li>
        ))}
      </ul>
    </Modal>
  );
}
