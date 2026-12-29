"use client";

import Link from "next/link";
import {
  ChevronRight,
  CircleHelp,
  ExternalLink,
  FileText,
  Headset,
  Info,
  MapPin,
  MessageSquareWarning,
  Play,
  Sparkles,
} from "@/components/ui/icons";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useTranslation } from "@/lib/i18n/LanguageProvider";

interface HelpSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  business: boolean;
  onPlayTour: () => void;
  onContactSupport: () => void;
}

const ROW_CLASS =
  "-mx-3 flex w-[calc(100%+1.5rem)] cursor-pointer select-none items-center gap-3 rounded-2xl px-3 py-3 text-left text-body text-foreground transition-colors duration-hover hover:bg-[var(--item-hover)] active:bg-[var(--item-hover)]";

export function HelpSheet({
  open,
  onOpenChange,
  business,
  onPlayTour,
  onContactSupport,
}: HelpSheetProps) {
  const { t } = useTranslation();
  const helpBase = business ? "/business/help" : "/help";
  const locateHref = business ? "/business/locate-us" : "/locate-us";
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] pt-4 md:hidden"
      >
        <SheetHeader className="pr-5 pt-4">
          <SheetTitle>{t("header.help", "Help & Support")}</SheetTitle>
        </SheetHeader>

        <SheetBody className="gap-1 pb-2">
          {!business && (
            <button type="button" onClick={close} className={ROW_CLASS}>
              <Sparkles size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{t("header.whatsNew", "What is new?")}</span>
              <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              close();
              onPlayTour();
            }}
            className={ROW_CLASS}
          >
            <Play size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.playTour", "Play tour guide")}</span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </button>
          <Link href={locateHref} onClick={close} className={ROW_CLASS}>
            <MapPin size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.locateUs", "Locate us")}</span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </Link>
          <button
            type="button"
            onClick={() => {
              close();
              onContactSupport();
            }}
            className={ROW_CLASS}
          >
            <Headset size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.contactSupport", "Contact support")}</span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </button>
          <Link href={helpBase} onClick={close} className={ROW_CLASS}>
            <CircleHelp size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.faqs", "FAQs")}</span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </Link>
          <Link href={`${helpBase}/issues?new=1`} onClick={close} className={ROW_CLASS}>
            <MessageSquareWarning size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.reportIssue", "Report an issue")}</span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </Link>

          <div className="my-2 border-t border-border/60" />

          <a
            href="https://www.gcbbank.com.gh/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
            className={ROW_CLASS}
          >
            <Info size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.privacyPolicy", "Privacy policy")}</span>
            <ExternalLink size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </a>
          <a
            href="https://www.gcbbank.com.gh"
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
            className={ROW_CLASS}
          >
            <FileText size={17} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{t("header.terms", "Terms of service")}</span>
            <ExternalLink size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </a>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
