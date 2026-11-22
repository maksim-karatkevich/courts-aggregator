import { db } from "@/db";
import { NO_HIDDEN, type HiddenIds } from "@/lib/types";
import { getHiddenIds } from "./repo";
import { getUserId } from "./require-user";

// Hiding is a convenience, never a reason for search to fail: any auth or DB
// error means "nothing hidden" (logged), so this never rejects.
export async function loadHiddenIds(request: Request): Promise<HiddenIds> {
  try {
    const userId = await getUserId(request);
    return userId ? await getHiddenIds(db, userId) : NO_HIDDEN;
  } catch (err) {
    console.error("hidden clubs lookup failed:", err);
    return NO_HIDDEN;
  }
}
