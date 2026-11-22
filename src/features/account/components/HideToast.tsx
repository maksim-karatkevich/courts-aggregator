"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  dismissHideToast,
  type HideToast as Toast,
} from "../client/hide-toast";
import { HIDE_TOAST_KEY } from "../client/query-keys";
import { useHiddenClubs } from "../hooks/use-hidden-clubs";

export function HideToast() {
  const queryClient = useQueryClient();
  const { restore } = useHiddenClubs();
  const { data: toast } = useQuery<Toast | null>({
    queryKey: HIDE_TOAST_KEY,
    queryFn: () => null,
    initialData: null,
    staleTime: Infinity,
  });
  if (!toast) return null;

  const { undo } = toast;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border bg-card px-4 py-2 text-sm shadow-lg"
    >
      <span>{toast.message}</span>
      {undo && (
        <button
          type="button"
          onClick={() => {
            void restore(undo);
            dismissHideToast(queryClient);
          }}
          className="font-semibold text-blue-600 hover:underline"
        >
          Cofnij
        </button>
      )}
    </div>
  );
}
