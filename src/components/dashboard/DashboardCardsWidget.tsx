import { NetworkLogo } from "@/components/cards/NetworkLogo";
import { useState } from "react";
import Link from "next/link";
import { Lock, Smartphone, Globe, ChevronRight } from "@/components/ui/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FluidHoverList } from "@/components/ui/fluid-hover";

interface CardItem {
  id: string;
  type: "Debit" | "Virtual" | "Corporate";
  maskedNumber: string;
  frozen: boolean;
  network: "VISA" | "MASTERCARD";
  gradient: string;
  limit: number;
  onlineEnabled: boolean;
  intlEnabled: boolean;
  contactlessEnabled: boolean;
}

export function DashboardCardsWidget() {
  const [cards, setCards] = useState<CardItem[]>([
    {
      id: "card-debit",
      type: "Debit",
      maskedNumber: "∗∗∗∗ 9102",
      frozen: false,
      network: "VISA",
      gradient: "linear-gradient(135deg, rgb(0, 153, 102) 0%, rgb(0, 150, 137) 50%, rgb(0, 117, 149) 100%)",
      limit: 15000,
      onlineEnabled: true,
      intlEnabled: true,
      contactlessEnabled: true,
    },
    {
      id: "card-virtual",
      type: "Virtual",
      maskedNumber: "∗∗∗∗ 4419",
      frozen: false,
      network: "MASTERCARD",
      gradient: "linear-gradient(135deg, rgb(29, 41, 61) 0%, rgb(24, 24, 27) 50%, rgb(15, 23, 43) 100%)",
      limit: 5000,
      onlineEnabled: true,
      intlEnabled: false,
      contactlessEnabled: true,
    },
    {
      id: "card-travel",
      type: "Corporate",
      maskedNumber: "∗∗∗∗ 8831",
      frozen: false,
      network: "VISA",
      gradient: "linear-gradient(135deg, rgb(180, 83, 9) 0%, rgb(120, 53, 15) 50%, rgb(67, 20, 7) 100%)",
      limit: 25000,
      onlineEnabled: true,
      intlEnabled: true,
      contactlessEnabled: false,
    },
  ]);

  const [managingCard, setManagingCard] = useState<CardItem | null>(null);

  const toggleFreeze = (cardId: string) => {
    setCards((prev) =>
      prev.map((c) => {
        if (c.id === cardId) {
          const nextState = !c.frozen;
          toast(nextState ? `${c.type} card blocked` : `${c.type} card unblocked`, {
            description: nextState ? "Online and POS transactions are temporarily blocked." : "Card is now active.",
          });
          return { ...c, frozen: nextState };
        }
        return c;
      })
    );
  };

  const handleToggleCardSetting = (setting: "onlineEnabled" | "intlEnabled" | "contactlessEnabled") => {
    if (!managingCard) return;
    const nextVal = !managingCard[setting];
    const updated = { ...managingCard, [setting]: nextVal };
    setManagingCard(updated);
    setCards((prev) => prev.map((c) => (c.id === managingCard.id ? updated : c)));
    toast.success(`Card security settings updated`);
  };

  return (
    <>
      <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-xs transition-colors">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-h4 font-medium text-foreground">Cards</h2>
          <Link
            href="/cards"
            className="inline-flex items-center gap-1 text-caption font-medium text-muted-foreground hover:text-foreground transition-colors transition-transform"
          >
            <span>View all</span>
            <ChevronRight size={13} />
          </Link>
        </div>

        {/* Cards List */}
        <FluidHoverList as="div" className="my-auto flex flex-col divide-y divide-border/50 py-1">
          {cards.map((card) => (
            <div
              key={card.id}
              className="flex items-center justify-between py-2 px-2 -mx-2 rounded-xl first:pt-2 last:pb-2"
            >
              {/* Left: Mini Card Graphic & Info */}
              <div
                data-ripple="true"
                className="relative overflow-hidden flex items-center gap-3 cursor-pointer group rounded-lg p-2 -m-2 transition-colors"
                onClick={() => setManagingCard(card)}
              >
                {/* Mini Card Graphic */}
                <div
                  className="relative flex h-[38px] w-[60px] shrink-0 flex-col justify-between overflow-hidden rounded-lg p-1 shadow-2xs border border-white/10 transition-transform duration-hover group-hover:scale-105"
                  style={{ background: card.gradient }}
                >
                  {/* Chip */}
                  <div className="h-1.5 w-2 rounded-sm bg-primary/90" />
                  {/* Network logo */}
                  <div className="flex justify-end">
                    <NetworkLogo scheme={card.network === "VISA" ? "Visa" : "Mastercard"} className="h-1.5 text-white" />
                  </div>
                </div>

                {/* Card Details */}
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className="text-body font-medium text-foreground">{card.type}</span>
                    <span className="text-caption text-muted-foreground tabular">{card.maskedNumber}</span>
                  </div>
                  {card.frozen ? (
                    <span className="text-caption font-medium text-destructive">Blocked</span>
                  ) : (
                    <span className="text-caption text-muted-foreground tabular">Active · GHS {card.limit.toLocaleString()} limit</span>
                  )}
                </div>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleFreeze(card.id)}
                  className={`flex h-7 items-center gap-2 rounded-lg border px-2 text-caption font-medium transition-colors transition-transform cursor-pointer ${
                    card.frozen
                      ? "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20"
                      : "border-border bg-muted/60 text-foreground hover:bg-muted"
                  }`}
                >
                  <Lock size={13} />
                  <span>{card.frozen ? "Unblock" : "Block"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManagingCard(card)}
                  className="flex h-7 items-center rounded-lg border border-border bg-muted/60 px-2 text-caption font-medium text-foreground transition-colors hover:bg-muted transition-transform cursor-pointer"
                >
                  Manage
                </button>
              </div>
            </div>
          ))}
        </FluidHoverList>
      </div>

      {/* Card Quick Management Modal */}
      <Dialog open={!!managingCard} onOpenChange={(open) => !open && setManagingCard(null)}>
        {managingCard && (
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>{managingCard.type} Card Controls</DialogTitle>
            </DialogHeader>

            <DialogBody>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-muted/40 border border-border/60">
                <div
                  className="relative flex h-[34px] w-[52px] shrink-0 flex-col justify-between overflow-hidden rounded-lg p-1 shadow-xs"
                  style={{ background: managingCard.gradient }}
                >
                  <div className="h-1.5 w-2 rounded-sm bg-primary/90" />
                  {/* eslint-disable-next-line no-restricted-syntax -- card art, drawn to scale */}
                  <div className="text-[8px] font-medium text-white text-right">{managingCard.network}</div>
                </div>
                <div>
                  <span className="text-body font-medium text-foreground">{managingCard.maskedNumber}</span>
                  <p className="text-caption text-muted-foreground">Expires 09/29</p>
                </div>
              </div>

              {/* Controls */}
              <div className="flex flex-col divide-y divide-border/60">
                {/* Freeze Toggle */}
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2">
                    <div className="flex size-7 items-center justify-center rounded-full bg-muted text-foreground">
                      <Lock size={16} />
                    </div>
                    <div>
                      <span className="text-body font-medium text-foreground">Block card</span>
                      <p className="text-caption text-muted-foreground">Temporarily disable transactions</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFreeze(managingCard.id)}
                    className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                      managingCard.frozen ? "bg-destructive" : "bg-muted"
                    }`}
                  >
                    <span
                      className={`inline-block size-3.5 transform rounded-full bg-white transition-transform ${
                        managingCard.frozen ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Online Purchases */}
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2">
                    <div className="flex size-7 items-center justify-center rounded-full bg-muted text-foreground">
                      <Globe size={16} />
                    </div>
                    <div>
                      <span className="text-body font-medium text-foreground">Online purchases</span>
                      <p className="text-caption text-muted-foreground">Allow web and e-commerce payments</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleCardSetting("onlineEnabled")}
                    className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                      managingCard.onlineEnabled ? "bg-primary" : "bg-muted"
                    }`}
                  >
                    <span
                      className={`inline-block size-3.5 transform rounded-full bg-white transition-transform ${
                        managingCard.onlineEnabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Contactless Payments */}
                <div className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2">
                    <div className="flex size-7 items-center justify-center rounded-full bg-muted text-foreground">
                      <Smartphone size={16} />
                    </div>
                    <div>
                      <span className="text-body font-medium text-foreground">Contactless POS</span>
                      <p className="text-caption text-muted-foreground">Tap-to-pay on point of sale terminals</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleCardSetting("contactlessEnabled")}
                    className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                      managingCard.contactlessEnabled ? "bg-primary" : "bg-muted"
                    }`}
                  >
                    <span
                      className={`inline-block size-3.5 transform rounded-full bg-white transition-transform ${
                        managingCard.contactlessEnabled ? "translate-x-5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </DialogBody>

            <DialogFooter className="justify-between">
              <Button
                variant="ghost"
                nativeButton={false}
                render={<Link href="/cards" />}
                className="text-muted-foreground hover:text-foreground"
              >
                Card hub →
              </Button>
              <Button onClick={() => setManagingCard(null)}>
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
