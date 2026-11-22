import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Platform, type ClubResult, type SearchParams } from "@/lib/types";

// Mock the provider modules, not fetch: this file tests only the fan-out.
vi.mock("@/lib/api/tenis4u", () => ({ searchTenis4u: vi.fn() }));
vi.mock("@/lib/api/twojtennis", () => ({ searchTwojTennis: vi.fn() }));

import { searchAllProviders } from "@/lib/search";
import { searchTenis4u } from "@/lib/api/tenis4u";
import { searchTwojTennis } from "@/lib/api/twojtennis";

const tenis4u = vi.mocked(searchTenis4u);
const twojtennis = vi.mocked(searchTwojTennis);

const club = (platform: Platform, id: string): ClubResult => ({
  id,
  clubName: `Club ${id}`,
  platform,
  slots: [{ from: "10:00", to: "12:00" }],
  daySlots: [{ from: "10:00", to: "12:00" }],
  bookingUrl: `https://example.com/${id}`,
});
const a = club(Platform.Tenis4u, "a");
const b = club(Platform.TwojTennis, "b");
const params: SearchParams = {
  date: "2026-11-21",
  from: "07:00",
  to: "23:00",
  forMinutes: 60,
};

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  tenis4u.mockReset().mockResolvedValue([]);
  twojtennis.mockReset().mockResolvedValue([]);
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
});

describe("searchAllProviders", () => {
  it("merges both providers in order", async () => {
    tenis4u.mockResolvedValue([a]);
    twojtennis.mockResolvedValue([b]);
    expect(await searchAllProviders(params)).toEqual({
      results: [a, b],
      failed: [],
    });
    expect(tenis4u).toHaveBeenCalledWith(params, new Set());
    expect(twojtennis).toHaveBeenCalledWith(params, new Set());
  });

  it("passes each provider its hidden ids", async () => {
    await searchAllProviders(params, {
      tenis4u: new Set(["103"]),
      twojtennis: new Set(["abc"]),
    });
    expect(tenis4u).toHaveBeenCalledWith(params, new Set(["103"]));
    expect(twojtennis).toHaveBeenCalledWith(params, new Set(["abc"]));
  });

  it("reports a rejected provider in failed and keeps the other", async () => {
    tenis4u.mockRejectedValue(new Error("down"));
    twojtennis.mockResolvedValue([b]);
    expect(await searchAllProviders(params)).toEqual({
      results: [b],
      failed: ["tenis4u"],
    });
    expect(consoleError).toHaveBeenCalled();
  });

  it("both rejected → empty results, both failed", async () => {
    tenis4u.mockRejectedValue(new Error("x"));
    twojtennis.mockRejectedValue(new Error("y"));
    expect(await searchAllProviders(params)).toEqual({
      results: [],
      failed: ["tenis4u", "twojtennis"],
    });
  });
});
