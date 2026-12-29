"use client";

import DashboardColorSync from "@/components/dashboard/DashboardColorSync";

/**
 * Customer application chrome — section 12.4. Both the personal layout (`(customer)`) and the business
 * layout (`/business`) render it; which navigation it shows follows the active relationship
 * (`getNavigation`), and the guard below keeps each relationship on its own surface.
 *
 * Floating-card layout carried over from the Halepulse dashboard. It shares no navigation chrome
 * with the Admin Portal shell (section 12.1).
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import TopHeader from "./TopHeader";
import { AppSplash } from "./AppSplash";
import {
  SPLASH_MAX_MS,
  SPLASH_MIN_MS,
  isAppBooted,
  markAppBooted,
  splashWorkSettled,
} from "@/lib/app-splash";
import { useSession, useSessionHydrated } from "@/lib/session-store";
import { useFxStore } from "@/lib/fx-presentation-store";
import { useSettingsModal } from "@/lib/settings-modal";
import { isBusinessProfile } from "@/lib/profile";
import { getNavigation, useNavigationVersion } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import NewDeviceNotice from "@/components/auth/NewDeviceNotice";
import { BottomNav } from "./BottomNav";
import { MoreSheet } from "./MoreSheet";
import { PullToRefresh } from "./PullToRefresh";

const FxQuickModal = dynamic(
  () => import("@/components/fx/FxQuickModal").then((m) => m.FxQuickModal),
  { ssr: false },
);
const SettingsDialog = dynamic(() => import("@/components/settings/SettingsDialog"), { ssr: false });

function LazyFxQuickModal() {
  const isOpen = useFxStore((s) => s.isOpen);
  const [mounted, setMounted] = useState(isOpen);
  useEffect(() => {
    if (isOpen) setMounted(true);
  }, [isOpen]);
  return mounted ? <FxQuickModal /> : null;
}

function LazySettingsDialog() {
  const { open } = useSettingsModal();
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);
  return mounted ? <SettingsDialog /> : null;
}

const COLLAPSE_KEY = "nibs-sidebar-collapsed";

export default function CustomerShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const actor = useSession((s) => s.actor);
  const activeProfile = useSession((s) => s.activeProfile);
  const mfaVerified = useSession((s) => s.mfaVerified);
  const selectProfile = useSession((s) => s.selectProfile);
  const signOut = useSession((s) => s.signOut);
  // NOTE: the shell deliberately does NOT subscribe to amount visibility. It
  // renders no amounts, and subscribing re-rendered the whole shell — sidebar
  // and header included — on every toggle of the hide-amounts button. TopHeader
  // subscribes on its own for the eye icon.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const hydrated = useSessionHydrated();
  const ready = hydrated && !!actor && mfaVerified && !!activeProfile && actor.shell !== "admin";

  // First-load splash (see lib/app-splash): up from the first paint until the
  // session is ready and the screen's fonts and key images have settled —
  // within SPLASH_MIN_MS..SPLASH_MAX_MS — then it fades out over the app.
  const [splash, setSplash] = useState<"on" | "leaving" | "off">(() => (isAppBooted() ? "off" : "on"));
  const splashStart = useRef(0);
  useEffect(() => {
    splashStart.current = performance.now();
  }, []);
  useEffect(() => {
    if (splash !== "on" || !ready) return;
    let done = false;
    const elapsed = () => performance.now() - splashStart.current;
    const reveal = () => {
      if (done) return;
      done = true;
      markAppBooted();
      setSplash("leaving");
    };
    const cap = window.setTimeout(reveal, Math.max(0, SPLASH_MAX_MS - elapsed()));
    splashWorkSettled().then(() => window.setTimeout(reveal, Math.max(0, SPLASH_MIN_MS - elapsed())));
    return () => {
      done = true;
      window.clearTimeout(cap);
    };
  }, [splash, ready]);
  useEffect(() => {
    if (splash !== "leaving") return;
    const t = window.setTimeout(() => setSplash("off"), 320);
    return () => window.clearTimeout(t);
  }, [splash]);

  useEffect(() => {
    if (localStorage.getItem(COLLAPSE_KEY) === "true") setCollapsed(true);
  }, []);

  useEffect(() => {
    setSidebarOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  // Route guard: an unauthenticated or half-authenticated visitor never sees
  // the shell. Internal staff are bounced to their own shell (section 12.1).
  // Switching to a relationship that lacks permission for the active route redirects to /overview.
  // Each relationship signs in through its own door; remember which one this session used so logging out
  // (which clears the profile first) and an expired session both send the person back to it.
  const businessDoor = useRef(false);
  if (activeProfile) businessDoor.current = isBusinessProfile(activeProfile);
  const loginPath = businessDoor.current || pathname.startsWith("/business") ? "/login?type=business" : "/login";

  useEffect(() => {
    if (!hydrated) return;
    if (!actor) router.replace(loginPath);
    else if (!mfaVerified) router.replace("/login/verify-device");
    else if (actor.shell === "admin") router.replace("/admin");
    else if (!activeProfile) {
      if (actor.profiles.length > 0) selectProfile(actor.profiles[0]);
      else router.replace(loginPath);
    }
    // Personal and business banking are separate apps. `/business/*` is business-only, and a business
    // relationship never rests on a personal URL: it goes to its own home.
    else if (activeProfile.kind === "RETAIL" && pathname.startsWith("/business")) router.replace("/overview");
    else if (activeProfile.kind === "CORPORATE" && !pathname.startsWith("/business")) router.replace("/business/overview");
  }, [hydrated, actor, mfaVerified, activeProfile, pathname, router, selectProfile, loginPath]);

  const toggleCollapse = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(COLLAPSE_KEY, String(next));
      return next;
    });
  }, []);

  const handleSignOut = useCallback(() => {
    signOut();
    router.replace(loginPath);
  }, [signOut, router, loginPath]);

  // Rebuild the nav when its counts move (the business Tasks count), not only when the person changes.
  const navVersion = useNavigationVersion();
  const navItems = useMemo(
    () => (actor && activeProfile ? getNavigation(actor, activeProfile) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navVersion intentionally invalidates cached nav counts
    [actor, activeProfile, navVersion],
  );

  // `ready` covers these; restated so TypeScript narrows them below.
  if (!ready || !actor || !activeProfile) {
    return splash === "off" ? null : <AppSplash leaving={false} />;
  }

  return (
    <>
      <DashboardColorSync />
      <div className="shell-backdrop flex h-dvh overflow-hidden">
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-md lg:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>

        <Sidebar
          items={navItems}
          shell="customer"
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-0 transition-[padding] duration-move ease-settle sm:p-2 lg:p-3">
          <div className="shell-card relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border-0 shadow-none transition-[border-radius] duration-move ease-settle sm:rounded-2xl sm:border sm:border-border">
            <TopHeader
              actor={actor}
              onMenuToggle={() => setSidebarOpen((p) => !p)}
              onSignOut={handleSignOut}
            />

            <main
              key={activeProfile.id}
              data-scroll-root
              className="custom-scrollbar scroll-fade-source flex-1 overflow-y-auto pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pt-[calc(3rem+env(safe-area-inset-top))]"
              style={{ scrollbarGutter: "stable" }}
            >
              <div
                key={pathname}
                className={cn(
                  splash !== "off" && "splash-hold",
                  "@container mx-auto w-full px-3 pt-5 pb-[calc(7rem+env(safe-area-inset-bottom))] transition-[padding] duration-move ease-settle sm:px-6 sm:pt-10 sm:pb-12 lg:px-10 lg:pt-10 lg:pb-12 xl:px-10",
                  // The home, Tasks, Business Transactions and the bulk payment flow need the wide page for their tables.
                  pathname === "/overview" || pathname === "/business/overview" || pathname.startsWith("/business/payments/bulk") || pathname === "/business/tasks" || pathname === "/business/transactions"
                    ? "max-w-[1440px]"
                    : "max-w-[960px]",
                )}
              >
                {children}
              </div>
              {/* iOS leaves the layout under the keyboard; this is the room the last field needs to scroll up into. */}
              <div aria-hidden="true" className="shrink-0" style={{ height: "var(--keyboard-inset, 0px)" }} />
              {/* The bottom fade for this scroll area (see `scroll-fade-edge` in globals.css). Not a mask on <main>. */}
              <div aria-hidden="true" className="scroll-fade-edge" />
            </main>
            <PullToRefresh />
            <BottomNav onOpenDrawer={() => setMoreOpen(true)} />
            <MoreSheet
              open={moreOpen}
              onOpenChange={setMoreOpen}
              items={navItems}
              business={isBusinessProfile(activeProfile)}
            />
          </div>
        </div>
      </div>
      {!isBusinessProfile(activeProfile) && <LazyFxQuickModal />}
      <Suspense fallback={null}>
        <LazySettingsDialog />
      </Suspense>
      <NewDeviceNotice />
      {splash !== "off" && <AppSplash leaving={splash === "leaving"} />}
    </>
  );
}
