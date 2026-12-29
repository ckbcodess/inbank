"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
  Gauge,
  Headset,
  Lock,
  LogOut,
  MapPin,
  Palette,
  Pencil,
  Smartphone,
  Sparkles,
  User,
} from "@/components/ui/icons";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SmoothHeight } from "@/components/ui/smooth-height";
import {
  AlertsPane,
  DevicesPane,
  LimitsPane,
  PreferencesPane,
  ProfilePane,
  ReferralPane,
  SecurityPane,
  type SettingsData,
} from "@/components/settings/SettingsPanes";
import { useTranslation } from "@/lib/i18n/LanguageProvider";
import type { Actor, Profile } from "@/lib/roles";
import type { SettingsSection } from "@/lib/settings-modal";
import { toggleDevToolsHidden } from "@/lib/dev-tools-visibility";
import { cn } from "@/lib/utils";

interface ProfileSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actor: Actor;
  activeProfile: Profile | null;
  business: boolean;
  businessRole?: string;
  photo?: string | null;
  initials: string;
  devToolsHidden: boolean;
  previousSignIn: number | null;
  formatLastLogin: (ms: number) => string;
  onRequestLogout: () => void;
}

const GROUP_CARD = "flex flex-col gap-0.5";

const GROUP_LABEL = "px-3 text-caption font-medium text-muted-foreground";

const ROW_CLASS =
  "flex w-full cursor-pointer select-none items-center gap-3 rounded-2xl px-3 py-3 text-left text-body text-foreground transition-colors duration-hover hover:bg-[var(--item-hover)] active:bg-[var(--item-hover)]";

function GroupRow({
  icon: Icon,
  label,
  onClick,
  href,
  destructive = false,
}: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
  href?: string;
  destructive?: boolean;
}) {
  const inner = (
    <>
      <Icon
        size={17}
        aria-hidden="true"
        className={cn("shrink-0", destructive ? "text-destructive-text" : "text-muted-foreground")}
      />
      <span className={cn("min-w-0 flex-1 truncate", destructive && "font-medium text-destructive-text")}>
        {label}
      </span>
      <ChevronRight
        size={16}
        aria-hidden="true"
        className={cn("shrink-0", destructive ? "text-destructive-text/70" : "text-muted-foreground")}
      />
    </>
  );

  if (href) {
    return (
      <Link href={href} onClick={onClick} className={ROW_CLASS}>
        {inner}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(ROW_CLASS, destructive && "hover:bg-destructive/10 active:bg-destructive/10")}
    >
      {inner}
    </button>
  );
}

export function ProfileSheet({
  open,
  onOpenChange,
  actor,
  activeProfile,
  business,
  businessRole,
  photo,
  initials,
  devToolsHidden,
  previousSignIn,
  formatLastLogin,
  onRequestLogout,
}: ProfileSheetProps) {
  const { t } = useTranslation();
  const [section, setSection] = useState<SettingsSection | null>(null);
  const [changes, setChanges] = useState<Partial<SettingsData>>({});

  const data: SettingsData = {
    mobile: actor.phone,
    email: actor.email,
    smsAlerts: true,
    emailReceipts: true,
    eStatements: true,
    referralAlerts: true,
    timeout: "15",
    ...changes,
  };
  const update = (patch: Partial<SettingsData>) => setChanges((prev) => ({ ...prev, ...patch }));

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setSection(null);
    }
  };

  const close = () => handleOpenChange(false);

  const openSection = (next: SettingsSection) => {
    setSection(next);
  };

  const backToMenu = () => {
    setSection(null);
  };

  const helpHref = business ? "/business/help" : "/help";
  const locateHref = business ? "/business/locate-us" : "/locate-us";

  const paneProps = { data, update, business, onBackToMenu: backToMenu };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="max-h-[90dvh] overflow-hidden pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] pt-4 md:hidden"
      >
        <div className="scroll-fade max-h-[calc(90dvh-2.5rem)] overflow-y-auto no-scrollbar">
          <SmoothHeight>
            {section === null ? (
              <div className="flex flex-col">
              <SheetHeader className="items-center px-5 pb-3 pt-5 text-center">
                <button
                  type="button"
                  onClick={() => openSection("profile")}
                  aria-label="Edit profile"
                  className="relative cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-figure font-medium text-primary-foreground">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL from the profile photo store */}
                    {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initials}
                  </div>
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 flex size-6 items-center justify-center rounded-full border-2 border-modal bg-tile text-foreground shadow-xs"
                  >
                    <Pencil size={12} />
                  </span>
                </button>
                <SheetTitle className="mt-2 w-full truncate text-h3 font-medium text-foreground">
                  {actor.name}
                </SheetTitle>
                <p className="w-full truncate text-caption text-muted-foreground">{actor.email}</p>
                {business && activeProfile && (
                  <div className="mt-2 flex w-full max-w-xs items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2 text-left">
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
              </SheetHeader>

              <SheetBody className="gap-5 pb-2">
                {/* Account & Security */}
                <div className={GROUP_CARD}>
                  <GroupRow icon={User} label="Profile" onClick={() => openSection("profile")} />
                  <GroupRow icon={Bell} label="Notifications" onClick={() => openSection("alerts")} />
                  <GroupRow icon={Lock} label="Security" onClick={() => openSection("security")} />
                  <GroupRow icon={Smartphone} label="Trusted Devices" onClick={() => openSection("devices")} />
                  {!business && (
                    <GroupRow icon={Gauge} label="Transaction Limits" onClick={() => openSection("limits")} />
                  )}
                  {!business && (
                    <GroupRow icon={Sparkles} label="Refer a Friend" onClick={() => openSection("referral")} />
                  )}
                </div>

                {/* Preferences */}
                <div className="flex flex-col gap-2">
                  <p className={GROUP_LABEL}>Preferences</p>
                  <div className={GROUP_CARD}>
                    <GroupRow icon={Palette} label="Appearance" onClick={() => openSection("preferences")} />
                    <GroupRow
                      icon={devToolsHidden ? Eye : EyeOff}
                      label={devToolsHidden ? "Show Floating Dev Tools" : "Hide Floating Dev Tools"}
                      onClick={toggleDevToolsHidden}
                    />
                  </div>
                </div>

                {/* Resources */}
                <div className="flex flex-col gap-2">
                  <p className={GROUP_LABEL}>Resources</p>
                  <div className={GROUP_CARD}>
                    <GroupRow icon={Headset} label="Help & Support" href={helpHref} onClick={close} />
                    <GroupRow icon={MapPin} label="Locate Us" href={locateHref} onClick={close} />
                  </div>
                </div>

                {/* Log out */}
                <div className="flex flex-col gap-2">
                  <div className={GROUP_CARD}>
                    <GroupRow
                      icon={LogOut}
                      label={t("header.signOut", "Log out")}
                      destructive
                      onClick={() => {
                        close();
                        onRequestLogout();
                      }}
                    />
                  </div>

                  {previousSignIn && (
                    <p
                      className="pt-1 text-center tabular text-caption text-muted-foreground"
                      suppressHydrationWarning
                    >
                      {t("dashboard.lastLogin", "Last login: {0}", { 0: formatLastLogin(previousSignIn) })}
                    </p>
                  )}
                </div>
              </SheetBody>
              </div>
            ) : (
              <div className="flex flex-col pt-3">
                {section === "profile" && <ProfilePane key="profile" name={actor.name} {...paneProps} />}
                {section === "preferences" && <PreferencesPane key="preferences" {...paneProps} />}
                {section === "security" && <SecurityPane key="security" {...paneProps} />}
                {section === "devices" && <DevicesPane key="devices" {...paneProps} />}
                {section === "alerts" && <AlertsPane key="alerts" {...paneProps} />}
                {section === "limits" && <LimitsPane key="limits" {...paneProps} />}
                {section === "referral" && <ReferralPane key="referral" {...paneProps} />}
              </div>
            )}
          </SmoothHeight>
        </div>
      </SheetContent>
    </Sheet>
  );
}
