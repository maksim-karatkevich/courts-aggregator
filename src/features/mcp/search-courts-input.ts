import { z } from "zod";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

// True only for dates that exist: "2026-02-31" would otherwise roll over into March.
function isCalendarDate(date: string): boolean {
  const [y, m, d] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

// Today's date in Kraków as YYYY-MM-DD ('en-CA' formats dates that way).
function todayInWarsaw(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(
    new Date(),
  );
}

// The tool's input. The .describe() texts are what Claude reads when deciding
// how to call the tool, so they're written for Claude, not for developers.
export const searchCourtsInput = z
  .object({
    dates: z
      .array(
        z
          .string()
          .regex(DATE)
          .refine(isCalendarDate, "not a real calendar date")
          .refine(
            (d) => d >= todayInWarsaw(),
            "date is in the past (Europe/Warsaw)",
          ),
      )
      .min(1)
      .max(7)
      .describe(
        "Dates to search, YYYY-MM-DD (Europe/Warsaw). Pass all wanted days in one call.",
      ),
    from: z
      .string()
      .regex(TIME)
      .default("07:00")
      .describe("Earliest start time, HH:MM."),
    to: z
      .string()
      .regex(TIME)
      .default("23:00")
      .describe("Latest end time, HH:MM."),
    forMinutes: z
      .union([z.literal(60), z.literal(90), z.literal(120)])
      .default(60)
      .describe("Minimum free span in minutes. Longer spans are returned too."),
    favoritesOnly: z
      .boolean()
      .default(false)
      .describe(
        "Only the user's favorite clubs (the ones they starred in the app).",
      ),
  })
  // "HH:MM" strings compare correctly as plain strings.
  .refine((v) => v.from < v.to, {
    message: "from must be earlier than to",
    path: ["from"],
  });

export type SearchCourtsInput = z.output<typeof searchCourtsInput>;
