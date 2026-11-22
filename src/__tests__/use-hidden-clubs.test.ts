// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, type ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { Platform, type ClubResult } from "@/lib/types";
import { useHiddenClubs } from "@/features/account/hooks/use-hidden-clubs";
import type { HideToast } from "@/features/account/client/hide-toast";
import {
  HIDE_TOAST_KEY,
  PREFS_KEY,
  SAVE_ERROR_KEY,
} from "@/features/account/client/query-keys";
import type { Preferences } from "@/features/account/model/types";

const session = vi.hoisted(() => ({ signedIn: true }));

// Preferences come straight from the PREFS_KEY cache; the observer is disabled so
// invalidation never refetches (and overwrites) what the test seeded.
vi.mock("@/features/account/hooks/use-preferences", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  return {
    usePreferences: () => {
      const { data } = useQuery<Preferences>({
        queryKey: ["preferences"],
        queryFn: () => Promise.reject(new Error("unused")),
        enabled: false,
      });
      return {
        prefs: data ?? { favorites: [], booked: [], hidden: [] },
        signedIn: session.signedIn,
        failed: false,
        ready: true,
      };
    },
  };
});

const a = { platform: Platform.Tenis4u, clubId: "103" };
const KEY_A = "tenis4u:103";
const SEARCH = ["search", "u1", "2026-11-22", "10:00", "12:00", 60] as const;

function result(clubId: string): ClubResult {
  return {
    id: clubId,
    clubName: `Klub ${clubId}`,
    platform: Platform.Tenis4u,
    slots: [],
    daySlots: [],
    bookingUrl: "",
  };
}

type Calls = { method?: string; url: string; body?: unknown }[];
let calls: Calls;
let status: { PUT: number; DELETE: number };

beforeEach(() => {
  session.signedIn = true;
  status = { PUT: 204, DELETE: 204 };
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({
        method: init?.method,
        url,
        body: init?.body ? JSON.parse(init.body as string) : undefined,
      });
      const s = status[init?.method as "PUT" | "DELETE"] ?? 200;
      return new Response(null, { status: s });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(hidden = [{ club: KEY_A, name: "Klub A" }]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData<Preferences>(PREFS_KEY, {
    favorites: [],
    booked: [],
    hidden,
  });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const hook = renderHook(() => useHiddenClubs(), { wrapper });
  return { queryClient, hook, wrapper };
}

const toast = (qc: QueryClient) =>
  qc.getQueryData<HideToast | null>(HIDE_TOAST_KEY);

describe("hide", () => {
  it("adds to hidden and shows the toast", async () => {
    const { queryClient, hook } = setup([]);
    act(() => hook.result.current.hide(a, "Klub A"));
    await waitFor(() => expect(hook.result.current.isHidden(KEY_A)).toBe(true));
    expect(toast(queryClient)).toMatchObject({
      message: "Ukryto Klub A",
      undo: a,
    });
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      method: "PUT",
      url: "/api/me/hidden/tenis4u/103",
      body: { name: "Klub A" },
    });
  });

  it("rolls back on a failed PUT", async () => {
    status.PUT = 500;
    const { queryClient, hook } = setup([]);
    act(() => hook.result.current.hide(a, "Klub A"));
    await waitFor(() =>
      expect(queryClient.getQueryData(SAVE_ERROR_KEY)).toBeTruthy(),
    );
    expect(hook.result.current.isHidden(KEY_A)).toBe(false);
    expect(toast(queryClient)).toBeNull();
  });
});

describe("restore", () => {
  it("does not refetch when the club is in cached results", async () => {
    const { queryClient, hook, wrapper } = setup();
    const queryFn = vi.fn(async () => [] as ClubResult[]);
    queryClient.setQueryData(SEARCH, [result("103")]);
    renderHook(
      () => useQuery({ queryKey: SEARCH, queryFn, staleTime: 60_000 }),
      { wrapper },
    );
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("shown");
    expect(queryFn).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(hook.result.current.isHidden(KEY_A)).toBe(false),
    );
    expect(calls[0]).toMatchObject({ method: "DELETE" });
  });

  function observed(
    queryClient: QueryClient,
    queryFn: () => Promise<ClubResult[]>,
  ) {
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    return renderHook(
      () => useQuery({ queryKey: SEARCH, queryFn, staleTime: 60_000 }),
      { wrapper },
    );
  }

  it("refetches and reports no-slots when the club is not in results", async () => {
    const { queryClient, hook } = setup();
    const queryFn = vi.fn(async () => [] as ClubResult[]);
    const obs = observed(queryClient, queryFn);
    await waitFor(() => expect(obs.result.current.isSuccess).toBe(true));
    queryFn.mockClear();
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("no-slots");
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(toast(queryClient)).toMatchObject({
      message: "Klub A jest znowu widoczny — brak wolnych terminów w tym oknie",
      undo: null,
    });
  });

  it("reports shown when the refetch returns the club", async () => {
    const { queryClient, hook } = setup();
    let results: ClubResult[] = [];
    const obs = observed(queryClient, async () => results);
    await waitFor(() => expect(obs.result.current.isSuccess).toBe(true));
    results = [result("103")];
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("shown");
    expect(toast(queryClient)).toBeFalsy();
  });

  it("reports shown when the refetch throws", async () => {
    const { queryClient, hook } = setup();
    let fail = false;
    const obs = observed(queryClient, async () => {
      if (fail) throw new Error("boom");
      return [result("999")];
    });
    await waitFor(() => expect(obs.result.current.isSuccess).toBe(true));
    fail = true;
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("shown");
    expect(toast(queryClient)).toBeFalsy();
  });

  it("refetches an active query lacking the club even when an inactive one lists it", async () => {
    const { queryClient, hook } = setup();
    const W1 = ["search", "u1", "2026-11-21", "10:00", "12:00", 60];
    queryClient.setQueryData(W1, [result("103")]); // no observer: inactive
    const queryFn = vi.fn(async () => [] as ClubResult[]);
    const obs = observed(queryClient, queryFn);
    await waitFor(() => expect(obs.result.current.isSuccess).toBe(true));
    queryFn.mockClear();
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(outcome).toBe("no-slots");
  });

  it("restarts an in-flight search that still lists the club", async () => {
    const { queryClient, hook } = setup();
    queryClient.setQueryData(SEARCH, [result("103")]);
    // The first fetch (started before the restore) hangs; the restarted one excludes nothing.
    let n = 0;
    const queryFn = vi.fn(() =>
      ++n === 1
        ? new Promise<ClubResult[]>(() => {})
        : Promise.resolve([] as ClubResult[]),
    );
    observed(queryClient, queryFn);
    void queryClient.refetchQueries({ queryKey: SEARCH });
    await waitFor(() =>
      expect(queryClient.getQueryState(SEARCH)?.fetchStatus).toBe("fetching"),
    );
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(queryFn).toHaveBeenCalledTimes(2);
    expect(outcome).toBe("no-slots");
    expect(queryClient.getQueryData(SEARCH)).toEqual([]);
  });

  it("waits for a pending hide before sending the DELETE", async () => {
    const { hook } = setup([]);
    let releasePut!: () => void;
    const putGate = new Promise<void>((r) => (releasePut = r));
    const fetchMock = vi.mocked(fetch);
    const base = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if (init?.method === "PUT") await putGate;
      return base(url, init);
    });
    act(() => hook.result.current.hide(a, "Klub A"));
    let restored!: Promise<unknown>;
    act(() => {
      restored = hook.result.current.restore(a);
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    releasePut();
    await act(async () => {
      await restored;
    });
    expect(calls.map((c) => c.method)).toEqual(["PUT", "DELETE"]);
  });

  it("is shown without a toast when no search is active", async () => {
    const { queryClient, hook } = setup();
    queryClient.setQueryData(SEARCH, []);
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("shown");
    expect(toast(queryClient)).toBeFalsy();
  });

  it("rolls back on a failed DELETE", async () => {
    status.DELETE = 500;
    const { queryClient, hook } = setup();
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("failed");
    expect(hook.result.current.isHidden(KEY_A)).toBe(true);
    expect(queryClient.getQueryData(SAVE_ERROR_KEY)).toBeTruthy();
  });
});

describe("signed out", () => {
  it("is disabled and does nothing", async () => {
    session.signedIn = false;
    const { hook } = setup();
    expect(hook.result.current.enabled).toBe(false);
    expect(hook.result.current.hidden).toEqual([]);
    act(() => hook.result.current.hide(a, "Klub A"));
    let outcome;
    await act(async () => {
      outcome = await hook.result.current.restore(a);
    });
    expect(outcome).toBe("failed");
    expect(calls).toHaveLength(0);
  });
});
