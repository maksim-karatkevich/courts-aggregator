import type { McpServer } from "@modelcontextprotocol/server";
import { db } from "@/db";
import { searchAllProviders } from "@/lib/search";
import { loadFavorites } from "./load-favorites";
import { loadHidden } from "./load-hidden";
import { runSearchCourts } from "./run-search-courts";
import { searchCourtsInput } from "./search-courts-input";

const DESCRIPTION =
  "Find free tennis court slots at clubs in Kraków (tenis4u and twojtennis). Times are Europe/Warsaw. " +
  "Pass every date you need in one call, e.g. both days of a weekend. " +
  "Dates must be today or later; days far ahead may have no data yet because clubs open bookings only some days in advance. " +
  "Each slot is a free span that may be longer than forMinutes; it can be booked anywhere inside it. " +
  "Data may be up to 15 minutes old, so don't repeat the same search in this conversation unless the user asks to refresh. " +
  "Clubs the user starred in the app have isFavorite: true and come first; " +
  "set favoritesOnly when the user asks about their clubs or favorites. " +
  "Clubs the user hid in the app are left out. " +
  "If failedProviders is not empty, say that those sites couldn't be checked rather than that nothing is free.";

export function registerSearchCourts(server: McpServer): void {
  server.registerTool(
    "search_courts",
    {
      title: "Search tennis courts",
      description: DESCRIPTION,
      inputSchema: searchCourtsInput,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (input) => {
      const output = await runSearchCourts(input, {
        search: searchAllProviders,
        favorites: () => loadFavorites(db, process.env.MCP_USER_ID),
        hidden: () => loadHidden(db, process.env.MCP_USER_ID),
      });
      return {
        content: [{ type: "text", text: JSON.stringify(output) }],
        structuredContent: { ...output },
      };
    },
  );
}
