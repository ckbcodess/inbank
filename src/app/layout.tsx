import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Open_Sans } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { AppToaster } from "@/components/ui/app-toaster";
import { cn } from "@/lib/utils";

import { DevStateProvider } from "@/components/providers/DevStateProvider";
import PersonaFlowSwitcher from "@/components/dev/PersonaFlowSwitcher";
import { DevModeFrame } from "@/components/dev/DevModeFrame";
import { ColorTuner } from "@/components/dev/ColorTuner";
import { DevDock } from "@/components/dev/DevDock";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { MobileFields } from "@/components/providers/MobileFields";
import { SHOW_DEMO_HUB, SHOW_DEMO_TOOLS } from "@/lib/demo-tools";
import TourOverlay from "@/components/dev/TourOverlay";
import { AndroidRippleProvider } from "@/components/providers/AndroidRippleProvider";

import { TooltipProvider } from "@/components/ui/tooltip";
import { RouteLoadingProvider } from "@/components/providers/RouteLoadingProvider";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import { NavHistoryTracker } from "@/components/layout/NavHistoryTracker";
import { SidiAssistantWidget } from "@/components/layout/SidiAssistantWidget";
import { AppSkulletProvider } from "@/components/providers/AppSkulletProvider";
import { PwaRegister } from "@/components/providers/PwaRegister";

const openSans = Open_Sans({
  variable: "--font-base",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export const metadata: Metadata = {
  title: "GCB Bank — Internet Banking",
  description: "GCB Bank PLC Internet Banking — Personal, Corporate and SME Banking",
  applicationName: "GCB Bank",
  appleWebApp: {
    capable: true,
    title: "GCB Bank",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icons/pwa-192-v2.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/pwa-512-v2.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/pwa-180-v2.png", sizes: "180x180", type: "image/png" }],
  },
};

/**
 * Runs before paint: if a non-English language is saved, hide the page until
 * the DOM translator has done its first pass, so English never flashes.
 * Failsafe reveals the page after 1.5s regardless.
 */
const LANGUAGE_BOOT_SCRIPT = `try{var l=localStorage.getItem("gcb-language");if(l&&l!=="en"){var d=document.documentElement;d.lang=l;d.classList.add("i18n-pending");setTimeout(function(){d.classList.remove("i18n-pending")},1500)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={cn(openSans.variable, "font-sans")}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <NavHistoryTracker />
        <MobileFields />
        <PwaRegister />
        <ThemeProvider>
          <AppSkulletProvider>
          <MotionProvider>
          <LanguageProvider>
            <RouteLoadingProvider>
              <TooltipProvider delay={350} closeDelay={100} timeout={300}>
                <AndroidRippleProvider>
                  <DevStateProvider>
                    <AppToaster />
                    <DevModeFrame>{children}</DevModeFrame>
                    {SHOW_DEMO_HUB && (
                      <Suspense fallback={null}>
                        <PersonaFlowSwitcher />
                      </Suspense>
                    )}
                    <DevDock />
                    {SHOW_DEMO_TOOLS && <ColorTuner />}
                    <TourOverlay />
                    <SidiAssistantWidget />
                  </DevStateProvider>
                </AndroidRippleProvider>
              </TooltipProvider>
            </RouteLoadingProvider>
          </LanguageProvider>
          </MotionProvider>
          </AppSkulletProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
