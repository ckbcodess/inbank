"use client";

/**
 * Dev Mode inbox for the business requester: the simulated emails the bank sends after a request (see
 * `lib/corporate/mail-inbox.ts`). Reached from the Demo hub's business view. Each message opens as an email; its
 * button starts the set-up-password journey.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Mail } from "@/components/ui/icons";
import { clearInbox, deliverWelcomeEmail, readInbox, type WelcomeEmail } from "@/lib/corporate/mail-inbox";
import { getEnrolment } from "@/lib/enrolment-store";

/** The seeded request the demo hub previews: its applicant is a real person in the sample data. */
const SAMPLE_REFERENCE = "ENR-2026-0814";

function formatSent(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function EmailView({ message }: { message: WelcomeEmail }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
      {/* Banner header */}
      <div className="flex items-center justify-between bg-primary px-5 py-4 text-primary-foreground">
        <span className="text-h4 font-medium">GCB Bank PLC</span>
        <span className="text-caption">Internet Banking</span>
      </div>

      <div className="flex flex-col gap-5 p-5 text-body leading-relaxed text-foreground">
        <div className="flex flex-col gap-1 border-b border-border pb-4 text-caption text-muted-foreground">
          <span>From: {message.from}</span>
          <span>To: {message.to}</span>
          <span>{formatSent(message.sentAt)}</span>
          <span className="pt-2 text-h4 font-medium text-foreground">{message.subject}</span>
        </div>

        <p>Dear {message.customerName},</p>
        <p>Welcome to GCB Internet Banking!</p>
        <p>
          We are pleased to inform you that your Internet Banking profile has been successfully created.
        </p>
        <p>
          To get started, complete your profile setup by creating your password using the secure link below.
        </p>

        <section className="flex flex-col gap-2">
          <h3 className="text-h4 font-medium">Your Login Details</h3>
          <ul className="flex flex-col gap-1 pl-4">
            <li className="list-disc">
              Username: <span className="tabular">{message.username}</span>
            </li>
            <li className="list-disc">
              Registered Mobile Number: <span className="tabular">{message.maskedMobile}</span>
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-h4 font-medium">Set Up Your Password</h3>
          <p>
            Click the button below to create your password. A verification code will be sent to your registered mobile
            number ending in <span className="tabular">{message.lastFour}</span> to verify your identity.
          </p>
          <Button size="md" className="w-full sm:w-auto" nativeButton={false} render={<Link href={message.setupHref} />}>
            Set Up Password
          </Button>
        </section>

        <p>Once completed, you can log in using your email address and newly created password.</p>

        <section className="flex flex-col gap-2">
          <h3 className="text-h4 font-medium">Your Security Matters</h3>
          <p>
            Never share your verification code, password or login credentials with anyone, including GCB staff. GCB will
            never ask you to disclose these details.
          </p>
          <p>If you did not expect this profile creation or require assistance, please contact us on 0800 422 422.</p>
        </section>

        <div className="flex flex-col gap-0.5 pt-2 text-caption text-muted-foreground">
          <span>Thank you for banking with GCB.</span>
          <span>GCB Bank PLC</span>
        </div>
      </div>
    </article>
  );
}

export default function BusinessInboxPage() {
  const [messages, setMessages] = useState<WelcomeEmail[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  // The inbox lives in the browser, so it is read after mount.
  useEffect(() => {
    setMessages(readInbox());
  }, []);

  const open = messages.find((m) => m.id === openId) ?? null;

  function previewSample() {
    const app = getEnrolment(SAMPLE_REFERENCE);
    if (!app) return;
    const message = deliverWelcomeEmail(app);
    setMessages(readInbox());
    setOpenId(message.id);
  }

  function clearAll() {
    clearInbox();
    setMessages([]);
    setOpenId(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-3 py-6 sm:px-0">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-h2">Simulated Inbox</h1>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={previewSample}>
            Preview Sample
          </Button>
          {messages.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clearAll}>
              Clear
            </Button>
          )}
        </div>
      </div>

      {messages.length === 0 && (
        <div className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-border p-5">
          <Mail size={18} className="text-muted-foreground" />
          <p className="text-body text-foreground">No emails yet.</p>
          <p className="text-caption text-muted-foreground">
            Submit a business request and the welcome email arrives here, or use Preview Sample.
          </p>
        </div>
      )}

      {messages.length > 0 && !open && (
        <ul className="flex flex-col rounded-2xl border border-border bg-card p-2">
          {messages.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => setOpenId(m.id)}
                className="flex w-full flex-col gap-0.5 rounded-xl px-3 py-3 text-left transition-colors hover:bg-muted/50"
              >
                <span className="text-body font-medium text-foreground">{m.subject}</span>
                <span className="text-caption text-muted-foreground">
                  {m.from} · {formatSent(m.sentAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setOpenId(null)}
            className="self-start text-caption text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Back to inbox
          </button>
          <EmailView message={open} />
        </div>
      )}
    </div>
  );
}
