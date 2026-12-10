/**
 * Answers a business user looks for most, by topic. Each answer says only what business banking actually does, and
 * links to the business screen where it is done. Copy to be checked by the bank before launch (see WORKING_LOG).
 */

import type { Faq } from "../faqs";

export const BUSINESS_FAQ_TOPICS = ["Payments and Approvals", "Accounts and Statements", "People and Access", "Security and Login"] as const;
export type BusinessFaqTopic = (typeof BUSINESS_FAQ_TOPICS)[number];

export const BUSINESS_FAQS: Faq<BusinessFaqTopic>[] = [
  {
    id: "approval",
    topic: "Payments and Approvals",
    question: "Why has my payment not left the account yet?",
    answer:
      "A payment prepared by an Initiator waits for an Authoriser to approve it. It leaves the account only once it is approved and the one-time code is entered. You can see where it stands, and who it is waiting on, in Tasks.",
    link: { href: "/business/tasks", label: "Go to tasks" },
  },
  {
    id: "returned",
    topic: "Payments and Approvals",
    question: "An Authoriser sent my payment back. What now?",
    answer:
      "The Authoriser's comment says what to change. Open the payment from Tasks, correct it and send it for approval again. Nothing has left the account.",
    link: { href: "/business/tasks", label: "Go to tasks" },
  },
  {
    id: "bulk",
    topic: "Payments and Approvals",
    question: "How do I pay many people at once?",
    answer:
      "Use Bulk Upload. Add your file, check every line in the review, then send it for approval as one payment. Lines with a problem are marked so you can fix them before it goes.",
    link: { href: "/business/payments/bulk", label: "Go to bulk upload" },
  },
  {
    id: "otp",
    topic: "Payments and Approvals",
    question: "Why do I need a code for every payment?",
    answer:
      "Every payment is authorised with a 6-digit code sent by SMS. If the SMS is slow, dial the shortcode shown on the code screen to see it. Never share the code with anyone, including bank staff.",
  },
  {
    id: "arrive",
    topic: "Payments and Approvals",
    question: "A payment shows Successful but the beneficiary has not received it.",
    answer:
      "Payments to GCB accounts and mobile money wallets usually land within minutes. Other banks can take longer. If it still has not arrived, report it from the transaction's receipt and we will trace it with the other bank.",
    link: { href: "/business/transactions", label: "Go to transactions" },
  },
  {
    id: "statement",
    topic: "Accounts and Statements",
    question: "How do I get a statement for my account?",
    answer:
      "Open the account, choose Place a request, then Bank Statement. Pick a period of up to one year and we email the statement to the address you give. It is free.",
    link: { href: "/business/accounts", label: "Go to accounts" },
  },
  {
    id: "balances",
    topic: "Accounts and Statements",
    question: "What is the difference between available and ledger balance?",
    answer:
      "The ledger balance is what the account holds after every posted entry. The available balance is what you can use now, after holds and payments still in progress.",
    link: { href: "/business/accounts", label: "Go to accounts" },
  },
  {
    id: "roles",
    topic: "People and Access",
    question: "What can each role do?",
    answer:
      "A Viewer sees balances, statements and history. An Initiator prepares payments within their limit. An Authoriser approves a payment or sends it back with a comment. A Super Admin can do all of these, and their own payment leaves in one step with the code.",
  },
  {
    id: "add-user",
    topic: "People and Access",
    question: "How do I add a person, or change someone's role or limit?",
    answer:
      "GCB staff set up people, roles, limits and accounts for your company. Contact support with the name and the change you need, and we will confirm it with your company's mandate.",
  },
  {
    id: "forgot",
    topic: "Security and Login",
    question: "I forgot my password. What do I do?",
    answer: "Choose Forgot password on the login screen. We send a code to the phone number on your profile so you can set a new one.",
    link: { href: "/login/forgot-password", label: "Reset your password" },
  },
  {
    id: "scam",
    topic: "Security and Login",
    question: "Someone called asking for my code. Is that the bank?",
    answer:
      "No. GCB never asks for your code, password or PIN, by phone, SMS or email. End the call and report it to us.",
  },
];
