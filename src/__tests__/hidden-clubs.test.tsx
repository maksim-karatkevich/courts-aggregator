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
import { expectNoA11yViolations } from "./helpers/axe";
import type { SessionUser } from "@/lib/auth-client";

const restore = vi.fn();
const state = vi.hoisted(() => ({
  enabled: true,
  hidden: [] as { club: string; name: string }[],
}));
vi.mock("@/features/account/hooks/use-hidden-clubs", () => ({
  useHiddenClubs: () => ({
    enabled: state.enabled,
    hidden: state.hidden,
    isHidden: () => false,
    hide: vi.fn(),
    restore,
  }),
}));

import { AccountMenu } from "@/features/account/components/AccountMenu";
import { HiddenClubsLink } from "@/features/account/components/HiddenClubsLink";

const two = [
  { club: "tenis4u:1", name: "Alpha Club" },
  { club: "twojtennis:2", name: "Beta Club" },
];

const user = {
  name: "Jan",
  email: "jan@example.com",
  image: null,
} as SessionUser;

function renderWithClient(ui: React.ReactElement) {
  return render(
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  state.enabled = true;
  state.hidden = [...two];
  restore.mockReset();
  restore.mockResolvedValue("shown");
});
afterEach(cleanup);

describe("HiddenClubsLink", () => {
  it("is hidden when nothing is hidden or signed out", () => {
    state.hidden = [];
    const { container, rerender } = render(<HiddenClubsLink />);
    expect(container.textContent).toBe("");
    state.hidden = [...two];
    state.enabled = false;
    rerender(<HiddenClubsLink />);
    expect(container.textContent).toBe("");
  });

  it("shows the count and opens the list", async () => {
    render(<HiddenClubsLink />);
    fireEvent.click(screen.getByRole("button", { name: "Ukryte kluby (2)" }));
    expect(await screen.findByText("Alpha Club")).toBeTruthy();
    expect(screen.getByText("Beta Club")).toBeTruthy();
    expect(screen.getByText(/tenis4u/)).toBeTruthy();
    expect(screen.getByText(/twojtennis/)).toBeTruthy();
  });

  it("Pokaż ponownie calls restore with the parsed ref and disables until done", async () => {
    let resolve!: (v: string) => void;
    restore.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<HiddenClubsLink />);
    fireEvent.click(screen.getByRole("button", { name: "Ukryte kluby (2)" }));
    await screen.findByText("Alpha Club");
    const buttons = screen.getAllByRole("button", { name: /Pokaż ponownie/ });
    fireEvent.click(buttons[0]);
    expect(restore).toHaveBeenCalledWith({
      platform: "tenis4u",
      clubId: "1",
    });
    await waitFor(() =>
      expect(
        (
          screen.getAllByRole("button", {
            name: /Pokaż ponownie/,
          })[0] as HTMLButtonElement
        ).disabled,
      ).toBe(true),
    );
    expect(
      (
        screen.getAllByRole("button", {
          name: /Pokaż ponownie/,
        })[1] as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    resolve("shown");
    await waitFor(() =>
      expect(
        (
          screen.getAllByRole("button", {
            name: /Pokaż ponownie/,
          })[0] as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
  });

  it("opened list has no a11y violations", async () => {
    render(<HiddenClubsLink />);
    fireEvent.click(screen.getByRole("button", { name: "Ukryte kluby (2)" }));
    await screen.findByText("Alpha Club");
    await expectNoA11yViolations(document.body);
  });
});

describe("AccountMenu hidden clubs", () => {
  it("shows the entry and the list, and Wstecz returns", () => {
    renderWithClient(<AccountMenu user={user} />);
    fireEvent.click(screen.getByRole("button", { name: "Jan" }));
    fireEvent.click(screen.getByRole("button", { name: "Ukryte kluby (2)" }));
    expect(screen.getByText("Alpha Club")).toBeTruthy();
    expect(screen.getByText("Beta Club")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Wstecz" }));
    expect(screen.getByRole("button", { name: "Wyloguj" })).toBeTruthy();
  });

  it("has no entry when nothing is hidden", () => {
    state.hidden = [];
    renderWithClient(<AccountMenu user={user} />);
    fireEvent.click(screen.getByRole("button", { name: "Jan" }));
    expect(screen.queryByText(/Ukryte kluby/)).toBeNull();
  });
});
