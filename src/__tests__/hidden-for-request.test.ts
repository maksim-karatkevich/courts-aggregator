import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/schema";
import { hideClub } from "@/features/account/server/repo";
import { NO_HIDDEN } from "@/lib/types";
import { createTestDb, insertUser } from "./helpers/test-db";

const holder = vi.hoisted(() => ({
  db: null as Db | null,
  getSession: null as unknown as () => Promise<{
    user: { id: string };
  } | null>,
}));

vi.mock("@/db", () => ({
  get db() {
    return holder.db;
  },
}));
vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: () => holder.getSession() } },
}));

import { loadHiddenIds } from "@/features/account/server/hidden-for-request";

const req = () => new Request("http://x/api/search");

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  holder.db = await createTestDb();
  await insertUser(holder.db, "u1");
  holder.getSession = async () => ({ user: { id: "u1" } });
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
});

describe("loadHiddenIds", () => {
  it("signed out → NO_HIDDEN", async () => {
    holder.getSession = async () => null;
    expect(await loadHiddenIds(req())).toBe(NO_HIDDEN);
  });

  it("signed in → the user's ids by platform", async () => {
    await hideClub(
      holder.db!,
      "u1",
      { platform: "tenis4u", clubId: "103" },
      "A",
    );
    await hideClub(
      holder.db!,
      "u1",
      { platform: "twojtennis", clubId: "abc" },
      "B",
    );
    expect(await loadHiddenIds(req())).toEqual({
      tenis4u: new Set(["103"]),
      twojtennis: new Set(["abc"]),
    });
  });

  it("getSession throws → NO_HIDDEN and logs", async () => {
    const boom = new Error("auth down");
    holder.getSession = async () => {
      throw boom;
    };
    expect(await loadHiddenIds(req())).toBe(NO_HIDDEN);
    expect(consoleError).toHaveBeenCalledWith(
      "hidden clubs lookup failed:",
      boom,
    );
  });
});
