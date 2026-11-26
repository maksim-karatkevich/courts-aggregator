import { cacheLife } from "next/cache";
import { Platform } from "../types";
import type { ClubResult, SearchParams } from "../types";
import {
  extractDaySlots,
  extractSlots,
  type RawOccupancy,
} from "./slot-filter";

const BASE = "https://api.tenis4u.pl";
const FETCH_HEADERS = {
  Accept: "application/json",
  Origin: "https://app.tenis4u.pl",
  Referer: "https://app.tenis4u.pl/",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/146.0.0.0 Safari/537.36",
  "X-Tenis-User-Agent": "tenis4u-web-frontoffice/3.5.0",
};

type Tenis4uClub = { id: number; clubName: string };

// Shape of one entry in GET /court/all (only the fields we read).
type RawCourt = {
  id: number;
  name: string;
  address?: string;
  marker?: string; // 'ACTIVE' | 'FLOODED' | 'NO_ACTIVE_STATIONS' | 'RESERVATIONS_DISABLED'
  sport_types?: string[]; // e.g. ['TENNIS', 'PADEL']
};

// Lowercase and strip diacritics, so "Kraków" matches "krakow".
function foldDiacritics(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Bookable tennis clubs in or around Kraków. Suburbs are listed as
// "Kraków - Skawina", so a substring match keeps them.
export function selectKrakowTennisClubs(courts: RawCourt[]): Tenis4uClub[] {
  return courts
    .filter((c) => foldDiacritics(c.address ?? "").includes("krakow"))
    .filter((c) => c.marker === "ACTIVE")
    .filter((c) => c.sport_types?.includes("TENNIS"))
    .map(({ id, name }) => ({ id, clubName: name.trim() }));
}

// The club list rarely changes, so it is cached far longer than occupancy.
// Throws on failure or an empty result, so neither is ever cached.
async function fetchKrakowClubs(): Promise<Tenis4uClub[]> {
  "use cache";
  cacheLife({
    stale: 60 * 60,
    revalidate: 24 * 60 * 60,
    expire: 30 * 24 * 60 * 60,
  });

  const res = await fetch(`${BASE}/court/all`, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`tenis4u court list: ${res.status}`);
  const clubs = selectKrakowTennisClubs(await res.json());
  if (clubs.length === 0)
    throw new Error("tenis4u court list: no Kraków tennis clubs");
  return clubs;
}

// Full occupancy for one club (covers several days). Cached per club, so every
// search window and date reuses the same upstream response. Throws on failure
// so errors are never cached.
async function fetchOccupancy(id: number): Promise<RawOccupancy> {
  "use cache";
  cacheLife({ stale: 0, expire: 15 * 60 });

  const res = await fetch(`${BASE}/occupancy/${id}`, {
    headers: FETCH_HEADERS,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`tenis4u occupancy ${id}: ${res.status}`);
  return res.json();
}

// Loads the Kraków club list, then searches every club in parallel and returns
// only those with available slots. If the club list fails, this rejects (the
// search route then shows the other provider). Per club it uses allSettled, so
// one failing club doesn't block the rest; if every club fails, it rejects.
// Clubs in hiddenIds are dropped before any occupancy fetch; the cached
// fetchers never see the set, so the cache stays shared between users.
export async function searchTenis4u(
  params: SearchParams,
  hiddenIds: ReadonlySet<string> = new Set(),
): Promise<ClubResult[]> {
  const clubs = (await fetchKrakowClubs()).filter(
    ({ id }) => !hiddenIds.has(String(id)),
  );
  if (clubs.length === 0) return [];
  const results = await Promise.allSettled(
    clubs.map(async ({ id, clubName }): Promise<ClubResult | null> => {
      const occupancy = await fetchOccupancy(id);
      const slots = extractSlots(occupancy, params);
      if (slots.length === 0) return null;

      return {
        id: String(id),
        clubName,
        platform: Platform.Tenis4u,
        slots,
        daySlots: extractDaySlots(occupancy, params),
        bookingUrl: `https://app.tenis4u.pl/court/${id}`,
      };
    }),
  );

  // Every club failing means tenis4u itself is down. Reject so callers report
  // the outage, instead of an empty list that reads as "nothing free".
  if (results.every((r) => r.status === "rejected")) {
    throw new Error(`tenis4u: all ${clubs.length} clubs failed`);
  }

  return results.flatMap((r) =>
    r.status === "fulfilled" && r.value ? [r.value] : [],
  );
}
