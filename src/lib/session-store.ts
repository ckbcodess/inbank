"use client";

/**
 * Client-side session for the prototype.
 *
 * Holds the authenticated actor and the active banking relationship. Section
 * 12.1: shell is derived from the credential and cannot be switched in-session,
 * so nothing here lets an actor cross between shells.
 */

import { useEffect, useState } from "react";
import { create } from "zustand";
import { signInOpenFor } from "./launch";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Actor, Profile, Role } from "./roles";
import { MIGRATED_DATA } from "./migration";

interface SessionState {
  actor: Actor | null;
  /** Active banking relationship — null until Profile Selection resolves. */
  activeProfile: Profile | null;
  /** Set once MFA (S02) has been cleared. */
  mfaVerified: boolean;
  /** When this actor logged in before this session (ms epoch) — null on their first login. */
  previousSignIn: number | null;
  /** Each actor's most recent login on this browser, so "Last login" is theirs. Survives logout. */
  signIns: Record<string, number>;

  signIn: (actor: Actor) => void;
  verifyMfa: () => void;
  selectProfile: (profile: Profile) => void;
  signOut: () => void;
}

/**
 * Demo customers arrive with a plausible history so "Last login" has something
 * true-to-them to show on a first visit. Justice's is their last login to the old
 * internet banking; a newly activated customer has none (the line hides).
 */
const SEEDED_SIGN_INS: Record<string, number> = {
  "u-retail": Date.parse("2026-09-24T08:43:00Z"),
  "u-joint": Date.parse("2026-09-22T19:05:00Z"),
  "u-joint-either": Date.parse("2026-09-20T12:31:00Z"),
  "u-abena": Date.parse("2026-09-25T07:58:00Z"),
  "u-yaw": Date.parse("2026-09-18T16:12:00Z"),
  "u-legacy": Date.parse(MIGRATED_DATA.lastLegacySignIn),
  // Business users, so the home's "Last login" shows from the first demo login, as personal banking's does.
  "u-dual": Date.parse("2026-09-24T09:12:00Z"),
  "u-approver": Date.parse("2026-09-24T10:30:00Z"),
  "u-superadmin": Date.parse("2026-09-23T14:05:00Z"),
  "u-viewer": Date.parse("2026-09-22T11:40:00Z"),
  "u-sole": Date.parse("2026-09-25T06:55:00Z"),
};

/**
 * The session lives in sessionStorage, which belongs to one tab. It used to be localStorage, shared by every tab
 * on the origin: a business login in one tab (or a Dev Mode switch) overwrote the personal session in another,
 * and the next full page load there rehydrated as the business profile and the shell guard sent the customer to
 * /business/overview. Per-tab storage means one tab can never change what another is signed in as.
 */
export const SESSION_STORAGE_KEY = "nibs-session";
if (typeof window !== "undefined") {
  try {
    // The old shared copy would otherwise linger and be read by nothing.
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // storage not available
  }
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      actor: null,
      activeProfile: null,
      mfaVerified: false,
      previousSignIn: null,
      signIns: SEEDED_SIGN_INS,

      // While the actor's login is closed (see lib/launch.ts) no session starts, whichever door the call came from.
      signIn: (actor) =>
        !signInOpenFor(actor) ? undefined : set((s) => ({
          actor,
          mfaVerified: false,
          activeProfile: null,
          previousSignIn: s.signIns[actor.id] ?? null,
          signIns: { ...s.signIns, [actor.id]: Date.now() },
        })),
      verifyMfa: () =>
        set((s) => ({
          mfaVerified: true,
          activeProfile: s.activeProfile ?? s.actor?.profiles[0] ?? null,
        })),
      selectProfile: (profile) => set({ activeProfile: profile }),
      signOut: () => set({ actor: null, activeProfile: null, mfaVerified: false, previousSignIn: null }),
    }),
    {
      name: SESSION_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
      // v1 renamed the corporate roles to BRD v2's (Maker → Initiator, Approver → Authoriser). A session saved
      // before that keeps working instead of landing on an unknown role. v2 removed the Reviewer (2026-12-07): a
      // session saved as the Reviewer is logged out.
      version: 2,
      migrate: (persisted) => {
        const state = persisted as Partial<SessionState> | undefined;
        const renamed: Record<string, Role> = { CORPORATE_MAKER: "CORPORATE_INITIATOR", CORPORATE_APPROVER: "CORPORATE_AUTHORISER" };
        const role = state?.actor?.role as string | undefined;
        if (state?.actor && role === "CORPORATE_REVIEWER") {
          Object.assign(state, { actor: null, activeProfile: null, mfaVerified: false, previousSignIn: null });
        } else if (state?.actor && role && renamed[role]) state.actor = { ...state.actor, role: renamed[role] };
        return state as SessionState;
      },
    },
  ),
);

/**
 * True once the persisted session has been read back from storage.
 *
 * Route guards must wait for this. A plain `useEffect(() => setMounted(true))`
 * races rehydration: the effect can fire while `actor` is still the initial
 * null, which would bounce an authenticated user back to /login.
 */
export function useSessionHydrated(): boolean {
  // Always starts false so server and first client render agree; the effect
  // below flips it once storage has actually been read. `persist` is absent
  // during SSR, hence the optional access.
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const api = useSession.persist;
    if (!api) {
      // No persistence available (e.g. storage blocked) — nothing to wait for.
      setHydrated(true);
      return;
    }

    const unsub = api.onFinishHydration(() => setHydrated(true));
    // Rehydration may already have finished before this effect ran.
    if (api.hasHydrated()) setHydrated(true);
    return unsub;
  }, []);

  return hydrated;
}
