import { describe, expect, it } from "vitest";
import { Platform, type ClubResult } from "@/lib/types";
import { shapeDay } from "@/features/mcp/shape-day";
import { weekdayOf } from "@/features/mcp/weekday";

const club = (
  platform: Platform,
  id: string,
  slots: ClubResult["slots"] = [
    { from: "10:00", to: "12:00", courtName: "K1" },
  ],
): ClubResult => ({
  id,
  clubName: `Club ${id}`,
  platform,
  slots,
  daySlots: [{ from: "07:00", to: "23:00", courtName: "K1" }],
  bookingUrl: `https://example.com/${id}`,
});
const a = club(Platform.Tenis4u, "a");
const b = club(Platform.Tenis4u, "b");
const c = club(Platform.TwojTennis, "c");
const base = {
  date: "2026-11-21",
  failed: [],
  favorites: new Set<string>(),
  favoritesOnly: false,
};

describe("weekdayOf", () => {
  it("names the weekday of a YYYY-MM-DD date", () => {
    expect(weekdayOf("2026-11-21")).toBe("Saturday");
    expect(weekdayOf("2026-11-22")).toBe("Sunday");
    expect(weekdayOf("2026-11-23")).toBe("Monday");
  });
});

describe("shapeDay", () => {
  it("drops daySlots and id, keeps slot fields", () => {
    expect(shapeDay({ ...base, results: [a] })).toEqual({
      date: "2026-11-21",
      weekday: "Saturday",
      failedProviders: [],
      clubs: [
        {
          clubName: "Club a",
          platform: "tenis4u",
          isFavorite: false,
          bookingUrl: "https://example.com/a",
          slots: [{ from: "10:00", to: "12:00", courtName: "K1" }],
        },
      ],
    });
  });

  it("omits clubs with no slots", () => {
    expect(
      shapeDay({ ...base, results: [club(Platform.Tenis4u, "x", [])] }).clubs,
    ).toEqual([]);
  });

  it("marks favorites and sorts them first, otherwise keeps order", () => {
    const day = shapeDay({
      ...base,
      results: [a, b, c],
      favorites: new Set(["twojtennis:c"]),
    });
    expect(day.clubs.map((k) => k.clubName)).toEqual([
      "Club c",
      "Club a",
      "Club b",
    ]);
    expect(day.clubs.map((k) => k.isFavorite)).toEqual([true, false, false]);
  });

  it("does not treat a same-id club on another platform as a favorite", () => {
    const day = shapeDay({
      ...base,
      results: [a],
      favorites: new Set(["twojtennis:a"]),
    });
    expect(day.clubs[0].isFavorite).toBe(false);
  });

  it("favoritesOnly keeps only favorites", () => {
    const day = shapeDay({
      ...base,
      results: [a, b, c],
      favorites: new Set(["twojtennis:c"]),
      favoritesOnly: true,
    });
    expect(day.clubs.map((k) => k.clubName)).toEqual(["Club c"]);
  });

  it("both providers failed → empty clubs, both listed", () => {
    expect(
      shapeDay({ ...base, results: [], failed: ["tenis4u", "twojtennis"] }),
    ).toMatchObject({
      failedProviders: ["tenis4u", "twojtennis"],
      clubs: [],
    });
  });
});
