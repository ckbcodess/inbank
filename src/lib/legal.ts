/**
 * Legal documents the app asks people to accept, shaped for `LegalDialog` (components/ui/legal-dialog.tsx). Business
 * keeps the bank's corporate text in `components/corporate/onboarding/TermsDialog.tsx`; the personal text lives here.
 */

/** A lettered clause, or (with `sub`) a run of roman-numbered sub-clauses under one letter. */
export type LegalClause = string | { text: string; sub: string[] };

export interface LegalSection {
  heading: string;
  /** Plain paragraphs, shown first. */
  paragraphs?: string[];
  /** A bulleted list, after the paragraphs. */
  list?: string[];
  /** Lettered clauses: a), b), c)… */
  clauses?: LegalClause[];
  /** Paragraphs after the list or clauses. */
  closing?: string[];
}

export interface LegalDocument {
  /** The dialog title. */
  title: string;
  /** The document's own printed heading, shown above the first section. */
  heading?: string;
  sections: LegalSection[];
}

/**
 * GCB Internet Banking (personal) Terms & Conditions, accepted at sign-up and again when the terms change.
 * [ASSUMPTION] A plain-language working version written from what the app does, not the bank's legal text: the bank
 * has supplied only the corporate form (GCB/IBCAF/2014/038). Swap this for the signed-off personal terms and privacy
 * notice when Legal supplies them. It names no fee amounts or retention periods, because the app can't back them.
 */
export const PERSONAL_TERMS: LegalDocument = {
  title: "Terms & Conditions",
  heading: "GCB Internet Banking Terms & Conditions",
  sections: [
    {
      heading: "1. About These Terms",
      paragraphs: [
        "These terms cover your use of GCB Internet Banking, on the web and in the app, provided by GCB Bank PLC (“the Bank”, “we”). They sit alongside the terms of each account and product you hold with us. Where the two differ on a product, that product’s terms apply.",
      ],
    },
    {
      heading: "2. Signing Up and Confirming Who You Are",
      clauses: [
        "To sign up, you give us your Ghana Card number and a selfie. We check them with the National Identification Authority (NIA) to confirm you are the card’s holder.",
        "If you already bank with us, we match your Ghana Card to your accounts. If you don’t, we open an account or wallet in your name once your identity is confirmed.",
        "The details you give us must be true, current and your own. Tell us when they change.",
      ],
    },
    {
      heading: "3. Keeping Your Access Safe",
      clauses: [
        "You log in with your password, and on a new device we also confirm it is you with a one-time code sent to your registered mobile number.",
        "You can choose to remember a device so that logging in there takes fewer steps. Only remember devices that are yours.",
        "Keep your password, PIN and one-time codes to yourself. GCB staff will never ask for them, by phone, message or email.",
        "If you think someone else knows them, or a remembered device is lost or stolen, change your password and contact us straight away. We will block access until you are safe again.",
      ],
    },
    {
      heading: "4. Payments and Instructions",
      clauses: [
        "Every payment, including scheduled and repeating ones and standing orders, is authorised with a one-time code. Before you enter it, we show you the amount, who it goes to and the account it leaves from.",
        "Where we can, we show you the recipient’s name before you pay. Check it: once a payment is authorised it usually cannot be reversed.",
        "A payment you authorise is your instruction to us, and we act on it as given.",
        "Limits apply to how much you can send. We show them where they apply.",
        "If a payment goes wrong or you don’t recognise one, tell us as soon as you can and we will look into it with you.",
      ],
    },
    {
      heading: "5. Fees",
      paragraphs: [
        "Some services carry a fee set out in the Bank’s published tariff. We show the fee before you confirm, and take it from the account you pay from.",
      ],
    },
    {
      heading: "6. When the Service Is Unavailable",
      paragraphs: [
        "We keep the service running as much as we can, but it may be unavailable during maintenance or for reasons outside our control. We will tell you in advance when we can.",
      ],
    },
    {
      heading: "7. Your Information",
      paragraphs: [
        "We handle your personal information under the Data Protection Act, 2012 (Act 843).",
      ],
      list: [
        "What we collect: your Ghana Card details and selfie, mobile number, email address, the devices you use, and the payments you make.",
        "Why: to confirm who you are, keep your accounts safe, carry out your instructions and meet our legal duties, including preventing fraud and money laundering.",
        "Who we share it with: the NIA to confirm your identity, the payment networks that carry your payments, and regulators and law enforcement when the law requires it. We do not sell it.",
        "How long: only as long as the law and your relationship with us require.",
        "Your rights: you can ask to see the information we hold about you and to correct anything that is wrong.",
      ],
    },
    {
      heading: "8. Changes to These Terms",
      paragraphs: [
        "When we change these terms, we tell you what changed before it applies, and ask you to accept the new terms the next time you log in.",
      ],
    },
    {
      heading: "9. Ending the Service",
      paragraphs: [
        "You can stop using GCB Internet Banking at any time by contacting us; your accounts stay open. We may suspend access to protect you or the Bank, and will tell you why unless the law prevents it.",
      ],
    },
    {
      heading: "10. Governing Law",
      paragraphs: [
        "These terms are governed by the laws of Ghana. If you have a complaint, contact us first; we will try to resolve it with you before either of us goes further.",
      ],
    },
  ],
};
