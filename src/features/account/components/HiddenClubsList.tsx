"use client";

import { useHiddenClubs } from "../hooks/use-hidden-clubs";
import { parseClubKey } from "../model/club-key";
import { HiddenClubRow } from "./HiddenClubRow";

export function HiddenClubsList() {
  const { hidden, restore } = useHiddenClubs();

  const rows = hidden.flatMap((club) => {
    const ref = parseClubKey(club.club);
    return ref ? [{ club, ref }] : [];
  });
  if (!rows.length)
    return <p className="text-muted-foreground">Brak ukrytych klubów</p>;

  return (
    <ul className="flex flex-col gap-2">
      {rows.map(({ club, ref }) => (
        <HiddenClubRow
          key={club.club}
          club={club}
          clubRef={ref}
          onRestore={restore}
        />
      ))}
    </ul>
  );
}
