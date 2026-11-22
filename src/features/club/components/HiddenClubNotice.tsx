"use client";

import { useHiddenClubs } from "@/features/account/hooks/use-hidden-clubs";
import type { ClubRef } from "@/features/account/model/types";
import { BackLink } from "./BackLink";

export function HiddenClubNotice({
  club,
  backHref,
}: {
  club: ClubRef;
  backHref: string;
}) {
  const { restore } = useHiddenClubs();

  return (
    <main className="mx-auto w-full max-w-2xl p-3">
      <BackLink href={backHref} />
      <div className="flex flex-col items-center gap-3 py-8 text-sm">
        <p className="text-muted-foreground">Ten klub jest ukryty</p>
        <button
          type="button"
          onClick={() => void restore(club)}
          className="font-medium underline underline-offset-2"
        >
          Pokaż ponownie
        </button>
      </div>
    </main>
  );
}
