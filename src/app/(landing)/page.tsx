"use client";

import { useEffect, useState } from "react";
import { LoginView } from "@/components/auth/LoginView";
import { markAppBooted } from "@/lib/app-splash";

const FALLBACK_MS = 30000;
const FADE_MS = 500;

export default function SplashEntryPage() {
  const [phase, setPhase] = useState<"on" | "leaving" | "off">("on");

  useEffect(() => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      markAppBooted();
      setPhase("leaving");
      window.setTimeout(() => {
        setPhase("off");
        window.history.replaceState(null, "", "/login?type=business");
      }, FADE_MS);
    };

    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "nibs-splash-done") go();
    };
    window.addEventListener("message", onMessage);
    const timer = window.setTimeout(go, FALLBACK_MS);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <LoginView initialType="business" />
      {phase !== "off" && (
        <div
          className={`fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[#F9C632] transition-opacity duration-500 ease-out ${phase === "leaving" ? "pointer-events-none opacity-0" : "opacity-100"}`}
          aria-label="Loading GCB Bank"
        >
          <iframe
            src="/splash.html"
            title="GCB Bank"
            className="h-full w-full border-0"
            allow="autoplay"
          />
        </div>
      )}
    </>
  );
}
