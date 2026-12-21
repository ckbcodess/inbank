/**
 * Ghana Card number: "GHA-" + nine digits + "-" + one check digit, e.g. GHA-123456789-0.
 * Dashes are inserted automatically as the person types; "GHA" is not filled in automatically.
 */
export const GHANA_CARD_PLACEHOLDER = "GHA-000000000-0";
const BODY_DIGITS = 9;
const CHECK_DIGITS = 1;

/** Digits only, without the "GHA" prefix, capped at what a card has. */
function cardDigits(raw: string): string {
  return raw.replace(/^\s*GHA/i, "").replace(/\D/g, "").slice(0, BODY_DIGITS + CHECK_DIGITS);
}

/**
 * Formats dashes automatically without prepending "GHA":
 *   - "1234567890" → "123456789-0"
 *   - "gha1234567890" → "GHA-123456789-0"
 * Empty stays empty.
 */
export function formatGhanaCard(raw: string): string {
  const trimmed = raw.trimStart();
  const prefixMatch = trimmed.match(/^[A-Za-z]{1,3}/);
  const prefix = prefixMatch ? prefixMatch[0].toUpperCase() : "";
  const rest = prefixMatch ? trimmed.slice(prefixMatch[0].length) : trimmed;
  const d = rest.replace(/\D/g, "").slice(0, BODY_DIGITS + CHECK_DIGITS);

  if (!prefix && !d) return "";
  if (!d) return prefix;

  const body = d.slice(0, BODY_DIGITS);
  const check = d.slice(BODY_DIGITS);
  const numberPart = check ? `${body}-${check}` : body;
  return prefix ? `${prefix}-${numberPart}` : numberPart;
}

export function isCompleteGhanaCard(raw: string): boolean {
  return cardDigits(raw).length === BODY_DIGITS + CHECK_DIGITS;
}

/** What NIA returns for the selfie against the Ghana Card. Dev Mode picks it under Screen states. */
export type NiaSelfieOutcome = "matched" | "no_match";
export const NIA_SELFIE_OUTCOMES: readonly NiaSelfieOutcome[] = ["matched", "no_match"];
export const NIA_SELFIE_OUTCOME_LABELS: Record<NiaSelfieOutcome, string> = {
  matched: "Matches",
  no_match: "Does not match",
};
