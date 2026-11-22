import { and, desc, eq, sql } from "drizzle-orm";
import { bookingPreference, favorite, hiddenClub, type Db } from "@/db/schema";
import type { HiddenIds } from "@/lib/types";
import { clubKey } from "../model/club-key";
import type { ClubRef, Preferences } from "../model/types";

export async function getPreferences(
  db: Db,
  userId: string,
): Promise<Preferences> {
  const favs = await db
    .select()
    .from(favorite)
    .where(eq(favorite.userId, userId))
    .orderBy(favorite.createdAt);
  const booked = await db
    .select()
    .from(bookingPreference)
    .where(eq(bookingPreference.userId, userId))
    .orderBy(desc(bookingPreference.lastClickedAt));
  const hidden = await db
    .select()
    .from(hiddenClub)
    .where(eq(hiddenClub.userId, userId))
    .orderBy(desc(hiddenClub.createdAt));
  return {
    favorites: favs.map((f) =>
      clubKey({
        platform: f.platform as ClubRef["platform"],
        clubId: f.clubId,
      }),
    ),
    booked: booked.map((b) => ({
      club: clubKey({
        platform: b.platform as ClubRef["platform"],
        clubId: b.clubId,
      }),
      lastClickedAt: b.lastClickedAt.toISOString(),
      lastCourt: b.lastCourtName,
    })),
    hidden: hidden.map((h) => ({
      club: clubKey({
        platform: h.platform as ClubRef["platform"],
        clubId: h.clubId,
      }),
      name: h.clubName,
    })),
  };
}

export async function addFavorite(
  db: Db,
  userId: string,
  ref: ClubRef,
): Promise<void> {
  await db
    .insert(favorite)
    .values({ userId, ...ref })
    .onConflictDoNothing();
}

export async function removeFavorite(
  db: Db,
  userId: string,
  ref: ClubRef,
): Promise<void> {
  await db
    .delete(favorite)
    .where(
      and(
        eq(favorite.userId, userId),
        eq(favorite.platform, ref.platform),
        eq(favorite.clubId, ref.clubId),
      ),
    );
}

export async function mergeFavorites(
  db: Db,
  userId: string,
  refs: ClubRef[],
): Promise<string[]> {
  if (refs.length > 0) {
    await db
      .insert(favorite)
      .values(
        refs.map((r) => ({ userId, platform: r.platform, clubId: r.clubId })),
      )
      .onConflictDoNothing();
  }
  return (await getPreferences(db, userId)).favorites;
}

export async function recordBookingClick(
  db: Db,
  userId: string,
  ref: ClubRef,
  court: string | null,
  at: Date = new Date(),
): Promise<void> {
  await db
    .insert(bookingPreference)
    .values({ userId, ...ref, lastCourtName: court, lastClickedAt: at })
    .onConflictDoUpdate({
      target: [
        bookingPreference.userId,
        bookingPreference.platform,
        bookingPreference.clubId,
      ],
      set: {
        lastClickedAt: at,
        lastCourtName: sql`coalesce(excluded.last_court_name, ${bookingPreference.lastCourtName})`,
      },
    });
}

export async function hideClub(
  db: Db,
  userId: string,
  ref: ClubRef,
  name: string,
): Promise<void> {
  await db
    .insert(hiddenClub)
    .values({ userId, ...ref, clubName: name })
    .onConflictDoUpdate({
      target: [hiddenClub.userId, hiddenClub.platform, hiddenClub.clubId],
      set: { clubName: name },
    });
}

export async function restoreClub(
  db: Db,
  userId: string,
  ref: ClubRef,
): Promise<void> {
  await db
    .delete(hiddenClub)
    .where(
      and(
        eq(hiddenClub.userId, userId),
        eq(hiddenClub.platform, ref.platform),
        eq(hiddenClub.clubId, ref.clubId),
      ),
    );
}

export async function getHiddenIds(db: Db, userId: string): Promise<HiddenIds> {
  const rows = await db
    .select({ platform: hiddenClub.platform, clubId: hiddenClub.clubId })
    .from(hiddenClub)
    .where(eq(hiddenClub.userId, userId));
  const ids = {
    tenis4u: new Set<string>(),
    twojtennis: new Set<string>(),
  };
  for (const r of rows) ids[r.platform as ClubRef["platform"]]?.add(r.clubId);
  return ids;
}
