/**
 * Past months of the demo companies' settled payments and receipts, so the business home's graphs draw a real shape.
 * Generated the same way every time and kept in the ledger like any other row: nothing here is a chart's own figure.
 * Everything is completed and dated before the hand-written entries in `ledger.ts`.
 */

import type { Transaction } from "../mock-data";
import { roundMoney } from "../money";

interface Template {
  accountId: string;
  day: number;
  counterparty: string;
  number: string;
  bank: string;
  description: string;
  amount: number;
  /** Money in when left out of a category. */
  category?: Transaction["category"];
}

const COMPANY: Template[] = [
  { accountId: "acc-001", day: 3, counterparty: "Kumasi Garments Co.", number: "1002233445566", bank: "GCB Bank", description: "Fabric order settlement", amount: 412_000 },
  { accountId: "acc-001", day: 5, counterparty: "Accra Fabrics Ltd", number: "023144558890", bank: "Absa Bank Ghana", description: "Supplier payment — Accra Fabrics", amount: 148_500, category: "Suppliers" },
  { accountId: "acc-001", day: 8, counterparty: "Spintex Properties Ltd", number: "1023348876101", bank: "Ecobank Ghana", description: "Warehouse rent", amount: 72_000, category: "Rent & Facilities" },
  { accountId: "acc-001", day: 11, counterparty: "Electricity Company of Ghana", number: "ECG-5540021", bank: "GCB Bank", description: "Factory electricity", amount: 38_400, category: "Utilities" },
  { accountId: "acc-001", day: 14, counterparty: "Ghana Revenue Authority", number: "GRA-000118", bank: "Bank of Ghana", description: "Value added tax", amount: 64_200, category: "Taxes & Levies" },
  { accountId: "acc-001", day: 17, counterparty: "Osu Retail Traders", number: "1005566778899", bank: "GCB Bank", description: "Invoice settlement", amount: 238_000 },
  { accountId: "acc-001", day: 21, counterparty: "Kente Transport Services", number: "1441002387650", bank: "Fidelity Bank Ghana", description: "Fleet haulage", amount: 46_800, category: "Transport" },
  { accountId: "acc-001", day: 24, counterparty: "Tema Chem Supplies", number: "0110459821001", bank: "CalBank", description: "Dyes and chemicals", amount: 91_300, category: "Suppliers" },
  { accountId: "acc-002", day: 22, counterparty: "Accra Mall Outlets", number: "1007712240081", bank: "GCB Bank", description: "Invoice settlement", amount: 330_000 },
  { accountId: "acc-002", day: 25, counterparty: "Staff Salaries", number: "BULK-SALARY", bank: "GCB Bank", description: "Monthly salaries", amount: 268_000, category: "Payroll" },
  { accountId: "acc-002", day: 26, counterparty: "SSNIT", number: "SSNIT-77102", bank: "Bank of Ghana", description: "Staff pension contributions", amount: 41_500, category: "Taxes & Levies" },
];

const SOLE: Template[] = [
  { accountId: "acc-sole-1", day: 4, counterparty: "Shop Sales", number: "1009988776655", bank: "GCB Bank", description: "Weekly takings", amount: 14_200 },
  { accountId: "acc-sole-1", day: 9, counterparty: "Makola Wholesale", number: "0042188765410", bank: "Access Bank Ghana", description: "Stock purchase", amount: 7_850, category: "Suppliers" },
  { accountId: "acc-sole-1", day: 15, counterparty: "Electricity Company of Ghana", number: "ECG-8812004", bank: "GCB Bank", description: "Shop electricity", amount: 920, category: "Utilities" },
  { accountId: "acc-sole-1", day: 20, counterparty: "Telecel Ghana", number: "0200 0000 44", bank: "GCB Bank", description: "Business internet", amount: 450, category: "Airtime & Data" },
];

/** Months as `YYYY-MM`, from `first` for `count` months. */
function months(first: string, count: number): string[] {
  const [year, month] = first.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7));
}

function build(prefix: string, list: Template[], period: string[]): Transaction[] {
  return period.flatMap((month, m) =>
    list.map((e, i): Transaction => {
      const date = `${month}-${String(e.day).padStart(2, "0")}`;
      const serial = `${prefix}-${String(m + 1).padStart(2, "0")}${String(i + 1).padStart(2, "0")}`;
      return {
        id: `txn-${serial}`,
        reference: `NIB-${month.slice(0, 4)}-${prefix === "hc" ? "7" : "6"}${String(m + 1).padStart(2, "0")}${String(i + 1).padStart(3, "0")}`,
        date,
        valueDate: date,
        description: e.description,
        counterparty: e.counterparty,
        counterpartyAccount: e.number,
        counterpartyBank: e.bank,
        accountId: e.accountId,
        currency: "GHS",
        // The same few percent up or down each run, so months differ without being random.
        amount: roundMoney((e.amount * (86 + ((m * 7 + i * 3) % 9) * 4)) / 100),
        direction: e.category ? "debit" : "credit",
        kind: "single",
        state: "completed",
        channel: "Internet Banking",
        paymentMethod: "ach",
        fee: 0,
        category: e.category,
        profileKind: "CORPORATE",
      };
    }),
  );
}

export const CORPORATE_HISTORY: Transaction[] = [
  ...build("hc", COMPANY, months("2025-09", 11)),
  ...build("hs", SOLE, months("2025-10", 12)),
];
