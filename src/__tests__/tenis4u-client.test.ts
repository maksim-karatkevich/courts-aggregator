import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, stubFetch } from "./helpers/stub-fetch";
import occupancy103 from "./fixtures/tenis4u/occupancy-103.json";
import occupancyEmpty from "./fixtures/tenis4u/occupancy-empty.json";
import courtAll from "./fixtures/tenis4u/court-all.json";

// 'use cache' is just an unused string outside Next's compiler; cacheLife isn't.
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { searchTenis4u, selectKrakowTennisClubs } from "@/lib/api/tenis4u";

const CLUB_IDS = [103, 204, 110, 104, 344, 218, 205];
const params = {
  date: "2026-10-25",
  from: "07:00",
  to: "23:00",
  forMinutes: 60,
};
const occupancyUrl = (id: number) => `https://api.tenis4u.pl/occupancy/${id}`;
const courtListUrl = "https://api.tenis4u.pl/court/all";

// The court list returns the fixture (7 Kraków tennis clubs plus entries the
// filter must drop). Club 103 has a free court; every other club is empty
// unless a test overrides it.
function routes(
  overrides: Record<number, () => Response> = {},
  courtList: () => Response = () => json(courtAll),
) {
  return {
    [courtListUrl]: courtList,
    ...Object.fromEntries(
      CLUB_IDS.map((id) => [
        occupancyUrl(id),
        overrides[id] ??
          (() => json(id === 103 ? occupancy103 : occupancyEmpty)),
      ]),
    ),
  };
}

const club103 = {
  id: "103",
  clubName: "Sport Factory Park",
  platform: "tenis4u",
  slots: [
    {
      from: "10:00",
      to: "13:00",
      courtName: "Kort 1",
      surfaceType: "hala mączka",
    },
  ],
  daySlots: [
    {
      from: "10:00",
      to: "13:00",
      courtName: "Kort 1",
      surfaceType: "hala mączka",
    },
  ],
  bookingUrl: "https://app.tenis4u.pl/court/103",
};

beforeEach(() => {
  stubFetch(routes());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("selectKrakowTennisClubs", () => {
  it("keeps active Kraków clubs that offer tennis, in list order", () => {
    expect(selectKrakowTennisClubs(courtAll).map((c) => c.id)).toEqual(
      CLUB_IDS,
    );
  });

  it("matches suburbs and addresses without Polish characters", () => {
    const clubs = selectKrakowTennisClubs([
      {
        id: 1,
        name: "A",
        address: "Kraków - Skawina",
        marker: "ACTIVE",
        sport_types: ["TENNIS"],
      },
      {
        id: 2,
        name: "B",
        address: "KRAKOW",
        marker: "ACTIVE",
        sport_types: ["TENNIS"],
      },
    ]);
    expect(clubs.map((c) => c.id)).toEqual([1, 2]);
  });

  it("trims club names", () => {
    const [club] = selectKrakowTennisClubs([
      {
        id: 1,
        name: "Tenis Kliny ",
        address: "Kraków",
        marker: "ACTIVE",
        sport_types: ["TENNIS"],
      },
    ]);
    expect(club.clubName).toBe("Tenis Kliny");
  });

  it("drops entries with no address or sport types", () => {
    expect(
      selectKrakowTennisClubs([{ id: 1, name: "A", marker: "ACTIVE" }]),
    ).toEqual([]);
  });
});

describe("searchTenis4u", () => {
  it("loads the court list, then requests occupancy for each club with the tenis4u headers", async () => {
    const fetchMock = stubFetch(routes());
    await searchTenis4u(params);
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).toEqual([courtListUrl, ...CLUB_IDS.map(occupancyUrl)]);
    for (const [, init] of fetchMock.mock.calls) {
      expect((init as RequestInit).headers).toMatchObject({
        "X-Tenis-User-Agent": "tenis4u-web-frontoffice/3.5.0",
      });
    }
  });

  it("maps a club with free slots for the searched date only", async () => {
    expect(await searchTenis4u(params)).toEqual([club103]);
  });

  it("drops clubs with no slots", async () => {
    const ids = (await searchTenis4u(params)).map((c) => c.id);
    expect(ids).toEqual(["103"]);
  });

  it("a club answering 500 does not drop the others", async () => {
    stubFetch(routes({ 204: () => json({}, 500) }));
    expect(await searchTenis4u(params)).toEqual([club103]);
  });

  it("a 500 is never treated as data, even with a usable body", async () => {
    // Guards the res.ok check that keeps failures out of the 'use cache' entry.
    stubFetch(routes({ 103: () => json(occupancy103, 500) }));
    expect(await searchTenis4u(params)).toEqual([]);
  });

  it("a network error on one club does not drop the others", async () => {
    stubFetch(
      routes({
        110: () => {
          throw new TypeError("fetch failed");
        },
      }),
    );
    expect(await searchTenis4u(params)).toEqual([club103]);
  });

  it('rejects when every club fails, so an outage is reported instead of looking like "nothing free"', async () => {
    const down = Object.fromEntries(
      CLUB_IDS.map((id) => [id, () => json({}, 503)]),
    );
    stubFetch(routes(down));
    await expect(searchTenis4u(params)).rejects.toThrow(
      "tenis4u: all 7 clubs failed",
    );
  });

  it("rejects when the court list answers 500, so the failure is never cached", async () => {
    const fetchMock = stubFetch(routes({}, () => json(courtAll, 500)));
    await expect(searchTenis4u(params)).rejects.toThrow(
      "tenis4u court list: 500",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects when no Kraków tennis club is in the list, so an empty list is never cached", async () => {
    stubFetch(routes({}, () => json([])));
    await expect(searchTenis4u(params)).rejects.toThrow(
      "no Kraków tennis clubs",
    );
  });

  it("does not fetch occupancy for hidden clubs", async () => {
    const fetchMock = stubFetch(routes());
    expect(await searchTenis4u(params, new Set(["103", "204"]))).toEqual([]);
    const urls = fetchMock.mock.calls.map(([url]) => url);
    expect(urls).not.toContain(occupancyUrl(103));
    expect(urls).not.toContain(occupancyUrl(204));
    expect(urls).toContain(occupancyUrl(110));
  });

  it("all clubs hidden returns [] with no occupancy calls", async () => {
    const fetchMock = stubFetch(routes());
    const all = new Set(CLUB_IDS.map(String));
    expect(await searchTenis4u(params, all)).toEqual([]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([courtListUrl]);
  });

  it("no hidden set behaves as before", async () => {
    expect(await searchTenis4u(params)).toEqual([club103]);
  });
});
