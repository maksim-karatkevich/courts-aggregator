"use client";

import { useState } from "react";
import type { ClubRef, HiddenClub } from "../model/types";

export function HiddenClubRow({
  club,
  clubRef,
  onRestore,
}: {
  club: HiddenClub;
  clubRef: ClubRef;
  onRestore: (ref: ClubRef) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);

  const restore = async () => {
    setBusy(true);
    try {
      await onRestore(clubRef);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex items-center justify-between gap-2">
      <span className="min-w-0 break-words">
        {club.name}
        <span className="text-muted-foreground"> · {clubRef.platform}</span>
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => void restore()}
        className="shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
      >
        Pokaż ponownie
      </button>
    </li>
  );
}
