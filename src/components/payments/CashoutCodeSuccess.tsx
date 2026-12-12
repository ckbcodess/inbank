"use client";

/**
 * The success page for a cardless withdrawal: the standard success screen with the code's ticket as its hero. The eagle
 * splash holds in the ticket's space, then the wave carries it into the ticket. The code is made once when the
 * withdrawal is confirmed and passed in, so it never changes here.
 */

import { toast } from "sonner";
import { CashoutTicket } from "./CashoutTicket";
import { PaymentSuccessScreen } from "./PaymentSuccessScreen";

export function CashoutCodeSuccess({
  code,
  amount,
  expiresAt,
  recipientPhone,
  onDone,
}: {
  code: string;
  /** Already formatted, without the currency (e.g. "200.00"). */
  amount: string;
  /** When the code stops working, already worded; shown on the ticket. */
  expiresAt?: string;
  recipientName?: string;
  recipientPhone: string;
  onDone: () => void;
}) {
  async function share() {
    const message = `GCB ATM cash-out code ${code} for GHS ${amount}. Enter it at any GCB ATM. It expires 24 hours after it was created.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "GCB ATM code", text: message });
      } else {
        await navigator.clipboard?.writeText(message);
        toast.success("Copied. Paste it into a message.");
      }
    } catch {
      // Closing the share sheet isn't an error.
    }
  }

  return (
    <PaymentSuccessScreen
      title="Code generated!"
      message="This code expires after 24 hrs of creation"
      hero={<CashoutTicket code={code} amount={amount} recipientPhone={recipientPhone} expires={expiresAt} />}
      showSaveBeneficiary={false}
      customActionCards={[]}
      onSecondaryAction={() => void share()}
      secondaryActionLabel="Share Code"
      onPrimaryAction={onDone}
      primaryActionLabel="Done"
    />
  );
}
