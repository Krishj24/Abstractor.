// All mock data for the Abstractor prototype. Swap this file for real queries later.
// "Today" in the prototype is 4 Dec 2026.

export const TODAY = "2026-12-04"

// ─── Categories ────────────────────────────────────────────────────────────

export type CategoryId =
  | "daily"
  | "office"
  | "fun"
  | "finance"
  | "dev"
  | "ai"
  | "games"
  | "toys"
  | "art"
  | "data"
  | "learn"

export type FolderColor =
  | "yellow" | "orange" | "red" | "pink" | "violet" | "blue" | "sky" | "teal" | "green" | "lime" | "white"

export type Category = {
  id: CategoryId
  color: FolderColor
  name: string
  /** Owner-defined neighbours, used for the feed's "in between" slice and Drift. */
  neighbours: CategoryId[]
}

export const categories: Category[] = [
  { id: "daily", color: "yellow", name: "Daily tools", neighbours: ["office", "data"] },
  { id: "office", color: "blue", name: "Office tools", neighbours: ["daily", "dev"] },
  { id: "fun", color: "pink", name: "Fun tools", neighbours: ["toys", "games"] },
  { id: "finance", color: "orange", name: "Finance & markets", neighbours: ["data", "daily"] },
  { id: "dev", color: "green", name: "Dev tools", neighbours: ["ai", "office"] },
  { id: "ai", color: "violet", name: "AI & agents", neighbours: ["dev", "learn"] },
  { id: "games", color: "red", name: "Games", neighbours: ["toys", "fun"] },
  { id: "toys", color: "sky", name: "Toys & experiments", neighbours: ["fun", "art"] },
  { id: "art", color: "white", name: "Visual & generative art", neighbours: ["toys", "learn"] },
  { id: "data", color: "teal", name: "Data & dashboards", neighbours: ["finance", "learn"] },
  { id: "learn", color: "lime", name: "Learning & explainers", neighbours: ["data", "ai"] },
]

export const categoryName = (id: CategoryId) =>
  categories.find((c) => c.id === id)?.name ?? id

// ─── People ────────────────────────────────────────────────────────────────

export type Person = {
  handle: string
  name: string
  bio: string
  hue: number // avatar tint
  links: { label: string; url: string }[]
  role: "member" | "owner"
  status: "active" | "banned"
  joined: string
}

export const CURRENT_USER_HANDLE = "kj"

export const people: Person[] = [
  {
    handle: "kj",
    name: "KJ",
    bio: "Builds tools I actually open every morning. Runs Abstractor.",
    hue: 75,
    links: [
      { label: "GitHub", url: "https://github.com/" },
      { label: "Site", url: "https://geo-cmx.vercel.app/" },
    ],
    role: "owner",
    status: "active",
    joined: "2026-09-12",
  },
  {
    handle: "miraok",
    name: "Mira Okafor",
    bio: "Generative art, small games, too many shaders.",
    hue: 330,
    links: [{ label: "X", url: "https://x.com/" }],
    role: "member",
    status: "active",
    joined: "2026-10-02",
  },
  {
    handle: "devr",
    name: "Dev Raghavan",
    bio: "Backend person who keeps making frontends for fun.",
    hue: 200,
    links: [{ label: "GitHub", url: "https://github.com/" }],
    role: "member",
    status: "active",
    joined: "2026-10-04",
  },
  {
    handle: "lenaf",
    name: "Lena Fischer",
    bio: "Data viz for people who hate charts.",
    hue: 160,
    links: [{ label: "Site", url: "https://example.com/" }],
    role: "member",
    status: "active",
    joined: "2026-10-09",
  },
  {
    handle: "tomasr",
    name: "Tomás Ruiz",
    bio: "Office tools that make meetings shorter.",
    hue: 40,
    links: [],
    role: "member",
    status: "active",
    joined: "2026-10-15",
  },
  {
    handle: "aikot",
    name: "Aiko Tanaka",
    bio: "Agents, evals, and the occasional toy.",
    hue: 280,
    links: [{ label: "GitHub", url: "https://github.com/" }],
    role: "member",
    status: "active",
    joined: "2026-10-18",
  },
  {
    handle: "samw",
    name: "Sam Whitfield",
    bio: "Vibe coder. Ships on Sundays.",
    hue: 20,
    links: [{ label: "X", url: "https://x.com/" }],
    role: "member",
    status: "active",
    joined: "2026-10-30",
  },
  {
    handle: "priyan",
    name: "Priya Nair",
    bio: "Explainers for things I didn't understand last year.",
    hue: 120,
    links: [{ label: "Site", url: "https://example.com/" }],
    role: "member",
    status: "active",
    joined: "2026-11-03",
  },
  {
    handle: "jonahb",
    name: "Jonah Bell",
    bio: "Terminal games and other bad ideas.",
    hue: 240,
    links: [],
    role: "member",
    status: "active",
    joined: "2026-11-11",
  },
  {
    handle: "zarah",
    name: "Zara Haddad",
    bio: "Small daily rituals, rendered as software.",
    hue: 100,
    links: [{ label: "GitHub", url: "https://github.com/" }],
    role: "member",
    status: "active",
    joined: "2026-11-20",
  },
  {
    handle: "freegainz",
    name: "FreeGainz Official",
    bio: "Claim your airdrop now!!!",
    hue: 0,
    links: [],
    role: "member",
    status: "banned",
    joined: "2026-11-28",
  },
]

export const personByHandle = (handle: string) =>
  people.find((p) => p.handle === handle)

// ─── Artifacts ─────────────────────────────────────────────────────────────

export type CoverShape = "orb" | "grid" | "wave" | "stripe" | "ring"
export type CoverShapeAspect = "tall" | "square" | "wide"

export type Artifact = {
  id: string
  title: string
  pitch: string
  url: string
  category: CategoryId
  creator: string
  postedAt: string
  embeddable: boolean
  status: "live" | "hidden"
  /** Generated cover art: two hues + a motif. Real artifacts would upload an image. */
  cover: { hues: [number, number]; shape: CoverShape; aspect: CoverShapeAspect }
  /** Last 7 days */
  week: { visitors: number; returning: number; reviews: { stars: number }[] }
  /** Last 30 days score, already computed */
  monthScore: number
  /** Places moved on the weekly board since last week (null = new entry) */
  movement: number | null
  /** Score growth over the previous week, used by Rising */
  growth: number
  totalReviews: number
  avgStars: number
}

const r = (...stars: number[]) => stars.map((s) => ({ stars: s }))

export const artifacts: Artifact[] = [
  {
    id: "geocmx",
    title: "GeoCmx",
    pitch: "Today's headlines, ranked by what they'll do to commodity prices — with an India angle and a track record.",
    url: "https://geo-cmx.vercel.app/",
    category: "finance",
    creator: "kj",
    postedAt: "2026-11-18",
    // The real site sends `frame-ancestors 'none'`, so it can't be shown in a frame.
    embeddable: false,
    status: "live",
    cover: { hues: [75, 30], shape: "ring", aspect: "tall" },
    week: { visitors: 1840, returning: 612, reviews: r(5, 5, 4, 5, 5, 4, 5) },
    monthScore: 9120,
    movement: 2,
    growth: 0.64,
    totalReviews: 19,
    avgStars: 4.7,
  },
  {
    id: "tabnap",
    title: "Tabnap",
    pitch: "Puts your forty open tabs to sleep and reads their titles back like a bedtime story.",
    url: "https://tabnap.example.dev",
    category: "toys",
    creator: "samw",
    postedAt: "2026-11-29",
    embeddable: true,
    status: "live",
    cover: { hues: [260, 300], shape: "orb", aspect: "square" },
    week: { visitors: 2410, returning: 140, reviews: r(5, 4, 5, 3, 5) },
    monthScore: 3300,
    movement: null,
    growth: 2.8,
    totalReviews: 5,
    avgStars: 4.4,
  },
  {
    id: "standup-roulette",
    title: "Standup Roulette",
    pitch: "Spins a wheel to decide who talks first at stand-up. Remembers who it picked yesterday.",
    url: "https://standup-roulette.example.app",
    category: "office",
    creator: "tomasr",
    postedAt: "2026-10-21",
    embeddable: true,
    status: "live",
    cover: { hues: [40, 10], shape: "ring", aspect: "square" },
    week: { visitors: 960, returning: 520, reviews: r(4, 5, 4) },
    monthScore: 6400,
    movement: -1,
    growth: 0.08,
    totalReviews: 22,
    avgStars: 4.3,
  },
  {
    id: "regex-garden",
    title: "Regex Garden",
    pitch: "Grow a regular expression like a plant. Every branch is a match.",
    url: "https://regex.garden.example.dev",
    category: "dev",
    creator: "devr",
    postedAt: "2026-10-28",
    embeddable: true,
    status: "live",
    cover: { hues: [150, 190], shape: "wave", aspect: "tall" },
    week: { visitors: 1320, returning: 380, reviews: r(5, 5, 4, 4) },
    monthScore: 6900,
    movement: 0,
    growth: 0.12,
    totalReviews: 17,
    avgStars: 4.5,
  },
  {
    id: "rent-or-buy",
    title: "Rent or Buy, Bengaluru",
    pitch: "Rent vs buy for Indian metros, with real stamp duty, maintenance and the EMI you'll actually pay.",
    url: "https://rentorbuy.example.in",
    category: "finance",
    creator: "lenaf",
    postedAt: "2026-11-05",
    embeddable: false,
    status: "live",
    cover: { hues: [190, 220], shape: "grid", aspect: "wide" },
    week: { visitors: 1110, returning: 290, reviews: r(4, 4, 5) },
    monthScore: 4800,
    movement: 1,
    growth: 0.31,
    totalReviews: 9,
    avgStars: 4.2,
  },
  {
    id: "prompt-diff",
    title: "Prompt Diff",
    pitch: "Run two prompts five times each and see the outputs side by side, highlighted.",
    url: "https://promptdiff.example.ai",
    category: "ai",
    creator: "aikot",
    postedAt: "2026-11-12",
    embeddable: true,
    status: "live",
    cover: { hues: [280, 220], shape: "stripe", aspect: "square" },
    week: { visitors: 1500, returning: 410, reviews: r(5, 4, 4, 5, 3) },
    monthScore: 5700,
    movement: 3,
    growth: 0.52,
    totalReviews: 11,
    avgStars: 4.3,
  },
  {
    id: "moth-orbit",
    title: "Moth Orbit",
    pitch: "Generative moths circle whatever your cursor is pointing at. They get bolder at night.",
    url: "https://mothorbit.example.art",
    category: "art",
    creator: "miraok",
    postedAt: "2026-11-01",
    embeddable: true,
    status: "live",
    cover: { hues: [330, 30], shape: "orb", aspect: "tall" },
    week: { visitors: 2050, returning: 180, reviews: r(5, 5, 5, 4) },
    monthScore: 5200,
    movement: -2,
    growth: -0.1,
    totalReviews: 14,
    avgStars: 4.8,
  },
  {
    id: "tiny-tycoon",
    title: "Tiny Tycoon",
    pitch: "Build a lemonade empire in three minutes. Then lose it in one.",
    url: "https://tinytycoon.example.games",
    category: "games",
    creator: "jonahb",
    postedAt: "2026-11-24",
    embeddable: true,
    status: "live",
    cover: { hues: [55, 95], shape: "grid", aspect: "square" },
    week: { visitors: 1730, returning: 330, reviews: r(4, 5, 4) },
    monthScore: 2900,
    movement: 5,
    growth: 1.4,
    totalReviews: 3,
    avgStars: 4.3,
  },
  {
    id: "meeting-cost",
    title: "Meeting Cost Ticker",
    pitch: "A live ticker of what this meeting is costing your company, in rupees per second.",
    url: "https://meetingcost.example.app",
    category: "office",
    creator: "tomasr",
    postedAt: "2026-11-09",
    embeddable: true,
    status: "live",
    cover: { hues: [10, 350], shape: "stripe", aspect: "wide" },
    week: { visitors: 880, returning: 260, reviews: r(5, 4) },
    monthScore: 3600,
    movement: -1,
    growth: 0.05,
    totalReviews: 2,
    avgStars: 4.5,
  },
  {
    id: "lunch-decider",
    title: "Lunch Decider",
    pitch: "Settles 'where do we eat' with a coin flip that remembers what you had on Tuesday.",
    url: "https://lunch.example.fun",
    category: "fun",
    creator: "samw",
    postedAt: "2026-11-15",
    embeddable: true,
    status: "live",
    cover: { hues: [20, 60], shape: "orb", aspect: "square" },
    week: { visitors: 990, returning: 310, reviews: r(4, 4, 5) },
    monthScore: 3900,
    movement: 1,
    growth: 0.22,
    totalReviews: 6,
    avgStars: 4.2,
  },
  {
    id: "cron-whisperer",
    title: "Cron Whisperer",
    pitch: "Explains cron lines in plain English — and writes them from plain English.",
    url: "https://cronwhisperer.example.dev",
    category: "dev",
    creator: "devr",
    postedAt: "2026-09-30",
    embeddable: true,
    status: "live",
    cover: { hues: [200, 170], shape: "ring", aspect: "square" },
    week: { visitors: 700, returning: 450, reviews: r(5) },
    monthScore: 5100,
    movement: 0,
    growth: 0.02,
    totalReviews: 31,
    avgStars: 4.6,
  },
  {
    id: "mandi-prices",
    title: "Mandi Prices",
    pitch: "Daily vegetable prices across 40 Indian mandis. Tomato watch included.",
    url: "https://mandiprices.example.in",
    category: "data",
    creator: "lenaf",
    postedAt: "2026-11-20",
    embeddable: true,
    status: "live",
    cover: { hues: [120, 40], shape: "grid", aspect: "tall" },
    week: { visitors: 760, returning: 340, reviews: r(5, 4, 4) },
    monthScore: 2600,
    movement: 4,
    growth: 0.9,
    totalReviews: 4,
    avgStars: 4.5,
  },
  {
    id: "git-blame-haiku",
    title: "git blame --haiku",
    pitch: "Turns your repo's blame output into haiku. Surprisingly cathartic.",
    url: "https://blamehaiku.example.dev",
    category: "toys",
    creator: "jonahb",
    postedAt: "2026-10-12",
    embeddable: false,
    status: "live",
    cover: { hues: [240, 200], shape: "stripe", aspect: "tall" },
    week: { visitors: 640, returning: 60, reviews: r(4) },
    monthScore: 2100,
    movement: -3,
    growth: -0.25,
    totalReviews: 8,
    avgStars: 4.0,
  },
  {
    id: "inbox-weather",
    title: "Inbox Weather",
    pitch: "Your inbox, as a weather forecast. Light drizzle from finance, storm warning from the client.",
    url: "https://inboxweather.example.app",
    category: "daily",
    creator: "zarah",
    postedAt: "2026-11-27",
    embeddable: true,
    status: "live",
    cover: { hues: [210, 250], shape: "wave", aspect: "square" },
    week: { visitors: 1210, returning: 260, reviews: r(5, 4, 5) },
    monthScore: 1900,
    movement: null,
    growth: 2.1,
    totalReviews: 3,
    avgStars: 4.7,
  },
  {
    id: "agent-relay",
    title: "Agent Relay",
    pitch: "Watch three small agents pass a task between them like a baton — and drop it.",
    url: "https://agentrelay.example.ai",
    category: "ai",
    creator: "aikot",
    postedAt: "2026-11-30",
    embeddable: true,
    status: "live",
    cover: { hues: [300, 260], shape: "ring", aspect: "tall" },
    week: { visitors: 1480, returning: 190, reviews: r(5, 4) },
    monthScore: 1600,
    movement: null,
    growth: 3.2,
    totalReviews: 2,
    avgStars: 4.5,
  },
  {
    id: "tide-clock",
    title: "Tide Clock",
    pitch: "When's the next high tide where you are. That's it. That's the app.",
    url: "https://tideclock.example.app",
    category: "daily",
    creator: "zarah",
    postedAt: "2026-10-05",
    embeddable: true,
    status: "live",
    cover: { hues: [190, 230], shape: "wave", aspect: "wide" },
    week: { visitors: 540, returning: 390, reviews: r(5, 5) },
    monthScore: 3400,
    movement: 0,
    growth: 0.01,
    totalReviews: 12,
    avgStars: 4.9,
  },
  {
    id: "gradient-roulette",
    title: "Gradient Roulette",
    pitch: "Spin for a CSS gradient nobody has used yet. Copy, paste, feel original.",
    url: "https://gradientroulette.example.art",
    category: "art",
    creator: "miraok",
    postedAt: "2026-10-19",
    embeddable: true,
    status: "live",
    cover: { hues: [20, 290], shape: "stripe", aspect: "square" },
    week: { visitors: 890, returning: 120, reviews: r(4, 3) },
    monthScore: 2300,
    movement: -2,
    growth: -0.15,
    totalReviews: 10,
    avgStars: 3.9,
  },
  {
    id: "keystroke-derby",
    title: "Keystroke Derby",
    pitch: "Horse racing, but the horses run on how fast you type real code snippets.",
    url: "https://keystrokederby.example.games",
    category: "games",
    creator: "jonahb",
    postedAt: "2026-11-02",
    embeddable: true,
    status: "live",
    cover: { hues: [100, 150], shape: "stripe", aspect: "tall" },
    week: { visitors: 1060, returning: 280, reviews: r(4, 4, 5, 2) },
    monthScore: 3500,
    movement: 1,
    growth: 0.18,
    totalReviews: 9,
    avgStars: 4.1,
  },
  {
    id: "attention-drawn",
    title: "Attention, Drawn",
    pitch: "How a transformer pays attention, drawn one token at a time. Scrub to rewind.",
    url: "https://attentiondrawn.example.edu",
    category: "learn",
    creator: "priyan",
    postedAt: "2026-11-08",
    embeddable: true,
    status: "live",
    cover: { hues: [260, 180], shape: "grid", aspect: "tall" },
    week: { visitors: 1390, returning: 300, reviews: r(5, 5, 5, 4) },
    monthScore: 4600,
    movement: 2,
    growth: 0.4,
    totalReviews: 13,
    avgStars: 4.8,
  },
  {
    id: "sql-detective",
    title: "SQL Detective",
    pitch: "Solve a murder in a small coastal town by writing SQL queries against the police database.",
    url: "https://sqldetective.example.edu",
    category: "learn",
    creator: "priyan",
    postedAt: "2026-10-26",
    embeddable: false,
    status: "live",
    cover: { hues: [0, 40], shape: "orb", aspect: "wide" },
    week: { visitors: 820, returning: 330, reviews: r(5, 4) },
    monthScore: 3800,
    movement: -1,
    growth: 0.04,
    totalReviews: 15,
    avgStars: 4.6,
  },
  {
    id: "rate-roaster",
    title: "Rate Roaster",
    pitch: "Tell it your freelance day rate. It roasts you, then tells you what to actually charge.",
    url: "https://rateroaster.example.fun",
    category: "fun",
    creator: "samw",
    postedAt: "2026-11-22",
    embeddable: true,
    status: "live",
    cover: { hues: [15, 345], shape: "ring", aspect: "tall" },
    week: { visitors: 1650, returning: 150, reviews: r(5, 4, 4, 5) },
    monthScore: 2400,
    movement: 6,
    growth: 1.1,
    totalReviews: 4,
    avgStars: 4.5,
  },
  {
    id: "sheet-tidy",
    title: "Sheet Tidy",
    pitch: "Paste a messy table from an email; get clean columns you can drop into Excel.",
    url: "https://sheettidy.example.app",
    category: "office",
    creator: "tomasr",
    postedAt: "2026-11-25",
    embeddable: true,
    status: "live",
    cover: { hues: [140, 110], shape: "grid", aspect: "square" },
    week: { visitors: 610, returning: 240, reviews: r(4) },
    monthScore: 1100,
    movement: null,
    growth: 0.7,
    totalReviews: 1,
    avgStars: 4.0,
  },
  {
    id: "rupee-vs-crude",
    title: "Rupee vs Crude",
    pitch: "Twenty years of the rupee against Brent crude. Scrub through it and watch them argue.",
    url: "https://rupeecrude.example.in",
    category: "data",
    creator: "lenaf",
    postedAt: "2026-10-14",
    embeddable: true,
    status: "live",
    cover: { hues: [60, 200], shape: "wave", aspect: "wide" },
    week: { visitors: 520, returning: 210, reviews: r(5) },
    monthScore: 2200,
    movement: 0,
    growth: 0.03,
    totalReviews: 7,
    avgStars: 4.4,
  },
  {
    id: "pomodoro-plant",
    title: "Pomodoro Plant",
    pitch: "A little plant that only grows while you're focused. Switch tabs and it wilts.",
    url: "https://pomodoroplant.example.app",
    category: "daily",
    creator: "zarah",
    postedAt: "2026-10-22",
    embeddable: true,
    status: "live",
    cover: { hues: [130, 90], shape: "orb", aspect: "tall" },
    week: { visitors: 930, returning: 470, reviews: r(5, 5, 4) },
    monthScore: 4900,
    movement: 1,
    growth: 0.1,
    totalReviews: 18,
    avgStars: 4.7,
  },
  {
    id: "useless-button",
    title: "The Button",
    pitch: "A button. It does nothing. 41,200 people have pressed it anyway.",
    url: "https://thebutton.example.fun",
    category: "toys",
    creator: "samw",
    postedAt: "2026-09-25",
    embeddable: true,
    status: "live",
    cover: { hues: [0, 0], shape: "orb", aspect: "square" },
    week: { visitors: 3100, returning: 90, reviews: r(5, 3, 4, 1, 5) },
    monthScore: 3700,
    movement: -4,
    growth: -0.3,
    totalReviews: 26,
    avgStars: 3.8,
  },
  {
    id: "token-meter",
    title: "Token Meter",
    pitch: "Paste a prompt, see what it costs across a dozen models, per call and per month.",
    url: "https://tokenmeter.example.ai",
    category: "ai",
    creator: "devr",
    postedAt: "2026-11-16",
    embeddable: true,
    status: "live",
    cover: { hues: [90, 60], shape: "stripe", aspect: "wide" },
    week: { visitors: 1180, returning: 420, reviews: r(4, 5, 4) },
    monthScore: 3900,
    movement: 2,
    growth: 0.36,
    totalReviews: 6,
    avgStars: 4.3,
  },
  {
    id: "orbit-sandbox",
    title: "Orbit Sandbox",
    pitch: "Drop planets, nudge them, watch Kepler's laws happen whether you like it or not.",
    url: "https://orbitsandbox.example.edu",
    category: "learn",
    creator: "miraok",
    postedAt: "2026-10-30",
    embeddable: true,
    status: "live",
    cover: { hues: [230, 280], shape: "ring", aspect: "square" },
    week: { visitors: 760, returning: 140, reviews: r(5, 4) },
    monthScore: 2500,
    movement: -1,
    growth: -0.05,
    totalReviews: 9,
    avgStars: 4.6,
  },
  {
    id: "pixel-sky",
    title: "Pixel Sky",
    pitch: "The sky above you right now, as 32 pixels. Updates every ten minutes.",
    url: "https://pixelsky.example.art",
    category: "art",
    creator: "zarah",
    postedAt: "2026-12-02",
    embeddable: true,
    status: "live",
    cover: { hues: [210, 30], shape: "grid", aspect: "tall" },
    week: { visitors: 450, returning: 40, reviews: r(5) },
    monthScore: 500,
    movement: null,
    growth: 4.0,
    totalReviews: 1,
    avgStars: 5.0,
  },
  {
    id: "env-diff",
    title: "Env Diff",
    pitch: "Diff two .env files without ever showing the values. Just which keys are missing.",
    url: "https://envdiff.example.dev",
    category: "dev",
    creator: "devr",
    postedAt: "2026-11-28",
    embeddable: true,
    status: "live",
    cover: { hues: [170, 140], shape: "stripe", aspect: "square" },
    week: { visitors: 690, returning: 220, reviews: r(5, 4) },
    monthScore: 900,
    movement: null,
    growth: 1.6,
    totalReviews: 2,
    avgStars: 4.5,
  },
  {
    id: "commitle",
    title: "Commitle",
    pitch: "Wordle, but every answer is a real commit message from a famous open-source repo.",
    url: "https://commitle.example.games",
    category: "games",
    creator: "jonahb",
    postedAt: "2026-10-08",
    embeddable: true,
    status: "live",
    cover: { hues: [110, 60], shape: "grid", aspect: "square" },
    week: { visitors: 1240, returning: 680, reviews: r(5, 5, 4) },
    monthScore: 6200,
    movement: 0,
    growth: 0.06,
    totalReviews: 24,
    avgStars: 4.6,
  },
  {
    id: "airdrop-claimer",
    title: "FREE AIRDROP CLAIMER 💰",
    pitch: "Connect your wallet to claim 5,000 free tokens before they run out!!!",
    url: "https://claim-free-gainz.example.xyz",
    category: "finance",
    creator: "freegainz",
    postedAt: "2026-11-28",
    embeddable: false,
    status: "hidden",
    cover: { hues: [50, 50], shape: "orb", aspect: "square" },
    week: { visitors: 210, returning: 2, reviews: r(1, 1) },
    monthScore: 0,
    movement: null,
    growth: 0,
    totalReviews: 2,
    avgStars: 1.0,
  },
]

export const artifactById = (id: string) => artifacts.find((a) => a.id === id)
export const liveArtifacts = artifacts.filter((a) => a.status === "live")

// ─── Scoring (the spec's rule, made concrete) ──────────────────────────────
// A return visit is worth 10 first-time visits, so tools people come back to beat
// drive-by toys. A 5★ review is worth 2 returns; stars push up or down.

export const SCORE_WEIGHTS = { returning: 5, firstTime: 0.5, review: 10 }

export function weekScore(a: Artifact) {
  const firstTime = a.week.visitors - a.week.returning
  const reviewPoints = a.week.reviews.reduce(
    (sum, rv) => sum + SCORE_WEIGHTS.review * ((rv.stars - 2.5) / 2.5),
    0
  )
  return Math.round(
    a.week.returning * SCORE_WEIGHTS.returning +
      firstTime * SCORE_WEIGHTS.firstTime +
      reviewPoints
  )
}

/** Average rating only shows from this many reviews up. */
export const MIN_REVIEWS_FOR_RATING = 3

/** Reports from distinct people that auto-hide an artifact. */
export const AUTO_HIDE_REPORTS = 5

// ─── Reviews (shown on artifact pages) ─────────────────────────────────────

export type Review = {
  id: string
  artifactId: string
  author: string
  stars: number
  note: string
  date: string
}

export const reviews: Review[] = [
  { id: "rv1", artifactId: "geocmx", author: "lenaf", stars: 5, note: "Open it with my coffee now. The 'did markets agree?' section is the honest bit most news sites skip.", date: "2026-12-03" },
  { id: "rv2", artifactId: "geocmx", author: "devr", stars: 5, note: "The India angle is what sold me. Wish the calendar had RBI meeting dates pinned.", date: "2026-12-02" },
  { id: "rv3", artifactId: "geocmx", author: "aikot", stars: 4, note: "Great when there's news. On quiet days it's a bit empty — maybe show yesterday's moves.", date: "2026-11-30" },
  { id: "rv4", artifactId: "geocmx", author: "tomasr", stars: 5, note: "Track record section is a flex. Respect for publishing your hit rate.", date: "2026-11-27" },
  { id: "rv5", artifactId: "geocmx", author: "priyan", stars: 4, note: "Learned what 'FII / DII net' means because of this.", date: "2026-11-24" },
  { id: "rv6", artifactId: "tabnap", author: "miraok", stars: 5, note: "I fell asleep. 10/10.", date: "2026-12-01" },
  { id: "rv7", artifactId: "tabnap", author: "jonahb", stars: 4, note: "The voice for 'Jira – Sprint 47' is perfect.", date: "2026-11-30" },
  { id: "rv8", artifactId: "tabnap", author: "zarah", stars: 5, note: "Actually closed 30 tabs after. Accidental productivity tool.", date: "2026-11-30" },
  { id: "rv9", artifactId: "meeting-cost", author: "samw", stars: 5, note: "Put this on the screen during an all-hands. Meeting ended early.", date: "2026-11-28" },
  { id: "rv10", artifactId: "meeting-cost", author: "kj", stars: 4, note: "Wish I could set salaries per person instead of an average.", date: "2026-11-21" },
  { id: "rv11", artifactId: "regex-garden", author: "kj", stars: 5, note: "First time a regex tool made me smile.", date: "2026-11-19" },
  { id: "rv12", artifactId: "regex-garden", author: "aikot", stars: 4, note: "Lovely. Lookbehinds grow a bit weird.", date: "2026-11-14" },
  { id: "rv13", artifactId: "regex-garden", author: "lenaf", stars: 5, note: "Sent to my whole team.", date: "2026-11-10" },
]

export const reviewsFor = (artifactId: string) =>
  reviews.filter((rv) => rv.artifactId === artifactId)

// ─── Reports (admin queue) ─────────────────────────────────────────────────

export type ReportReason = "broken" | "spam" | "harmful" | "stolen"

export const reportReasons: { id: ReportReason; label: string; hint: string }[] = [
  { id: "broken", label: "Broken or dead link", hint: "It doesn't load, or it's not what the card says." },
  { id: "spam", label: "Spam or self-promo junk", hint: "Ads, scams, referral bait." },
  { id: "harmful", label: "Harmful or offensive", hint: "Hateful, dangerous, or explicit content." },
  { id: "stolen", label: "Steals someone else's work", hint: "Someone else built this." },
]

export type Report = {
  id: string
  artifactId: string
  reporter: string
  reason: ReportReason
  date: string
  status: "open" | "dismissed" | "actioned"
}

export const reports: Report[] = [
  { id: "rp1", artifactId: "airdrop-claimer", reporter: "devr", reason: "spam", date: "2026-11-28", status: "open" },
  { id: "rp2", artifactId: "airdrop-claimer", reporter: "lenaf", reason: "spam", date: "2026-11-28", status: "open" },
  { id: "rp3", artifactId: "airdrop-claimer", reporter: "aikot", reason: "harmful", date: "2026-11-29", status: "open" },
  { id: "rp4", artifactId: "airdrop-claimer", reporter: "samw", reason: "spam", date: "2026-11-29", status: "open" },
  { id: "rp5", artifactId: "airdrop-claimer", reporter: "zarah", reason: "spam", date: "2026-11-29", status: "open" },
  { id: "rp6", artifactId: "git-blame-haiku", reporter: "tomasr", reason: "broken", date: "2026-12-02", status: "open" },
  { id: "rp7", artifactId: "gradient-roulette", reporter: "jonahb", reason: "stolen", date: "2026-12-03", status: "open" },
  { id: "rp8", artifactId: "useless-button", reporter: "priyan", reason: "broken", date: "2026-11-20", status: "dismissed" },
]

// ─── Taste (the signed-in user's category scores) ──────────────────────────
// Opening adds a little, time / returns / good reviews add more, bounces subtract.

export const myTaste: Record<CategoryId, number> = {
  finance: 42,
  data: 31,
  dev: 24,
  daily: 18,
  ai: 12,
  office: 9,
  learn: 6,
  games: 3,
  fun: 2,
  toys: 0,
  art: 0,
}

export const FEED_MIX = { taste: 0.6, between: 0.3, wildcard: 0.1 }

/**
 * Text-only tiles slipped into the wall between artifacts (Are.na-style), so the
 * feed reads like a pinboard, not a product grid. One every FEED_NOTE_EVERY cards.
 */
export type FeedNote =
  | { kind: "review"; reviewId: string }
  | { kind: "creator"; handle: string }
  | { kind: "room"; category: CategoryId }

export const FEED_NOTE_EVERY = 7

export const feedNotes: FeedNote[] = [
  { kind: "review", reviewId: "rv6" },
  { kind: "creator", handle: "miraok" },
  { kind: "review", reviewId: "rv9" },
  { kind: "room", category: "toys" },
  { kind: "review", reviewId: "rv1" },
  { kind: "creator", handle: "lenaf" },
  { kind: "review", reviewId: "rv13" },
]

/** Feed orderings. "For you" is the taste mix; the other two ignore taste. */
export const feedSorts = [
  { id: "for-you", label: "For you" },
  { id: "newest", label: "Newest" },
  { id: "random", label: "Random" },
] as const
export type FeedSort = (typeof feedSorts)[number]["id"]

// ─── Folders & saves (the signed-in user's own) ────────────────────────────
// Everyone has a "Saved" folder that can't be deleted; anything saved without picking
// a folder lands there. Folders are private to their owner.

export type Folder = {
  id: string
  name: string
  color: FolderColor
  artifactIds: string[]
  updated: string
  isDefault?: boolean
}

export const folderColors: FolderColor[] = [
  "yellow",
  "orange",
  "red",
  "pink",
  "violet",
  "blue",
  "sky",
  "teal",
  "green",
  "lime",
  "white",
]

export const myFolders: Folder[] = [
  {
    id: "saved",
    name: "Saved",
    color: "white",
    artifactIds: ["prompt-diff", "keystroke-derby", "pixel-sky"],
    updated: "2026-12-03",
    isDefault: true,
  },
  {
    id: "morning",
    name: "Morning routine",
    color: "yellow",
    artifactIds: ["tide-clock", "inbox-weather", "pomodoro-plant", "mandi-prices"],
    updated: "2026-12-02",
  },
  {
    id: "work-hacks",
    name: "Work hacks",
    color: "blue",
    artifactIds: ["sheet-tidy", "meeting-cost", "standup-roulette", "cron-whisperer", "env-diff", "token-meter"],
    updated: "2026-11-29",
  },
  {
    id: "pure-joy",
    name: "Pure joy",
    color: "pink",
    artifactIds: ["tabnap", "useless-button", "moth-orbit", "git-blame-haiku", "lunch-decider"],
    updated: "2026-12-01",
  },
  {
    id: "learn-later",
    name: "Learn this weekend",
    color: "lime",
    artifactIds: ["attention-drawn", "sql-detective", "orbit-sandbox"],
    updated: "2026-11-21",
  },
  {
    id: "gift-ideas",
    name: "Send to Dad",
    color: "orange",
    artifactIds: [],
    updated: "2026-11-30",
  },
]

/** Saving counts toward ranking like a return visit (one per person per artifact). */
export const SAVE_COUNTS_AS = "returning visit"

// ─── Leaderboards ──────────────────────────────────────────────────────────

export type BoardWindow = "rising" | "weekly" | "monthly"

export const boardDescriptions: Record<BoardWindow | "creators", string> = {
  rising: "Posted in the last 30 days, ranked by how fast their score is growing.",
  weekly: "Score earned in the last 7 days. Returning visitors count most.",
  monthly: "Score earned in the last 30 days. Old hits fall off.",
  creators: "The sum of each creator's artifact scores in the same window.",
}
