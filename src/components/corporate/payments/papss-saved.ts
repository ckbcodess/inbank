/**
 * A PAPSS beneficiary is saved with its country on the bank, as the PAPSS page writes it: "Access Bank Nigeria (Nigeria)".
 * That is how a PAPSS person is told apart from a domestic bank beneficiary, so To Bank and To Group never offer them.
 */

import { PAPSS_COUNTRIES } from "@/components/payments/flows/PapssPaymentFlow";

/** The country a saved bank was paid in, or null for a domestic bank. */
export function papssCountryOf(bank: string): string | null {
  const country = PAPSS_COUNTRIES.find((c) => bank.endsWith(` (${c.name})`));
  return country ? country.name : null;
}

export function isPapssBank(bank: string): boolean {
  return papssCountryOf(bank) !== null;
}

/** The bank without the country it was saved with ("Access Bank Nigeria"). */
export function papssBankName(bank: string): string {
  const country = papssCountryOf(bank);
  return country ? bank.slice(0, -` (${country})`.length) : bank;
}
