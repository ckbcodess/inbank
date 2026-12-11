"use client";

/**
 * Simulated email for business enrolment (Dev Mode).
 *
 * When a business request is submitted, two emails go out (designer, 2026-12-10): an acknowledgment, carrying the
 * request ID, to the requester with a copy to the company's official email; and the welcome email to the requester
 * alone, because it carries the set-up link. Nothing is really sent in the prototype: `deliverWelcomeEmail` and
 * `deliverAcknowledgmentEmail` drop the messages into a per-browser inbox (localStorage), and the Dev Mode inbox
 * (`/business/register/inbox`) shows them as mail messages. The welcome email's button opens the set-up-password journey.
 *
 * Username is the requester's email address. The mobile number is shown masked, and the verification code is sent to it.
 */

import type { EnrolmentApplication } from "@/lib/corporate-enrolment";
import { maskMobile } from "@/lib/auth-shared";

export type SimulatedEmailKind = "welcome" | "acknowledgment";

export interface SimulatedEmail {
  id: string;
  /** The enrolment reference (the request ID) the email is about. Also the key the set-up link carries. */
  reference: string;
  /** Missing on messages saved before acknowledgments existed: those are welcome emails. */
  kind?: SimulatedEmailKind;
  sentAt: string;
  from: string;
  to: string;
  /** The company's official email, copied on the acknowledgment. Absent when the request has none on file. */
  cc?: string;
  subject: string;
  customerName: string;
  username: string;
  maskedMobile: string;
  lastFour: string;
  setupHref: string;
}

const INBOX_KEY = "nibs-sim-inbox";
const FROM = "GCB Internet Banking <internetbanking@gcb.com.gh>";
const WELCOME_SUBJECT = "Welcome to GCB Internet Banking | Complete Your Profile Setup";

/** Last four digits of a phone number (the digits only, so spaces and the country code don't count). */
function lastFourDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(-4);
}

/** The welcome email for an application. Pure: the same request always gives the same message. */
export function welcomeEmailFor(app: EnrolmentApplication, sentAt = new Date().toISOString()): SimulatedEmail {
  const { applicant } = app;
  return {
    id: `${app.reference}-welcome`,
    reference: app.reference,
    kind: "welcome",
    sentAt,
    from: FROM,
    to: applicant.email,
    subject: WELCOME_SUBJECT,
    customerName: applicant.name,
    username: applicant.email,
    maskedMobile: maskMobile(applicant.mobile),
    lastFour: lastFourDigits(applicant.mobile),
    setupHref: `/business/register/set-up-password?ref=${encodeURIComponent(app.reference)}`,
  };
}

/** The acknowledgment for an application: the request ID and what happens next. Pure, like the welcome email. */
export function acknowledgmentEmailFor(app: EnrolmentApplication, sentAt = new Date().toISOString()): SimulatedEmail {
  const { applicant } = app;
  return {
    id: `${app.reference}-ack`,
    reference: app.reference,
    kind: "acknowledgment",
    sentAt,
    from: FROM,
    to: applicant.email,
    cc: app.companyEmail || undefined,
    subject: `We have received your internet banking request ${app.reference}`,
    customerName: applicant.name,
    username: applicant.email,
    maskedMobile: maskMobile(applicant.mobile),
    lastFour: lastFourDigits(applicant.mobile),
    setupHref: "",
  };
}

export function readInbox(): SimulatedEmail[] {
  try {
    const raw = localStorage.getItem(INBOX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SimulatedEmail[]) : [];
  } catch {
    return [];
  }
}

function writeInbox(messages: SimulatedEmail[]) {
  try {
    localStorage.setItem(INBOX_KEY, JSON.stringify(messages));
  } catch {
    // Storage blocked: the email is simply not kept. The request itself is unaffected.
  }
}

/** Puts one message into the simulated inbox, newest first, replacing any earlier copy of the same message. */
function deliver(message: SimulatedEmail): SimulatedEmail {
  const rest = readInbox().filter((m) => m.id !== message.id);
  writeInbox([message, ...rest]);
  return message;
}

/** Puts the welcome email for a submitted request into the simulated inbox, newest first. */
export function deliverWelcomeEmail(app: EnrolmentApplication): SimulatedEmail {
  return deliver(welcomeEmailFor(app));
}

/** Puts the acknowledgment for a submitted request into the simulated inbox, newest first. */
export function deliverAcknowledgmentEmail(app: EnrolmentApplication): SimulatedEmail {
  return deliver(acknowledgmentEmailFor(app));
}

/** Both emails a submitted request sends: the welcome email, then the acknowledgment on top of it. */
export function deliverSubmissionEmails(app: EnrolmentApplication): SimulatedEmail[] {
  return [deliverWelcomeEmail(app), deliverAcknowledgmentEmail(app)];
}

export function clearInbox() {
  writeInbox([]);
}
