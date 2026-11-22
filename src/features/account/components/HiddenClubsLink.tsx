"use client";

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useHiddenClubs } from "../hooks/use-hidden-clubs";
import { HiddenClubsList } from "./HiddenClubsList";

export function HiddenClubsLink() {
  const { enabled, hidden } = useHiddenClubs();
  if (!enabled || hidden.length === 0) return null;

  return (
    <Popover>
      <PopoverTrigger className="self-start rounded-md px-2 py-2 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
        Ukryte kluby ({hidden.length})
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto"
      >
        <PopoverTitle>Ukryte kluby</PopoverTitle>
        <HiddenClubsList />
      </PopoverContent>
    </Popover>
  );
}
