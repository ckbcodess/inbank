"use client";

/**
 * Dev Mode inbox for the business requester: the simulated emails the bank sends after a request (see
 * `lib/corporate/mail-inbox.ts`). Laid out like a webmail inbox: a search bar, a folder list, the message list and a
 * reading pane. Reached from the Demo hub's business view. Each message's button starts the set-up-password journey.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Inbox, Mail, Menu, Search, Settings, SlidersHorizontal } from "@/components/ui/icons";
import { clearInbox, deliverAcknowledgmentEmail, deliverWelcomeEmail, readInbox, type SimulatedEmail } from "@/lib/corporate/mail-inbox";
import { CORPORATE_BANKING_TEAM } from "@/lib/corporate-enrolment";
import { getEnrolment } from "@/lib/enrolment-store";

/** The seeded request the demo hub previews: its applicant is a real person in the sample data. */
const SAMPLE_REFERENCE = "ENR-2026-0814";

const SENDER = "GCB Bank PLC";

function formatSent(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** A round sender avatar with the sender's initial, like a mail client. */
function Avatar({ size = "size-10" }: { size?: string }) {
  return (
    <span
      aria-hidden
      className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-muted text-body font-medium text-foreground`}
    >
      G
    </span>
  );
}

/** The acknowledgment: the request ID and what happens next. It has no set-up link. */
function AcknowledgmentBody({ message }: { message: SimulatedEmail }) {
  return (
    <div className="flex flex-col gap-5 px-5 py-6 text-body leading-relaxed text-foreground sm:px-8">
      <p>Dear {message.customerName},</p>
      <p>Thank you for submitting your request for GCB Internet Banking (Corporate). We have received it.</p>

      <section className="flex flex-col gap-2">
        <h3 className="text-h4 font-medium">Your Request</h3>
        <ul className="flex flex-col gap-1 pl-4">
          <li className="list-disc">
            Reference Code: <span className="tabular">{message.reference}</span>
          </li>
        </ul>
      </section>

      <p>
        We will contact you within 48 hours to verify your request. Updates will be sent to this email address and to the
        company&apos;s official email address.
      </p>
      <p>
        Please quote your reference code whenever you contact us. Call <span className="tabular">{CORPORATE_BANKING_TEAM.phone}</span> or
        email {CORPORATE_BANKING_TEAM.email}.
      </p>

      <div className="flex flex-col gap-0.5 pt-2 text-caption text-muted-foreground">
        <span>Thank you for banking with GCB.</span>
        <span>GCB Bank PLC</span>
      </div>
    </div>
  );
}

function EmailBody({ message }: { message: SimulatedEmail }) {
  if (message.kind === "acknowledgment") return <AcknowledgmentBody message={message} />;
  return (
    <div className="flex flex-col gap-5 px-5 py-6 text-body leading-relaxed text-foreground sm:px-8">
      <p>Dear {message.customerName},</p>
      <p>Welcome to GCB Internet Banking!</p>
      <p>We are pleased to inform you that your Internet Banking profile has been successfully created.</p>
      <p>To get started, complete your profile setup by creating your password using the secure link below.</p>

      <section className="flex flex-col gap-2">
        <h3 className="text-h4 font-medium">Your Request</h3>
        <ul className="flex flex-col gap-1 pl-4">
          <li className="list-disc">
            Reference Code: <span className="tabular">{message.reference}</span>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-h4 font-medium">Your Login Details</h3>
        <ul className="flex flex-col gap-1 pl-4">
          <li className="list-disc">
            Username (registered email): <span className="tabular">{message.username}</span>
          </li>
          <li className="list-disc">
            Registered Mobile Number: <span className="tabular">{message.maskedMobile}</span>
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-h4 font-medium">Set Up Your Password</h3>
        <p>
          Click the button below to create your password. A verification code will be sent to {message.maskedMobile} to verify your identity.
        </p>
        <Button size="md" className="w-full sm:w-auto" nativeButton={false} render={<Link href={message.setupHref} />}>
          Set Up Password
        </Button>
      </section>

      <p>Once completed, you can log in using your email address and newly created password.</p>

      <section className="flex flex-col gap-2">
        <h3 className="text-h4 font-medium">Your Security Matters</h3>
        <p>
          Never share your verification code, password or login credentials with anyone, including GCB staff. GCB will never
          ask you to disclose these details.
        </p>
        <p>If you did not expect this profile creation or require assistance, please contact us on 0800 422 422.</p>
      </section>

      <div className="flex flex-col gap-0.5 pt-2 text-caption text-muted-foreground">
        <span>Thank you for banking with GCB.</span>
        <span>GCB Bank PLC</span>
      </div>
    </div>
  );
}

function Reading({ message, onBack }: { message: SimulatedEmail; onBack: () => void }) {
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 border-b border-border px-2 py-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to inbox"
          className="flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft size={18} />
        </button>
      </div>

      <div className="flex flex-col gap-4 border-b border-border px-5 py-5 sm:px-8">
        <h2 className="text-h3 font-medium text-foreground">{message.subject}</h2>
        <div className="flex items-start gap-3">
          <Avatar />
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-body font-medium text-foreground">
                {SENDER} <span className="font-normal text-muted-foreground">&lt;{message.from.match(/<(.+)>/)?.[1] ?? "internetbanking@gcb.com.gh"}&gt;</span>
              </span>
              <span className="text-caption text-muted-foreground">{formatSent(message.sentAt)}</span>
            </div>
            <span className="text-caption text-muted-foreground">to {message.to}</span>
            {message.cc && <span className="text-caption text-muted-foreground">cc {message.cc}</span>}
          </div>
        </div>
      </div>

      {/* The email, then the bank's banner as its footer (designer, 2026-12-10) */}
      <div className="flex flex-col">
        <EmailBody message={message} />
        <div
          role="img"
          aria-label="GCB Bank PLC, Internet Banking"
          className="flex min-h-[90px] items-center justify-between bg-cover bg-center px-5 py-4 text-primary-foreground sm:px-8"
          style={{ backgroundImage: "url(/images/mail-banner.gif)" }}
        >
          <span className="text-h4 font-medium">GCB Bank PLC</span>
          <span className="text-caption">Internet Banking</span>
        </div>
      </div>
    </section>
  );
}

export default function BusinessInboxPage() {
  const [messages, setMessages] = useState<SimulatedEmail[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // The inbox lives in the browser, so it is read after mount.
  useEffect(() => {
    setMessages(readInbox());
    const refreshInbox = (event: StorageEvent) => {
      if (event.key === "nibs-sim-inbox") setMessages(readInbox());
    };
    window.addEventListener("storage", refreshInbox);
    return () => window.removeEventListener("storage", refreshInbox);
  }, []);

  const open = messages.find((m) => m.id === openId) ?? null;
  const shown = messages.filter((m) => {
    const q = query.trim().toLowerCase();
    return q === "" || `${m.subject} ${m.to} ${m.customerName}`.toLowerCase().includes(q);
  });

  function previewSample() {
    const app = getEnrolment(SAMPLE_REFERENCE);
    if (!app) return;
    const email = app.status === "approved" ? deliverWelcomeEmail(app) : deliverAcknowledgmentEmail(app);
    setMessages(readInbox());
    setOpenId(email.id);
  }

  function clearAll() {
    clearInbox();
    setMessages([]);
    setOpenId(null);
  }

  return (
    <div className="flex h-[calc(100dvh-2rem)] min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-background">
      {/* Top bar: menu, wordmark, search */}
      <header className="flex items-center gap-2 px-2 py-2 sm:gap-3 sm:px-3">
        <button
          type="button"
          aria-label="Main menu"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Menu size={18} />
        </button>
        <span className="flex shrink-0 items-center gap-2 pr-2 text-h4 font-medium text-foreground">
          <Mail size={18} className="text-muted-foreground" />
          <span className="hidden sm:inline">Mail</span>
        </span>
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-muted px-4 focus-within:bg-card focus-within:shadow-sm">
          <Search size={16} className="shrink-0 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mail"
            aria-label="Search mail"
            className="min-w-0 flex-1 bg-transparent text-body text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <SlidersHorizontal size={16} className="shrink-0 text-muted-foreground" />
        </label>
        <button
          type="button"
          aria-label="Settings"
          className="hidden size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
        >
          <Settings size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Folder list (hidden on phones; the list fills the width there) */}
        <nav className="hidden w-60 shrink-0 flex-col gap-1 p-3 md:flex">
          <span className="flex h-10 items-center gap-3 rounded-full bg-[var(--active-bg)] px-4 text-body font-medium text-foreground">
            <Inbox size={16} />
            Inbox
            <span className="tabular ml-auto text-caption">{messages.length}</span>
          </span>
          <div className="mt-4 flex flex-col items-start gap-1">
            <Button size="sm" variant="ghost" onClick={previewSample}>
              Preview Sample
            </Button>
            {messages.length > 0 && (
              <Button size="sm" variant="ghost" onClick={clearAll}>
                Clear Inbox
              </Button>
            )}
            <span className="px-2 pt-2 text-caption text-muted-foreground">Dev Mode</span>
          </div>
        </nav>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {open ? (
            // The message sits in a centred column, not edge to edge, and scrolls on its own.
            <div className="flex min-h-0 flex-1 justify-center overflow-y-auto">
              <div className="flex w-full max-w-[760px] flex-col">
                <Reading message={open} onBack={() => setOpenId(null)} />
              </div>
            </div>
          ) : (
            <>
              {/* Toolbar: the mobile-only actions live here, the rest sit in the folder list */}
              <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 md:hidden">
                <Button size="sm" variant="ghost" onClick={previewSample}>
                  Preview Sample
                </Button>
                {messages.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={clearAll}>
                    Clear
                  </Button>
                )}
              </div>

              {messages.length === 0 && (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                  <Inbox size={28} className="text-muted-foreground" />
                  <p className="text-body text-foreground">No emails yet.</p>
                  <p className="max-w-xs text-caption text-muted-foreground">
                    Submit a business request and the welcome email arrives here, or use Preview Sample.
                  </p>
                </div>
              )}

              {messages.length > 0 && shown.length === 0 && (
                <div className="flex flex-1 items-center justify-center p-8 text-caption text-muted-foreground">
                  No mail matches “{query}”.
                </div>
              )}

              {shown.length > 0 && (
                <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  {shown.map((m) => (
                    <li key={m.id} className="border-b border-border/60">
                      <button
                        type="button"
                        onClick={() => setOpenId(m.id)}
                        className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/50 sm:px-4"
                      >
                        <Avatar size="size-9" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="truncate text-body font-medium text-foreground">{SENDER}</span>
                            <span className="tabular shrink-0 text-caption text-muted-foreground">{formatSent(m.sentAt)}</span>
                          </div>
                          <span className="truncate text-body text-foreground">{m.subject}</span>
                          <span className="truncate text-caption text-muted-foreground">
                            Dear {m.customerName}, Welcome to GCB Internet Banking! Complete your profile setup…
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
