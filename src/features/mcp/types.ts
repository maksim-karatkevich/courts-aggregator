import type { Platform } from "@/lib/types";

// The lean shapes the MCP tool hands to Claude. No ids, no full-day grid:
// only what's needed to answer "when can I play, where, and how do I book".

export interface McpSlot {
  from: string;
  to: string;
  courtName?: string;
  surfaceType?: string;
  courtType?: string;
  price?: string;
}

export interface McpClub {
  clubName: string;
  platform: Platform;
  isFavorite: boolean;
  bookingUrl: string;
  slots: McpSlot[];
}

export interface DayAvailability {
  date: string;
  weekday: string;
  failedProviders: Platform[];
  clubs: McpClub[];
}

export interface SearchCourtsOutput {
  favoritesUnavailable: boolean;
  days: DayAvailability[];
}
