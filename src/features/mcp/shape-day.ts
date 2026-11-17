import { clubKey } from "@/features/account/model/club-key";
import type { ClubResult, Platform } from "@/lib/types";
import type { DayAvailability, McpClub } from "./types";
import { weekdayOf } from "./weekday";

export interface ShapeDayInput {
  date: string;
  results: ClubResult[];
  failed: Platform[];
  favorites: ReadonlySet<string>; // clubKey strings, "<platform>:<clubId>"
  favoritesOnly: boolean;
}

function toMcpClub(club: ClubResult, favorites: ReadonlySet<string>): McpClub {
  return {
    clubName: club.clubName,
    platform: club.platform,
    isFavorite: favorites.has(
      clubKey({ platform: club.platform, clubId: club.id }),
    ),
    bookingUrl: club.bookingUrl,
    slots: club.slots,
  };
}

// One date's results, trimmed for Claude: clubs without slots dropped,
// favorites marked and moved to the front (Array.sort is stable, so the
// providers' own order is kept within each group).
export function shapeDay({
  date,
  results,
  failed,
  favorites,
  favoritesOnly,
}: ShapeDayInput): DayAvailability {
  const clubs = results
    .filter((club) => club.slots.length > 0)
    .map((club) => toMcpClub(club, favorites))
    .filter((club) => !favoritesOnly || club.isFavorite)
    .sort((x, y) => Number(y.isFavorite) - Number(x.isFavorite));
  return { date, weekday: weekdayOf(date), failedProviders: failed, clubs };
}
