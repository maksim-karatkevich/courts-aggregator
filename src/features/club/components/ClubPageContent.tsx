"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { Platform } from "@/lib/types";
import { CalendarPanel } from "@/features/calendar/components/CalendarPanel";
import { useSearchResults } from "@/features/search/hooks/use-search-results";
import {
  parseClubSearch,
  toQueryString,
  toSearchParams,
} from "@/features/search/model/search-url";
import { HideButton } from "@/features/account/components/HideButton";
import { useHiddenClubs } from "@/features/account/hooks/use-hidden-clubs";
import { clubKey } from "@/features/account/model/club-key";
import { BackLink } from "./BackLink";
import { ClubListSkeleton } from "./ClubListSkeleton";
import { HiddenClubNotice } from "./HiddenClubNotice";
import { decodeClubId } from "../club-href";

const PLATFORMS: readonly string[] = Object.values(Platform);

function Message({
  children,
  backHref,
}: {
  children: string;
  backHref: string;
}) {
  return (
    <main className="mx-auto w-full max-w-2xl p-3">
      <BackLink href={backHref} />
      <p className="py-8 text-center text-sm text-muted-foreground">
        {children}
      </p>
    </main>
  );
}

export function ClubPageContent() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const { isHidden } = useHiddenClubs();
  const rawPlatform = sp.get("platform");
  const platform = PLATFORMS.includes(rawPlatform ?? "")
    ? (rawPlatform as Platform)
    : null;

  const search = parseClubSearch(sp, format(new Date(), "yyyy-MM-dd"));
  const params = toSearchParams(search);
  const query = useSearchResults(platform ? params : null);

  const backHref = search.window ? `/?${toQueryString(params)}` : "/";

  if (!platform) return <Message backHref="/">Nieprawidłowy link</Message>;
  const clubId = decodeClubId(id);
  const ref = { platform, clubId };
  // Before the lookup: cached results (e.g. after Back) may still list a hidden club.
  if (isHidden(clubKey(ref)))
    return <HiddenClubNotice club={ref} backHref={backHref} />;
  if (query.isPending) return <ClubListSkeleton />;
  if (query.isError)
    return (
      <Message backHref={backHref}>
        Nie udało się wczytać terminów. Spróbuj ponownie.
      </Message>
    );

  const club = query.data?.find(
    (c) => c.platform === platform && c.id === clubId,
  );
  if (!club) {
    // E.g. right after "Pokaż ponownie": the refetch may still bring the club back.
    if (query.isFetching) return <ClubListSkeleton />;
    return (
      <Message backHref={backHref}>
        Nie znaleziono wolnych terminów dla tego klubu
      </Message>
    );
  }

  return (
    <main className="mx-auto w-full max-w-2xl p-3">
      <CalendarPanel
        page
        club={club}
        date={search.date}
        window={search.window}
        leading={
          <>
            <BackLink href={backHref} />
            <HideButton
              club={{ platform, clubId: club.id }}
              name={club.clubName}
              onHidden={() => router.replace(backHref)}
            />
          </>
        }
      />
    </main>
  );
}
