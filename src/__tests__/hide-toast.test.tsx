// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expectNoA11yViolations } from "./helpers/axe";
import { showHideToast } from "@/features/account/client/hide-toast";
import type { ClubRef } from "@/features/account/model/types";
import { Platform } from "@/lib/types";

const restore = vi.fn();
vi.mock("@/features/account/hooks/use-hidden-clubs", () => ({
  useHiddenClubs: () => ({
    enabled: true,
    hidden: [],
    isHidden: () => false,
    hide: vi.fn(),
    restore,
  }),
}));

import { HideToast } from "@/features/account/components/HideToast";

const a: ClubRef = { platform: Platform.Tenis4u, clubId: "a" };

// The query cache notifies observers on a timer, which fake timers hold back.
function show(client: QueryClient, message: string, undo: ClubRef | null) {
  act(() => {
    showHideToast(client, message, undo);
    vi.advanceTimersByTime(0);
  });
}

function flush() {
  act(() => {
    vi.advanceTimersByTime(0);
  });
}

function setup() {
  const client = new QueryClient();
  const utils = render(
    <QueryClientProvider client={client}>
      <HideToast />
    </QueryClientProvider>,
  );
  return { client, ...utils };
}

beforeEach(() => {
  vi.useFakeTimers();
  restore.mockReset();
  restore.mockResolvedValue("shown");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("HideToast", () => {
  it("keeps an empty status region without a toast", () => {
    setup();
    expect(screen.getByRole("status").textContent).toBe("");
    expect(screen.queryByRole("button", { name: "Cofnij" })).toBeNull();
  });

  it("fills the already-mounted status region so it gets announced", () => {
    const { client } = setup();
    const region = screen.getByRole("status");
    show(client, "Ukryto Klub A", a);
    expect(screen.getByRole("status")).toBe(region);
    expect(region.textContent).toContain("Ukryto Klub A");
  });

  it("restores the club on Cofnij and disappears", () => {
    const { client } = setup();
    show(client, "Ukryto Klub A", a);
    expect(screen.getByRole("status").textContent).toContain("Ukryto Klub A");
    fireEvent.click(screen.getByRole("button", { name: "Cofnij" }));
    flush();
    expect(restore).toHaveBeenCalledWith(a);
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("has no Cofnij when there is nothing to undo", () => {
    const { client } = setup();
    show(client, "Przywrócono Klub A", null);
    expect(screen.getByRole("status").textContent).toContain(
      "Przywrócono Klub A",
    );
    expect(screen.queryByRole("button", { name: "Cofnij" })).toBeNull();
  });

  it("disappears after 6 seconds", async () => {
    const { client } = setup();
    show(client, "Ukryto Klub A", a);
    expect(screen.getByRole("status").textContent).toContain("Ukryto Klub A");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    // The cache clears at 6000 ms; observers hear about it on the next tick.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("has no a11y violations", async () => {
    vi.useRealTimers();
    const { client, container } = setup();
    act(() => showHideToast(client, "Ukryto Klub A", a));
    await expectNoA11yViolations(container);
  });
});
