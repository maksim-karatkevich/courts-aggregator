import { searchTenis4u } from "@/lib/api/tenis4u";
import { searchTwojTennis } from "@/lib/api/twojtennis";
import {
  NO_HIDDEN,
  Platform,
  type ClubResult,
  type HiddenIds,
  type SearchParams,
} from "@/lib/types";

export interface ProvidersResult {
  results: ClubResult[];
  failed: Platform[];
}

const PROVIDERS = [
  { platform: Platform.Tenis4u, search: searchTenis4u },
  { platform: Platform.TwojTennis, search: searchTwojTennis },
] as const;

// Searches every provider in parallel. allSettled so one provider being down
// still returns the other's results; the failed ones are named so callers can
// tell "nothing free" apart from "couldn't check". Each provider gets its own
// hidden club ids (none by default).
export async function searchAllProviders(
  params: SearchParams,
  hidden: HiddenIds = NO_HIDDEN,
): Promise<ProvidersResult> {
  const settled = await Promise.allSettled(
    PROVIDERS.map((p) => p.search(params, hidden[p.platform])),
  );
  const results: ClubResult[] = [];
  const failed: Platform[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") {
      results.push(...r.value);
    } else {
      console.error("search provider failed:", r.reason);
      failed.push(PROVIDERS[i].platform);
    }
  });
  return { results, failed };
}
