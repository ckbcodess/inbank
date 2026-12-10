"use client";

/**
 * Simulated email for business enrolment (Dev Mode).
 *
 * When a business request is submitted, the bank's welcome email goes to the requester. Nothing is really sent in the
 * prototype: `deliverWelcomeEmail` drops the message into a per-browser inbox (localStorage), and the Dev Mode inbox
 * (`/business/register/inbox`) shows it as a mail message. Its button opens the set-up-password journey.
 *
 * Username is the requester's email address. The mobile number is shown masked, and the verification code is sent to it.
 */

import type { EnrolmentApplication } from "@/lib/corporate-enrolment";
import { maskMobile } from "@/lib/auth-shared";

export interface WelcomeEmail {
  id: string;
  /** The enrolment reference the email is about. Also the key the set-up link carries. */
  reference: string;
  sentAt: string;
  from: string;
  to: string;
  subject: string;
  customerName: string;
  username: string;
  maskedMobile: string;
  lastFour: string;
  setupHref: string;
}

const INBOX_KEY = "nibs-sim-inbox";
const FROM = "GCB Internet Banking <internetbanking@gcb.com.gh>";
const SUBJECT = "Welcome to GCB Internet Banking | Complete Your Profile Setup";

/** Last four digits of a phone number (the digits only, so spaces and the country code don't count). */
function lastFourDigits(raw: string): string {
  return raw.replace(/\D/g, "").slice(-4);
}

/** The email for an application. Pure: the same request always gives the same message. */
export function welcomeEmailFor(app: EnrolmentApplication, sentAt = new Date().toISOString()): WelcomeEmail {
  const { applicant } = app;
  return {
    id: `${app.reference}-welcome`,
    reference: app.reference,
    sentAt,
    from: FROM,
    to: applicant.email,
    subject: SUBJECT,
    customerName: applicant.name,
    username: applicant.email,
    maskedMobile: maskMobile(applicant.mobile),
    lastFour: lastFourDigits(applicant.mobile),
    setupHref: `/business/register/set-up-password?ref=${encodeURIComponent(app.reference)}`,
  };
}

export function readInbox(): WelcomeEmail[] {
  try {
    const raw = localStorage.getItem(INBOX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as WelcomeEmail[]) : [];
  } catch {
    return [];
  }
}

function writeInbox(messages: WelcomeEmail[]) {
  try {
    localStorage.setItem(INBOX_KEY, JSON.stringify(messages));
  } catch {
    // Storage blocked: the email is simply not kept. The request itself is unaffected.
  }
}

/** Puts the welcome email for a submitted request into the simulated inbox, newest first. */
export function deliverWelcomeEmail(app: EnrolmentApplication): WelcomeEmail {
  const message = welcomeEmailFor(app);
  const rest = readInbox().filter((m) => m.id !== message.id);
  writeInbox([message, ...rest]);
  return message;
}

export function clearInbox() {
  writeInbox([]);
}
