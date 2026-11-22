"use client";

import { EyeOff } from "lucide-react";
import { useFavorites } from "../hooks/use-favorites";
import { useHiddenClubs } from "../hooks/use-hidden-clubs";
import { clubKey } from "../model/club-key";
import type { ClubRef } from "../model/types";

export function HideButton({
  club,
  name,
  onHidden,
}: {
  club: ClubRef;
  name: string;
  onHidden?: () => void;
}) {
  const { enabled, hide } = useHiddenClubs();
  const { isFavorite } = useFavorites();
  // Favorites can't be hidden: unstar a club first if you no longer want it.
  if (!enabled || isFavorite(clubKey(club))) return null;

  return (
    <button
      type="button"
      aria-label="Ukryj klub"
      onClick={() => {
        hide(club, name);
        onHidden?.();
      }}
      className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:text-foreground"
    >
      <EyeOff aria-hidden className="size-4" />
    </button>
  );
}
