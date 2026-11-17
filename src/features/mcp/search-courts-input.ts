import { z } from 'zod'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^\d{2}:\d{2}$/

// The tool's input. The .describe() texts are what Claude reads when deciding
// how to call the tool, so they're written for Claude, not for developers.
export const searchCourtsInput = z
  .object({
    dates: z
      .array(z.string().regex(DATE))
      .min(1)
      .max(7)
      .describe('Dates to search, YYYY-MM-DD (Europe/Warsaw). Pass all wanted days in one call.'),
    from: z.string().regex(TIME).default('07:00').describe('Earliest start time, HH:MM.'),
    to: z.string().regex(TIME).default('23:00').describe('Latest end time, HH:MM.'),
    forMinutes: z
      .union([z.literal(60), z.literal(90), z.literal(120)])
      .default(60)
      .describe('Minimum free span in minutes. Longer spans are returned too.'),
    favoritesOnly: z
      .boolean()
      .default(false)
      .describe("Only the user's favorite clubs (the ones they starred in the app)."),
  })
  // "HH:MM" strings compare correctly as plain strings.
  .refine((v) => v.from < v.to, { message: 'from must be earlier than to', path: ['from'] })

export type SearchCourtsInput = z.output<typeof searchCourtsInput>
