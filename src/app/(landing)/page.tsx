"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoginView } from "@/components/auth/LoginView";
import { markAppBooted } from "@/lib/app-splash";

const FALLBACK_MS = 30000;
const FADE_MS = 500;

export default function SplashEntryPage() {
  const [phase, setPhase] = useState<"on" | "leaving" | "off">("on");
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const querySplashStatus = useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: "nibs-splash-status" },
        window.location.origin,
      );
    } catch {
      // Ignore cross-window messaging errors during mount/unload.
    }
  }, []);

  useEffect(() => {
    let done = false;
    let fadeTimer: number | undefined;
    const go = () => {
      if (done) return;
      done = true;
      markAppBooted();
      setPhase("leaving");
      fadeTimer = window.setTimeout(() => {
        setPhase("off");
        window.history.replaceState(null, "", "/login?type=business");
      }, FADE_MS);
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "nibs-splash-done") go();
    };
    window.addEventListener("message", onMessage);
    querySplashStatus();
    const timer = window.setTimeout(go, FALLBACK_MS);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
      window.clearTimeout(fadeTimer);
    };
  }, [querySplashStatus]);

  return (
    <>
      <LoginView initialType="business" />
      {phase !== "off" && (
        <div
          className={`fixed inset-0 z-[100] h-dvh w-screen overflow-hidden bg-[#F9C632] transition-opacity duration-500 ease-out ${phase === "leaving" ? "pointer-events-none opacity-0" : "opacity-100"}`}
          aria-label="Loading GCB Bank"
        >
          <iframe
            ref={iframeRef}
            src="/splash.html"
            title="GCB Bank"
            className="h-full w-full border-0"
            allow="autoplay"
            onLoad={querySplashStatus}
          />
        </div>
      )}
    </>
  );
}
