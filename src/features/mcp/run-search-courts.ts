import type { searchAllProviders } from "@/lib/search";
import type { SearchCourtsInput } from "./search-courts-input";
import { shapeDay } from "./shape-day";
import type { SearchCourtsOutput } from "./types";

export interface SearchCourtsDeps {
  search: typeof searchAllProviders;
  favorites: () => Promise<ReadonlySet<string> | null>;
}

// The tool's logic, with its I/O passed in so it can be tested without
// providers or a database. Favorites are loaded once per call; dates are
// deduped and searched in parallel.
export async function runSearchCourts(
  input: SearchCourtsInput,
  deps: SearchCourtsDeps,
): Promise<SearchCourtsOutput> {
  const dates = [...new Set(input.dates)].sort();
  const { from, to, forMinutes, favoritesOnly } = input;

  const [favorites, searches] = await Promise.all([
    deps.favorites(),
    Promise.all(
      dates.map((date) => deps.search({ date, from, to, forMinutes })),
    ),
  ]);

  // Unavailable favorites become an empty set, never "no filter": with
  // favoritesOnly that leaves every day empty instead of silently answering
  // a different question. The flag tells Claude why.
  const known = favorites ?? new Set<string>();
  const days = dates.map((date, i) =>
    shapeDay({ date, ...searches[i], favorites: known, favoritesOnly }),
  );
  return { favoritesUnavailable: favorites === null, days };
}
