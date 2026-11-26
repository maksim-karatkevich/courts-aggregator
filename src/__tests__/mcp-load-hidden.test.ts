import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/schema";
import { hideClub } from "@/features/account/server/repo";
import { loadHidden } from "@/features/mcp/load-hidden";
import { NO_HIDDEN } from "@/lib/types";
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

describe("loadHidden", () => {
  it("returns the user's hidden club ids per platform", async () => {
    await hideClub(db, "u1", { platform: "tenis4u", clubId: "103" }, "A");
    await hideClub(db, "u1", { platform: "twojtennis", clubId: "x" }, "B");
    await hideClub(db, "u2", { platform: "tenis4u", clubId: "999" }, "C");
    expect(await loadHidden(db, "u1")).toEqual({
      tenis4u: new Set(["103"]),
      twojtennis: new Set(["x"]),
    });
  });

  it("nothing hidden when userId is unset or empty", async () => {
    expect(await loadHidden(db, undefined)).toBe(NO_HIDDEN);
    expect(await loadHidden(db, "")).toBe(NO_HIDDEN);
  });

  it("nothing hidden when the read fails, and logs it", async () => {
    const broken = {
      select: () => {
        throw new Error("db down");
      },
    } as unknown as Db;
    expect(await loadHidden(broken, "u1")).toBe(NO_HIDDEN);
    expect(consoleError).toHaveBeenCalled();
  });
});
