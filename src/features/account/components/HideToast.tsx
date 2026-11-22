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
  const undo = toast?.undo;
  // The live region stays mounted and empty, so screen readers announce what gets put in it.
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto w-fit max-w-md"
    >
      {toast && (
        <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-2 text-sm shadow-lg">
          <span className="min-w-0">{toast.message}</span>
          {undo && (
            <button
              type="button"
              onClick={() => {
                void restore(undo);
                dismissHideToast(queryClient);
              }}
              className="shrink-0 font-semibold text-blue-600 hover:underline"
            >
              Cofnij
            </button>
          )}
        </div>
      )}
    </div>
  );
}
