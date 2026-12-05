#!/usr/bin/env node
// Bulk-post artifacts from a list, as one of your accounts, so the gallery isn't empty.
//
//   node scripts/import-artifacts.mjs scripts/artifacts.example.txt --handle yourhandle
//   node scripts/import-artifacts.mjs my-list.json --handle yourhandle --prod
//
// --handle  the member to post as. Sign in to the app once first so the profile exists.
// --prod    post to the production deployment (default is the dev one in .env.local).
//
// A .txt list has one artifact per line:  url | title | pitch | category-slug
// (blank lines and lines starting with # are ignored). A .json list is an array of
// { url, title, pitch, category } objects. Categories: daily, office, fun, finance,
// dev, ai, games, toys, art, data, learn (the slugs in convex/seed.ts). Re-running is safe:
// links that member already posted are skipped.

import { readFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  if (i === -1) return undefined
  const [, value] = args.splice(i, 2)
  return value
}
const handle = flag("--handle")
const prod = args.includes("--prod") && args.splice(args.indexOf("--prod"), 1).length > 0
const file = args[0]

if (!file || !handle) {
  console.error("Usage: node scripts/import-artifacts.mjs <list.txt|list.json> --handle <member> [--prod]")
  process.exit(1)
}

const raw = readFileSync(resolve(file), "utf8")
let items
if (file.endsWith(".json")) {
  items = JSON.parse(raw)
} else {
  items = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((line, i) => {
      const [url, title, pitch, category] = line.split("|").map((p) => p.trim())
      if (!url || !title || !pitch || !category) {
        console.error(`Line ${i + 1} needs four parts: url | title | pitch | category\n  ${line}`)
        process.exit(1)
      }
      return { url, title, pitch, category }
    })
}
if (!Array.isArray(items) || items.length === 0) {
  console.error("Nothing to import.")
  process.exit(1)
}

console.log(`Importing ${items.length} artifact(s) as @${handle.replace(/^@/, "")} to ${prod ? "PRODUCTION" : "the dev deployment"}...`)
// Run through the local Convex CLI with an argv array (no shell), so the JSON needs no quoting.
const cli = resolve(appDir, "node_modules/convex/bin/main.js")
const run = spawnSync(
  process.execPath,
  [cli, "run", ...(prod ? ["--prod"] : []), "seed:importArtifacts", JSON.stringify({ handle, items })],
  { cwd: appDir, stdio: "inherit" }
)
process.exit(run.status ?? 1)
