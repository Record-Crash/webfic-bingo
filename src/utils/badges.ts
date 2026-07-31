import { data } from "./webfic"
import { isRead } from "./status"
import { COLUMNS } from "../config"
import type { Status, Data, WebficItem } from "../types"

export interface BadgeDef {
  name: string
  description: string
  image: string

  /** per-item selector */
  filter?: (item: (typeof data)[string][0], globalIndex: number) => boolean

  /** full-grid test (e.g. Bingo) */
  test?: (statusMap: Record<string, Status>, data: Data) => boolean
}

/**
 * A line is complete when every one of its cells is filled and read. Cells are
 * optional because a short row leaves holes — a hole can never complete a line.
 */
type Line = (WebficItem | undefined)[]

/**
 * Bingo: any full row, column, or (on a square board) diagonal.
 *
 * The board is only as wide as what is actually rendered, so this mirrors the
 * COLUMNS slice YearRow applies — otherwise works that exist in the data but
 * sit off the right edge of the grid would count toward a line nobody can see.
 */
function bingoTest(statusMap: Record<string, Status>, data: Data): boolean {
  const height = Object.keys(data).length
  const width = Math.min(
    COLUMNS,
    Math.max(0, ...Object.values(data).map((row) => row.length))
  )
  if (height === 0 || width === 0) return false

  // Normalise every row to exactly `width` cells so rows, columns and diagonals
  // are all uniform-length lines with `undefined` marking a gap.
  const grid: Line[] = Object.values(data).map((row) =>
    Array.from({ length: width }, (_, c) => row[c])
  )

  const rows: Line[] = grid
  const cols: Line[] = Array.from({ length: width }, (_, c) =>
    grid.map((row) => row[c])
  )
  const lines: Line[] = [...rows, ...cols]

  // Diagonals are only meaningful on a square board. The grid is currently
  // taller than it is wide (13x12), so they are skipped; making it square
  // brings them back with no change here.
  if (height === width) {
    lines.push(grid.map((row, i) => row[i]))
    lines.push(grid.map((row, i) => row[width - 1 - i]))
  }

  return lines.some((line) =>
    line.every((item) => item !== undefined && isRead(statusMap[item.title]))
  )
}

export function isBadgeUnlocked(
  badge: BadgeDef,
  statusMap: Record<string, Status>
): boolean {
  const allItems = Object.values(data).flat()

  // full‐grid test wins if provided
  if (badge.test) {
    return badge.test(statusMap, data)
  }

  // if no per‐item filter, cannot unlock
  if (!badge.filter) {
    return false
  }

  // pick the items via badge.filter
  const candidates = allItems.filter((item: WebficItem, idx: number) =>
    badge.filter!(item, idx)
  )

  // an author badge with no matching works must not unlock for free
  if (candidates.length === 0) return false

  // must have completed or dropped each one
  return candidates.every((item: WebficItem) => isRead(statusMap[item.title]))
}

export const badgeDefinitions: BadgeDef[] = [
  {
    name: "Rationalist",
    description: "Read all works by Eliezer Yudkowsky",
    image: "yud.png",
    filter: (item) => item.tags.includes("yudkowsky"),
  },
  {
    name: "Whale",
    description: "Read all works by Alexander Wales",
    image: "wales.png",
    filter: (item) => item.tags.includes("wales"),
  },
  {
    name: "Ender of History",
    description: "Read all works by Bavitz",
    image: "bavitz.png",
    filter: (item) => item.tags.includes("bavitz"),
  },
  {
    name: "Stockholm Syndrome",
    description: "Read all works by Wildbow",
    image: "wildbow.png",
    filter: (item) => item.tags.includes("wildbow"),
  },
  {
    name: "Bingo!",
    description: "Complete a full row, column, or diagonal",
    image: "bingo.png",
    test: bingoTest,
  },
]
