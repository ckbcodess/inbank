"use client";

/**
 * Send & Pay Unified Payment Flow — Controlled Progressive Disclosure Architecture
 *
 * Implements 4-Stage Progressive Disclosure across all payment and bill services:
 *   Stage 1: Recipient / Biller / Destination (Live resolution, verified badge, recent payees)
 *   Stage 2: Amount & Source Account (68px account card, available balance, reference note)
 *   Stage 3: Review & Summary (Fee breakdown, delivery speed, total debit)
 *   Stage 4: Authorise & OTP Verification (Security panel, OTP inputs, countdown timer)
 *   Receipt: Full transaction receipt with Share, Repeat, and Done actions.
 */

import PageHeader from "@/components/layout/PageHeader";
import { HorizontalScrollStrip } from "@/components/ui/horizontal-scroll-strip";
import { GCBLogo } from "@/components/ui/GCBLogo";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useScheduleHandoff } from "@/lib/schedule-handoff";
import {
  ArrowLeftRight,
  CheckCircle2,
  Copy,
  CreditCard,
  Globe,
  Landmark,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Users,
  Wifi,
  Ticket,
} from "@/components/ui/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ActionTile } from "@/components/ui/action-tile";
import {
  accountsForProfile,
  BillerCategory,
  BILLERS,
  CARDS,
  findTransaction,
  fundCard,
  formatMoney,
  recordTransaction,
  SpendCategory,
} from "@/lib/mock-data";
import { useGroupsStore } from "@/lib/groups-store";
import { findGovService } from "@/lib/government-services";
import { useGovInvoices } from "@/lib/gov-invoices-store";
import { GCB_PAY_CATEGORIES } from "@/lib/payment-options";
import { useProxyStore } from "@/lib/proxy-store";
import CreateGroupFlow from "@/components/payments/CreateGroupFlow";
import ProxyIdModal from "@/components/payments/ProxyIdModal";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSession } from "@/lib/session-store";
import { resolveDefaultAccountId, useAccountPrefs } from "@/lib/accounts-store";
import { roundMoney, sumMoney } from "@/lib/money";
import { PaymentSuccessScreen } from "./PaymentSuccessScreen";
import { PaymentFailedScreen } from "./PaymentFailedScreen";
import { useDevState } from "@/components/providers/DevStateProvider";
import TransactionOtpModal from "./TransactionOtpModal";
import { StepSwipe, useStepSwipeDirection } from "@/components/ui/step-swipe";
import { ReviewSummary } from "@/components/ui/review-summary";
import { useAuthorisation } from "./useAuthorisation";
import { REGISTERED_WALLET } from "./flows/OwnWalletPicker";
import { groupAvatarTint, RailBeneficiaryStrip } from "./flows/beneficiaries";
import { SavedRecipientsProvider } from "./flows/SavedRecipients";
import { useDevUserStore } from "@/lib/dev-user-simulation";
import { OwnAccountFlow } from "./flows/OwnAccountFlow";
import { OtherGcbFlow } from "./flows/OtherGcbFlow";
import { OtherBankFlow } from "./flows/OtherBankFlow";
import { MobileWalletFlow } from "./flows/MobileWalletFlow";
import { WalletToBankFlow } from "./flows/WalletToBankFlow";
import { type Operator } from "@/lib/operators";
import { AirtimeFlow } from "./flows/AirtimeFlow";
import { DataBundleFlow } from "./flows/DataBundleFlow";
import { BroadbandFlow } from "./flows/BroadbandFlow";
import { CardTopUpFlow } from "./flows/CardTopUpFlow";
import { BillsPaymentFlow } from "./flows/BillsPaymentFlow";
import { InternationalWireFlow, CHARGE_OPTIONS, CODE_TYPE_LABELS } from "./flows/InternationalWireFlow";
import { PapssPaymentFlow } from "./flows/PapssPaymentFlow";
import { CardlessWithdrawalFlow } from "./flows/CardlessWithdrawalFlow";
import { CashoutCodeSuccess } from "./CashoutCodeSuccess";
import { ActiveCodeDialog } from "./ActiveCodeDialog";
import { findCountryByName } from "@/lib/countries";
import { needsNameCheck } from "@/lib/biller-rules";
import {
  GroupMemberBreakdown,
  GroupPaymentFlow,
  groupMemberAmount,
  groupPaidCount,
  groupPeopleLabel,
  groupStartAmount,
  groupTotal,
} from "./flows/GroupPaymentFlow";
import { ProxyPayFlow } from "./flows/ProxyPayFlow";
import { ScanAndPayFlow } from "./flows/ScanAndPayFlow";
import {
  PAYMENT_METHODS,
  getPaymentMethodName,
  getDetailedFeeBreakdown,
  GROUP_FEE_PER_MEMBER,
  ScheduleFrequency,
  detectTelcoNetwork,
  normalizeNetworkName,
  getBundlesForNetwork,
  resolveAccountName,
  getBroadbandPackages,
  formatGhPhone,
} from "./flows/shared";
import { useBeneficiariesStore, saveBeneficiaryOnce, categoryFor, type BeneficiaryRecord, type TransactionType } from "@/lib/beneficiaries-store";
import { useContextualBack } from "@/lib/contextual-back";
import { listedBank, needsBranch, routeSortCode, sortCodeText } from "@/lib/bank-codes-mock";

export type FlowGroup = "send" | "bills";

export type Rail =
  | "bank"
  | "ach"
  | "wallet"
  | "proxy"
  | "group"
  | "momo"
  | "papss"
  | "swift"
  | "wallet-to-bank"
  | "airtime"
  | "data"
  | "ecg"
  | "bill"
  | "ghanagov"
  | "card-topup"
  | "qr"
  | "cardless";

const RATES: Record<string, number> = {
  USD: 15.4,
  GBP: 19.8,
  EUR: 16.7,
  CAD: 11.2,
  CNY: 2.15,
  AED: 4.19,
  AUD: 10.1,
  JPY: 0.10,
  NGN: 0.0098,
  XOF: 0.025,
  KES: 0.119,
  ZAR: 0.85,
  EGP: 0.32,
  RWF: 0.011,
  ZMW: 0.58,
};

/** The amount field each rail's Pay again repeat fills. Data bundles are priced by the bundle, so they have none. */
const REPEAT_AMOUNT_FIELD: Partial<Record<Rail, "bankAmount" | "wAmount" | "airtimeAmount" | "ecgAmount" | "billAmount" | "cardAmount">> = {
  bank: "bankAmount",
  wallet: "wAmount",
  momo: "wAmount",
  airtime: "airtimeAmount",
  ecg: "ecgAmount",
  bill: "billAmount",
  "card-topup": "cardAmount",
};

const RAIL_FACTS: Record<Rail, { fee: number; arrives: string; instant: boolean }> = {
  bank: { fee: 0, arrives: "Instantly", instant: true },
  ach: { fee: 12.5, arrives: "Next clearing cycle", instant: false },
  wallet: { fee: 0, arrives: "Instantly", instant: true },
  proxy: { fee: 0.5, arrives: "Instantly", instant: true },
  group: { fee: 0.5, arrives: "Instantly", instant: true },
  momo: { fee: 0.5, arrives: "Instantly", instant: true },
  papss: { fee: 25, arrives: "Same day", instant: false },
  swift: { fee: 50, arrives: "1–3 Business Days", instant: false },
  "wallet-to-bank": { fee: 0.5, arrives: "Instantly", instant: true },
  airtime: { fee: 0, arrives: "Instantly", instant: true },
  data: { fee: 0, arrives: "Instantly", instant: true },
  ecg: { fee: 0, arrives: "Instantly", instant: true },
  bill: { fee: 0, arrives: "Instantly", instant: true },
  ghanagov: { fee: 0, arrives: "Instantly", instant: true },
  "card-topup": { fee: 0, arrives: "Instantly", instant: true },
  qr: { fee: 0, arrives: "Instantly", instant: true },
  cardless: { fee: 1.0, arrives: "Instantly", instant: true },
};

const RAIL_LABEL: Record<Rail, string> = {
  bank: "Bank Transfer",
  ach: "Other Local Bank Transfer",
  wallet: "To Mobile Wallet",
  proxy: "To Proxy",
  group: "To Group",
  momo: "Mobile Money",
  papss: "PAPSS Payment",
  swift: "Outside Ghana",
  "wallet-to-bank": "Wallet to Bank",
  airtime: "Airtime Top-up",
  data: "Bundles",
  ecg: "ECG Prepaid",
  bill: "Bills",
  ghanagov: "Ghana.gov",
  "card-topup": "Prepaid Card Top Up",
  qr: "QR Payment",
  cardless: "Cardless Withdrawal",
};

// Shared with the dashboard's Pay Bill picker — one list, one source.
export { GCB_PAY_CATEGORIES };

interface RecentPayeeAvatar {
  id: string;
  name: string;
  bank: string;
  acct: string;
  initials: string;
  rail: Rail;
  colorBg?: string;
  colorDarkBg?: string;
  colorDarkText?: string;
  billerId?: string;
  sortCode?: string;
  paymentMethod?: string;
  govService?: string;
  govProduct?: string;
  govDetails?: string;
  category?: BillerCategory;
  country?: string;
  subtitle?: string;
  /** A broadband account (the Internet rail's "Broadband"), told apart from a phone number that buys bundles. */
  broadband?: boolean;
  /** What an international wire needs beyond the name, bank and account number, so one tap fills the whole form. */
  wire?: {
    currency: string;
    /** The kind of bank code in `code`: "swift", "sort" or "iban". */
    mode: string;
    code: string;
    bankAddress: string;
    address: string;
  };
}

const AVATAR_TINTS = [
  "var(--avatar-teal)",
  "var(--avatar-sand)",
  "var(--avatar-green)",
  "var(--avatar-lilac)",
  "var(--avatar-yellow)",
  "var(--avatar-blue)",
  "var(--avatar-red)",
];

/** Two entries are the same recipient when their letters and digits match (phone numbers on their last nine digits). */
/** When the first payment goes, for the review and receipt: the date, and the time when it was set to later. */
function scheduleWhen(f: { scheduleDate: string; scheduleTiming: "now" | "later"; scheduleTime: string }): string {
  return f.scheduleTiming === "later" && f.scheduleTime ? `${f.scheduleDate} at ${f.scheduleTime}` : f.scheduleDate;
}

function recipientKey(rail: string, acct: string): string {
  const k = acct.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return `${rail}:${/^\d+$/.test(k) ? k.slice(-9) : k}`;
}

/**
 * What the customer has saved, as the people each payment rail offers. Every kind of beneficiary lands on the rail
 * that pays it, so what is saved on one screen is offered on the next. A phone number that buys airtime is offered
 * for bundles too.
 */
function avatarsFromStore(list: BeneficiaryRecord[]): RecentPayeeAvatar[] {
  const out: RecentPayeeAvatar[] = [];
  list.forEach((b, i) => {
    const initials =
      b.name
        .replace(/[^a-zA-Z ]/g, "")
        .split(" ")
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "BN";
    const base = { id: `sav-${b.id}`, name: b.name, initials, colorBg: AVATAR_TINTS[i % AVATAR_TINTS.length] };
    switch (b.transactionType) {
      case "bank":
        out.push({ ...base, rail: "bank", bank: b.bankName || "GCB Bank", acct: b.accountNumber || "", sortCode: b.sortCode, paymentMethod: b.paymentMethod });
        break;
      case "wallet":
        out.push({ ...base, rail: "wallet", bank: b.network || "", acct: b.phoneNumber || "" });
        break;
      case "proxy":
        out.push({ ...base, rail: "proxy", bank: "Proxy ID", acct: b.proxyId || "" });
        break;
      case "bill": {
        const biller = BILLERS.find((x) => x.name === b.billerName);
        out.push({
          ...base,
          rail: "bill",
          bank: b.billerName || "",
          acct: b.billerReference || "",
          billerId: biller?.id,
          category: biller?.category,
        });
        break;
      }
      case "airtime":
        out.push({ ...base, rail: "airtime", bank: b.network || "", acct: b.phoneNumber || "" });
        out.push({ ...base, id: `${base.id}-data`, rail: "data", bank: b.network || "", acct: b.phoneNumber || "" });
        break;
      case "broadband":
        out.push({ ...base, rail: "data", broadband: true, bank: b.network || "", acct: b.phoneNumber || "" });
        break;
      case "card":
        out.push({ ...base, rail: "card-topup", bank: "GCB Prepaid Card", acct: b.accountNumber || "" });
        break;
      case "qr":
        out.push({ ...base, rail: "qr", bank: "GCB QR", acct: b.billerReference || "" });
        break;
      case "swift":
      case "papss":
        out.push({
          ...base,
          rail: b.transactionType,
          bank: b.bankName || "",
          acct: b.accountNumber || "",
          country: b.country,
          subtitle: [b.bankName, b.country].filter(Boolean).join(" · "),
        });
        break;
      // People on a policy are named on the policy; there is nothing to pay them
      default:
        break;
    }
  });
  return out;
}

const ALL_RECENT_AVATARS: RecentPayeeAvatar[] = [
  // Bank payees
  {
    id: "rec-b1",
    name: "Justice Oduro",
    bank: "GCB Bank",
    acct: "0231445588901",
    initials: "JO",
    rail: "bank",
    colorBg: "var(--avatar-teal)",
  },
  {
    id: "rec-b2",
    name: "Abena Osei",
    bank: "Stanbic Bank",
    acct: "108933221100",
    initials: "AO",
    rail: "bank",
    colorBg: "var(--avatar-sand)",
  },
  {
    id: "rec-b3",
    name: "Accra Fabrics Ltd",
    bank: "Ecobank Ghana",
    acct: "014288990011",
    initials: "AF",
    rail: "bank",
    colorBg: "var(--avatar-green)",
  },
  {
    id: "rec-b4",
    name: "Jane Asare",
    bank: "Access Bank",
    acct: "010233445566",
    initials: "JA",
    rail: "bank",
    colorBg: "var(--avatar-lilac)",
  },

  // Mobile Wallet payees
  {
    id: "rec-w1",
    name: "Ransford Gyasi",
    bank: "MTN Mobile Money",
    acct: "0244 123 456",
    initials: "AS",
    rail: "wallet",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-w2",
    name: "Ishmael Gyan",
    bank: "Telecel Cash",
    acct: "0201 987 654",
    initials: "IG",
    rail: "wallet",
    colorBg: "var(--avatar-red)",
  },
  {
    id: "rec-w3",
    name: "Kofi Boateng",
    bank: "AT Money",
    acct: "0277 456 789",
    initials: "KB",
    rail: "wallet",
    colorBg: "var(--avatar-blue)",
  },

  // International wire payees
  {
    id: "rec-sw1",
    name: "Emily Carter",
    bank: "JPMorgan Chase Bank",
    acct: "483920175531",
    initials: "EC",
    rail: "swift",
    country: "United States",
    subtitle: "JPMorgan Chase Bank · United States",
    colorBg: "var(--avatar-blue)",
    wire: { currency: "USD", mode: "swift", code: "CHASUS33", bankAddress: "383 Madison Avenue, New York", address: "14 Elm Street, Austin, TX" },
  },
  {
    id: "rec-sw2",
    name: "Oliver Hughes",
    bank: "NatWest",
    acct: "GB29NWBK60161331926819",
    initials: "OH",
    rail: "swift",
    country: "United Kingdom",
    subtitle: "NatWest · United Kingdom",
    colorBg: "var(--avatar-lilac)",
    wire: { currency: "GBP", mode: "iban", code: "GB29NWBK60161331926819", bankAddress: "250 Bishopsgate, London", address: "9 Albert Road, Leeds" },
  },
  {
    id: "rec-sw3",
    name: "Lena Fischer",
    bank: "Deutsche Bank",
    acct: "DE89370400440532013000",
    initials: "LF",
    rail: "swift",
    country: "Germany",
    subtitle: "Deutsche Bank · Germany",
    colorBg: "var(--avatar-sand)",
    wire: { currency: "EUR", mode: "swift", code: "DEUTDEFF", bankAddress: "Taunusanlage 12, Frankfurt", address: "22 Lindenstrasse, Berlin" },
  },

  // Proxy payees
  {
    id: "rec-px1",
    name: "Kwame Boateng",
    bank: "Proxy ID",
    acct: "@kwame.b",
    initials: "KB",
    rail: "proxy",
    subtitle: "@kwame.b",
    colorBg: "var(--avatar-teal)",
  },
  {
    id: "rec-px2",
    name: "Ransford Gyasi",
    bank: "Proxy ID",
    acct: "@ama.serwaa",
    initials: "AS",
    rail: "proxy",
    subtitle: "@ama.serwaa",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-px3",
    name: "Kofi Appiah",
    bank: "Ghana Card",
    acct: "GHA-718293041-1",
    initials: "KA",
    rail: "proxy",
    subtitle: "Ghana Card ID",
    colorBg: "var(--avatar-yellow)",
  },

  // Airtime payees
  {
    id: "rec-air-self",
    name: "My Phone (Self)",
    bank: "MTN Mobile Money",
    acct: "0244 123 821",
    initials: "ME",
    rail: "airtime",
    subtitle: "0244 123 821",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-air-1",
    name: "Ransford Gyasi",
    bank: "MTN Mobile Money",
    acct: "0244 123 456",
    initials: "AS",
    rail: "airtime",
    subtitle: "0244 123 456",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-air-2",
    name: "Ishmael Gyan",
    bank: "Telecel Cash",
    acct: "0201 987 654",
    initials: "IG",
    rail: "airtime",
    subtitle: "0201 987 654",
    colorBg: "var(--avatar-red)",
  },
  {
    id: "rec-air-3",
    name: "Kofi Boateng",
    bank: "AT Money",
    acct: "0277 456 789",
    initials: "KB",
    rail: "airtime",
    subtitle: "0277 456 789",
    colorBg: "var(--avatar-green)",
  },
  {
    id: "rec-air-4",
    name: "Tsotsoo Mills",
    bank: "MTN Mobile Money",
    acct: "0559 220 118",
    initials: "TM",
    rail: "airtime",
    subtitle: "0559 220 118",
    colorBg: "var(--avatar-lilac)",
  },

  // Data Bundle payees
  {
    id: "rec-dat-self",
    name: "My Device (Self)",
    bank: "MTN Mobile Money",
    acct: "0244 123 821",
    initials: "ME",
    rail: "data",
    subtitle: "0244 123 821",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-dat-1",
    name: "Home Router (MiFi)",
    bank: "Telecel Cash",
    acct: "0201 987 654",
    initials: "HR",
    rail: "data",
    subtitle: "0201 987 654",
    colorBg: "var(--avatar-red)",
  },
  {
    id: "rec-dat-2",
    name: "Office iPad",
    bank: "AT Money",
    acct: "0277 456 789",
    initials: "IP",
    rail: "data",
    subtitle: "0277 456 789",
    colorBg: "var(--avatar-green)",
  },
  {
    id: "rec-dat-3",
    name: "Ransford Gyasi",
    bank: "MTN Mobile Money",
    acct: "0244 123 456",
    initials: "AS",
    rail: "data",
    subtitle: "0244 123 456",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-dat-4",
    name: "Tsotsoo Mills",
    bank: "MTN Mobile Money",
    acct: "0559 220 118",
    initials: "TM",
    rail: "data",
    subtitle: "0559 220 118",
    colorBg: "var(--avatar-lilac)",
  },

  // PAPSS International payees
  {
    id: "rec-papss1",
    name: "Lagos Textile Mills",
    bank: "Access Bank Nigeria",
    acct: "NG-8891-40023-77",
    initials: "LT",
    rail: "papss",
    country: "Nigeria",
    subtitle: "NGN · Nigeria",
    colorBg: "var(--avatar-green)",
  },
  {
    id: "rec-papss2",
    name: "Abidjan Cocoa Exporters",
    bank: "Ecobank Côte d'Ivoire",
    acct: "CI-5510-99201-12",
    initials: "AC",
    rail: "papss",
    country: "Côte d'Ivoire",
    subtitle: "XOF · Côte d'Ivoire",
    colorBg: "var(--avatar-red)",
  },
  {
    id: "rec-papss3",
    name: "Nairobi Solar Tech",
    bank: "Equity Bank Kenya",
    acct: "KE-0029-44102-88",
    initials: "NS",
    rail: "papss",
    country: "Kenya",
    subtitle: "KES · Kenya",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-papss4",
    name: "Cape Town Freight",
    bank: "Standard Bank SA",
    acct: "ZA-7712-33901-44",
    initials: "CT",
    rail: "papss",
    country: "South Africa",
    subtitle: "ZAR · South Africa",
    colorBg: "var(--avatar-yellow)",
  },

  // ECG Prepaid payees
  {
    id: "rec-ecg1",
    name: "Lester Adjei (Home)",
    bank: "ECG Prepaid",
    acct: "P-8839210",
    initials: "ECG",
    rail: "ecg",
    subtitle: "Meter: P-8839210",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-ecg2",
    name: "Kumasi Branch Office",
    bank: "ECG Prepaid",
    acct: "P-9921405",
    initials: "ECG",
    rail: "ecg",
    subtitle: "Meter: P-9921405",
    colorBg: "var(--avatar-lemon)",
  },

  // Ghana.gov payees
  {
    id: "rec-gov1",
    name: "DVLA Licence Renewal",
    bank: "DVLA — Driver licence renewal",
    acct: "DVLA-2026-9901",
    initials: "DV",
    rail: "ghanagov",
    subtitle: "DVLA-2026-9901",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-gov2",
    name: "Domestic Tax Return",
    bank: "GRA — Domestic Tax Assessment",
    acct: "TIN-9088214-G",
    initials: "GRA",
    rail: "ghanagov",
    subtitle: "TIN-9088214-G",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-gov3",
    name: "Passport 32-Page",
    bank: "Passports Office — Standard 32-Page",
    acct: "PASS-882109",
    initials: "PP",
    rail: "ghanagov",
    subtitle: "PASS-882109",
    colorBg: "var(--avatar-pink)",
  },

  // Bills (Bills One-Tap Beneficiaries categorized by Pay Type)
  // 1. Bills & Utilities
  {
    id: "rec-bill1",
    name: "Lester Adjei (Home)",
    bank: "ECG — Electricity",
    acct: "P-8839210",
    initials: "ECG",
    rail: "bill",
    billerId: "bil-001",
    category: "Bills & Utilities",
    subtitle: "Meter: P-8839210",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-bill2",
    name: "Ghana Water (Res)",
    bank: "Ghana Water (GWCL)",
    acct: "GW-440291",
    initials: "GW",
    rail: "bill",
    billerId: "bil-002",
    category: "Bills & Utilities",
    subtitle: "Acct: GW-440291",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-bill-ut3",
    name: "NEDCo Power (Site)",
    bank: "NEDCo Power Ghana",
    acct: "NED-552019",
    initials: "NED",
    rail: "bill",
    billerId: "bil-002b",
    category: "Bills & Utilities",
    subtitle: "Meter: NED-552019",
    colorBg: "var(--avatar-lemon)",
  },

  // 2. Subscriptions
  {
    id: "rec-bill3",
    name: "DSTV Family (Hall)",
    bank: "DSTV / MultiChoice",
    acct: "1029384812",
    initials: "DS",
    rail: "bill",
    billerId: "bil-006",
    category: "Subscriptions",
    subtitle: "Smartcard: 1029384812",
    colorBg: "var(--avatar-lilac)",
  },
  {
    id: "rec-bill-tv2",
    name: "StarTimes (Bedroom)",
    bank: "StarTimes Ghana",
    acct: "0219883421",
    initials: "ST",
    rail: "bill",
    billerId: "bil-007",
    category: "Subscriptions",
    subtitle: "Smartcard: 0219883421",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-bill-tv3",
    name: "GOtv Plus (Kids)",
    bank: "GOtv Ghana",
    acct: "20993841",
    initials: "GO",
    rail: "bill",
    billerId: "bil-007b",
    category: "Subscriptions",
    subtitle: "IUC: 20993841",
    colorBg: "var(--avatar-red)",
  },

  // 3. Education
  {
    id: "rec-bill-edu1",
    name: "Kwabena (UG Legon)",
    bank: "University of Ghana (Legon)",
    acct: "UG-10928341",
    initials: "UG",
    rail: "bill",
    billerId: "bil-008",
    category: "Education",
    subtitle: "ID: UG-10928341",
    colorBg: "var(--avatar-blue)",
  },
  {
    id: "rec-bill-edu2",
    name: "Akua (KNUST Tuition)",
    bank: "KNUST Tuition & Fees",
    acct: "KN-8839210",
    initials: "KN",
    rail: "bill",
    billerId: "bil-008b",
    category: "Education",
    subtitle: "Student ID: KN-8839210",
    colorBg: "var(--avatar-yellow)",
  },
  {
    id: "rec-bill-edu3",
    name: "WAEC Portal (Kofi)",
    bank: "WAEC Exams Portal",
    acct: "WAEC-002914",
    initials: "WAEC",
    rail: "bill",
    billerId: "bil-008c",
    category: "Education",
    subtitle: "Index: WAEC-002914",
    colorBg: "var(--avatar-green)",
  },

  // 4. Government Services
  {
    id: "rec-bill-gov2",
    name: "Vehicle Registration",
    bank: "Ghana.gov",
    acct: "GR 1234-24",
    initials: "DVLA",
    rail: "bill",
    billerId: "bil-004b",
    govService: "Driver and Vehicle Licensing Agency (DVLA)",
    govProduct: "dvla-reg",
    govDetails: JSON.stringify({ payer: "Ransford Gyasi", phone: "0244 123 456", vehicle: "GR 1234-24" }),
    category: "Government Services",
    subtitle: "DVLA · GR 1234-24",
    colorBg: "var(--avatar-blue)",
  },

  // 5. Healthcare
  {
    id: "rec-bill-hlth1",
    name: "Ransford Gyasi (NHIS)",
    bank: "National Health Insurance (NHIS)",
    acct: "NHIS-9920148",
    initials: "NHIS",
    rail: "bill",
    billerId: "bil-009",
    category: "Healthcare",
    subtitle: "Card: NHIS-9920148",
    colorBg: "var(--avatar-red)",
  },
  {
    id: "rec-bill-hlth2",
    name: "Family Folder (Korle Bu)",
    bank: "Korle Bu Teaching Hospital",
    acct: "KBTH-88210-P",
    initials: "KB",
    rail: "bill",
    billerId: "bil-009b",
    category: "Healthcare",
    subtitle: "Folder: KBTH-88210-P",
    colorBg: "var(--avatar-pink)",
  },

  // 6. Giving & Donations
  {
    id: "rec-bill-rel1",
    name: "ICGC Tithe & Offering",
    bank: "ICGC Christ Temple",
    acct: "ICGC-0244123456",
    initials: "ICGC",
    rail: "bill",
    billerId: "bil-010",
    category: "Giving & Donations",
    subtitle: "Phone: 0244 123 456",
    colorBg: "#ede9fe",
  },
  {
    id: "rec-bill-rel2",
    name: "Action Chapel Seed",
    bank: "Action Chapel International",
    acct: "ACI-883921",
    initials: "ACI",
    rail: "bill",
    billerId: "bil-010b",
    category: "Giving & Donations",
    subtitle: "Member ID: ACI-883921",
    colorBg: "var(--avatar-yellow)",
  },

  // 7. Others
  {
    id: "rec-bill5",
    name: "MTN Fibre Broadband",
    bank: "MTN Ghana Broadband",
    acct: "0244 123 456",
    initials: "MTN",
    rail: "bill",
    billerId: "bil-003",
    category: "Others",
    subtitle: "Line: 0244 123 456",
    colorBg: "var(--avatar-lemon)",
  },
  {
    id: "rec-bill6",
    name: "SIC Fleet Insurance",
    bank: "SIC Insurance",
    acct: "POL-882109-SIC",
    initials: "SIC",
    rail: "bill",
    billerId: "bil-005",
    category: "Others",
    subtitle: "Policy: POL-882109-SIC",
    colorBg: "var(--avatar-green)",
  },
];

type Phase = "form" | "submitting" | "success" | "failed";

/** Dev Mode: whether the next payment is accepted or fails, so the failed screen can be seen. */
const PAYMENT_OUTCOMES = ["succeed", "fail"] as const;
type PaymentOutcome = (typeof PAYMENT_OUTCOMES)[number];
const PAYMENT_OUTCOME_LABELS: Record<PaymentOutcome, string> = { succeed: "Payments succeed", fail: "Payments fail" };
type ReceiptData = {
  pending: boolean;
  /** A scheduled payment: it has not run yet, so it has no receipt and nothing left to schedule. */
  scheduled: boolean;
  title: string;
  msg: string;
  trn: string;
  date: string;
  time: string;
  recipient: string;
  account: string;
  bank: string;
  amount: number;
  fee: number;
  total: number;
  narration: string;
  rows: [string, string][];
  /** The cash-out code, made once when the withdrawal is confirmed so it never changes afterwards. */
  cashout?: { code: string; amount: string; expiresAt: string; recipientPhone: string; recipientName: string };
};



const ACTIVE_CASHOUT_CODES = [
  { code: "782-419", who: "Myself", amount: 200, expires: "Expires in 18 hrs", phone: "0241234567" },
  { code: "309-881", who: "Kofi Boateng", amount: 500, expires: "Expires in 22 hrs", phone: "0244123456" },
];

export function PaymentFlow({ group }: { group: FlowGroup }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { handleBack: handleBackNavigation } = useContextualBack("/payments");
  const activeProfile = useSession((s) => s.activeProfile);
  const accounts = useMemo(() => accountsForProfile(activeProfile?.kind), [activeProfile?.kind]);
  const simUserType = useDevUserStore((s) => s.userType);
  const storedBeneficiaries = useBeneficiariesStore((st) => st.beneficiaries);
  const RECENT_AVATARS = useMemo<RecentPayeeAvatar[]>(() => {
    // The clean and single personas' people are exactly what the beneficiaries store holds for them; everyone else
    // also has the demo regulars, and whatever they have saved is added to those.
    const regulars = simUserType === "clean" || simUserType === "single" ? [] : ALL_RECENT_AVATARS;
    const known = new Set(regulars.map((r) => recipientKey(r.rail, r.acct)));
    const stored = avatarsFromStore(storedBeneficiaries);
    // A regular who is also saved is paid the way the customer saved them.
    const routes = new Map(stored.map((r) => [recipientKey(r.rail, r.acct), { paymentMethod: r.paymentMethod, sortCode: r.sortCode }]));
    const saved = stored.filter((r) => {
      const key = recipientKey(r.rail, r.acct);
      if (known.has(key)) return false;
      known.add(key);
      return true;
    });
    return [...regulars.map((r) => ({ ...r, ...routes.get(recipientKey(r.rail, r.acct)) })), ...saved];
  }, [simUserType, storedBeneficiaries]);

  const auth = useAuthorisation();

  const [rail, setRail] = useState<Rail>("bank");
  const [bankCategory, setBankCategory] = useState<"own" | "gcb" | "other" | "international" | null>(null);
  const [walletCategory, setWalletCategory] = useState<"self" | "other" | null>(null);
  // Airtime & data share one "who is this for?" gate before any details.
  const [topupCategory, setTopupCategory] = useState<"self" | "other" | "broadband" | null>(null);
  // Proxy & group each open on a chooser before their transfer form.
  const [proxyCategory, setProxyCategory] = useState<"transfer" | null>(null);
  const [proxyModalOpen, setProxyModalOpen] = useState(false);
  const [proxyModalMode, setProxyModalMode] = useState<"create" | "edit">("edit");
  const [proxyDeregisterOpen, setProxyDeregisterOpen] = useState(false);
  const [groupCategory, setGroupCategory] = useState<"transfer" | null>(null);
  /** Amounts changed for single members of the chosen group, by member id. */
  const [grpMemberAmounts, setGrpMemberAmounts] = useState<Record<string, string>>({});
  const { myProxy, deregisterProxy } = useProxyStore();
  const [cardlessCategory, setCardlessCategory] = useState<"self" | "third-party" | null>(null);
  const [cardTopupCategory, setCardTopupCategory] = useState<"my" | "other" | null>(null);
  const [billCategory, setBillCategory] = useState<BillerCategory | null>(null);
  const [phase, setPhase] = useState<Phase>("form");
  const [outcome, setOutcome] = useState<PaymentOutcome>("succeed");
  const { registerState, unregisterState } = useDevState();
  useEffect(() => {
    registerState({
      section: "Send & Pay",
      label: "Payments",
      states: PAYMENT_OUTCOMES.map((id) => ({ id, label: PAYMENT_OUTCOME_LABELS[id] })),
      value: outcome,
      onChange: (id: string) => setOutcome(id as PaymentOutcome),
    });
    return unregisterState;
  }, [outcome, registerState, unregisterState]);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const { groups } = useGroupsStore();
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [groupAmountsOpen, setGroupAmountsOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  // Cash-out codes that haven't been used yet (mock until codes are stored). A code opens in its own dialog.
  const [activeCodes, setActiveCodes] = useState(ACTIVE_CASHOUT_CODES);
  const [openCode, setOpenCode] = useState<string | null>(null);


  // Progressive Disclosure Stage Control (1..4)
  const [stage, setStage] = useState<number>(1);
  const swipeDirection = useStepSwipeDirection(stage, [1, 2, 3]);
  const [stage1Collapsed, setStage1Collapsed] = useState(false);
  const storedDefaultId = useAccountPrefs((s) => s.defaultAccountId);
  const [f, setF] = useState({
    // Pay from the account the customer came from (e.g. the dashboard's
    // selected account), else their default.
    fromId:
      accounts.find((a) => a.id === searchParams.get("from"))?.id ??
      resolveDefaultAccountId(accounts, storedDefaultId) ??
      accounts[0]?.id ??
      "",
    toOwnAccountId: "",
    benName: "",
    benAcct: "",
    bank: "",
    sortCode: "",
    paymentMethod: "",
    bankAmount: "",
    bankRef: "",
    category: "",
    saveBeneficiary: false,
    beneficiaryNickname: "",
    isScheduled: false,
    scheduleDate: new Date().toISOString().split("T")[0], // today: a first payment "now" needs no date pick
    scheduleFrequency: "once" as ScheduleFrequency,
    scheduleTiming: "now" as "now" | "later",
    scheduleTime: "",
    scheduleEndDate: "",
    wPhone: "",
    wName: "",
    wNetwork: "",
    wAmount: "",
    wRef: "",
    pxId: "",
    pxAmount: "",
    pxRef: "",
    groupId: "",
    grpAmount: "",
    grpRef: "",
    aPhone: "",
    product: "airtime" as "airtime" | "data",
    airtimeAmount: "",
    bundleId: "",
    /** Broadband only: an amount that replaces the package price. */
    bundleAmount: "",
    cardId: "",
    cardAmount: "",
    ecgMeter: "",
    ecgAmount: "",
    billerId: "",
    billRef: "",
    billAmount: "",
    govService: "",
    govProduct: "",
    govMode: "",
    govDetails: "",
    govRef: "",
    govAmount: "",
    qrMerchant: "",
    qrAmount: "",
    qrRef: "",
    wBenName: "",
    wIban: "",
    wSwift: "",
    wBank: "",
    wCountry: "",
    wCurrency: "NGN",
    wForeign: "",
    wPurpose: "Goods purchased",
    wGhs: "",
    wMode: "",
    wBankAddress: "",
    wBenEmail: "",
    wBenPhone: "",
    wBenAddress: "",
    wCharges: "shared",
    wireRef: "",
    cardlessType: "self" as "self" | "third-party",
  });

  /** A code for someone else goes to a saved number; picking them keeps the person on the cardless rail. */
  const pickCardlessRecipient = (item: RecentPayeeAvatar) => {
    setCardlessCategory("third-party");
    setF((p) => ({
      ...p,
      cardlessType: "third-party",
      wPhone: item.acct.replace(/\s+/g, ""),
      wNetwork: item.bank || p.wNetwork,
      benName: item.name,
      wAmount: "",
      wRef: "",
    }));
    setStage(1);
    setStage1Collapsed(true);
  };

  const syncBankCategoryUrl = (category: "own" | "gcb" | "other" | "international" | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!category) {
      params.set("rail", "bank");
      params.delete("category");
    } else {
      params.set("rail", category === "international" ? "swift" : "bank");
      params.set("category", category);
    }
    const query = params.toString();
    router.replace(`/payments/send${query ? `?${query}` : ""}`, { scroll: false });
  };

  const selectBeneficiary = (item: RecentPayeeAvatar) => {
    if (item.rail === "bill") {
      setRail("bill");
      const matchedBiller =
        BILLERS.find((b) => b.id === item.billerId || b.name.toLowerCase().includes(item.bank.toLowerCase())) ??
        BILLERS[0];
      if (item.category) {
        setBillCategory(item.category);
      } else if (matchedBiller?.category) {
        setBillCategory(matchedBiller.category);
      }
      setF((p) => ({
        ...p,
        billerId: item.billerId || matchedBiller.id,
        billRef: item.govDetails ? "" : item.acct,
        benName: item.name,
        govService: item.govService ?? "",
        govProduct: item.govProduct ?? "",
        // A saved Ghana.gov service opens Generate with its details filled in; any other saved bill pays on its reference
        ...(item.govDetails ? { govMode: "invoice", govDetails: item.govDetails } : { govMode: item.govService ? "pay" : "" }),
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "group") {
      setRail("group");
      setGroupCategory("transfer");
      const matchedGrp = groups.find((g) => g.id === item.id) ?? groups.find((g) => g.name === item.name);
      setF((p) => ({ ...p, groupId: matchedGrp?.id ?? "", grpAmount: groupStartAmount(matchedGrp) }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "bank" || item.rail === "ach") {
      setRail("bank");
      // They are paid the way they were saved. Someone saved without a method keeps the one already chosen here.
      setF((p) => ({
        ...p,
        benName: item.name,
        benAcct: item.acct,
        bank: item.bank.includes("GCB") ? item.bank : listedBank(item.bank),
        sortCode: item.sortCode || "",
        paymentMethod: item.bank.includes("GCB") ? "" : (item.paymentMethod || p.paymentMethod || "gip"),
      }));
      const category = item.bank.includes("GCB") ? "gcb" : "other";
      setBankCategory(category);
      syncBankCategoryUrl(category);
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "wallet-to-bank") {
      setRail("wallet-to-bank");
      setF((p) => ({ ...p, benName: item.name, benAcct: item.acct, bank: item.bank || "GCB Bank" }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "wallet" || item.rail === "momo") {
      setRail("wallet");
      setF((p) => ({ ...p, wName: item.name, wPhone: item.acct, wNetwork: item.bank }));
      setWalletCategory("other");
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "airtime") {
      setRail("airtime");
      setTopupCategory(item.id.includes("self") ? "self" : "other");
      const detected = detectTelcoNetwork(item.acct);
      const net = detected?.telcoName || normalizeNetworkName(item.bank) || "MTN Ghana";
      setF((p) => ({
        ...p,
        aPhone: item.acct,
        wNetwork: net,
        benName: item.name,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "data") {
      setRail("data");
      setTopupCategory(item.broadband ? "broadband" : item.id.includes("self") ? "self" : "other");
      const detected = detectTelcoNetwork(item.acct);
      // A broadband account is kept under its product's name ("MTN Fibre"), which is what the form's provider field holds
      const net = item.broadband ? item.bank : detected?.telcoName || normalizeNetworkName(item.bank) || "MTN Ghana";
      // The bundle is the customer's choice every time: never preselected.
      setF((p) => ({
        ...p,
        aPhone: item.acct,
        wNetwork: net,
        bundleId: "",
        benName: item.name,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "proxy") {
      setRail("proxy");
      setProxyCategory("transfer");
      setF((p) => ({
        ...p,
        pxId: item.acct,
        benName: item.name,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "swift") {
      setRail("swift");
      setBankCategory("international");
      // A wire saved from a payment has no bank code or addresses on file yet: those are asked again, the rest is filled
      setF((p) => ({
        ...p,
        wBenName: item.name,
        wBank: item.bank,
        wIban: item.acct,
        wCountry: item.country || "",
        wCurrency: item.wire?.currency ?? findCountryByName(item.country || "")?.currency ?? p.wCurrency,
        wMode: item.wire?.mode ?? "",
        wSwift: item.wire?.code ?? "",
        wBankAddress: item.wire?.bankAddress ?? "",
        wBenAddress: item.wire?.address ?? "",
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "papss") {
      setRail("papss");
      const country = item.country || "Nigeria";
      const curr = country === "Nigeria" ? "NGN" : country === "Kenya" ? "KES" : country === "South Africa" ? "ZAR" : "XOF";
      setF((p) => ({
        ...p,
        wBenName: item.name,
        wBank: item.bank,
        wIban: item.acct,
        wCountry: country,
        wCurrency: curr,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "ecg") {
      setRail("ecg");
      setF((p) => ({
        ...p,
        ecgMeter: item.acct,
        benName: item.name,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "ghanagov") {
      setRail("ghanagov");
      setF((p) => ({
        ...p,
        govRef: item.acct,
        govService: item.bank,
        benName: item.name,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "card-topup") {
      setRail("card-topup");
      // A saved card is someone else's, found by its reference
      setCardTopupCategory("other");
      setF((p) => ({
        ...p,
        cardId: `ref-${item.acct}`,
        benName: item.name,
      }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }

    if (item.rail === "qr") {
      setRail("qr");
      setF((p) => ({ ...p, qrMerchant: item.name, qrRef: item.acct }));
      setStage(1);
      setStage1Collapsed(true);
      return;
    }
  };

  // Deep links (?rail=, ?recipient=, ?category=, …) apply once per URL change.
  // The work lives in applyDeepLink (below the helpers it calls); the ref
  // always points at the latest version, so it sees current state.
  const applyDeepLinkRef = useRef<() => void>(() => {});
  useEffect(() => {
    applyDeepLinkRef.current();
  }, [searchParams, group, accounts]);

  const set = (k: string, v: unknown) => setF((prev) => ({ ...prev, [k]: v } as typeof prev));

  const account = accounts.find((a) => a.id === f.fromId) ?? accounts[0];
  const toOwnAccount = accounts.find((a) => a.id === f.toOwnAccountId);

  const availableBundles = useMemo(() => {
    return topupCategory === "broadband" ? getBroadbandPackages(f.wNetwork) : getBundlesForNetwork(f.wNetwork);
  }, [f.wNetwork, topupCategory]);

  const bundle = useMemo(() => {
    return availableBundles.find((b) => b.id === f.bundleId);
  }, [availableBundles, f.bundleId]);

  const biller = BILLERS.find((b) => b.id === f.billerId);

  const categoryBeneficiaries = useMemo(() => {
    if (!billCategory) return RECENT_AVATARS.filter((item) => item.rail === "bill");
    return RECENT_AVATARS.filter((item) => item.rail === "bill" && item.category === billCategory);
  }, [billCategory, RECENT_AVATARS]);

  // Picked by id: two groups can share a name, and a group can be renamed in the middle of a payment.
  const selectedGroupObj = useMemo(() => groups.find((g) => g.id === f.groupId), [groups, f.groupId]);
  // Changes to single members belong to the group they were made in.
  useEffect(() => {
    setGrpMemberAmounts({});
  }, [f.groupId]);

  // A cash-out code is texted to a number, so only people with a number are offered: wallets and phone lines, once each
  const cardlessRecipients = useMemo(() => {
    const seen = new Set<string>();
    return RECENT_AVATARS.filter((i) => {
      if (i.rail !== "wallet" && i.rail !== "airtime") return false;
      const key = recipientKey("phone", i.acct);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [RECENT_AVATARS]);

  const activeRailBeneficiaries = useMemo(() => {
    // Your own accounts, wallets and cards are picked from your own list, never from saved beneficiaries
    if (bankCategory === "own" || walletCategory === "self" || (rail === "card-topup" && cardTopupCategory !== "other")) {
      return [];
    }
    if (rail === "group") {
      return groups.map((g) => ({
        id: g.id,
        name: g.name,
        initials:
          g.name
            .replace(/[^a-zA-Z ]/g, "")
            .split(" ")
            .filter(Boolean)
            .map((w) => w[0])
            .join("")
            .slice(0, 2)
            .toUpperCase() || "GP",
        rail: "group" as const,
        bank: `${g.members.length} members`,
        acct: g.splitType === "equal" ? `GHS ${g.defaultPerMemberAmount} each` : "Custom split",
      }));
    }
    if (rail === "bill") {
      return categoryBeneficiaries;
    }
    if (rail === "bank" || rail === "ach") {
      if (bankCategory === "gcb") {
        return RECENT_AVATARS.filter((i) => i.rail === "bank" && i.bank.includes("GCB"));
      }
      return RECENT_AVATARS.filter((i) => i.rail === "bank" && !i.bank.includes("GCB"));
    }
    if (rail === "wallet-to-bank") {
      return RECENT_AVATARS.filter((i) => i.rail === "bank" || i.rail === "wallet-to-bank");
    }
    // ECG and Ghana.gov payments are bills: what was saved as a bill to those billers is offered here
    if (rail === "ecg") return RECENT_AVATARS.filter((i) => i.rail === "ecg" || (i.rail === "bill" && /ecg/i.test(i.bank)));
    if (rail === "ghanagov") {
      return RECENT_AVATARS.filter((i) => i.rail === "ghanagov" || (i.rail === "bill" && /gra|ghana\.gov/i.test(i.bank)));
    }
    if (rail === "cardless") {
      // The people a code can go to: anyone with a number
      return cardlessCategory === "third-party" ? cardlessRecipients : [];
    }
    if (rail === "data") {
      return RECENT_AVATARS.filter((i) => i.rail === "data" && Boolean(i.broadband) === (topupCategory === "broadband"));
    }
    return RECENT_AVATARS.filter((i) => i.rail === rail);
  }, [rail, bankCategory, walletCategory, cardTopupCategory, topupCategory, cardlessCategory, cardlessRecipients, categoryBeneficiaries, groups, RECENT_AVATARS]);

  const num = (v: string) => Number(String(v).replace(/[^0-9.]/g, "")) || 0;

  const currentAmount = useMemo(() => {
    switch (rail) {
      case "bank":
      case "ach":
      case "wallet-to-bank":
        return num(f.bankAmount || f.wAmount);
      case "wallet":
      case "momo":
      case "cardless":
        return num(f.wAmount);
      case "proxy":
        return num(f.pxAmount);
      case "group":
        return selectedGroupObj ? groupTotal(selectedGroupObj, f.grpAmount, grpMemberAmounts) : 0;
      case "airtime":
        return num(f.airtimeAmount);
      case "data":
        // A broadband payment can be for a different amount than the package: what was typed wins
        return topupCategory === "broadband" && f.bundleAmount ? num(f.bundleAmount) : bundle?.price ?? 0;
      case "card-topup":
        return num(f.cardAmount);
      case "ecg":
        return num(f.ecgAmount);
      case "bill":
        return num(f.billAmount);
      case "ghanagov":
        return num(f.govAmount);
      case "qr":
        return num(f.qrAmount);
      case "papss":
      case "swift":
        return num(f.wForeign);
      default:
        return 0;
    }
  }, [
    grpMemberAmounts,
    f.bundleAmount,
    topupCategory,
    rail,
    f.bankAmount,
    f.wAmount,
    f.pxAmount,
    f.grpAmount,
    f.airtimeAmount,
    bundle?.price,
    f.cardAmount,
    f.ecgAmount,
    f.billAmount,
    f.govAmount,
    f.qrAmount,
    f.wForeign,
    selectedGroupObj,
  ]);

  // The fee is per payment made, so a member left out of this one costs nothing.
  const groupPaid = selectedGroupObj ? groupPaidCount(selectedGroupObj, f.grpAmount, grpMemberAmounts) : 0;
  const groupPeople = groupPeopleLabel(groupPaid, selectedGroupObj?.members.length ?? 0);

  const feeDetails = useMemo(() => {
    return getDetailedFeeBreakdown({
      rail,
      bankCategory,
      paymentMethod: f.paymentMethod,
      membersCount: groupPaid,
    });
  }, [rail, bankCategory, f.paymentMethod, groupPaid]);

  const fee = feeDetails.feeAmount;

  /** A payment to another local bank: how it travels, and the sort code it carries (the bank's on GIP, else the branch's). */
  const toOtherBank = (rail === "bank" && bankCategory === "other") || rail === "ach";
  const bankMethod = f.paymentMethod || "gip";
  const bankSortCode = toOtherBank ? routeSortCode(f.bank, bankMethod, f.sortCode) : "";

  const deliverySpeed = useMemo(() => {
    if (toOtherBank) {
      const pm = PAYMENT_METHODS.find((m) => m.id === bankMethod);
      if (pm) return pm.speed;
    }
    // A group lands when its slowest member is paid.
    if (rail === "group" && selectedGroupObj) {
      const paid = selectedGroupObj.members.filter((m) => groupMemberAmount(selectedGroupObj, f.grpAmount, grpMemberAmounts, m.id) > 0);
      const slowest = ["ach", "ach-nrt"].find((id) => paid.some((m) => m.paymentMethod === id));
      const pm = PAYMENT_METHODS.find((m) => m.id === slowest);
      if (pm) return pm.speed;
    }
    return RAIL_FACTS[rail]?.arrives || "Same day";
  }, [rail, toOtherBank, bankMethod, selectedGroupObj, f.grpAmount, grpMemberAmounts]);

  const rate = RATES[f.wCurrency] ?? 1;
  // PAPSS and Outside Ghana both quote in the recipient's currency and debit in GHS.
  const isForeign = rail === "papss" || rail === "swift";
  // When the customer typed the GHS amount, debit exactly that, not the rounded-down foreign amount times the rate.
  const papssGhs = f.wGhs ? roundMoney(num(f.wGhs)) : roundMoney(num(f.wForeign) * rate);
  // "Recipient Pays" takes GCB's fee out of the amount sent, so nothing is added on top.
  const feeOnTop = rail === "swift" && f.wCharges === "recipient" ? 0 : fee;
  const totalDebit = isForeign ? sumMoney([papssGhs, feeOnTop]) : sumMoney([currentAmount, fee]);

  // Live external name enquiry / account verification result
  const verifiedAccountName = useMemo(() => {
    if (rail === "bank" || rail === "ach") {
      if (bankCategory === "own") return ""; // Internal account transfers don't use external name enquiry
      return resolveAccountName(f.benAcct, f.benName);
    }
    if (rail === "wallet-to-bank") {
      return "";
    }
    if (rail === "wallet" || rail === "momo") {
      return resolveAccountName(f.wPhone, f.wName);
    }
    if (rail === "proxy") {
      if (f.benName) return f.benName;
      return resolveAccountName(f.pxId, f.pxId.startsWith("@") ? `${f.pxId.replace("@", "").toUpperCase()} Alias` : "");
    }
    if (rail === "data" || rail === "airtime") {
      if (f.benName) return f.benName;
      return resolveAccountName(f.aPhone, "");
    }
    if (rail === "bill") {
      const ref = f.billRef.trim();
      // Only billers that can name an account holder are name-checked; the rest are paid on the reference as typed
      if (ref.length >= 4 && needsNameCheck(f.billerId)) {
        return resolveAccountName(ref, f.benName);
      }
      return "";
    }
    if (rail === "ecg") {
      const ref = f.ecgMeter.trim();
      if (ref.length >= 4) {
        return resolveAccountName(ref, f.benName);
      }
      return "";
    }
    if (rail === "ghanagov") {
      const ref = f.govRef.trim();
      if (ref.length >= 4) {
        return resolveAccountName(ref, f.benName);
      }
      return "";
    }
    return "";
  }, [
    rail,
    f.billerId,
    bankCategory,
    f.benAcct,
    f.benName,
    f.wPhone,
    f.wName,
    f.pxId,
    f.aPhone,
    f.billRef,
    f.ecgMeter,
    f.govRef,
  ]);

  // Overall display name of recipient for Stage 2/3 and receipts
  const recipientDisplayName = useMemo(() => {
    if (rail === "bank" || rail === "ach") {
      if (bankCategory === "own") {
        return toOwnAccount ? `${toOwnAccount.name} (∗∗${toOwnAccount.number.slice(-4)})` : "My GCB Account";
      }
      return verifiedAccountName || f.benName || (f.benAcct ? `Account ${f.benAcct}` : "Beneficiary");
    }
    if (rail === "wallet-to-bank") {
      return account ? `${account.name} (∗∗${account.number.slice(-4)})` : "My GCB Account";
    }
    if (rail === "wallet" || rail === "momo") {
      if (walletCategory === "self") return "My Own Wallet (Self)";
      return verifiedAccountName || f.wName || (f.wPhone ? `Wallet ${f.wPhone}` : "Recipient");
    }
    if (rail === "proxy") return verifiedAccountName || f.pxId || "Proxy Recipient";
    if (isForeign) return f.wBenName || "International Beneficiary";
    if (rail === "group") return selectedGroupObj?.name || "Group Contribution";
    if (rail === "data") return verifiedAccountName || (f.aPhone ? `${topupCategory === "broadband" ? "Broadband" : "Internet"} (${f.aPhone})` : "Recipient");
    if (rail === "airtime") return verifiedAccountName || (f.aPhone ? `Airtime (${f.aPhone})` : "Recipient");
    if (rail === "card-topup") {
      const card = CARDS.find((c) => c.id === f.cardId);
      return card ? `${card.name} (${card.maskedNumber})` : "Card Top up";
    }
    if (rail === "bill") {
      return verifiedAccountName || f.benName || biller?.name || "Biller";
    }
    if (rail === "ecg") return verifiedAccountName || f.benName || "ECG — Electricity";
    if (rail === "ghanagov") return verifiedAccountName || f.benName || f.govService || "Ghana.gov";
    if (rail === "qr") return f.qrMerchant || "Merchant";
    return f.benName || "Recipient";
  }, [
    rail,
    account,
    topupCategory,
    isForeign,
    bankCategory,
    walletCategory,
    toOwnAccount,
    verifiedAccountName,
    f.benAcct,
    f.benName,
    f.wPhone,
    f.wName,
    f.pxId,
    f.wBenName,
    selectedGroupObj?.name,
    f.aPhone,
    f.cardId,
    biller?.name,
    f.govService,
    f.qrMerchant,
  ]);

  // Backwards compatibility alias for components expecting resolvedName
  const resolvedName = recipientDisplayName;

  const reviewAccountLabel = useMemo(() => {
    if (rail === "card-topup") return "Destination Card";
    if (rail === "wallet-to-bank") return "Destination Account";
    if (rail === "data" && topupCategory === "broadband") return "Broadband Account";
    if (rail === "wallet" || rail === "momo" || rail === "airtime" || rail === "data") {
      return "Phone Number";
    }
    if (rail === "ecg") return "Meter Number";
    if (rail === "bill") return biller?.reference || "Account / Reference";
    if (rail === "ghanagov") return "Invoice / Reference";
    if (rail === "proxy") return "Proxy ID";
    if (rail === "qr") return "Terminal / Merchant ID";
    if (rail === "swift" || rail === "papss") return "Recipient Account";
    return "Account";
  }, [rail, biller?.reference, topupCategory]);

  const reviewAccountValue = useMemo(() => {
    if (bankCategory === "own" && rail !== "wallet-to-bank") return toOwnAccount?.number ? `∗∗∗∗${toOwnAccount.number.slice(-4)}` : "Own Account";
    if (rail === "wallet-to-bank") return account?.number ? `∗∗∗∗${account.number.slice(-4)}` : "";
    if (rail === "card-topup") {
      const card = CARDS.find((c) => c.id === f.cardId);
      return card ? `${card.maskedNumber}` : "Card";
    }
    if (rail === "bank" || rail === "ach") return f.benAcct;
    if (rail === "wallet" || rail === "momo") return f.wPhone;
    if (rail === "airtime" || rail === "data") return f.aPhone;
    if (rail === "ecg") return f.ecgMeter;
    if (rail === "bill") return f.billRef;
    if (rail === "ghanagov") return f.govRef;
    if (rail === "proxy") return f.pxId;
    // A group has no one account: the review lists each member and what they get instead.
    if (rail === "group") return "";
    if (rail === "qr") return f.qrRef || "Verified GCB QR";
    if (rail === "swift" || rail === "papss") return f.wIban;
    return f.benAcct;
  }, [bankCategory, toOwnAccount?.number, account?.number, rail, f.wIban, f.benAcct, f.wPhone, f.aPhone, f.ecgMeter, f.billRef, f.govRef, f.pxId, f.cardId, f.qrRef]);

  const reviewInstitutionLabel = useMemo(() => {
    if (rail === "wallet-to-bank") return "Destination Bank";
    if (rail === "card-topup") return "Card Details";
    if (rail === "wallet" || rail === "momo" || rail === "airtime" || rail === "data") {
      return "Network Provider";
    }
    if (rail === "bill" || rail === "ecg") return "Service Provider";
    if (rail === "ghanagov") return "Agency / Service";
    if (rail === "papss") return "Recipient Bank";
    return "Bank";
  }, [rail]);

  const reviewInstitutionValue = useMemo(() => {
    if (rail === "wallet-to-bank") return "GCB Bank PLC";
    if (rail === "card-topup") {
      const card = CARDS.find((c) => c.id === f.cardId);
      return card ? `${card.scheme} ${card.type} (${card.currency})` : "Prepaid Card";
    }
    if (rail === "bank" || rail === "ach") return f.bank || "GCB Bank";
    if (rail === "wallet" || rail === "momo" || rail === "airtime" || rail === "data") return f.wNetwork || "Mobile Money";
    if (rail === "bill") return biller?.name || "Biller";
    if (rail === "ecg") return "Electricity Company of Ghana";
    if (rail === "ghanagov") return f.govService || "Ghana.gov";
    if (rail === "swift" || rail === "papss") return f.wBank ? `${f.wBank}${f.wCountry ? ` · ${f.wCountry}` : ""}` : (f.wCountry || "PAPSS Bank");
    return "";
  }, [rail, f.wBank, f.bank, f.wNetwork, biller?.name, f.govService, f.cardId, f.wCountry]);

  const handleLookup = (key: keyof typeof f, rawVal: string) => {
    set(key, rawVal);
  };

  const handlePhoneLookup = (key: "wPhone" | "aPhone" | "benAcct", rawVal: string) => {
    const val = rawVal.replace(/[^\d\s]/g, "");
    handleLookup(key, val);
  };

  /**
   * Repeat from a receipt (`?repeat=<transaction id>`). The same payee, amount, narration and source account are filled
   * in, and the flow lands on the review step so the next tap is Proceed. A data bundle is still the customer's
   * choice, so that flow stops at the bundle step.
   */
  const applyRepeat = (txnId: string) => {
    const txn = findTransaction(txnId);
    if (!txn) return;
    const acct = txn.counterpartyAccount.replace(/\s+/g, "");
    const digits = acct.replace(/\D/g, "");
    const amount = String(txn.amount);
    const payee = (rail: Rail, bank: string): RecentPayeeAvatar => ({
      id: `repeat-${txn.id}`,
      name: txn.counterparty,
      bank,
      acct,
      initials: "",
      rail,
    });
    const fromAccount = accounts.some((a) => a.id === txn.accountId) ? txn.accountId : null;
    let complete = true;

    switch (txn.paymentMethod) {
      case "airtime":
        selectBeneficiary(payee("airtime", txn.counterparty));
        setF((p) => ({ ...p, airtimeAmount: amount }));
        break;
      case "data":
        selectBeneficiary(payee("data", ""));
        complete = false; // the bundle is chosen every time
        break;
      case "momo": {
        selectBeneficiary(payee("momo", detectTelcoNetwork(acct)?.walletName || "MTN Mobile Money"));
        setF((p) => ({ ...p, wAmount: amount, wRef: txn.description }));
        break;
      }
      case "bill": {
        const biller =
          BILLERS.find((b) => b.name === txn.counterparty) ??
          BILLERS.find((b) => b.name.toLowerCase().includes(txn.counterparty.toLowerCase()));
        if (!biller) {
          complete = false;
          break;
        }
        selectBeneficiary({ ...payee("bill", biller.name), billerId: biller.id, category: biller.category });
        setF((p) => ({ ...p, billRef: digits || acct, billAmount: amount }));
        break;
      }
      case "own-account": {
        const own = accounts.find((a) => a.number.replace(/\s+/g, "") === acct);
        setRail("bank");
        setBankCategory("own");
        setF((p) => ({ ...p, toOwnAccountId: own?.id ?? "", bankAmount: amount, bankRef: txn.description }));
        if (!own) complete = false;
        break;
      }
      case "ach":
      case "gip":
      default: {
        // Another bank: the bank rail picks GCB or other-bank from the name, the same as a saved recipient
        const bank = txn.counterpartyBank ?? "GCB Bank";
        const toBranch = needsBranch(txn.paymentMethod);
        const method = toBranch ? txn.paymentMethod : "gip";
        selectBeneficiary({ ...payee("bank", bank), paymentMethod: method, sortCode: txn.sortCode });
        setF((p) => ({ ...p, benAcct: digits || acct, bankAmount: amount, bankRef: txn.description }));
        // An older ACH payment doesn't say which branch it went to, so the form asks before the review.
        if (toBranch && !bank.includes("GCB") && !routeSortCode(bank, method, txn.sortCode)) complete = false;
        break;
      }
    }

    if (fromAccount) setF((p) => ({ ...p, fromId: fromAccount }));
    setStage1Collapsed(true);
    setStage(complete ? 2 : 1);
  };

  const applyDeepLink = () => {
    const repeatId = searchParams.get("repeat");
    if (repeatId) {
      applyRepeat(repeatId);
      return;
    }
    const r = searchParams.get("rail") as Rail | null;
    const recipientParam = searchParams.get("recipient");
    const productParam = searchParams.get("product") as "airtime" | "data" | null;
    const categoryParam = searchParams.get("category") as string | null;
    const billerIdParam = searchParams.get("billerId");
    const refParam = searchParams.get("ref");
    const cardIdParam = searchParams.get("cardId");

    if (productParam === "data" || r === "data") {
      setRail("data");
    } else if (productParam === "airtime" || r === "airtime") {
      setRail("airtime");
    } else if (categoryParam === "card" || r === "card-topup" || cardIdParam) {
      setRail("card-topup");
      if (cardIdParam) {
        setF((p) => ({ ...p, cardId: cardIdParam }));
      }
    } else if (r && r in RAIL_FACTS) {
      setRail(r);
    } else if (group === "bills") {
      setRail("bill");
    } else {
      setRail("bank");
    }

    // Pay again repeats the last amount. It fills the rail's amount field and stays editable.
    const repeatAmount = searchParams.get("amount");
    const repeatField = r ? REPEAT_AMOUNT_FIELD[r] : undefined;
    if (repeatAmount && repeatField) {
      setF((p) => ({ ...p, [repeatField]: repeatAmount }));
    }

    if (r === "wallet-to-bank") {
      setRail("wallet-to-bank");
      setF((p) => ({ ...p, bank: p.bank || "GCB Bank" }));
      setStage(1);
    } else if (categoryParam === "own" || categoryParam === "between-accounts") {
      setBankCategory("own");
      setF((p) => ({ ...p, toOwnAccountId: "", bank: "GCB Bank" }));
    } else if (categoryParam === "gcb" || categoryParam === "other-gcb") {
      setBankCategory("gcb");
    } else if (categoryParam === "other") {
      if (r === "wallet" || r === "momo") {
        setWalletCategory("other");
        setStage1Collapsed(false);
      } else {
        setBankCategory("other");
      }
    } else if (categoryParam === "self") {
      setWalletCategory("self");
      setStage1Collapsed(true);
      setF((p) => ({ ...p, wPhone: "0244123821", wName: "Ransford Gyasi", wNetwork: "MTN Mobile Money" }));
    } else if (categoryParam === "international" || r === "swift") {
      setBankCategory("international");
      setRail("swift");
    } else if (r === "papss") {
      setRail("papss");
    } else if (r === "ach") {
      setRail("ach");
    }

    if (r === "bill" || group === "bills") {
      if (categoryParam) {
        const foundCat = GCB_PAY_CATEGORIES.find((c) => c.id.toLowerCase() === categoryParam.toLowerCase())?.id;
        if (foundCat) setBillCategory(foundCat);
      }
      if (billerIdParam) {
        const b = BILLERS.find((x) => x.id === billerIdParam);
        if (b?.category) setBillCategory(b.category);
        setF((p) => ({ ...p, billerId: billerIdParam, billRef: refParam || p.billRef }));
        if (refParam && refParam.length >= 4) {
          setStage1Collapsed(true);
        }
      } else if (recipientParam) {
        const decoded = decodeURIComponent(recipientParam).toLowerCase();
        const matchedAvatar = RECENT_AVATARS.find(
          (a) =>
            a.rail === "bill" &&
            (a.name.toLowerCase().includes(decoded) ||
              a.bank.toLowerCase().includes(decoded) ||
              a.acct.includes(decoded))
        );
        const matchedBiller = BILLERS.find((b) => b.name.toLowerCase().includes(decoded) || b.id.toLowerCase() === decoded);

        if (matchedAvatar) {
          if (matchedAvatar.category) setBillCategory(matchedAvatar.category);
          setF((p) => ({
            ...p,
            billerId: matchedAvatar.billerId || (matchedBiller?.id ?? ""),
            billRef: matchedAvatar.acct,
            benName: matchedAvatar.name,
          }));
          setStage1Collapsed(true);
        } else if (matchedBiller) {
          if (matchedBiller.category) setBillCategory(matchedBiller.category);
          setF((p) => ({
            ...p,
            billerId: matchedBiller.id,
            billRef: refParam || "",
          }));
          if (refParam && refParam.length >= 4) {
            setStage1Collapsed(true);
          }
        }
      }
    } else if (r === "group" && (searchParams.get("group") || recipientParam)) {
      const gName = decodeURIComponent(searchParams.get("group") || recipientParam || "");
      // Exact first: a loose match could land on the wrong people.
      const lowerName = gName.toLowerCase();
      const matchedG =
        groups.find((g) => g.id === gName) ??
        groups.find((g) => g.name.toLowerCase() === lowerName) ??
        groups.find((g) => g.name.toLowerCase().includes(lowerName));
      if (matchedG) {
        setGroupCategory("transfer");
        setF((p) => ({ ...p, groupId: matchedG.id, grpAmount: groupStartAmount(matchedG) }));
        setStage1Collapsed(true);
      }
    } else if (recipientParam) {
      const decoded = decodeURIComponent(recipientParam);
      if (r === "wallet-to-bank") {
        const matched = RECENT_AVATARS.find(
          (a) => (a.rail === "wallet-to-bank" || a.rail === "bank") &&
                 (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded))
        );
        if (matched) {
          selectBeneficiary(matched);
        } else {
          setF((p) => ({ ...p, benAcct: decoded, bank: p.bank || "GCB Bank" }));
          handlePhoneLookup("benAcct", decoded);
        }
      } else if (r === "wallet" || r === "momo") {
        setWalletCategory("other");
        const matched = RECENT_AVATARS.find((a) => a.rail === "wallet" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        } else {
          handlePhoneLookup("wPhone", decoded);
        }
      } else if (r === "airtime") {
        const matched = RECENT_AVATARS.find((a) => a.rail === "airtime" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        } else {
          handlePhoneLookup("aPhone", decoded);
          const detected = detectTelcoNetwork(decoded);
          const net = detected?.telcoName || "MTN Ghana";
          setF((p) => ({ ...p, aPhone: decoded, wNetwork: net }));
          setStage1Collapsed(true);
        }
      } else if (r === "data") {
        const matched = RECENT_AVATARS.find((a) => a.rail === "data" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        } else {
          handlePhoneLookup("aPhone", decoded);
          const detected = detectTelcoNetwork(decoded);
          const net = detected?.telcoName || "MTN Ghana";
          setF((p) => ({ ...p, aPhone: decoded, wNetwork: net, bundleId: "" }));
          setStage1Collapsed(true);
        }
      } else if (r === "proxy") {
        const matched = RECENT_AVATARS.find((a) => a.rail === "proxy" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        } else {
          handleLookup("pxId", decoded);
          setStage1Collapsed(true);
        }
      } else if (r === "papss") {
        const matched = RECENT_AVATARS.find((a) => a.rail === "papss" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        }
      } else if (r === "ecg") {
        const matched = RECENT_AVATARS.find((a) => a.rail === "ecg" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        } else {
          setF((p) => ({ ...p, ecgMeter: decoded }));
          setStage1Collapsed(true);
        }
      } else {
        const matched = RECENT_AVATARS.find((a) => a.rail === "bank" && (a.name.toLowerCase().includes(decoded.toLowerCase()) || a.acct.includes(decoded)));
        if (matched) {
          selectBeneficiary(matched);
        } else {
          // ?bank= names the recipient's bank (e.g. a payee carried over from the old internet banking).
          const bankParam = searchParams.get("bank");
          if (bankParam) setF((p) => ({ ...p, bank: bankParam.includes("GCB") ? bankParam : listedBank(bankParam) }));
          handleLookup("benAcct", decoded);
        }
      }
    }
  };
  useLayoutEffect(() => {
    applyDeepLinkRef.current = applyDeepLink;
  });

  /** Saves who was just paid, whichever rail it was, once. Turning the switch off again removes only what it added. */
  const savedBeneficiary = useRef<{ id: string; created: boolean } | null>(null);
  const saveAsBeneficiary = () => {
    if (savedBeneficiary.current) return;
    const nickname = f.beneficiaryNickname?.trim() || undefined;
    let txType: TransactionType = "bank";
    let detail = "";
    let bankName: string | undefined = f.bank || "GCB Bank";
    let accountNumber: string | undefined = f.benAcct;
    let phoneNumber: string | undefined = f.wPhone;
    let network: string | undefined = f.wNetwork;
    let billerName: string | undefined = biller?.name;
    let billerReference: string | undefined = f.billRef;
    let proxyId: string | undefined;
    let paymentMethod: string | undefined;
    let sortCode: string | undefined;
    let name = nickname || resolvedName || f.benName || f.wName || "New Payee";

    if (rail === "wallet" || rail === "momo") {
      txType = "wallet";
      network = f.wNetwork || "MTN Mobile Money";
      detail = `${network} · ${phoneNumber}`;
    } else if (rail === "cardless") {
      // A code for someone else goes to their number, so they are saved like any wallet recipient
      txType = "wallet";
      network = f.wNetwork || "MTN Mobile Money";
      phoneNumber = f.wPhone || f.aPhone;
      detail = `${network} · ${phoneNumber}`;
    } else if (rail === "airtime") {
      txType = "airtime";
      network = f.wNetwork || "MTN";
      phoneNumber = f.aPhone;
      detail = `${network} · ${phoneNumber}`;
    } else if (rail === "data") {
      const broadband = topupCategory === "broadband";
      txType = broadband ? "broadband" : "airtime";
      network = f.wNetwork || "MTN";
      phoneNumber = f.aPhone;
      detail = broadband
        ? `${network} broadband · ${phoneNumber}`
        : `${network} · ${phoneNumber} · ${bundle?.name || "Internet bundle"}`;
    } else if (rail === "proxy") {
      txType = "proxy";
      proxyId = f.pxId;
      detail = `Proxy · ${f.pxId}`;
    } else if (rail === "swift") {
      txType = "swift";
      bankName = f.wBank || "International Bank";
      accountNumber = f.wIban;
      detail = `${bankName} · ${f.wCurrency} · ${f.wIban}`;
      name = nickname || f.wBenName || name;
    } else if (rail === "papss") {
      txType = "papss";
      bankName = f.wBank || "International Bank";
      accountNumber = f.wIban;
      detail = `${bankName} · ${f.wCurrency} · ${f.wIban}`;
    } else if (rail === "card-topup") {
      const ref = f.cardId.replace(/^ref-/, "");
      txType = "card";
      bankName = "GCB Prepaid Card";
      accountNumber = ref;
      detail = `GCB Prepaid Card · ${ref}`;
      name = nickname || `Prepaid Card ${ref}`;
    } else if (rail === "qr") {
      txType = "qr";
      billerName = "GCB QR";
      billerReference = f.qrRef;
      detail = `GCB QR · ${f.qrRef || f.qrMerchant}`;
      name = nickname || f.qrMerchant || "Merchant";
    } else if (rail === "bill" || rail === "ecg" || rail === "ghanagov") {
      txType = "bill";
      billerName = rail === "ecg" ? "ECG Prepaid" : rail === "ghanagov" ? (f.govService || "Ghana.gov") : biller?.id === "bil-004b" && f.govService ? [f.govService, findGovService(f.govService, f.govProduct)?.name].filter(Boolean).join(" · ") : (biller?.name || "Utility Biller");
      billerReference = rail === "ecg" ? f.ecgMeter : rail === "ghanagov" ? f.govRef : f.billRef;
      detail = `${billerName} · ${billerReference}`;
    } else {
      bankName = bankCategory === "gcb" ? "GCB Bank" : (f.bank || "Commercial Bank");
      if (toOtherBank) {
        paymentMethod = bankMethod;
        sortCode = bankSortCode;
      }
      detail = `${bankName} · ${accountNumber}`;
    }

    savedBeneficiary.current = saveBeneficiaryOnce({
      name,
      transactionType: txType,
      category: categoryFor(txType),
      detail,
      verified: true,
      bankName,
      accountNumber,
      sortCode,
      paymentMethod,
      network,
      phoneNumber,
      proxyId,
      billerName,
      billerReference,
      label: nickname,
    });
  };
  const unsaveBeneficiary = () => {
    const saved = savedBeneficiary.current;
    savedBeneficiary.current = null;
    if (saved?.created) useBeneficiariesStore.getState().removeBeneficiary(saved.id);
  };

  const confirm = (codeOverride?: string | string[]) => {
    if (!auth.verify(codeOverride) || phase === "submitting") return;
    setPhase("submitting");
    window.setTimeout(() => {
      if (outcome === "fail") {
        setPhase("failed");
        return;
      }
      const trn = "TRN-" + Math.floor(10000000 + Math.random() * 90000000);
      const d = new Date();
      const isOwnTransfer = rail === "bank" && bankCategory === "own";
      const isDualMandate = account?.isJoint && account?.mandate === "Both to sign";
      const cardObj = rail === "card-topup" ? CARDS.find((c) => c.id === f.cardId) : null;

      if (rail === "card-topup" && f.cardId && currentAmount > 0) {
        fundCard(f.cardId, currentAmount);
      }

      if (f.saveBeneficiary) saveAsBeneficiary();

      const formattedAmount = formatMoney(currentAmount, isForeign ? f.wCurrency : "GHS", true);
      const recipientDisplayName = resolvedName || f.benName || f.wName || "recipient";

      let successTitle = "Payment sent!";
      let successMsg = `You have sent ${formattedAmount} to ${recipientDisplayName}.`;

      if (isDualMandate) {
        successTitle = "Pending Approval";
        successMsg = `Your transfer of ${formattedAmount} is authorized. We have notified Esther Appiah to review and approve.`;
      } else if (f.isScheduled) {
        successTitle = "Payment scheduled";
        successMsg = `We will automatically send ${formattedAmount} to ${recipientDisplayName} on ${scheduleWhen(f)}.`;
      } else if (isOwnTransfer) {
        successTitle = "Transfer complete!";
        successMsg = `You have moved ${formattedAmount} to your ${toOwnAccount?.name || "account"}.`;
      } else if (rail === "group") {
        successMsg = `You have sent ${formattedAmount} to ${groupPeople} of ${recipientDisplayName}.`;
      } else if (rail === "card-topup") {
        successTitle = "Card topped up!";
        successMsg = `You have added ${formattedAmount} to your ${cardObj?.name || "card"}. It is ready to spend.`;
      } else if (rail === "cardless") {
        successTitle = "Your ATM code is ready";
        successMsg =
          f.cardlessType === "self"
            ? `Your cash-out code for ${formattedAmount} is active.`
            : `We’ve texted a cash-out code for ${formattedAmount} to ${f.wPhone || f.aPhone || recipientDisplayName}.`;
      } else if (rail === "wallet" || rail === "momo") {
        successTitle = "Money sent!";
        if (walletCategory === "self") {
          successMsg = `You have sent ${formattedAmount} to your ${f.wNetwork || "mobile money"} wallet (${formatGhPhone(f.wPhone)}).`;
        } else {
          successMsg = `You have sent ${formattedAmount} to ${recipientDisplayName}. They will receive an SMS confirmation shortly.`;
        }
      } else if (rail === "airtime") {
        successTitle = "Airtime sent!";
        successMsg = `You have recharged ${f.aPhone || recipientDisplayName} with ${formattedAmount} airtime.`;
      } else if (rail === "data") {
        if (topupCategory === "broadband") {
          successTitle = "Broadband paid!";
          successMsg = `You have bought the ${bundle?.name || "broadband package"} for ${recipientDisplayName} (${f.aPhone}).`;
        } else {
          successTitle = "Bundle activated!";
          successMsg = `You have sent the ${bundle?.name || "internet bundle"} to ${f.aPhone || recipientDisplayName}.`;
        }
      } else if (rail === "ecg") {
        successTitle = "Power recharged!";
        successMsg = `You have purchased ${formattedAmount} of electricity units for meter ${f.ecgMeter}.`;
      } else if (rail === "bill") {
        successTitle = "Bill paid!";
        const billerName = biller?.id === "bil-004b" && f.govService ? f.govService : biller?.name || "your biller";
        // An invoice raised here is settled now, so it is not offered again
        useGovInvoices.getState().remove(f.billRef);
        successMsg = `You have paid ${formattedAmount} to ${billerName}. Your payment has been received.`;
      } else if (rail === "ghanagov") {
        successTitle = "Payment confirmed!";
        successMsg = `You have paid ${formattedAmount} for ${f.govService || "Ghana.gov"} (${f.govRef}).`;
      } else if (rail === "proxy") {
        successTitle = "Payment sent!";
        successMsg = `You have sent ${formattedAmount} to proxy ${f.pxId}.`;
      } else if (rail === "papss" || rail === "swift") {
        successTitle = "Transfer on its way";
        successMsg = `We have initiated your international transfer of ${formattedAmount} to ${recipientDisplayName}.`;
      } else if (rail === "bank") {
        successTitle = "Payment sent!";
        if (bankCategory === "gcb") {
          successMsg = `You have sent ${formattedAmount} to ${recipientDisplayName}’s GCB account. The funds reflect immediately.`;
        } else {
          const bankName = f.bank ? ` at ${f.bank}` : "";
          successMsg = `You have sent ${formattedAmount} to ${recipientDisplayName}${bankName}.`;
        }
      }

      setReceipt({
        pending: Boolean(isDualMandate),
        scheduled: Boolean(f.isScheduled) && !isDualMandate,
        title: successTitle,
        msg: successMsg,
        trn,
        cashout:
          rail === "cardless"
            ? {
                code: `${Math.floor(100 + Math.random() * 900)}-${Math.floor(100 + Math.random() * 900)}`,
                amount: currentAmount.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                expiresAt: new Date(d.getTime() + 24 * 60 * 60 * 1000).toLocaleString("en-GB", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                }),
                recipientPhone: f.wPhone || f.aPhone || REGISTERED_WALLET.phone,
                recipientName: f.cardlessType === "self" ? "Myself" : f.benName,
              }
            : undefined,
        date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        time: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
        recipient: isOwnTransfer ? (toOwnAccount?.name || "My Account") : rail === "card-topup" ? (cardObj?.name || "Card") : (resolvedName || "Recipient"),
        account:
          isOwnTransfer
            ? (toOwnAccount?.number || "")
            : rail === "card-topup"
            ? (cardObj?.maskedNumber || "")
            : rail === "bank"
            ? f.benAcct
            : rail === "wallet" || rail === "data" || rail === "airtime"
            ? f.aPhone || f.wPhone
            : rail === "proxy"
            ? f.pxId
            : rail === "ecg"
            ? f.ecgMeter
            : rail === "bill"
            ? f.billRef
            : rail === "ghanagov"
            ? f.govRef
            : rail === "group"
            ? ""
            : f.benAcct,
        bank:
          rail === "card-topup"
            ? `${cardObj?.scheme || "Visa"} ${cardObj?.type || "Prepaid"}`
            : rail === "bank"
            ? f.bank
            : rail === "wallet" || rail === "data" || rail === "airtime"
            ? f.wNetwork
            : rail === "bill"
            ? (biller?.name || "Biller")
            : rail === "group"
            ? ""
            : "GCB Bank",
        amount: currentAmount,
        fee,
        total: totalDebit,
        narration: f.bankRef || f.wRef || f.pxRef || f.grpRef || (rail === "group" ? "Group payment" : rail === "card-topup" ? "Card top up" : rail === "data" ? (bundle?.name || "Internet") : rail === "wallet-to-bank" ? "Wallet to Bank" : "Online Payment"),
        rows: [
          ...(isDualMandate
            ? ([
                ["Signing Mandate", "Both to Sign (Dual Authorization)"],
                ["Co-Signatory Status", "Pending approval by Esther Appiah"],
              ] as [string, string][])
            : account?.isJoint
            ? ([
                ["Signing Mandate", "Either to Sign (Single Authority - Executed)"],
              ] as [string, string][])
            : []),
          ["Payment Method", isOwnTransfer ? "OWN ACCOUNT TRANSFER" : toOtherBank ? getPaymentMethodName(bankMethod) : rail.toUpperCase()],
          ...(bankSortCode ? ([["Branch Code", sortCodeText(f.bank, bankSortCode)]] as [string, string][]) : []),
          ["Delivery Speed", isDualMandate ? "Upon Co-Signatory Approval" : (f.isScheduled ? `Scheduled for ${scheduleWhen(f)}` : deliverySpeed)],
          ["Payment Timing", f.isScheduled ? `Pay Later · ${scheduleWhen(f)}` : "Immediate Transfer"],
          ["Fee", feeDetails.feeAmount === 0 ? "Free (GHS 0.00)" : formatMoney(feeDetails.feeAmount, "GHS", true)],
          // Who got what stays on the receipt, one line each, for the customer's own records.
          ...(rail === "group" && selectedGroupObj
            ? ([
                ["Members", groupPeople],
                ...selectedGroupObj.members
                  .map((m) => [m.name, groupMemberAmount(selectedGroupObj, f.grpAmount, grpMemberAmounts, m.id)] as const)
                  .filter(([, amount]) => amount > 0)
                  .map(([name, amount]) => [name, formatMoney(amount, "GHS", true)]),
              ] as [string, string][])
            : []),
          ...(f.saveBeneficiary ? ([["Beneficiary Saved", `Yes — ${f.beneficiaryNickname || resolvedName || "Saved to Payees"}`]] as [string, string][]) : []),
          ["From Account", `${account?.name} (∗∗${account?.number.slice(-4)})`],
          ...(isOwnTransfer ? ([["To Account", `${toOwnAccount?.name} (∗∗${toOwnAccount?.number.slice(-4)})`]] as [string, string][]) : []),
          ["Reference / Ref Code", trn],
        ],
      });
      recordTransaction({
        id: trn,
        reference: trn,
        date: d.toISOString().slice(0, 10),
        time: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
        valueDate: d.toISOString().slice(0, 10),
        description: f.bankRef || f.wRef || f.pxRef || f.grpRef || (rail === "group" ? "Group payment" : rail === "card-topup" ? "Card top up" : rail === "data" ? (bundle?.name || "Internet") : rail === "wallet-to-bank" ? "Wallet to Bank" : "Online Payment"),
        counterparty: isOwnTransfer ? (toOwnAccount?.name || "My Account") : rail === "card-topup" ? (cardObj?.name || "Card") : (resolvedName || "Recipient"),
        counterpartyAccount: isOwnTransfer
          ? (toOwnAccount?.number || "")
          : rail === "card-topup"
          ? (cardObj?.maskedNumber || "")
          : rail === "bank"
          ? f.benAcct
          : rail === "wallet" || rail === "data" || rail === "airtime"
          ? f.aPhone || f.wPhone
          : rail === "proxy"
          ? f.pxId
          : rail === "ecg"
          ? f.ecgMeter
          : rail === "bill"
          ? f.billRef
          : rail === "ghanagov"
          ? f.govRef
          : rail === "group"
          ? ""
          : f.benAcct,
        accountId: account?.id || "acc-ret-001",
        currency: isForeign ? f.wCurrency : "GHS",
        amount: currentAmount,
        fee,
        direction: "debit",
        kind: "single",
        state: "completed",
        paymentMethod: rail === "card-topup" ? "card" : rail === "airtime" ? "airtime" : rail === "data" ? "data" : rail === "wallet" ? "momo" : rail === "bill" ? "bill" : rail === "ecg" ? "bill" : rail === "ghanagov" ? "bill" : rail === "papss" ? "papss" : toOtherBank ? bankMethod : "gip",
        counterpartyBank: toOtherBank ? f.bank : undefined,
        sortCode: bankSortCode || undefined,
        channel: "Internet Banking",
        profileKind: "RETAIL",
        category: (f.category || (rail === "data" || rail === "airtime" ? "Data" : rail === "bill" || rail === "ecg" ? "Bills" : "Family & Friends")) as SpendCategory,
      });

      setPhase("success");
    }, 1200);
  };

  const getPageTitle = () => {
    if (stage === 2) {
      return "Summary";
    }
    if (stage === 3) {
      return "Authorization";
    }
    if (rail === "bill") {
      return billCategory || "Bills";
    }
    if (rail === "bank") {
      if (bankCategory === "own") return "Between My Accounts";
      if (bankCategory === "gcb") return "Other GCB Accounts";
      if (bankCategory === "other") return "Other Local Banks";
      return "Bank Transfer";
    }
    if (rail === "wallet-to-bank") {
      return "Wallet to Bank Transfer";
    }
    if (rail === "wallet" || rail === "momo") {
      if (walletCategory === "self") return "Send to Myself";
      if (walletCategory === "other") return "Send to Others";
      return "Mobile Money Transfer";
    }
    if (rail === "cardless") {
      if (cardlessCategory === "self") return "Code for Myself";
      if (cardlessCategory === "third-party") return "Code for Others";
      return "Cardless Withdrawal";
    }
    if (rail === "data" && topupCategory === "broadband") return "Broadband";
    return RAIL_LABEL[rail] || "Send Money";
  };

  // A payment that was not accepted: nothing left the account, and the customer can go again or say what happened.
  if (phase === "failed") {
    return (
      <>
        <PaymentFailedScreen
          title="Payment did not go through"
          message="Nothing was taken from your account. Check the details and try again."
          onRetry={() => {
            auth.reset();
            setStage(2);
            setPhase("form");
          }}
          onLeave={handleBackNavigation}
          leaveLabel="Back to Overview"
        />
      </>
    );
  }

  // A cardless withdrawal gets its own success page: the code, as a ticket.
  if (phase === "success" && receipt?.cashout) {
    return (
      <CashoutCodeSuccess
        code={receipt.cashout.code}
        amount={receipt.cashout.amount}
        expiresAt={receipt.cashout.expiresAt}
        recipientName={receipt.cashout.recipientName}
        recipientPhone={receipt.cashout.recipientPhone}
        onDone={handleBackNavigation}
      />
    );
  }

  // Success Receipt View (Figma Node 1384:58655)
  if (phase === "success" && receipt) {
    return (
      <PaymentSuccessScreen
        title={receipt.title}
        message={receipt.msg}
        transactionId={receipt.trn}
        receiptRows={receipt.rows}
        hideSchedule={receipt.scheduled}
        hideReceipt={receipt.scheduled || receipt.pending}
        onSecondaryAction={() => {
          savedBeneficiary.current = null;
          setPhase("form");
          setStage(1);
          setBankCategory(null);
          setWalletCategory(null);
          setCardlessCategory(null);
          setBillCategory(null);
          setGroupCategory(null);
          setF((p) => ({
            ...p,
            toOwnAccountId: "",
            benName: "",
            benAcct: "",
            bank: "",
            sortCode: "",
            bankAmount: "",
            bankRef: "",
            wPhone: "",
            wName: "",
            wNetwork: "",
            wAmount: "",
            wRef: "",
            pxId: "",
            pxAmount: "",
            pxRef: "",
            groupId: "",
            grpAmount: "",
            grpRef: "",
            aPhone: "",
            airtimeAmount: "",
            bundleId: "",
            bundleAmount: "",
            cardId: "",
            cardAmount: "",
            ecgMeter: "",
            ecgAmount: "",
            billerId: "",
            billRef: "",
            billAmount: "",
            govService: "",
            govProduct: "",
            govMode: "",
            govDetails: "",
            govRef: "",
            govAmount: "",
            qrAmount: "",
            qrRef: "",
            wBenName: "",
            wIban: "",
            wSwift: "",
            wBank: "",
            wCountry: "",
            wForeign: "",
            wGhs: "",
            wMode: "",
            wBankAddress: "",
            wBenEmail: "",
            wBenPhone: "",
            wBenAddress: "",
            wCharges: "shared",
            wireRef: "",
          }));
          auth.reset();
        }}
        secondaryActionLabel="Send another"
        onPrimaryAction={handleBackNavigation}
        primaryActionLabel="Back to Overview"
        showSaveBeneficiary={
          (rail !== "cardless" || cardlessCategory === "third-party") &&
          !(rail === "card-topup" && cardTopupCategory === "my") &&
          bankCategory !== "own" &&
          !f.toOwnAccountId &&
          // A group is already saved
          rail !== "group" &&
          // An invoice number is spent once paid; what is worth keeping is the service, saved when it is generated
          !(rail === "bill" && f.billerId === "bil-004b")
        }
        initialSaveBeneficiary={f.saveBeneficiary}
        onSaveBeneficiaryChange={(saved) => {
          set("saveBeneficiary", saved);
          if (saved) saveAsBeneficiary();
          else unsaveBeneficiary();
        }}
        onSchedulePayment={() => {
          // Whatever was paid goes to the schedule form as it read on the receipt, so any payment can be scheduled
          // and the customer only chooses when and how often.
          const viaNumber = rail === "wallet" || rail === "momo" || rail === "airtime" || rail === "data";
          const numberLabel = viaNumber
            ? "Number"
            : rail === "proxy"
            ? "Proxy ID"
            : rail === "ecg"
            ? "Meter number"
            : rail === "bill" || rail === "ghanagov"
            ? "Reference"
            : rail === "card-topup"
            ? "Card"
            : "Account";
          const showBank = !["ecg", "ghanagov", "proxy", "qr"].includes(rail);
          const bankLabel = viaNumber ? "Network" : rail === "bill" ? "Biller" : rail === "card-topup" ? "Card type" : "Bank";
          const method = receipt.rows.find(([label]) => label === "Payment Method")?.[1];
          useScheduleHandoff.getState().setDraft({
            kind: rail === "data" && topupCategory === "broadband" ? "Broadband" : RAIL_LABEL[rail] || "Payment",
            recipient: receipt.recipient,
            details: [
              ...(receipt.account ? ([[numberLabel, receipt.account]] as Array<[string, string]>) : []),
              ...(showBank && receipt.bank ? ([[bankLabel, receipt.bank]] as Array<[string, string]>) : []),
              ...(rail === "data" && bundle ? ([["Bundle", bundle.name]] as Array<[string, string]>) : []),
              ...(rail === "group" ? ([["Members", groupPeople]] as Array<[string, string]>) : []),
              ...(bankSortCode ? ([["Branch code", sortCodeText(f.bank, bankSortCode)]] as Array<[string, string]>) : []),
              ...(toOtherBank && method ? ([["Payment method", method]] as Array<[string, string]>) : []),
            ],
            amount: receipt.amount,
            fee: receipt.fee,
            currency: isForeign ? f.wCurrency : "GHS",
            fromId: account?.id ?? f.fromId,
            fromLabel: receipt.rows.find(([label]) => label === "From Account")?.[1] ?? account?.name ?? "",
            narration: f.bankRef || f.wRef || f.pxRef || f.grpRef || "",
            route: toOtherBank ? { bank: f.bank, paymentMethod: bankMethod, sortCode: bankSortCode } : undefined,
          });
          router.push("/payments/schedule");
        }}
        beneficiaryName={
          f.beneficiaryNickname ||
          resolvedName ||
          f.benName ||
          f.wName ||
          (rail === "bank" && bankCategory === "own" ? toOwnAccount?.name : "") ||
          f.aPhone ||
          undefined
        }
        beneficiaryRail={
          rail === "wallet" || rail === "momo" || rail === "wallet-to-bank"
            ? "Send to Wallet"
            : rail === "bank"
            ? "Bank Transfer"
            : rail === "group"
            ? "Group Payment"
            : rail === "bill" || rail === "ecg" || rail === "ghanagov"
            ? "Bill Payment"
            : rail === "airtime" || rail === "data"
            ? "Airtime & Data"
            : "Send to Wallet"
        }
      />
    );
  }

  // Intermediary Screen: "Select a bank to send to" (Figma Node 837:9937 / 859:23459)
  if (rail === "bank" && !bankCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Select a bank to send to"backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Recent Bank Beneficiaries Avatars */}
        <RailBeneficiaryStrip
          items={RECENT_AVATARS.filter((item) => item.rail === "bank")}
          onSelect={selectBeneficiary}
        />

        {/* 4 Category Cards */}
        <div className="flex flex-col gap-3">
          {/* Card 1: Between My Accounts */}
          <ActionTile
            icon={ArrowLeftRight}
            title="Between My Accounts"
            onClick={() => {
              setBankCategory("own");
              syncBankCategoryUrl("own");
              setF((p) => ({
                ...p,
                bank: "GCB Bank",
                toOwnAccountId: "",
                benAcct: "",
                benName: "My GCB Account",
                bankAmount: "",
                bankRef: "",
              }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {/* Card 2: Other GCB Accounts */}
          <ActionTile
            leading={<GCBLogo className="h-6 w-auto" />}
            title="Other GCB Accounts"
            onClick={() => {
              setBankCategory("gcb");
              syncBankCategoryUrl("gcb");
              setF((p) => ({ ...p, bank: "GCB Bank", benAcct: "", benName: "", bankAmount: "", bankRef: "" }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {/* Card 3: Other Local Banks */}
          <ActionTile
            icon={Landmark}
            title="Other Local Banks"
            onClick={() => {
              setBankCategory("other");
              syncBankCategoryUrl("other");
              setF((p) => ({ ...p, bank: "", sortCode: "", benAcct: "", benName: "", paymentMethod: "gip", bankAmount: "", bankRef: "" }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {/* Card 4: International */}
          <ActionTile
            icon={Globe}
            title="Outside Ghana"
            onClick={() => {
              setBankCategory("international");
              syncBankCategoryUrl("international");
              setRail("swift");
              setF((p) => ({ ...p, wCountry: "", wCurrency: "USD", wBenName: "", wIban: "", wBank: "", wSwift: "", wForeign: "", wGhs: "", wMode: "", wBankAddress: "", wBenEmail: "", wBenPhone: "", wBenAddress: "", wCharges: "shared", wireRef: "" }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />
        </div>
      </div>
    );
  }

  // Intermediary Screen: "Select a wallet to send to"
  if ((rail === "wallet" || rail === "momo") && !walletCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Select a wallet to send to"backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Recent Wallet Beneficiaries Avatars */}
        <RailBeneficiaryStrip
          items={RECENT_AVATARS.filter((item) => item.rail === "wallet")}
          onSelect={selectBeneficiary}
        />

        {/* 2 Category Cards */}
        <div className="flex flex-col gap-3">
          {/* Card 1: Send to Self */}
          <ActionTile
            icon={Smartphone}
            title="Send to Myself"
            onClick={() => {
              setWalletCategory("self");
              setF((p) => ({
                ...p,
                wPhone: "0244123821",
                wName: "Ransford Gyasi",
                wNetwork: "MTN Mobile Money",
                wAmount: "",
                wRef: "",
              }));
              setStage(1);
              setStage1Collapsed(true);
            }}
            className="p-4"
          />

          {/* Card 2: Send to Others */}
          <ActionTile
            icon={Users}
            title="Send to Others"
            onClick={() => {
              setWalletCategory("other");
              setF((p) => ({
                ...p,
                wPhone: "",
                wName: "",
                wNetwork: "",
                wAmount: "",
                wRef: "",
              }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />
        </div>
      </div>
    );
  }

  // Intermediary Screen: Cardless Withdrawal Selection Hub (1:1 matching user design image)
  if (rail === "cardless" && !cardlessCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Who is this code for?" backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Recent Beneficiaries Strip */}
        <RailBeneficiaryStrip
          items={cardlessRecipients}
          onSelect={pickCardlessRecipient}
        />

        {/* 2 Separate Category Cards */}
        <div className="flex flex-col gap-3">
          {/* Card 1: Generate Token for myself */}
          <ActionTile
            icon={Smartphone}
            title="Generate for Myself"
            description="Withdraw cash at any GCB ATM"
            onClick={() => {
              setCardlessCategory("self");
              setF((p) => ({
                ...p,
                cardlessType: "self",
                wPhone: REGISTERED_WALLET.phone,
                benName: "Myself",
                wAmount: "",
                wRef: "",
              }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {/* Card 2: Generate Token for others */}
          <ActionTile
            icon={Users}
            title="Generate for Others"
            description="Send an ATM cash-out code to someone"
            onClick={() => {
              setCardlessCategory("third-party");
              setF((p) => ({
                ...p,
                cardlessType: "third-party",
                wPhone: "",
                wNetwork: "",
                benName: "",
                wAmount: "",
                wRef: "",
              }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />
        </div>

        {/* Codes still waiting to be used. Whitespace, not boxes; a code stays hidden until asked for. */}
        {activeCodes.length > 0 && (
          <div className="flex flex-col gap-2 pt-2">
            <h3 className="px-1 text-body font-medium text-foreground">
              Active codes <span className="tabular text-muted-foreground">({activeCodes.length})</span>
            </h3>
            {/* The same tile as the accounts and hub rows: icon, title, a second line, chevron */}
            <div className="flex flex-col gap-3">
              {activeCodes.map((c) => (
                <ActionTile
                  key={c.code}
                  icon={Ticket}
                  title={`For ${c.who}`}
                  description={`GHS ${c.amount.toFixed(2)} · ${c.expires}`}
                  onClick={() => setOpenCode(c.code)}
                  className="p-4"
                />
              ))}
            </div>
          </div>
        )}

        <ActiveCodeDialog
          code={activeCodes.find((c) => c.code === openCode) ?? null}
          open={openCode !== null}
          onOpenChange={(o) => !o && setOpenCode(null)}
          onCancelCode={(code) => setActiveCodes((list) => list.filter((x) => x.code !== code))}
        />
      </div>
    );
  }

  // Intermediary Screen: Card Top up Chooser ("Select a card to top up")
  if (rail === "card-topup" && !cardTopupCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Select a card to top up"backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Cards saved as beneficiaries */}
        <RailBeneficiaryStrip
          items={RECENT_AVATARS.filter((item) => item.rail === "card-topup")}
          onSelect={selectBeneficiary}
        />

        <div className="flex flex-col gap-3">
          {/* Card 1: My GCB Cards */}
          <ActionTile
            icon={CreditCard}
            title="My GCB Cards"
            onClick={() => {
              setCardTopupCategory("my");
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {/* Card 2: Other GCB Cards */}
          <ActionTile
            icon={Users}
            title="Other GCB Cards"
            onClick={() => {
              setCardTopupCategory("other");
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />
        </div>
      </div>
    );
  }

  // Intermediary Screen: Bills Category Selection Hub (Figma Node 1176:28982)
  if (rail === "bill" && !billCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Bills" backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* All Recent Bills Beneficiaries Avatars */}
        <RailBeneficiaryStrip
          items={RECENT_AVATARS.filter((item) => item.rail === "bill")}
          onSelect={selectBeneficiary}
        />

        {/* 7 Category Cards (2-column Grid matching Figma Node 1176:28982) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {GCB_PAY_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <ActionTile
                key={cat.id}
                icon={Icon}
                title={cat.title}
                onClick={() => {
                  setBillCategory(cat.id);
                  setF((p) => ({ ...p, billerId: "", billRef: "", benName: "" }));
                  setStage(1);
                  setStage1Collapsed(false);
                }}
              />
            );
          })}
        </div>
      </div>
    );
  }

  // Proxy — chooser: transfer to a proxy ID, or manage your own proxy ID.
  if (rail === "proxy" && !proxyCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Proxy Payments" backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Your own proxy ID status */}
        {myProxy ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-muted/30 py-2 pl-4 pr-2">
            <div className="flex min-w-0 items-center gap-3">
              <GCBLogo className="h-6 w-auto shrink-0" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-caption text-muted-foreground">Your proxy ID</span>
                <span className="text-body text-foreground tabular">{myProxy.value}</span>
              </div>
            </div>
            <button
              type="button"
              aria-label="Copy proxy ID"
              onClick={() => {
                navigator.clipboard?.writeText(myProxy.value.replace(/\s/g, "")).catch(() => {});
                toast("Proxy ID copied");
              }}
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Copy size={17} />
            </button>
          </div>
        ) : (
          <p className="rounded-2xl border border-dashed border-border bg-muted/20 px-3 py-2 text-caption text-muted-foreground">
            You don&apos;t have a proxy ID yet. Create one so others can pay you with your number.
          </p>
        )}

        <div className="flex flex-col gap-3">
          {/* Transfer to a proxy ID */}
          <ActionTile
            icon={ArrowLeftRight}
            title="Transfer to a Proxy ID"
            onClick={() => {
              setProxyCategory("transfer");
              setF((p) => ({ ...p, pxId: "", benName: "", bankAmount: "", bankRef: "" }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {myProxy ? (
            <>
              {/* Update proxy ID */}
              <ActionTile
                icon={Pencil}
                title="Update Proxy ID"
                onClick={() => {
                  setProxyModalMode("edit");
                  setProxyModalOpen(true);
                }}
                className="p-4"
              />

              {/* Deregister proxy ID */}
              <ActionTile
                leading={<Trash2 size={20} className="text-destructive" />}
                title="Deregister Proxy ID"
                onClick={() => setProxyDeregisterOpen(true)}
                className="p-4"
              />
            </>
          ) : (
            /* Create proxy ID (shown once none is registered) */
            <ActionTile
              icon={Plus}
              title="Create a Proxy ID"
              onClick={() => {
                setProxyModalMode("create");
                setProxyModalOpen(true);
              }}
              className="p-4"
            />
          )}
        </div>

        <ProxyIdModal
          open={proxyModalOpen}
          onOpenChange={setProxyModalOpen}
          mode={proxyModalMode}
          accounts={accounts}
          onSaved={() =>
            toast.success(proxyModalMode === "edit" ? "Proxy ID updated" : "Proxy ID created")
          }
        />

        {/* Deregister confirmation */}
        <Dialog open={proxyDeregisterOpen} onOpenChange={setProxyDeregisterOpen}>
          <DialogContent size="sm">
            <DialogHeader>
              <DialogTitle>
                Deregister your proxy ID?
              </DialogTitle>
            </DialogHeader>
            <div className="px-4 sm:px-5 py-4 text-body text-muted-foreground leading-relaxed">
              People will no longer be able to pay you using{" "}
              <span className="text-foreground tabular">{myProxy?.value}</span>. You can register a new
              one at any time.
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setProxyDeregisterOpen(false)}
              >
                Keep it
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  deregisterProxy();
                  setProxyDeregisterOpen(false);
                  toast.success("Proxy ID deregistered");
                }}
              >
                Deregister
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // Group payment. Its Edit amounts page takes over the whole flow, so this flow's header stays hidden (as Send to new group does).
  const groupFlow = (
    <GroupPaymentFlow
      accounts={accounts}
      groups={groups}
      state={{
        fromId: f.fromId,
        groupId: f.groupId,
        grpAmount: f.grpAmount,
        narration: f.grpRef,
        category: f.category,
      }}
      onChange={(key, val) => {
        if (key === "narration") set("grpRef", val);
        else set(key, val);
      }}
      memberAmounts={grpMemberAmounts}
      onMemberAmountChange={(id, val) => setGrpMemberAmounts((p) => ({ ...p, [id]: val }))}
      onClearMemberAmounts={() => setGrpMemberAmounts({})}
      onResetMemberAmount={(id) =>
        setGrpMemberAmounts((p) => {
          const next = { ...p };
          delete next[id];
          return next;
        })
      }
      onOpenCreateGroup={() => setCreateGroupOpen(true)}
      onProceed={() => {
        auth.reset();
        setStage1Collapsed(true);
        setStage(2);
      }}
      amountsOpen={groupAmountsOpen}
      onAmountsOpenChange={setGroupAmountsOpen}
    />
  );
  if (rail === "group" && groupAmountsOpen) {
    return <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">{groupFlow}</div>;
  }

  // Group — a new group is made on its own page (the same one Beneficiaries opens), then paid straight away.
  if (rail === "group" && createGroupOpen) {
    return (
      <CreateGroupFlow
        onCancel={() => {
          setCreateGroupOpen(false);
          if (!f.groupId) setGroupCategory(null);
        }}
        onDone={(newGroup) => {
          setCreateGroupOpen(false);
          setGrpMemberAmounts({});
          setF((prev) => ({ ...prev, groupId: newGroup.id, grpAmount: groupStartAmount(newGroup) }));
          setStage1Collapsed(true);
        }}
      />
    );
  }

  // Group — chooser: transfer to a group, or manage groups.
  if (rail === "group" && !groupCategory) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title="Group Payments" backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Your groups quick pick */}
        {groups.length > 0 && (
          <HorizontalScrollStrip>
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() =>
                  selectBeneficiary({
                    id: g.id,
                    name: g.name,
                    bank: "Group",
                    acct: "",
                    initials: g.name.slice(0, 2).toUpperCase(),
                    rail: "group",
                  })
                }
                className="group flex flex-col items-center gap-2 w-[84px] shrink-0 text-center cursor-pointer"
              >
                <span
                  className="flex size-12 items-center justify-center rounded-full text-body-lg text-primary-foreground transition-[filter] duration-hover group-hover:saturate-150 group-hover:brightness-[0.97] dark:group-hover:saturate-200 dark:group-hover:brightness-[0.85]"
                  style={{ backgroundColor: groupAvatarTint(g.id) }}
                >
                  {g.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="flex flex-col">
                  <span className="text-caption font-medium text-foreground truncate max-w-[80px]">
                    {g.name.split(" ")[0]}
                  </span>
                  <span className="text-caption text-muted-foreground tabular">
                    {g.members.length} {g.members.length === 1 ? "member" : "members"}
                  </span>
                </span>
              </button>
            ))}
          </HorizontalScrollStrip>
        )}

        <div className="flex flex-col gap-3">
          {/* Transfer to group */}
          <ActionTile
            icon={Users}
            title="Send to New Group"
            onClick={() => {
              setGroupCategory("transfer");
              setF((p) => ({ ...p, groupId: "", grpAmount: "", grpRef: "" }));
              setStage(1);
              setStage1Collapsed(false);
              setCreateGroupOpen(true);
            }}
            className="p-4"
          />

          {/* Manage group */}
          <ActionTile
            icon={Pencil}
            title="Manage Groups"
            onClick={() => router.push("/beneficiaries?tab=groups")}
            className="p-4"
          />
        </div>
      </div>
    );
  }

  // Airtime / Data — "who is this for?" gate, before any details are entered.
  if ((rail === "airtime" || rail === "data") && !topupCategory) {
    const isData = rail === "data";
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 animate-in fade-in duration-fast ease-out">
        <PageHeader title={isData ? "Who is this internet bundle for?" : "Who is this airtime for?"} backTo={{ href: "", label: "Send & Pay", onClick: handleBackNavigation }} />

        {/* Recent recipients (excluding the Self shortcut, which is its own card) */}
        <RailBeneficiaryStrip
          items={RECENT_AVATARS.filter((item) => item.rail === rail && !item.id.includes("self"))}
          onSelect={selectBeneficiary}
        />

        {/* 2 Category Cards */}
        <div className="flex flex-col gap-3">
          {/* Card 1: Self */}
          <ActionTile
            icon={Smartphone}
            title={isData ? "Data for Myself" : "Airtime for Myself"}
            onClick={() => {
              setTopupCategory("self");
              const selfNum = "0244123821";
              const detected = detectTelcoNetwork(selfNum);
              const net = detected?.telcoName || "MTN Ghana";
              setF((p) => ({
                ...p,
                aPhone: selfNum,
                wNetwork: net,
                benName: isData ? "My Device (Self)" : "My Phone (Self)",
                airtimeAmount: "",
                bundleId: isData ? "" : p.bundleId,
              }));
              setStage(1);
              setStage1Collapsed(true);
            }}
            className="p-4"
          />

          {/* Card 2: Others */}
          <ActionTile
            icon={Users}
            title={isData ? "Data for Others" : "Airtime for Others"}
            onClick={() => {
              setTopupCategory("other");
              setF((p) => ({
                ...p,
                aPhone: "",
                wNetwork: "",
                benName: "",
                airtimeAmount: "",
                bundleId: "",
              }));
              setStage(1);
              setStage1Collapsed(false);
            }}
            className="p-4"
          />

          {/* Card 3: Broadband (Internet only): a connection at a home or office, not a phone */}
          {isData && (
            <ActionTile
              icon={Wifi}
              title="Broadband"
              description="MTN and Telecel"
              onClick={() => {
                setTopupCategory("broadband");
                setF((p) => ({
                  ...p,
                  aPhone: "",
                  wNetwork: "",
                  benName: "",
                  airtimeAmount: "",
                  bundleId: "",
                }));
                setStage(1);
                setStage1Collapsed(false);
              }}
              className="p-4"
            />
          )}
        </div>
      </div>
    );
  }

  // Saved recipients are offered from the "Saved" link on the beneficiary field, never as a row above the form
  const savedForThisPayment =
    bankCategory !== "own" && walletCategory !== "self" && topupCategory !== "self" && rail !== "group"
      ? activeRailBeneficiaries
      : [];

  // One step back through the flow: stage, then the chosen category, then out of the rail.
  const goBack = () => {
    if (stage === 3) {
      setStage(2);
    } else if (stage === 2) {
      setStage(1);
    } else if (rail === "qr" && f.qrMerchant) {
      set("qrMerchant", "");
      set("qrRef", "");
      setStage1Collapsed(false);
    } else if (rail === "bank" && bankCategory) {
      setBankCategory(null);
      syncBankCategoryUrl(null);
    } else if ((rail === "wallet" || rail === "momo" || rail === "wallet-to-bank") && walletCategory) {
      setWalletCategory(null);
    } else if ((rail === "airtime" || rail === "data") && topupCategory) {
      setTopupCategory(null);
    } else if (rail === "proxy" && proxyCategory) {
      setProxyCategory(null);
    } else if (rail === "group" && groupCategory) {
      setGroupCategory(null);
    } else if (rail === "cardless" && cardlessCategory) {
      setCardlessCategory(null);
    } else if (rail === "bill" && billCategory) {
      setBillCategory(null);
    } else if (rail === "card-topup" && cardTopupCategory) {
      setCardTopupCategory(null);
    } else {
      handleBackNavigation();
    }
  };

  // Unified Progressive Disclosure Experience across ALL Services
  return (
    <SavedRecipientsProvider items={savedForThisPayment} onSelect={rail === "cardless" ? pickCardlessRecipient : selectBeneficiary}>
    <StepSwipe stepKey={stage} direction={swipeDirection} className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader title={getPageTitle()} backTo={{ href: "", label: "previous screen", onClick: goBack }} />

      <div className="flex flex-col gap-6">
        {/* ===================================================================
         * STAGE 1: Payment Details (Modularized Subcomponents)
         * =================================================================== */}
        {stage === 1 && (
          <div className="flex flex-col gap-5 animate-in fade-in duration-fast ease-out">
            {/* Flow 1: Between My Accounts */}
            {rail === "bank" && bankCategory === "own" && (
              <OwnAccountFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  toOwnAccountId: f.toOwnAccountId,
                  amount: f.bankAmount,
                  narration: f.bankRef,
                  category: f.category,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("bankAmount", val);
                  else if (key === "narration") set("bankRef", val);
                  else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 2: Other GCB Accounts */}
            {rail === "bank" && bankCategory === "gcb" && (
              <OtherGcbFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  benAcct: f.benAcct,
                  benName: f.benName,
                  amount: f.bankAmount,
                  narration: f.bankRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("bankAmount", val);
                  else if (key === "narration") set("bankRef", val);
                  else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 3: Other Local Banks */}
            {((rail === "bank" && (bankCategory === "other" || (!bankCategory && rail === "bank"))) || rail === "ach") && (
              <OtherBankFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  bank: f.bank,
                  sortCode: f.sortCode,
                  benAcct: f.benAcct,
                  benName: f.benName,
                  paymentMethod: f.paymentMethod,
                  amount: f.bankAmount,
                  narration: f.bankRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("bankAmount", val);
                  else if (key === "narration") set("bankRef", val);
                  else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 4: Mobile Wallet (Self & Other) */}
            {(rail === "wallet" || rail === "momo") && (
              <MobileWalletFlow
                key={walletCategory || "other"}
                accounts={accounts}
                walletCategory={walletCategory || "other"}
                state={{
                  fromId: f.fromId,
                  wNetwork: walletCategory === "self" ? (f.wNetwork || "MTN Mobile Money") : f.wNetwork,
                  wPhone: f.wPhone,
                  wName: f.wName,
                  amount: f.wAmount,
                  narration: f.wRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("wAmount", val);
                  else if (key === "narration") set("wRef", val);
                  else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 5: Mobile Wallet to Bank */}
            {rail === "wallet-to-bank" && (
              <WalletToBankFlow
                accounts={accounts}
                state={{
                  toAccountId: f.fromId || account?.id || accounts[0]?.id || "",
                  phone: f.wPhone || "0241234567",
                  network: (f.wNetwork as Operator) || "MTN",
                  amount: f.wAmount || f.bankAmount,
                  narration: f.bankRef || f.wRef || "",
                }}
                onChange={(key, val) => {
                  if (key === "toAccountId") {
                    set("fromId", val);
                  } else if (key === "phone") {
                    set("wPhone", val);
                  } else if (key === "network") {
                    set("wNetwork", val);
                  } else if (key === "amount") {
                    set("bankAmount", val);
                    set("wAmount", val);
                  } else if (key === "narration") {
                    set("bankRef", val);
                    set("wRef", val);
                  }
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 6A: Airtime Top-up */}
            {rail === "airtime" && (
              <AirtimeFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  wNetwork: f.wNetwork,
                  aPhone: f.aPhone,
                  benName: f.benName,
                  amount: f.airtimeAmount,
                  narration: f.bankRef || f.wRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("airtimeAmount", val);
                  else if (key === "narration") {
                    set("bankRef", val);
                    set("wRef", val);
                  } else set(key, val);
                }}
                isSelf={topupCategory === "self"}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 6C: Broadband */}
            {rail === "data" && topupCategory === "broadband" && (
              <BroadbandFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  wNetwork: f.wNetwork,
                  aPhone: f.aPhone,
                  benName: f.benName,
                  bundleId: f.bundleId,
                  amount: f.bundleAmount,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => set(key === "amount" ? "bundleAmount" : key, val)}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 6B: Internet */}
            {rail === "data" && topupCategory !== "broadband" && (
              <DataBundleFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  wNetwork: f.wNetwork,
                  aPhone: f.aPhone,
                  benName: f.benName,
                  bundleId: f.bundleId,
                  narration: f.bankRef || f.wRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "narration") {
                    set("bankRef", val);
                    set("wRef", val);
                  } else set(key, val);
                }}
                isSelf={topupCategory === "self"}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 6C: Card Top up */}
            {rail === "card-topup" && (
              <CardTopUpFlow
                category={cardTopupCategory}
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  cardId: f.cardId,
                  amount: f.cardAmount,
                  narration: f.bankRef || f.wRef,
                  category: f.category,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("cardAmount", val);
                  else if (key === "narration") {
                    set("bankRef", val);
                    set("wRef", val);
                  } else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 7: Bills, ECG, Ghana.gov */}
            {(rail === "bill" || rail === "ecg" || rail === "ghanagov") && (
              <BillsPaymentFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  subType: rail === "ecg" ? "ecg" : rail === "ghanagov" ? "ghanagov" : "bill",
                  billCategory: billCategory || "",
                  billerId: f.billerId,
                  billRef: f.billRef,
                  ecgMeter: f.ecgMeter,
                  govService: f.govService,
                  govProduct: f.govProduct,
                  govDetails: f.govDetails,
                  govMode: f.govMode as "pay" | "invoice" | "",
                  govRef: f.govRef,
                  benName: f.benName,
                  amount: rail === "ecg" ? f.ecgAmount : rail === "ghanagov" ? f.govAmount : f.billAmount,
                  narration: f.bankRef || f.wRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") {
                    if (rail === "ecg") set("ecgAmount", val);
                    else if (rail === "ghanagov") set("govAmount", val);
                    else set("billAmount", val);
                  } else if (key === "narration") {
                    set("bankRef", val);
                    set("wRef", val);
                  } else if (key !== "subType") {
                    set(key, val);
                  }
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 8: SWIFT International Wire */}
            {(rail === "swift" || (bankCategory === "international" && rail !== "papss")) && (
              <InternationalWireFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  wCountry: f.wCountry,
                  wCurrency: f.wCurrency || "USD",
                  wBank: f.wBank,
                  wSwift: f.wSwift,
                  wIban: f.wIban,
                  wBenName: f.wBenName,
                  wForeign: f.wForeign,
                  wGhs: f.wGhs,
                  wMode: f.wMode,
                  wBankAddress: f.wBankAddress,
                  wBenEmail: f.wBenEmail,
                  wBenPhone: f.wBenPhone,
                  wBenAddress: f.wBenAddress,
                  wCharges: f.wCharges,
                  wPurpose: f.wPurpose || "Commercial invoice",
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => set(key, val)}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onUsePapss={(countryName, currency) => {
                  setRail("papss");
                  setF((p) => ({ ...p, wCountry: countryName, wCurrency: currency, wBank: "", wIban: "", wBenName: "", wForeign: "" }));
                  setStage(1);
                  setStage1Collapsed(false);
                }}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 8b: PAPSS Payments (Standalone Rail) */}
            {rail === "papss" && (
              <PapssPaymentFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  wCountry: f.wCountry || "Nigeria",
                  wCurrency: f.wCurrency || "NGN",
                  wBank: f.wBank,
                  wIban: f.wIban,
                  wBenName: f.wBenName,
                  wForeign: f.wForeign,
                  wGhs: f.wGhs,
                  wPurpose: f.wPurpose || "Trade settlement",
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => set(key, val)}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 9: Group Payments */}
            {rail === "group" && groupFlow}

            {/* Flow 10: Proxy Pay */}
            {rail === "proxy" && (
              <ProxyPayFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  pxId: f.pxId,
                  benName: f.benName,
                  amount: f.pxAmount,
                  narration: f.pxRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                  isScheduled: f.isScheduled,
                  scheduleDate: f.scheduleDate,
                  scheduleFrequency: f.scheduleFrequency,

                  scheduleTiming: f.scheduleTiming,

                  scheduleTime: f.scheduleTime,
                  scheduleEndDate: f.scheduleEndDate,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("pxAmount", val);
                  else if (key === "narration") set("pxRef", val);
                  else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 11: Cardless Withdrawal */}
            {rail === "cardless" && (
              <CardlessWithdrawalFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  withdrawalType: f.cardlessType || "self",
                  wNetwork: f.wNetwork,
                  recipientPhone: f.wPhone || f.aPhone,
                  recipientName: f.benName,
                  amount: f.wAmount || f.bankAmount,
                  narration: f.wRef || f.bankRef,
                  category: f.category,
                  saveBeneficiary: f.saveBeneficiary,
                  beneficiaryNickname: f.beneficiaryNickname,
                }}
                onChange={(key, val) => {
                  if (key === "withdrawalType") set("cardlessType", val as "self" | "third-party");
                  else if (key === "recipientPhone") set("wPhone", val as string);
                  else if (key === "recipientName") set("benName", val as string);
                  else if (key === "amount") set("wAmount", val as string);
                  else if (key === "narration") set("wRef", val as string);
                  else if (key === "wNetwork") set("wNetwork", val as string);
                  else if (key === "category") set("category", val as string);
                  else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}

            {/* Flow 12: Scan & Pay (QR) */}
            {rail === "qr" && (
              <ScanAndPayFlow
                accounts={accounts}
                state={{
                  fromId: f.fromId,
                  qrMerchant: f.qrMerchant,
                  qrCode: f.qrRef || "",
                  amount: f.qrAmount,
                  narration: f.bankRef || f.wRef,
                  category: f.category,
                }}
                onChange={(key, val) => {
                  if (key === "amount") set("qrAmount", val);
                  else if (key === "qrCode") set("qrRef", val);
                  else if (key === "qrMerchant") set("qrMerchant", val);
                  else if (key === "narration") {
                    set("bankRef", val);
                    set("wRef", val);
                  } else set(key, val);
                }}
                detailsCollapsed={stage1Collapsed}
                onToggleCollapsed={setStage1Collapsed}
                onProceed={() => {
                  auth.reset();
                  setStage1Collapsed(true);
                  setStage(2);
                }}
              />
            )}
          </div>
        )}

        {/* ===================================================================
         * STAGE 2: Dedicated Review Screen (Figma Nodes 1253:14800 & 1253:15001)
         * =================================================================== */}
        {stage === 2 && (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-top-2 duration-fast ease-out">
            <ReviewSummary
              details={[
                {
                  label: "From",
                  value: rail === "wallet-to-bank" ? "MTN Mobile Money (∗∗∗3821)" : `${account?.name} (∗∗∗${account?.number.slice(-4)})`,
                },
                { label: "To", value: recipientDisplayName },
                ...(reviewAccountValue ? [{ label: reviewAccountLabel, value: reviewAccountValue, tabular: true }] : []),
                ...(reviewInstitutionValue ? [{ label: reviewInstitutionLabel, value: reviewInstitutionValue }] : []),
                // Outside Ghana: the details they entered that the rows above don't cover
                ...(rail === "swift"
                  ? [
                      ["Country", f.wCountry],
                      [CODE_TYPE_LABELS[f.wMode] ?? "Bank code", f.wSwift],
                      ["Bank address", f.wBankAddress],
                      ["Beneficiary address", f.wBenAddress],
                      ["Email", f.wBenEmail],
                      ["Contact", f.wBenPhone],
                      ["Charges", CHARGE_OPTIONS.find((c) => c.id === f.wCharges)?.label ?? ""],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value]) => ({ label, value }))
                  : []),
                ...(bankSortCode ? [{ label: "Branch Code", value: sortCodeText(f.bank, bankSortCode), tabular: true }] : []),
                ...(toOtherBank ? [{ label: "Payment Method", value: getPaymentMethodName(bankMethod) }] : []),
                ...(f.bankRef || f.wRef || f.pxRef || f.grpRef || (rail === "data" ? bundle?.name : "")
                  ? [{ label: "Reference", value: f.bankRef || f.wRef || f.pxRef || f.grpRef || (rail === "data" ? bundle?.name : "") }]
                  : []),
                {
                  label: "Payment Timing",
                  value: f.isScheduled
                    ? `Pay Later · ${scheduleWhen(f)}`
                    : "Immediate Transfer",
                },
                ...(f.saveBeneficiary
                  ? [
                      {
                        label: "Save Beneficiary",
                        value: (
                          <span className="inline-flex items-center gap-2 text-success-text">
                            <CheckCircle2 size={14} className="shrink-0" />
                            <span>Yes {f.beneficiaryNickname ? `(“${f.beneficiaryNickname}”)` : ""}</span>
                          </span>
                        ),
                      },
                    ]
                  : []),
                { label: "Arrives", value: f.isScheduled ? `Executes on ${scheduleWhen(f)}` : deliverySpeed },
              ]}
              detailsExtra={
                rail === "group" && selectedGroupObj ? (
                  <GroupMemberBreakdown
                    group={selectedGroupObj}
                    perMember={f.grpAmount}
                    overrides={grpMemberAmounts}
                    summary={groupPeople}
                  />
                ) : undefined
              }
              breakdown={[
                { label: "Transfer Amount", value: formatMoney(currentAmount, isForeign ? f.wCurrency : "GHS", true), tabular: true },
                ...(feeDetails.feeAmount > 0
                  ? [
                      {
                        label:
                          rail === "group"
                            ? `Fee (${formatMoney(GROUP_FEE_PER_MEMBER, "GHS", true)} a member)`
                            : `Fee${rail === "swift" && f.wCharges === "recipient" ? " (taken from the amount)" : ""}`,
                        value: formatMoney(feeDetails.feeAmount, "GHS", true),
                        tabular: true,
                      },
                    ]
                  : []),
                ...(isForeign ? [{ label: "Exchange Rate", value: `1 ${f.wCurrency} = ${rate} GHS`, tabular: true }] : []),
              ]}
              total={formatMoney(totalDebit, "GHS", true)}
            />

            {/* Disclaimer */}
            <p className="text-caption text-muted-foreground text-center px-3 -mt-1">
              {f.isScheduled
                ? "Clicking “Proceed & Schedule” authorizes GCB Bank PLC to schedule the payment order."
                : "Clicking “Proceed to Pay” authorizes GCB Bank PLC to initiate the transaction."}
            </p>

            {/* Action Buttons */}
            <div className="flex gap-3 items-center w-full pt-1">
              <Button
                size="xl"
                type="button"
                variant="outline"
                onClick={() => setStage(1)}
                disabled={phase === "submitting"}
                className="flex-1"
              >
                Back
              </Button>
              <Button
                size="xl"
                type="button"
                loading={phase === "submitting"}
                onClick={() => {
                  setPinModalOpen(true);
                }}
                className="flex-1"
              >
                {f.isScheduled ? "Proceed & Schedule" : "Proceed to Pay"}
              </Button>
            </div>
          </div>
        )}

        {/* Transaction authorisation: a one-time code for every transaction, or USSD for wallet-to-bank */}
        <TransactionOtpModal
          open={pinModalOpen || stage === 3}
          isUssd={rail === "wallet-to-bank"}
          amount={currentAmount}
          onOpenChange={(isOpen) => {
            setPinModalOpen(isOpen);
            if (!isOpen && stage === 3) setStage(2);
          }}
          onSuccess={(code) => {
            setPinModalOpen(false);
            confirm(code);
          }}
        />

      </div>
    </StepSwipe>
    </SavedRecipientsProvider>
  );
}
