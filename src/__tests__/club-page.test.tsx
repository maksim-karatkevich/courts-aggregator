// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Platform, type ClubResult } from "@/lib/types";

let search = "";
let routeId = "c1";
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: routeId }),
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push, replace }),
}));

const push = vi.fn();
const replace = vi.fn();
const hide = vi.fn();
const restore = vi.fn();
let hiddenState = { enabled: false, hidden: false };
vi.mock("@/features/account/hooks/use-hidden-clubs", () => ({
  useHiddenClubs: () => ({
    enabled: hiddenState.enabled,
    hidden: [],
    isHidden: () => hiddenState.hidden,
    hide,
    restore,
  }),
}));

const panelProps = vi.fn();
vi.mock("@/features/calendar/components/CalendarPanel", () => ({
  CalendarPanel: (props: { club: ClubResult; leading?: ReactNode }) => {
    panelProps(props);
    return (
      <div>
        <span>{props.club.clubName}</span>
        {props.leading}
      </div>
    );
  },
}));

const sessionState = vi.hoisted(() => ({ userId: null, ready: true }));
vi.mock("@/features/account/hooks/use-session-state", () => ({
  useSessionState: () => sessionState,
}));

vi.mock("@/features/club/components/ClubListSkeleton", () => ({
  ClubListSkeleton: () => <div data-testid="skeleton" />,
}));

import { ClubPageContent } from "@/features/club/components/ClubPageContent";

const club: ClubResult = {
  id: "c1",
  clubName: "Klub Testowy",
  platform: Platform.Tenis4u,
  slots: [],
  daySlots: [],
  bookingUrl: "https://example.com",
};

let fetchMock: ReturnType<typeof vi.fn>;

function ok(body: ClubResult[]) {
  fetchMock.mockResolvedValue({ ok: true, json: async () => body });
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <ClubPageContent />
    </QueryClientProvider>,
  );
  return { client, ...utils };
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  panelProps.mockClear();
  routeId = "c1";
  push.mockClear();
  replace.mockClear();
  hide.mockClear();
  restore.mockClear();
  hiddenState = { enabled: false, hidden: false };
  sessionState.ready = true;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ClubPageContent", () => {
  it("renders the club and passes the URL window to the panel", async () => {
    search =
      "platform=tenis4u&date=2026-10-20&from=18:00&to=21:00&forMinutes=90";
    ok([{ ...club, id: "other", clubName: "Inny" }, club]);
    renderPage();
    expect(await screen.findByText("Klub Testowy")).toBeTruthy();
    const props = panelProps.mock.calls[0][0];
    expect(props.window).toEqual({ from: "18:00", to: "21:00" });
    expect(props.date).toBe("2026-10-20");
  });

  it("defaults the fetch window and passes window null when none in URL", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    ok([club]);
    renderPage();
    await screen.findByText("Klub Testowy");
    expect(fetchMock.mock.calls[0][0]).toContain("from=07%3A00&to=23%3A00");
    expect(panelProps.mock.calls[0][0].window).toBeNull();
  });

  it("treats garbage from/to like no window", async () => {
    search = "platform=tenis4u&date=2026-10-20&from=99:99&to=abc";
    ok([club]);
    renderPage();
    await screen.findByText("Klub Testowy");
    expect(panelProps.mock.calls[0][0].window).toBeNull();
  });

  it("shows a message when the club is not in the response", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    ok([{ ...club, id: "other" }]);
    renderPage();
    expect(
      await screen.findByText("Nie znaleziono wolnych terminów dla tego klubu"),
    ).toBeTruthy();
    expect(
      screen.getByText("← Wyniki").closest("a")?.getAttribute("href"),
    ).toBe("/");
  });

  it.each(["", "platform=bogus&date=2026-10-20"])(
    "rejects bad platform (%s) without fetching",
    async (q) => {
      search = q;
      renderPage();
      expect(await screen.findByText("Nieprawidłowy link")).toBeTruthy();
      expect(
        screen.getByText("← Wyniki").closest("a")?.getAttribute("href"),
      ).toBe("/");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("shows an error message when fetch fails", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    renderPage();
    expect(
      await screen.findByText(
        "Nie udało się wczytać terminów. Spróbuj ponownie.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("← Wyniki").closest("a")?.getAttribute("href"),
    ).toBe("/");
  });

  it("back link keeps the window when present", async () => {
    search =
      "platform=tenis4u&date=2026-10-20&from=18:00&to=21:00&forMinutes=90";
    ok([club]);
    renderPage();
    const link = await screen.findByText("← Wyniki");
    expect(link.closest("a")?.getAttribute("href")).toBe(
      "/?date=2026-10-20&from=18%3A00&to=21%3A00&forMinutes=90",
    );
  });

  it("back link goes to / without a window", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    ok([club]);
    renderPage();
    const link = await screen.findByText("← Wyniki");
    await waitFor(() =>
      expect(link.closest("a")?.getAttribute("href")).toBe("/"),
    );
  });

  it("decodes a percent-encoded route id before matching", async () => {
    routeId = "Klub%20Test";
    search = "platform=tenis4u&date=2026-10-20";
    ok([{ ...club, id: "Klub Test" }]);
    renderPage();
    expect(await screen.findByText("Klub Testowy")).toBeTruthy();
  });

  it("does not throw on a malformed encoded id", async () => {
    routeId = "%E0%A4%A";
    search = "platform=tenis4u&date=2026-10-20";
    ok([club]);
    renderPage();
    expect(
      await screen.findByText("Nie znaleziono wolnych terminów dla tego klubu"),
    ).toBeTruthy();
  });

  it("passes a plain id through unchanged", async () => {
    routeId = "abc-123";
    search = "platform=tenis4u&date=2026-10-20";
    ok([{ ...club, id: "abc-123" }]);
    renderPage();
    expect(await screen.findByText("Klub Testowy")).toBeTruthy();
  });

  it("matches on platform as well as id", async () => {
    search = "platform=twojtennis&date=2026-10-20";
    ok([club, { ...club, platform: Platform.TwojTennis, clubName: "Drugi" }]);
    renderPage();
    expect(await screen.findByText("Drugi")).toBeTruthy();
    expect(panelProps.mock.calls[0][0].club.platform).toBe("twojtennis");
  });

  it("treats an inverted window as no window", async () => {
    search = "platform=tenis4u&date=2026-10-20&from=21:00&to=18:00";
    ok([club]);
    renderPage();
    await screen.findByText("Klub Testowy");
    expect(panelProps.mock.calls[0][0].window).toBeNull();
  });

  it("renders with an impossible date without throwing", async () => {
    search = "platform=tenis4u&date=2026-02-30";
    ok([club]);
    renderPage();
    expect(await screen.findByText("Klub Testowy")).toBeTruthy();
    expect(panelProps.mock.calls[0][0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(panelProps.mock.calls[0][0].date).not.toBe("2026-02-30");
  });

  it("shows the skeleton while loading", () => {
    search = "platform=tenis4u&date=2026-10-20";
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByTestId("skeleton")).toBeTruthy();
  });

  it("shows the skeleton, not the not-found message, while the session resolves", () => {
    search = "platform=tenis4u&date=2026-10-20";
    sessionState.ready = false;
    ok([]);
    renderPage();
    expect(screen.getByTestId("skeleton")).toBeTruthy();
    expect(screen.queryByText(/Nie znaleziono wolnych terminów/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the hidden notice for a hidden club missing from results", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    hiddenState = { enabled: true, hidden: true };
    ok([]);
    renderPage();
    expect(await screen.findByText("Ten klub jest ukryty")).toBeTruthy();
    expect(screen.queryByText(/Nie znaleziono wolnych terminów/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pokaż ponownie" }));
    expect(restore).toHaveBeenCalledWith({
      platform: "tenis4u",
      clubId: "c1",
    });
  });

  it("keeps the not-found message when the club is not hidden", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    ok([]);
    renderPage();
    expect(
      await screen.findByText("Nie znaleziono wolnych terminów dla tego klubu"),
    ).toBeTruthy();
    expect(screen.queryByText("Ten klub jest ukryty")).toBeNull();
  });

  it("shows the hidden notice even when cached results still list the club", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    hiddenState = { enabled: true, hidden: true };
    ok([club]);
    renderPage();
    expect(await screen.findByText("Ten klub jest ukryty")).toBeTruthy();
    expect(screen.queryByText("Klub Testowy")).toBeNull();
  });

  it("shows the skeleton while refetching a missing club", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    ok([]);
    const { client } = renderPage();
    await screen.findByText("Nie znaleziono wolnych terminów dla tego klubu");
    fetchMock.mockReturnValue(new Promise(() => {}));
    void client.invalidateQueries();
    expect(await screen.findByTestId("skeleton")).toBeTruthy();
    expect(screen.queryByText(/Nie znaleziono wolnych terminów/)).toBeNull();
  });

  it("hiding from the club page goes back to results", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    hiddenState = { enabled: true, hidden: false };
    ok([club]);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Ukryj klub" }));
    expect(hide).toHaveBeenCalledWith(
      { platform: "tenis4u", clubId: "c1" },
      "Klub Testowy",
    );
    expect(replace).toHaveBeenCalledWith("/");
    expect(push).not.toHaveBeenCalled();
  });

  it("signed out: no hide button on the club page", async () => {
    search = "platform=tenis4u&date=2026-10-20";
    ok([club]);
    renderPage();
    await screen.findByText("Klub Testowy");
    expect(screen.queryByRole("button", { name: "Ukryj klub" })).toBeNull();
  });
});
