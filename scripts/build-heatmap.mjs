#!/usr/bin/env node
//
// Reads raw per-work counts from stdin (as emitted by generate-heatmap.sh),
// scores them, and writes public/heatmap.json.
//
// Input:  [{ "work_title": "Worm", "likes": 480, "drops": 130 }, …]
// Output: [{ "work_title": "Worm", "popularity": 610, "likability": 0.81 }, …]
//
// Usage: … | node scripts/build-heatmap.mjs <out-path> <max-cold>

import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join, resolve } from "node:path"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const [outPath = "public/heatmap.json", maxColdArg = "20"] = process.argv.slice(2)
const maxCold = Number(maxColdArg)

const die = (msg) => {
  console.error(`heatmap: ${msg}`)
  process.exit(1)
}

/**
 * Lower bound of the Wilson score interval — a conservative estimate of a
 * work's like rate given how few people have rated it. A work liked by 3 of 3
 * readers scores below one liked by 250 of 280, which is the point.
 */
function wilsonLowerBound(likes, n, z = 1.96) {
  if (n === 0) return 0
  const p = likes / n
  return (
    (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) /
    (1 + (z * z) / n)
  )
}

/**
 * The canonical work list, straight from the app. This is what makes a newly
 * added year row appear with zeros instead of vanishing, and what drops stale
 * titles left over in old analytics events without hardcoding their names.
 */
function canonicalTitles() {
  const src = readFileSync(join(root, "src/constants/webfic-data.ts"), "utf8")
  // Entries appear both inline and prettier-wrapped, so this is not anchored.
  const titles = [...src.matchAll(/\btitle:\s*"((?:[^"\\]|\\.)*)"/g)].map((m) =>
    m[1].replace(/\\(.)/g, "$1")
  )
  if (titles.length === 0) die("matched 0 titles — has webfic-data.ts changed shape?")
  const dupes = titles.filter((t, i) => titles.indexOf(t) !== i)
  if (dupes.length) die(`duplicate titles (they are the join key): ${dupes.join(", ")}`)

  // Titles are the join key across the DB, localStorage and this file, and they
  // survive several encoding boundaries on the way. A curly apostrophe once came
  // back through here as "â€™" (UTF-8 read as Windows-1252), silently orphaning
  // that work's heat. ASCII survives every hop; anything else is worth a look.
  const exotic = titles.filter((t) => /[^\x20-\x7E]/.test(t))
  if (exotic.length) {
    console.error(`heatmap: ${exotic.length} title(s) contain non-ASCII characters — prefer plain ' and "`)
    exotic.forEach((t) => console.error(`  ${t}`))
  }
  return titles
}

const raw = readFileSync(0, "utf8").trim()
if (!raw) die("query returned nothing — is the umami-db container running?")

let counts
try {
  counts = JSON.parse(raw)
} catch {
  die(`query output was not JSON:\n${raw.slice(0, 400)}`)
}
if (!Array.isArray(counts)) die("expected a JSON array of {work_title, likes, drops}")

const byTitle = new Map(counts.map((c) => [c.work_title, c]))
const titles = canonicalTitles()

const rows = titles.map((work_title) => {
  const { likes = 0, drops = 0 } = byTitle.get(work_title) ?? {}
  const popularity = likes + drops
  return { work_title, popularity, likability: wilsonLowerBound(likes, popularity) }
})

rows.sort((a, b) => b.likability - a.likability || b.popularity - a.popularity)

// Guards. A wrong WEBSITE_ID or EVENT_NAME still yields one row per title with
// every count zeroed, so row count alone proves nothing — that must not quietly
// replace a good heatmap with a blank one.
const total = rows.reduce((n, r) => n + r.popularity, 0)
if (total === 0) die("every work has zero selections — check WEBSITE_ID / EVENT_NAME")

const cold = rows.filter((r) => r.popularity === 0).map((r) => r.work_title)
if (cold.length > maxCold) {
  console.error(`heatmap: ${cold.length} works have no data (max ${maxCold}) — refusing to write.`)
  console.error(`  ${cold.join(", ")}`)
  die("raise MAX_COLD if this is expected (e.g. a whole new year row)")
}

const known = new Set(titles)
const unknown = counts.filter((c) => !known.has(c.work_title)).map((c) => c.work_title)
if (unknown.length) {
  console.error(`heatmap: ignored ${unknown.length} title(s) not in webfic-data.ts: ${unknown.join(", ")}`)
}
if (cold.length) {
  console.error(`heatmap: ${cold.length} work(s) with no data yet: ${cold.join(", ")}`)
}

// resolve, not join: -o may be given an absolute path
writeFileSync(resolve(root, outPath), JSON.stringify(rows) + "\n")
console.error(
  `heatmap: wrote ${outPath} — ${rows.length} works, ${total} selections, ` +
    `max popularity ${Math.max(...rows.map((r) => r.popularity))}`
)
