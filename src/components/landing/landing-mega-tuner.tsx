"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

type TunerTab = {
  id: string;
  label: string;
  order: number;
  render: () => ReactNode;
};

// Lightweight module-level registry so each section can register its own tuner tab
// while only ONE floating pill and tabbed panel renders on `document.body`.
const tabs = new Map<string, TunerTab>();
const listeners = new Set<() => void>();
const contentListeners = new Set<() => void>();
let snapshot: TunerTab[] = [];
let contentRev = 0;
let hostCount = 0;
let activeHostId = 0;
let nextHostId = 1;

function emit() {
  snapshot = Array.from(tabs.values()).sort((a, b) => a.order - b.order);
  listeners.forEach((l) => l());
}

function emitContent() {
  contentRev++;
  contentListeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function subscribeContent(listener: () => void) {
  contentListeners.add(listener);
  return () => contentListeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

function getContentSnapshot() {
  return contentRev;
}

const EMPTY_SNAPSHOT: TunerTab[] = [];
function getServerSnapshot() {
  return EMPTY_SNAPSHOT;
}

function getServerContentSnapshot() {
  return 0;
}

export function useRegisterTunerTab(tab: TunerTab) {
  useEffect(() => {
    const existing = tabs.get(tab.id);
    if (!existing) {
      tabs.set(tab.id, { ...tab });
      emit();
      return;
    }
    const metaChanged = existing.label !== tab.label || existing.order !== tab.order;
    existing.label = tab.label;
    existing.order = tab.order;
    existing.render = tab.render;
    if (metaChanged) {
      emit();
    } else {
      emitContent();
    }
  });

  useEffect(() => {
    return () => {
      tabs.delete(tab.id);
      emit();
    };
  }, [tab.id]);
}

/**
 * Single floating pill on `document.body` that displays every registered landing-page
 * tuner inside one tabbed panel. Safe to mount alongside every tuner: only the first
 * mounted instance renders the portal.
 */
export function LandingMegaTunerHost() {
  const [isOwner, setIsOwner] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("");
  const registeredTabs = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useSyncExternalStore(subscribeContent, getContentSnapshot, getServerContentSnapshot);

  useEffect(() => {
    const myId = nextHostId++;
    hostCount++;
    if (hostCount === 1 || activeHostId === 0) {
      activeHostId = myId;
      setIsOwner(true);
    }
    setMounted(true);

    return () => {
      hostCount--;
      if (activeHostId === myId) {
        activeHostId = 0;
      }
    };
  }, []);

  if (!mounted || !isOwner || registeredTabs.length === 0) return null;

  const activeTab = registeredTabs.find((t) => t.id === selectedId) ?? registeredTabs[0];

  return createPortal(
    <div className="fixed right-4 bottom-4 z-[70] font-sans text-caption text-white">
      {open ? (
        <div className="w-80 overflow-hidden rounded-2xl border border-white/10 bg-[#111]/92 p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold">Landing tuner</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-0.5 text-white/60 hover:bg-white/10 hover:text-white"
            >
              Close
            </button>
          </div>

          <div className="mb-3.5 flex gap-1 rounded-lg bg-white/5 p-1">
            {registeredTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`flex-1 rounded-md py-1 text-caption font-medium transition ${
                  activeTab.id === t.id ? "bg-white text-black" : "text-white/70 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="max-h-[68vh] overflow-y-auto pr-0.5">{activeTab.render()}</div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-white/10 bg-[#111]/85 px-3.5 py-2 font-semibold shadow-lg backdrop-blur-xl hover:bg-[#222]"
        >
          Tuner
        </button>
      )}
    </div>,
    document.body,
  );
}
