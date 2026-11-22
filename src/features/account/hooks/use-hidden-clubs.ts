"use client";

import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { SEARCH_KEY } from "@/features/search/hooks/use-search-results";
import type { ClubResult } from "@/lib/types";
import { hideClubRequest, restoreClubRequest } from "../client/api";
import { dismissHideToast, showHideToast } from "../client/hide-toast";
import { PREFS_KEY } from "../client/query-keys";
import { flagSaveError } from "../client/save-error";
import { clubKey } from "../model/club-key";
import type { ClubRef, HiddenClub, Preferences } from "../model/types";
import { usePreferences } from "./use-preferences";

export type RestoreOutcome = "shown" | "no-slots" | "failed";

const EMPTY: HiddenClub[] = [];

// Hide flows still in progress, per club key, so a restore can wait for the PUT to settle.
const pendingHides = new Map<string, Promise<void>>();

// Always read from the cache at call time, so rapid calls never act on a stale closure.
function currentHidden(queryClient: QueryClient): HiddenClub[] {
  return queryClient.getQueryData<Preferences>(PREFS_KEY)?.hidden ?? EMPTY;
}

function setHidden(
  queryClient: QueryClient,
  update: (hidden: HiddenClub[]) => HiddenClub[],
): void {
  queryClient.setQueryData<Preferences>(PREFS_KEY, (old) => {
    const base = old ?? { favorites: [], booked: [], hidden: [] };
    return { ...base, hidden: update(base.hidden) };
  });
}

function listsClub(data: ClubResult[] | undefined, key: string): boolean {
  return (
    data?.some(
      (item) => clubKey({ platform: item.platform, clubId: item.id }) === key,
    ) ?? false
  );
}

// The searches on screen. Only they decide "shown" vs "no-slots": a cached window the user
// isn't looking at says nothing about what they will see.
function activeSearches(queryClient: QueryClient) {
  return queryClient.getQueriesData<ClubResult[]>({
    queryKey: SEARCH_KEY,
    type: "active",
  });
}

export function useHiddenClubs(): {
  enabled: boolean;
  hidden: HiddenClub[];
  isHidden: (key: string) => boolean;
  hide: (ref: ClubRef, name: string) => void;
  restore: (ref: ClubRef) => Promise<RestoreOutcome>;
} {
  const queryClient = useQueryClient();
  const { prefs, signedIn, ready } = usePreferences();
  const enabled = signedIn && ready;
  const hidden = enabled ? prefs.hidden : EMPTY;

  const isHidden = useCallback(
    (key: string) => hidden.some((h) => h.club === key),
    [hidden],
  );

  const hide = useCallback(
    (ref: ClubRef, name: string) => {
      if (!enabled) return;
      const key = clubKey(ref);
      const request = (async () => {
        await queryClient.cancelQueries({ queryKey: PREFS_KEY });
        setHidden(queryClient, (list) => [
          { club: key, name },
          ...list.filter((h) => h.club !== key),
        ]);
        showHideToast(queryClient, `Ukryto ${name}`, ref);
        try {
          await hideClubRequest(ref, name);
        } catch {
          setHidden(queryClient, (list) => list.filter((h) => h.club !== key));
          dismissHideToast(queryClient);
          flagSaveError(queryClient);
          return;
        }
        void queryClient.invalidateQueries({ queryKey: PREFS_KEY });
      })();
      pendingHides.set(key, request);
      void request.finally(() => {
        if (pendingHides.get(key) === request) pendingHides.delete(key);
      });
    },
    [queryClient, enabled],
  );

  const restore = useCallback(
    async (ref: ClubRef): Promise<RestoreOutcome> => {
      if (!enabled) return "failed";
      const key = clubKey(ref);
      await queryClient.cancelQueries({ queryKey: PREFS_KEY });
      const entry = currentHidden(queryClient).find((h) => h.club === key);
      setHidden(queryClient, (list) => list.filter((h) => h.club !== key));
      // An undo right after hiding must not reach the server before the PUT does.
      const pendingHide = pendingHides.get(key);
      if (pendingHide) {
        await pendingHide.catch(() => {});
        // The hide's own preferences refetch would bring the club back; ours follows.
        await queryClient.cancelQueries({ queryKey: PREFS_KEY });
      }
      try {
        await restoreClubRequest(ref);
      } catch {
        if (entry) {
          setHidden(queryClient, (list) =>
            list.some((h) => h.club === key) ? list : [entry, ...list],
          );
        }
        flagSaveError(queryClient);
        return "failed";
      }

      // Decide per query: only searches whose data lacks the club are stale now, plus any
      // fetch in flight (it may have started while the club was hidden; invalidating restarts
      // it). Inactive ones are marked stale and refetch on mount; if none lacks it (undo),
      // nothing refetches.
      let outcome: RestoreOutcome = "shown";
      let refetched = true;
      try {
        await queryClient.invalidateQueries(
          {
            queryKey: SEARCH_KEY,
            predicate: (q) =>
              q.state.fetchStatus === "fetching" ||
              !listsClub(q.state.data as ClubResult[], key),
          },
          { throwOnError: true },
        );
      } catch {
        // The DB is already correct; a failed refetch just means we can't confirm slots.
        refetched = false;
      }
      const active = activeSearches(queryClient);
      if (
        refetched &&
        active.length > 0 &&
        !active.some(([, data]) => listsClub(data, key))
      ) {
        const name = entry?.name ?? key;
        showHideToast(
          queryClient,
          `${name} jest znowu widoczny — brak wolnych terminów w tym oknie`,
          null,
        );
        outcome = "no-slots";
      }
      void queryClient.invalidateQueries({ queryKey: PREFS_KEY });
      return outcome;
    },
    [queryClient, enabled],
  );

  return { enabled, hidden, isHidden, hide, restore };
}
