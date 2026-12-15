import { utcDay } from "./visitor"

// Scoring (spec.md › Scoring). Pure helpers; the board job in convex/boards.ts feeds them.
//
// An artifact's score in a window:
//   first-time visitor-day × 1  +  returning visitor-day × 10  (+2 if they launched it that day)
//   + each person's first save of it (not the creator's) × 10
//   + each review first written in the window, by stars (5★ +20 … 1★ −20).
// Visits are already one row per visitor per artifact per day, and creators' own visits are
// never recorded. Creators can't review their own work; their own saves are skipped here.

export const WEIGHTS = {
  firstVisit: 1,
  returnVisit: 10,
  /** Once per visitor-day, on top of the visit: they launched it, in the frame or in its own tab. */
  open: 2,
  save: 10,
  /** By star count. A 5★ review is worth two return visits; 1★ takes the same away. */
  review: { 1: -20, 2: -10, 3: 0, 4: 10, 5: 20 } as Record<number, number>,
} as const

export const reviewWeight = (stars: number) => WEIGHTS.review[stars] ?? 0
export const visitWeight = (returning: boolean, opened = false) =>
  (returning ? WEIGHTS.returnVisit : WEIGHTS.firstVisit) + (opened ? WEIGHTS.open : 0)

/** Rising growth %: (this week − last week) / max(last week, RISING_FLOOR). Only growing artifacts. */
export const RISING_FLOOR = WEIGHTS.returnVisit
export function risingGrowth(current: number, previous: number): number | null {
  if (current <= 0 || current <= previous) return null
  return Math.round(((current - previous) / Math.max(previous, RISING_FLOOR)) * 100)
}

export const DAY_MS = 24 * 60 * 60 * 1000

/** The UTC day `n` days before `day` ("YYYY-MM-DD"). */
export const daysBefore = (day: string, n: number) =>
  utcDay(Date.parse(`${day}T00:00:00Z`) - n * DAY_MS)

/** Start of a UTC day in ms. */
export const dayStart = (day: string) => Date.parse(`${day}T00:00:00Z`)

/** Whole UTC days between `day` and `today` (0 = today). */
export const daysAgo = (today: string, day: string) =>
  Math.round((dayStart(today) - dayStart(day)) / DAY_MS)
