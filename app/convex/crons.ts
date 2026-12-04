import { cronJobs } from "convex/server"
import { internal } from "./_generated/api"

const crons = cronJobs()

// Leaderboards: rescore every live artifact and rewrite today's board snapshots.
// Idempotent: a rerun on the same UTC day replaces that day's rows.
crons.hourly("recompute boards", { minuteUTC: 5 }, internal.boards.recompute, {})

export default crons
