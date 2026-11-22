// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSearchResults } from "@/features/search/hooks/use-search-results";

const session = vi.hoisted(() => ({
  userId: null as string | null,
  ready: true,
}));
vi.mock("@/features/account/hooks/use-session-state", () => ({
  useSessionState: () => session,
}));

const params = {
  date: "2026-10-20",
  from: "18:00",
  to: "21:00",
  forMinutes: 90,
};

function newClient(staleTime = 0) {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime } },
  });
}

function setup(p: typeof params | null, queryClient = newClient()) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return renderHook(() => useSearchResults(p), { wrapper });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  session.userId = null;
  session.ready = true;
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useSearchResults", () => {
  it("never fetches without params", () => {
    setup(null);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches once with the query string and returns the JSON", async () => {
    fetchMock.mockResolvedValue(Response.json([{ id: "a" }]));
    const { result } = setup(params);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/search?date=2026-10-20&from=18%3A00&to=21%3A00&forMinutes=90",
    );
    expect(result.current.data).toEqual([{ id: "a" }]);
  });

  it("goes to the error state on a non-OK response", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
    const { result } = setup(params);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error).message).toBe("Search failed: 500");
  });

  it("waits for the session before fetching", async () => {
    fetchMock.mockResolvedValue(Response.json([]));
    session.ready = false;
    const { result, rerender } = setup(params);
    expect(fetchMock).not.toHaveBeenCalled();
    session.ready = true;
    rerender();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps a separate cache per user", async () => {
    // A Response body can be read once, so build a fresh one per call.
    fetchMock.mockImplementation(async () => Response.json([]));
    // Fresh forever, so only a different key can cause the second fetch.
    const queryClient = newClient(Infinity);
    session.userId = "u1";
    const first = setup(params, queryClient);
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    session.userId = null;
    const second = setup(params, queryClient);
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
