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

// Any cached search (any user, any window) listing the club. Only decides whether to refetch.
function resultsContain(queryClient: QueryClient, key: string): boolean {
  return queryClient
    .getQueriesData<ClubResult[]>({ queryKey: SEARCH_KEY })
    .some(([, data]) =>
      data?.some(
        (item) => clubKey({ platform: item.platform, clubId: item.id }) === key,
      ),
    );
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
      void (async () => {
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

      let outcome: RestoreOutcome = "shown";
      if (!resultsContain(queryClient, key)) {
        let refetched = true;
        try {
          await queryClient.invalidateQueries(
            { queryKey: SEARCH_KEY },
            { throwOnError: true },
          );
        } catch {
          // The DB is already correct; a failed refetch just means we can't confirm slots.
          refetched = false;
        }
        if (refetched && !resultsContain(queryClient, key)) {
          const name = entry?.name ?? key;
          showHideToast(
            queryClient,
            `${name} jest znowu widoczny — brak wolnych terminów w tym oknie`,
            null,
          );
          outcome = "no-slots";
        }
      }
      void queryClient.invalidateQueries({ queryKey: PREFS_KEY });
      return outcome;
    },
    [queryClient, enabled],
  );

  return { enabled, hidden, isHidden, hide, restore };
}
