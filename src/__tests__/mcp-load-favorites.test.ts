import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/schema";
import { addFavorite } from "@/features/account/server/repo";
import { loadFavorites } from "@/features/mcp/load-favorites";
import { createTestDb, insertUser } from "./helpers/test-db";

let db: Db;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  db = await createTestDb();
  await insertUser(db, "u1");
  await insertUser(db, "u2");
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
});

describe("loadFavorites", () => {
  it("returns the user's favorites as club keys", async () => {
    await addFavorite(db, "u1", { platform: "tenis4u", clubId: "103" });
    await addFavorite(db, "u2", { platform: "twojtennis", clubId: "x" });
    expect(await loadFavorites(db, "u1")).toEqual(new Set(["tenis4u:103"]));
  });

  it("empty set when the user has no favorites", async () => {
    expect(await loadFavorites(db, "u1")).toEqual(new Set());
  });

  it("null when userId is unset or empty", async () => {
    expect(await loadFavorites(db, undefined)).toBeNull();
    expect(await loadFavorites(db, "")).toBeNull();
  });

  it("null when the read fails, and logs it", async () => {
    const broken = {
      select: () => {
        throw new Error("db down");
      },
    } as unknown as Db;
    expect(await loadFavorites(broken, "u1")).toBeNull();
    expect(consoleError).toHaveBeenCalled();
  });
});
