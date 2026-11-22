import { useQuery } from "@tanstack/react-query";
import type { ClubResult, SearchParams } from "@/lib/types";
import { useSessionState } from "@/features/account/hooks/use-session-state";
import { toQueryString } from "../model/search-url";

async function fetchSearch(params: SearchParams): Promise<ClubResult[]> {
  const res = await fetch(`/api/search?${toQueryString(params)}`);
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  return res.json();
}

// Prefix shared by every search query, whatever the user or params.
export const SEARCH_KEY = ["search"] as const;

export function useSearchResults(params: SearchParams | null) {
  const { userId, ready } = useSessionState();
  return useQuery({
    // Results are filtered server-side by the user's hidden clubs, so the
    // cache is per user; waiting for `ready` avoids a signed-in user
    // searching once anonymously and again after the session resolves.
    queryKey: [
      ...SEARCH_KEY,
      userId,
      params?.date,
      params?.from,
      params?.to,
      params?.forMinutes,
    ],
    queryFn: () => fetchSearch(params as SearchParams),
    enabled: params !== null && ready,
  });
}
