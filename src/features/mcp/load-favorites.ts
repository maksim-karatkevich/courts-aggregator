import type { Db } from "@/db/schema";
import { getPreferences } from "@/features/account/server/repo";

// The owner's favorite clubs as clubKey strings ("<platform>:<clubId>").
// null means "unavailable" (no user configured, or the read failed): the
// tool still searches, it just can't mark or filter favorites.
export async function loadFavorites(
  db: Db,
  userId: string | undefined,
): Promise<ReadonlySet<string> | null> {
  if (!userId) return null;
  try {
    const { favorites } = await getPreferences(db, userId);
    return new Set(favorites);
  } catch (err) {
    console.error("mcp favorites failed:", err);
    return null;
  }
}
