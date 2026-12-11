/**
 * MOCK DATA. Bank sort codes and branch sort codes for the banks in the payment bank list (`BANKS` in
 * `components/payments/flows/shared.tsx`). These are placeholder numbers for the prototype, not the banks' real codes.
 * Replace the table with the bank's list when it is supplied.
 */

export interface MockBankCodes {
  /** The bank's sort code (6 digits). */
  sortCode: string;
  /** The branch sort code the head office or default branch uses (6 digits). */
  branchSortCode: string;
}

export const MOCK_BANK_CODES: Readonly<Record<string, MockBankCodes>> = {
  "Absa Bank Ghana Limited": { sortCode: "030101", branchSortCode: "030102" },
  "Access Bank Ltd": { sortCode: "280101", branchSortCode: "280102" },
  "Adehyeman Savings and Loans": { sortCode: "900101", branchSortCode: "900102" },
  "Advans Ghana Savings and Loans": { sortCode: "900201", branchSortCode: "900202" },
  "Affinity Ghana Savings and Loans": { sortCode: "900301", branchSortCode: "900302" },
  "Agricultural Development Bank (ADB)": { sortCode: "020101", branchSortCode: "020102" },
  "ARB Apex Bank Limited": { sortCode: "040101", branchSortCode: "040102" },
  "Bank of Africa": { sortCode: "050101", branchSortCode: "050102" },
  "Bestpoint Savings and Loans": { sortCode: "900401", branchSortCode: "900402" },
  "CAL Bank Limited": { sortCode: "060101", branchSortCode: "060102" },
  "Consolidated Bank Ghana": { sortCode: "070101", branchSortCode: "070102" },
  "Ecobank Ghana Ltd": { sortCode: "080101", branchSortCode: "080102" },
  "Etranzact": { sortCode: "990101", branchSortCode: "990102" },
  "Fidelity Bank Limited": { sortCode: "090101", branchSortCode: "090102" },
  "First Atlantic Bank": { sortCode: "110101", branchSortCode: "110102" },
  "First Bank Ghana Ltd": { sortCode: "120101", branchSortCode: "120102" },
  "First National Bank (FNB)": { sortCode: "130101", branchSortCode: "130102" },
  "GCB Bank PLC": { sortCode: "010101", branchSortCode: "010102" },
  "Guaranty Trust Bank (GTBank)": { sortCode: "140101", branchSortCode: "140102" },
  "Letshego Savings and Loans": { sortCode: "900501", branchSortCode: "900502" },
  "National Investment Bank (NIB)": { sortCode: "150101", branchSortCode: "150102" },
  "OmniBSIC": { sortCode: "160101", branchSortCode: "160102" },
  "Prudential Bank Ltd": { sortCode: "170101", branchSortCode: "170102" },
  "PSS Approval": { sortCode: "990201", branchSortCode: "990202" },
  "Republic Bank Limited": { sortCode: "180101", branchSortCode: "180102" },
  "Services Integrity Savings & Loans": { sortCode: "900601", branchSortCode: "900602" },
  "Sinapi Aba Savings and Loans": { sortCode: "900701", branchSortCode: "900702" },
  "Société Générale Ghana (SG Ghana)": { sortCode: "190101", branchSortCode: "190102" },
  "Stanbic Bank": { sortCode: "200101", branchSortCode: "200102" },
  "Standard Chartered Bank": { sortCode: "210101", branchSortCode: "210102" },
  "TransFlow": { sortCode: "990301", branchSortCode: "990302" },
  "United Bank for Africa (UBA)": { sortCode: "220101", branchSortCode: "220102" },
  "Universal Merchant Bank (UMB)": { sortCode: "230101", branchSortCode: "230102" },
  "Zenith Bank Ghana Ltd": { sortCode: "240101", branchSortCode: "240102" },
};
