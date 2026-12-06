// Suggest a category from what someone typed (title + one-line pitch), so posting an F1
// standings board doesn't mean guessing which of twenty-six boxes it belongs in.
//
// Plain keyword scoring, no network and no model: it runs on every keystroke and the person
// always has the last word. Known slugs get a hand-written vocabulary below; any category
// (including ones the owner invents later) also matches on the words in its own name.

export type CategoryLike = { _id: string; name: string; slug: string }

export type Suggestion = {
  category: CategoryLike
  /** "sure" is safe to pre-select; "maybe" is only offered as a hint. */
  confidence: "sure" | "maybe"
}

// Single words match whole words (a trailing "s" is ignored); phrases match as written.
const KEYWORDS: Record<string, string[]> = {
  daily: [
    "habit", "todo", "to-do", "reminder", "timer", "pomodoro", "journal", "daily planner", "day planner", "calendar", "checklist",
    "routine", "daily", "converter", "unit converter", "calculator", "notes app",
  ],
  office: [
    "spreadsheet", "invoice", "pdf", "docs", "slides", "presentation", "meeting", "agenda", "template",
    "report", "csv", "excel", "contract", "payroll", "proposal", "tax", "resume", "workplace",
  ],
  fun: ["fun", "silly", "prank", "meme", "joke", "roast", "quiz", "trivia", "personality", "random generator"],
  finance: [
    "stock", "market", "forex", "trading", "invest", "investing", "investment", "budget", "expense", "tax",
    "loan", "emi", "mortgage", "commodity", "commodities", "finance", "financial", "bank", "banking",
    "inflation", "currency", "earnings", "mutual fund", "sip", "gdp", "rupee", "dollar", "portfolio tracker",
  ],
  dev: [
    "api", "json", "regex", "git", "github", "cli", "terminal", "debug", "debugger", "lint", "compiler", "sdk",
    "devtool", "deploy", "docker", "sql", "database", "snippet", "code", "coding", "formatter", "minify",
    "webhook", "framework", "library", "npm", "boilerplate", "repl", "developer", "developers",
  ],
  ai: [
    "ai", "llm", "gpt", "claude", "chatgpt", "agent", "prompt", "rag", "embedding", "openai", "anthropic",
    "gemini", "chatbot", "copilot", "neural", "machine learning", "ml", "diffusion", "language model",
    "transformer", "generative ai",
  ],
  games: [
    "game", "puzzle", "arcade", "multiplayer", "platformer", "rpg", "chess", "sudoku", "wordle", "roguelike",
    "tetris", "pong", "snake", "tic tac toe", "high score", "highscore", "shooter", "solitaire", "board game",
    "card game", "player", "levels",
  ],
  toys: [
    "toy", "experiment", "sandbox", "useless", "simulation", "simulator", "playground", "proof of concept",
    "prototype", "tinker", "weird", "for no reason", "pointless", "satisfying", "fidget",
  ],
  art: [
    "art", "generative", "shader", "canvas", "visuals", "glitch", "p5", "p5js", "three.js", "threejs", "webgl",
    "drawing", "paint", "painting", "pixel art", "pattern", "fractal", "kaleidoscope", "illustration", "poster",
    "aesthetic", "wallpaper", "particles", "creative coding",
  ],
  data: [
    "dashboard", "analytics", "chart", "visualization", "visualisation", "dataset", "metrics", "kpi",
    "statistics", "stats", "data viz", "insights", "graph", "data", "tracker",
  ],
  learn: [
    "learn", "learning", "tutorial", "explainer", "explained", "course", "lesson", "teach", "teaching",
    "education", "educational", "study", "flashcards", "interactive guide", "how it works", "beginner",
    "curriculum", "understand",
  ],
  sports: [
    "sports", "sport", "f1", "formula 1", "formula one", "grand prix", "race", "racing", "football", "soccer",
    "cricket", "ipl", "nba", "nfl", "tennis", "golf", "olympics", "league", "fixtures", "standings",
    "scoreboard", "scoreboards", "scores", "score board", "match", "athlete", "fantasy", "marathon", "fifa",
    "motogp", "nascar", "rugby", "hockey", "baseball", "badminton", "kabaddi", "lap", "lap times", "driver",
    "drivers", "tournament", "season",
  ],
  health: [
    "health", "fitness", "workout", "gym", "exercise", "yoga", "meditation", "mindfulness", "sleep", "diet",
    "nutrition", "calorie", "steps", "wellness", "medical", "symptom", "vitals", "heart rate", "blood pressure",
    "doctor", "mental health", "therapy", "hydration", "bmi", "healthcare",
  ],
  music: [
    "music", "song", "audio", "synth", "synthesizer", "beat", "drum", "piano", "guitar", "playlist", "spotify",
    "soundboard", "sound", "midi", "lyrics", "podcast", "radio", "instrument", "melody", "chord", "dj",
    "karaoke", "metronome", "sampler",
  ],
  news: [
    "news", "headline", "journalism", "newsletter", "rss", "politics", "geopolitics", "election", "briefing",
    "current events", "world events", "press",
  ],
  travel: [
    "travel", "trip", "itinerary", "flight", "hotel", "map", "route", "city", "cities", "tourism", "tourist",
    "vacation", "holiday", "airport", "visa", "destination", "geography", "country", "countries", "atlas",
    "transit", "commute", "road trip",
  ],
  food: [
    "food", "recipe", "cooking", "cook", "meal", "restaurant", "cafe", "coffee", "tea", "kitchen", "ingredient",
    "grocery", "baking", "menu", "chef", "cuisine", "cocktail", "wine", "snack",
  ],
  social: [
    "social", "chat", "community", "friends", "dating", "forum", "messaging", "messenger", "followers",
    "networking", "polls", "poll", "anonymous", "confession", "group chat", "meet people",
  ],
  design: [
    "design", "designer", "ui", "ux", "palette", "colour", "color", "colors", "colours", "font", "typography",
    "figma", "mockup", "wireframe", "icon", "logo", "gradient", "css", "tailwind", "layout", "design system",
    "moodboard", "svg",
  ],
  science: [
    "science", "space", "astronomy", "planet", "nasa", "rocket", "satellite", "chemistry", "biology",
    "climate", "quantum", "math", "maths", "mathematics", "genome", "periodic table", "telescope", "orbit",
    "universe", "physics", "geology", "ecology",
  ],
  portfolio: [
    "portfolio", "personal site", "personal website", "about me", "homepage", "link in bio", "linktree",
    "my projects", "my work", "my site", "my website", "blog", "resume site", "developer portfolio",
  ],
  writing: [
    "writing", "writer", "essay", "poem", "poetry", "story", "stories", "novel", "grammar", "spelling",
    "vocabulary", "dictionary", "translate", "translation", "language", "languages", "typing test", "markdown",
    "author", "word", "words", "text editor",
  ],
  automation: [
    "automation", "automate", "automated", "bot", "workflow", "scraper", "scraping", "cron", "zapier", "script",
    "scheduler", "pipeline", "telegram bot", "discord bot", "integration", "no-code",
  ],
  web3: [
    "web3", "blockchain", "ethereum", "bitcoin", "btc", "eth", "solana", "nft", "defi", "wallet", "token",
    "dao", "crypto", "cryptocurrency", "onchain", "on-chain", "smart contract", "dapp",
  ],
  entertainment: [
    "movie", "film", "tv", "series", "anime", "show", "book", "comic", "cinema", "imdb", "netflix", "watchlist",
    "trailer", "celebrity", "book club", "manga", "tv show", "reading list",
  ],
}

// Words in a category's own name that say nothing about the subject.
const NAME_STOPWORDS = new Set([
  "tools", "tool", "and", "the", "for", "other", "something", "else", "experiments", "explainers",
])

function normalise(text: string) {
  return ` ${text.toLowerCase().replace(/[^a-z0-9+.#\- ]+/g, " ").replace(/\s+/g, " ").trim()} `
}

/** Does `needle` (a word or phrase) appear in the normalised text as a whole word or phrase? */
function has(haystack: string, needle: string) {
  const n = needle.toLowerCase()
  return haystack.includes(` ${n} `) || haystack.includes(` ${n}s `) || (n.endsWith("s") && haystack.includes(` ${n.slice(0, -1)} `))
}

function score(title: string, pitch: string, words: string[]) {
  let total = 0
  for (const w of words) {
    // A word in the title says more than one buried in the pitch; longer phrases say more than short words.
    const weight = w.includes(" ") ? 2 : 1
    if (has(title, w)) total += weight * 2
    else if (has(pitch, w)) total += weight
  }
  return total
}

/**
 * Best guess at one category, or null when nothing in the text points anywhere.
 * "sure" needs a clear lead over the runner-up; anything weaker comes back as "maybe".
 */
export function suggestCategory(titleText: string, pitchText: string, categories: CategoryLike[]): Suggestion | null {
  const title = normalise(titleText)
  const pitch = normalise(pitchText)
  if (title.trim().length + pitch.trim().length < 3) return null

  const scored = categories
    .map((category) => {
      const own = category.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2 && !NAME_STOPWORDS.has(w))
      // Name words count a little extra: someone made that category because of exactly those words.
      return { category, points: score(title, pitch, KEYWORDS[category.slug] ?? []) + score(title, pitch, own) * 1.5 }
    })
    .filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)

  const best = scored[0]
  if (!best) return null
  const runnerUp = scored[1]?.points ?? 0
  const sure = best.points >= 3 && best.points - runnerUp >= 1.5
  return { category: best.category, confidence: sure ? "sure" : "maybe" }
}
