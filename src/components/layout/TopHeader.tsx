"use client";

import { isBusinessProfile } from "@/lib/profile";
import { useSession } from "@/lib/session-store";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  CircleHelp,
  Eye,
  Globe,
  Headset,
  EyeOff,
  ExternalLink,
  FileText,
  Info,
  Layers,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Monitor,
  Moon,
  Play,
  Settings,
  Sparkles,
  Sun,
  SunMoon,
} from "@/components/ui/icons";
import { useTheme } from "next-themes";
import { useEffect, useState, Suspense } from "react";
import { useDevModePanel } from "@/lib/dev-mode-panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDevState } from "@/components/providers/DevStateProvider";
import { businessDevBadge } from "@/components/corporate/dev/business-dev";
import { companyRoleLabel } from "@/lib/corporate/controls";
import { useCaptureMode } from "@/lib/capture-mode";
import { toggleDevToolsHidden, useDevToolsHidden } from "@/lib/dev-tools-visibility";
import { NotificationsMenu } from "@/components/notifications/NotificationsMenu";
import { BusinessNotificationsMenu } from "@/components/corporate/notifications/BusinessNotificationsMenu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABEL, type Actor } from "@/lib/roles";
import { useDevUserStore, DEMO_USER_CONFIGS } from "@/lib/dev-user-simulation";
import { SimpleTooltip } from "@/components/ui/tooltip";
import HeaderBreadcrumbs from "./HeaderBreadcrumbs";
import { HelpSheet } from "./HelpSheet";
import { ProfileSheet } from "./ProfileSheet";
import { ContactSupportDialog } from "@/components/help/ContactSupportDialog";
import { useTranslation } from "@/lib/i18n/LanguageProvider";
import { switchTheme } from "@/lib/theme-transition";
import { openSettings } from "@/lib/settings-modal";
import { useProductTour } from "@/lib/product-tour";
import { useProfilePhoto } from "@/lib/profile-photo";

interface TopHeaderProps {
  actor: Actor;
  onMenuToggle: () => void;
  onSignOut: () => void;
}

const HELP_ITEM =
  "flex items-center gap-2 py-2 px-2 text-body cursor-pointer rounded-lg text-foreground";

const THEME_CHOICES = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

/** The language picker: a native select, so choosing works inside the menu without closing it or opening a second popup. */
export function LanguageSelect() {
  const { language, setLanguage, languages, t } = useTranslation();
  return (
    <div className="relative">
      <select
        aria-label={t("header.language", "Language")}
        value={language}
        onChange={(e) => setLanguage(e.target.value as typeof language)}
        className="h-8 cursor-pointer appearance-none rounded-lg field-surface border border-transparent bg-field py-0 pl-2 pr-6 text-body text-foreground outline-none transition-colors duration-hover focus-visible:bg-field-focus"
      >
        {languages.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName}
          </option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

/** Three-way theme switch. Sits in a plain div, not a menu item, so choosing doesn't close the menu. */
export function ThemeSegmented() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const active = mounted ? (theme ?? "light") : "light";

  function choose(value: (typeof THEME_CHOICES)[number]["value"]) {
    const target = value === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : value;
    switchTheme(target, () => setTheme(value));
  }

  return (
    <div role="radiogroup" aria-label="Theme" className="flex items-center gap-0.5 rounded-full bg-foreground/5 dark:bg-foreground/8 p-0.5">
      {THEME_CHOICES.map(({ value, label, Icon }) => (
        <SimpleTooltip key={value} content={label} side="top" delay={0}>
          <button
              type="button"
            role="radio"
            aria-checked={active === value}
            aria-label={label}
            onClick={() => choose(value)}
            className={`flex size-7 cursor-pointer items-center justify-center rounded-full transition-colors duration-hover ${
              active === value ? "bg-chip-selected text-chip-selected-foreground shadow-xs dark:bg-background" : "text-chip-foreground hover:text-chip-selected-foreground"
            }`}
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        </SimpleTooltip>
      ))}
    </div>
  );
}

export default function TopHeader({
  actor,
  onMenuToggle,
  onSignOut,
}: TopHeaderProps) {
  const router = useRouter();
  const { devState } = useDevState();
  const captureMode = useCaptureMode();
  const devToolsHidden = useDevToolsHidden();
  const simUserType = useDevUserStore((s) => s.userType);
  const activeProfile = useSession((s) => s.activeProfile);
  const previousSignIn = useSession((s) => s.previousSignIn);
  const business = isBusinessProfile(activeProfile);
  const formatLastLogin = (ms: number) => {
    const d = new Date(ms);
    const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const time = d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
    return `${date}, ${time}`;
  };
  // Business shows who you're acting for and as: the company, with your role under it.
  const businessRole = business ? companyRoleLabel(actor) : undefined;
  // A business is tested as a role, not a personal demo customer.
  const simBadge = business ? businessDevBadge(actor.id) : DEMO_USER_CONFIGS[simUserType]?.badgeLabel || "Dev";
  const { t } = useTranslation();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const devPanelOpen = useDevModePanel((s) => s.open);
  const toggleDevPanel = useDevModePanel((s) => s.toggle);
  const pathname = usePathname();
  const helpBase = business ? "/business/help" : "/help";
  // The tour points at the dashboard, so playing it from another page goes there first.
  const playTour = () => {
    const home = business ? "/business/overview" : "/overview";
    useProductTour.getState().start(business ? "business" : "retail");
    if (pathname !== home) router.push(home);
  };

  const photo = useProfilePhoto(actor.id);
  const initials = actor.name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("");

  const renderAccountMenuContent = (align: "start" | "end") => (
    <DropdownMenuContent align={align} sideOffset={6} className="w-[280px] p-2 rounded-2xl bg-menu/97! dark:bg-menu/92! backdrop-blur-3xl">
      {/* Header: centred avatar, name and email */}
      <div className="flex flex-col items-center gap-3 px-3 pt-4 pb-3 text-center">
        <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-figure font-medium text-primary-foreground">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL from the profile photo store */}
          {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initials}
        </div>
        <div className="flex w-full min-w-0 flex-col items-center gap-0.5">
          <span className="w-full truncate text-h4 font-medium text-foreground tracking-[var(--ls-tight)]">{actor.name}</span>
          <span className="w-full truncate text-caption text-muted-foreground">{actor.email}</span>
        </div>
        {business && activeProfile && (
          <div className="flex w-full items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2 text-left">
            <span className="min-w-0 truncate text-caption font-medium text-foreground" translate="no">
              {activeProfile.name}
            </span>
            {businessRole && (
              <span className="shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-caption text-muted-foreground">
                {businessRole}
              </span>
            )}
          </div>
        )}
      </div>

      <DropdownMenuSeparator className="my-1" />

      {/* Profile, security and alerts are one Settings modal for customers; staff still go to the page. */}
      <DropdownMenuItem
        onClick={() => (actor.shell === "customer" ? openSettings() : router.push("/settings"))}
        className="flex items-center justify-between py-2 px-2 text-body cursor-pointer rounded-lg text-foreground"
      >
        <span className="flex items-center gap-2">
          <Settings size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{t("header.settings", "Settings")}</span>
        </span>
      </DropdownMenuItem>

      {/* Dev Tools Visibility Toggle: shows or hides the floating dev tools in every build (also Ctrl+Shift+D) */}
      <DropdownMenuItem
        onClick={toggleDevToolsHidden}
        className="flex items-center justify-between py-2 px-2 text-body cursor-pointer rounded-lg text-foreground"
      >
        <span className="flex items-center gap-2">
          {devToolsHidden ? (
            <Eye size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <EyeOff size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <span>{devToolsHidden ? "Show floating dev tools" : "Hide floating dev tools"}</span>
        </span>
        <span className="text-caption font-mono text-muted-foreground/70 bg-muted px-2 py-0.5 rounded-sm">Ctrl+Shift+D</span>
      </DropdownMenuItem>

      <DropdownMenuSeparator className="my-1" />

      {/* Theme: Light / Dark / System */}
      <div className="flex items-center justify-between gap-2 px-2 py-2">
        <span className="flex items-center gap-2 text-body text-foreground">
          <SunMoon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{t("header.theme", "Theme")}</span>
        </span>
        <ThemeSegmented />
      </div>

      {/* Language */}
      <div className="flex items-center justify-between gap-2 px-2 py-2">
        <span className="flex items-center gap-2 text-body text-foreground">
          <Globe size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{t("header.language", "Language")}</span>
        </span>
        <LanguageSelect />
      </div>

      <DropdownMenuSeparator className="my-1" />

      <DropdownMenuItem
        variant="destructive"
        onClick={() => setLogoutOpen(true)}
        className="flex items-center justify-between py-2 px-2 text-body cursor-pointer rounded-lg transition-colors"
      >
        <span className="flex items-center gap-2">
          <LogOut size={16} className="shrink-0" aria-hidden="true" />
          <span>{t("header.signOut", "Log out")}</span>
        </span>
      </DropdownMenuItem>

      {previousSignIn && (
        <>
          <DropdownMenuSeparator className="my-1" />
          <p
            className="px-2 py-1 text-center tabular text-caption text-muted-foreground"
            suppressHydrationWarning
          >
            {t("dashboard.lastLogin", "Last login: {0}", { 0: formatLastLogin(previousSignIn) })}
          </p>
        </>
      )}
    </DropdownMenuContent>
  );

  return (
    <header className="absolute inset-x-0 top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] select-none items-center justify-between gap-3 border-b border-border/60 bg-[var(--shell-header)] px-3 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 sm:px-5 lg:h-[calc(3rem+env(safe-area-inset-top))] lg:px-6">
      <div className="flex min-w-0 items-center gap-2">
        {actor.shell === "admin" ? (
          <Button variant="ghost" size="icon-sm" onClick={onMenuToggle} className="lg:hidden shrink-0" aria-label="Open menu">
            <Menu size={17} />
          </Button>
        ) : (
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="hover-surface flex size-8 shrink-0 items-center justify-center rounded-full outline-none cursor-pointer md:hidden"
            aria-label="Account menu"
            data-product-tour="profile"
          >
            <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-caption font-medium text-primary-foreground">
              {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL from the profile photo store */}
              {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initials}
            </span>
          </button>
        )}
        <Suspense fallback={null}><HeaderBreadcrumbs /></Suspense>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2">
        {/* Dev Mode button: opens the side panel. Hidden in capture mode so it stays out of Figma captures */}
        {!captureMode && !devToolsHidden && (
          <button
            type="button"
            onClick={toggleDevPanel}
            aria-expanded={devPanelOpen}
            aria-controls="dev-mode-panel"
            className="h-7 gap-2 rounded-lg border border-dashed border-warning/50 bg-warning/10 px-2 text-warning-text hover:bg-warning/20 hover:text-warning-text dark:hover:text-warning-text text-caption font-medium transition-colors flex items-center outline-none cursor-pointer whitespace-nowrap shrink-0"
          >
            <Layers size={13} className="shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">Dev Mode</span>
            <span className="rounded-sm bg-warning/20 px-1 py-0.5 text-caption shrink-0 font-medium">
              {simBadge}
            </span>
            {devState?.section && (
              <span className="rounded-sm bg-warning/20 px-1 py-0.5 text-caption shrink-0 hidden md:inline">
                {devState.section}
              </span>
            )}
          </button>
        )}

        {/* Global FX Header Ticker */}

        {/* Help & Support. Bottom sheet on mobile, dropdown on desktop. */}
        {actor.shell === "customer" && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 md:hidden"
              onClick={() => setHelpOpen(true)}
              aria-label={t("header.help", "Help & Support")}
            >
              <CircleHelp size={16} />
            </Button>
            <div className="hidden md:block">
              <DropdownMenu>
                <SimpleTooltip content={t("header.help", "Help & Support")} side="bottom">
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" size="icon-sm" className="shrink-0" />}
                    aria-label={t("header.help", "Help & Support")}
                  >
                    <CircleHelp size={16} />
                  </DropdownMenuTrigger>
                </SimpleTooltip>
                <DropdownMenuContent align="end" sideOffset={6} className="w-[220px] p-2 rounded-2xl">
                  {!business && (
                    // There is no release-notes screen yet, so this goes nowhere until one exists.
                    <DropdownMenuItem className={HELP_ITEM}>
                      <Sparkles size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span>{t("header.whatsNew", "What is new?")}</span>
                    </DropdownMenuItem>
                  )}
                  {/* Replays the tour on purpose. The automatic start happens once per person (lib/product-tour.ts). */}
                  <DropdownMenuItem onClick={playTour} className={HELP_ITEM}>
                    <Play size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.playTour", "Play tour guide")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href={business ? "/business/locate-us" : "/locate-us"} />} className={HELP_ITEM}>
                    <MapPin size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.locateUs", "Locate us")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setContactOpen(true)} className={HELP_ITEM}>
                    <Headset size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.contactSupport", "Contact support")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href={helpBase} />} className={HELP_ITEM}>
                    <CircleHelp size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.faqs", "FAQs")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem
                    render={<a href="https://www.gcbbank.com.gh/privacy-policy" target="_blank" rel="noopener noreferrer" />}
                    className={`${HELP_ITEM} group`}
                  >
                    <Info size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.privacyPolicy", "Privacy policy")}</span>
                    <ExternalLink size={14} className="ml-auto shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100" aria-hidden="true" />
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    render={<a href="https://www.gcbbank.com.gh" target="_blank" rel="noopener noreferrer" />}
                    className={`${HELP_ITEM} group`}
                  >
                    <FileText size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.terms", "Terms of service")}</span>
                    <ExternalLink size={14} className="ml-auto shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100" aria-hidden="true" />
                  </DropdownMenuItem>
                  {/* Lands on Reported Issues with the form open, so the new case shows where it will be tracked. */}
                  <DropdownMenuItem render={<Link href={`${helpBase}/issues?new=1`} />} className={HELP_ITEM}>
                    <MessageSquareWarning size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{t("header.reportIssue", "Report an issue")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <HelpSheet
              open={helpOpen}
              onOpenChange={setHelpOpen}
              business={business}
              onPlayTour={playTour}
              onContactSupport={() => setContactOpen(true)}
            />
          </>
        )}

        {actor.shell === "customer" && <ContactSupportDialog open={contactOpen} onOpenChange={setContactOpen} />}

        {/* FR-22 — notifications open in a panel under the bell, with a dedicated full-page inbox */}
        {actor.shell === "customer" && (business ? <BusinessNotificationsMenu /> : <NotificationsMenu />)}

        <div className={actor.shell === "customer" ? "hidden md:block" : undefined}>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="hover-surface flex shrink-0 items-center gap-2 rounded-lg px-2 py-1 outline-none cursor-pointer"
              aria-label="Account menu"
              data-product-tour="profile"
            >
              <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-caption font-medium text-primary-foreground">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL from the profile photo store */}
                {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initials}
              </span>
              {/* Customers get the avatar alone (the name is in the menu and the greeting, and a full name
                  pinned to every page leaks on shared screens). Staff need to see who and in what role, and a
                  business user which company they're acting for and as what. */}
              {business && activeProfile && (
                <span className="hidden min-w-0 text-left leading-tight sm:block">
                  <span className="block max-w-48 truncate text-caption font-medium text-foreground" translate="no">
                    {activeProfile.name}
                  </span>
                  {businessRole && (
                    <span className="block truncate text-caption text-muted-foreground">{businessRole}</span>
                  )}
                </span>
              )}
              {/* The name reads as a label, so the arrow says it opens a menu */}
              {business && activeProfile && (
                <ChevronDown size={15} aria-hidden="true" className="hidden shrink-0 text-muted-foreground sm:block" />
              )}
              {actor.shell === "admin" && (
                <span className="hidden text-left leading-tight sm:block whitespace-nowrap">
                  <span className="block text-body font-medium text-foreground whitespace-nowrap">{actor.name}</span>
                  <span className="block text-caption text-muted-foreground whitespace-nowrap">{ROLE_LABEL[actor.role]}</span>
                </span>
              )}
            </DropdownMenuTrigger>
            {renderAccountMenuContent("end")}
          </DropdownMenu>
        </div>
      </div>

      {actor.shell === "customer" && (
        <ProfileSheet
          open={profileOpen}
          onOpenChange={setProfileOpen}
          actor={actor}
          activeProfile={activeProfile}
          business={business}
          businessRole={businessRole}
          photo={photo}
          initials={initials}
          devToolsHidden={devToolsHidden}
          previousSignIn={previousSignIn}
          formatLastLogin={formatLastLogin}
          onRequestLogout={() => setLogoutOpen(true)}
        />
      )}

      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t("header.signOutConfirmTitle", "Log out?")}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <p className="text-body leading-relaxed text-muted-foreground">
              {t("header.signOutConfirmBody", "You can log in again anytime to access your accounts.")}
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setLogoutOpen(false)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setLogoutOpen(false);
                onSignOut();
              }}
            >
              {t("header.signOut", "Log out")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
