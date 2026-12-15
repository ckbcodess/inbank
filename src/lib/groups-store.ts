"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface GroupMember {
  id: string;
  name: string;
  destination: string;
  type: "wallet" | "bank";
  networkOrBank?: string;
  /** An account at another bank: how it is paid (gip, ach or ach-nrt) and the sort code that goes with it. */
  paymentMethod?: string;
  sortCode?: string;
  defaultAmount?: number;
}

export interface PaymentGroup {
  id: string;
  name: string;
  description: string;
  members: GroupMember[];
  defaultPerMemberAmount: number;
  splitType: "equal" | "custom";
  createdAt: string;
}

const SEED_GROUPS: PaymentGroup[] = [
  {
    id: "grp-family",
    name: "Family Contribution Circle",
    description: "Monthly family support and household maintenance pool",
    defaultPerMemberAmount: 500,
    splitType: "equal",
    createdAt: "2026-07-01",
    members: [
      { id: "m-1", name: "Ransford Gyasi", destination: "0244 123 456", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 500 },
      { id: "m-2", name: "Ishmael Gyan", destination: "0201 987 654", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 500 },
      { id: "m-3", name: "Tsotsoo Mills", destination: "0559 220 118", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 500 },
      { id: "m-4", name: "Kelvin Oso", destination: "1023445566012", type: "bank", networkOrBank: "GCB Bank", defaultAmount: 500 },
      { id: "m-5", name: "Reuben Abuga-Williams", destination: "0271 445 900", type: "wallet", networkOrBank: "AT Money", defaultAmount: 500 },
    ],
  },
  {
    id: "grp-susu",
    name: "Colleagues Susu Circle",
    description: "Rotating monthly savings and investment cooperative",
    defaultPerMemberAmount: 1000,
    splitType: "equal",
    createdAt: "2026-06-15",
    members: [
      { id: "s-1", name: "Kojo Appiah", destination: "0244 889 001", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 1000 },
      { id: "s-2", name: "Abena Osei", destination: "0201 440 221", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 1000 },
      { id: "s-3", name: "Yaw Mensah", destination: "0554 112 334", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 1000 },
      { id: "s-4", name: "Akua Konadu", destination: "0271 998 440", type: "wallet", networkOrBank: "AT Money", defaultAmount: 1000 },
      { id: "s-5", name: "Kwesi Amoah", destination: "0119223477810", type: "bank", networkOrBank: "GCB Bank", defaultAmount: 1000 },
      { id: "s-6", name: "Esi Badu", destination: "0244 556 778", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 1000 },
      { id: "s-7", name: "Fiifi Turkson", destination: "0202 334 556", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 1000 },
      { id: "s-8", name: "Nana Yeboah", destination: "0559 887 112", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 1000 },
      { id: "s-9", name: "Justice Oduro", destination: "0231445588901", type: "bank", networkOrBank: "GCB Bank", defaultAmount: 1000 },
      { id: "s-10", name: "Kofi Boateng", destination: "0244 990 123", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 1000 },
    ],
  },
  {
    id: "grp-welfare",
    name: "Welfare Fund",
    description: "Quarterly community and emergency welfare contributions",
    defaultPerMemberAmount: 250,
    splitType: "equal",
    createdAt: "2026-05-10",
    members: [
      { id: "w-1", name: "Pastor Mensah", destination: "0244 112 233", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 250 },
      { id: "w-2", name: "Elder Boateng", destination: "0201 334 455", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 250 },
      { id: "w-3", name: "Deaconess Serwaa", destination: "0559 556 677", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 250 },
      { id: "w-4", name: "Bro. Kwame", destination: "0271 778 899", type: "wallet", networkOrBank: "AT Money", defaultAmount: 250 },
      { id: "w-5", name: "Sis. Yaa", destination: "0244 990 011", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 250 },
      { id: "w-6", name: "Bro. Kofi", destination: "0788331200911", type: "bank", networkOrBank: "GCB Bank", defaultAmount: 250 },
      { id: "w-7", name: "Sis. Efua", destination: "0202 223 344", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 250 },
      { id: "w-8", name: "Bro. Kojo", destination: "0554 445 566", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 250 },
      { id: "w-9", name: "Sis. Abena", destination: "0271 667 788", type: "wallet", networkOrBank: "AT Money", defaultAmount: 250 },
      { id: "w-10", name: "Bro. Yaw", destination: "0244 889 900", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 250 },
      { id: "w-11", name: "Sis. Akua", destination: "0201 001 122", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 250 },
      { id: "w-12", name: "Bro. Kwesi", destination: "0559 223 344", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 250 },
    ],
  },
  {
    id: "grp-housemates",
    name: "Housemates Bills",
    description: "Rent, power and water, each paying their own share",
    defaultPerMemberAmount: 500,
    splitType: "custom",
    createdAt: "2026-08-02",
    members: [
      { id: "h-1", name: "Nana Adjei", destination: "0244 301 872", type: "wallet", networkOrBank: "MTN Mobile Money", defaultAmount: 900 },
      { id: "h-2", name: "Efua Quansah", destination: "0201 665 430", type: "wallet", networkOrBank: "Telecel Cash", defaultAmount: 650 },
      { id: "h-3", name: "Kwabena Sarpong", destination: "0231778840215", type: "bank", networkOrBank: "GCB Bank", defaultAmount: 500 },
      { id: "h-4", name: "Adwoa Frimpong", destination: "0271 220 915", type: "wallet", networkOrBank: "AT Money", defaultAmount: 350 },
    ],
  },
];

interface GroupsState {
  groups: PaymentGroup[];
  addGroup: (group: Omit<PaymentGroup, "id" | "createdAt">) => PaymentGroup;
  updateGroup: (id: string, updates: Partial<PaymentGroup>) => void;
  deleteGroup: (id: string) => void;
  getGroup: (id: string) => PaymentGroup | undefined;
}

export const useGroupsStore = create<GroupsState>()(
  persist(
    (set, get) => ({
      groups: SEED_GROUPS,

      addGroup: (groupData) => {
        const id = `grp-${Date.now()}`;
        const newGroup: PaymentGroup = {
          ...groupData,
          id,
          createdAt: new Date().toISOString().split("T")[0],
        };
        set((state) => ({ groups: [newGroup, ...state.groups] }));
        return newGroup;
      },

      updateGroup: (id, updates) => {
        set((state) => ({
          groups: state.groups.map((g) => (g.id === id ? { ...g, ...updates } : g)),
        }));
      },

      deleteGroup: (id) => {
        set((state) => ({
          groups: state.groups.filter((g) => g.id !== id),
        }));
      },

      getGroup: (id) => {
        return get().groups.find((g) => g.id === id);
      },
    }),
    {
      name: "nibs-payment-groups",
      // v1 added the Housemates Bills group (the custom-split example). Saved lists from before it get it appended once.
      version: 1,
      migrate: (persisted, version) => {
        const state = persisted as { groups?: PaymentGroup[] } | undefined;
        if (version < 1 && state?.groups && !state.groups.some((g) => g.id === "grp-housemates")) {
          const seed = SEED_GROUPS.find((g) => g.id === "grp-housemates");
          if (seed) state.groups = [...state.groups, seed];
        }
        return state as unknown as GroupsState;
      },
    }
  )
);
