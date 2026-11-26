import type { Db } from "@/db/schema";
import { getHiddenIds } from "@/features/account/server/repo";
import { NO_HIDDEN, type HiddenIds } from "@/lib/types";

// The owner's hidden clubs, so the tool skips them like the website does.
// Hiding is a convenience, never a reason for the search to fail: no user
// configured or a failed read means "nothing hidden" (logged).
export async function loadHidden(
  db: Db,
  userId: string | undefined,
): Promise<HiddenIds> {
  if (!userId) return NO_HIDDEN;
  try {
    return await getHiddenIds(db, userId);
  } catch (err) {
    console.error("mcp hidden clubs failed:", err);
    return NO_HIDDEN;
  }
}
