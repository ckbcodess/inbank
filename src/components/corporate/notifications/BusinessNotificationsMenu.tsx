"use client";

/**
 * Business's header bell. The panel is the shared one; this only hands it business's feed and its own store, so
 * archived and deleted notifications don't mix with personal banking's.
 */

import { NotificationsMenu } from "@/components/notifications/NotificationsMenu";
import { createBusinessNotificationsStore } from "@/lib/notifications-store";
import { CORPORATE_NOTIFICATIONS } from "@/lib/corporate/ledger";

export const useBusinessNotificationsStore = createBusinessNotificationsStore(CORPORATE_NOTIFICATIONS);

export function BusinessNotificationsMenu() {
  return <NotificationsMenu store={useBusinessNotificationsStore} feed={CORPORATE_NOTIFICATIONS} />;
}
