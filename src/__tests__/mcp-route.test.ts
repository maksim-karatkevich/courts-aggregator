import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { Platform, type ClubResult } from "@/lib/types";

// Providers and the database are mocked; everything between the HTTP request
// and runSearchCourts (token check, mcp-handler, the SDK, tool registration)
// is real.
vi.mock("@/lib/search", () => ({ searchAllProviders: vi.fn() }));
vi.mock("@/features/mcp/load-favorites", () => ({ loadFavorites: vi.fn() }));
vi.mock("@/features/mcp/load-hidden", () => ({ loadHidden: vi.fn() }));
vi.mock("@/db", () => ({ db: {} }));

import { DELETE, GET, POST } from "@/app/api/mcp/[token]/route";
import { searchAllProviders } from "@/lib/search";
import { loadFavorites } from "@/features/mcp/load-favorites";
import { loadHidden } from "@/features/mcp/load-hidden";

const hidden = { tenis4u: new Set(["h"]), twojtennis: new Set<string>() };
const a: ClubResult = {
  id: "a",
  clubName: "Club a",
  platform: Platform.Tenis4u,
  slots: [{ from: "10:00", to: "12:00" }],
  daySlots: [],
  bookingUrl: "https://example.com/a",
};

const params = (token: string) => ({ params: Promise.resolve({ token }) });
const handlers = { GET, POST, DELETE } as const;

// Routes the client's HTTP calls straight into the route handlers, no server.
function routeFetch(token: string) {
  return async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const req = new Request(input, init);
    const handler = handlers[req.method as keyof typeof handlers];
    if (!handler) return new Response(null, { status: 405 });
    return handler(req, params(token));
  };
}

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: "test", version: "0.0.0" });
  const transport = new StreamableHTTPClientTransport(
    new URL(`http://x/api/mcp/${token}`),
    {
      fetch: routeFetch(token),
    },
  );
  await client.connect(transport);
  return client;
}

let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  // Only Date is faked (timers stay real for the SDK); 2026-11-21 stays a future date.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-17T11:00:00Z"));
  process.env.MCP_SECRET = "s3cret";
  vi.mocked(searchAllProviders)
    .mockReset()
    .mockResolvedValue({ results: [a], failed: [] });
  vi.mocked(loadFavorites)
    .mockReset()
    .mockResolvedValue(new Set(["tenis4u:a"]));
  vi.mocked(loadHidden).mockReset().mockResolvedValue(hidden);
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.MCP_SECRET;
  consoleError.mockRestore();
});

describe("access", () => {
  it("404 for a wrong token, and providers are not called", async () => {
    const res = await POST(
      new Request("http://x/api/mcp/nope", { method: "POST", body: "{}" }),
      params("nope"),
    );
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("");
    expect(searchAllProviders).not.toHaveBeenCalled();
  });

  it("404 on GET and DELETE with a wrong token too", async () => {
    expect(
      (await GET(new Request("http://x/api/mcp/nope"), params("nope"))).status,
    ).toBe(404);
    expect(
      (
        await DELETE(
          new Request("http://x/api/mcp/nope", { method: "DELETE" }),
          params("nope"),
        )
      ).status,
    ).toBe(404);
  });

  it("404 when MCP_SECRET is unset, even for the old secret", async () => {
    delete process.env.MCP_SECRET;
    const res = await POST(
      new Request("http://x/api/mcp/s3cret", { method: "POST", body: "{}" }),
      params("s3cret"),
    );
    expect(res.status).toBe(404);
  });
});

describe("MCP over the route", () => {
  it("lists search_courts as a read-only tool", async () => {
    const client = await connect("s3cret");
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(["search_courts"]);
    expect(tools[0].annotations?.readOnlyHint).toBe(true);
    await client.close();
  });

  it("calls search_courts end to end", async () => {
    const client = await connect("s3cret");
    const res = await client.callTool({
      name: "search_courts",
      arguments: { dates: ["2026-11-21"] },
    });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toMatchObject({
      favoritesUnavailable: false,
      days: [
        {
          date: "2026-11-21",
          weekday: "Saturday",
          clubs: [{ clubName: "Club a", isFavorite: true }],
        },
      ],
    });
    expect(searchAllProviders).toHaveBeenCalledWith(
      { date: "2026-11-21", from: "07:00", to: "23:00", forMinutes: 60 },
      hidden,
    );
    await client.close();
  });

  it("rejects invalid arguments without searching", async () => {
    const client = await connect("s3cret");
    const res = await client
      .callTool({
        name: "search_courts",
        arguments: { dates: ["2026-11-21"], from: "20:00", to: "18:00" },
      })
      .catch((err: unknown) => ({ isError: true, err }));
    expect(res.isError).toBe(true);
    expect(searchAllProviders).not.toHaveBeenCalled();
    await client.close();
  });
});
