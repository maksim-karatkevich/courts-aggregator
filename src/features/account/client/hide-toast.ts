import type { QueryClient } from "@tanstack/react-query";
import type { ClubRef } from "../model/types";
import { HIDE_TOAST_KEY } from "./query-keys";

// The toast after hiding or restoring a club, kept in the query cache (like the save error)
// so the hook that raises it and the component that shows it need no shared parent state.
export const HIDE_TOAST_MS = 6000;

export type HideToast = {
  token: number;
  message: string;
  undo: ClubRef | null;
};

// Each toast gets a new token and its timer clears only that token, so an older toast's
// timer never hides a newer one early.
let lastToken = 0;

export function showHideToast(
  queryClient: QueryClient,
  message: string,
  undo: ClubRef | null,
): void {
  const token = ++lastToken;
  const toast: HideToast = { token, message, undo };
  queryClient.setQueryData<HideToast | null>(HIDE_TOAST_KEY, toast);
  setTimeout(() => {
    queryClient.setQueryData<HideToast | null>(HIDE_TOAST_KEY, (current) =>
      current?.token === token ? null : current,
    );
  }, HIDE_TOAST_MS);
}

export function dismissHideToast(queryClient: QueryClient): void {
  queryClient.setQueryData<HideToast | null>(HIDE_TOAST_KEY, null);
}
