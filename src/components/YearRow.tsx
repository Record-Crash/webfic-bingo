import type { Status, WebficItem } from "../types"
import { WebficCell } from "./WebficCell"
import { getWebficTitle } from "../utils/webfic"
import { COLUMNS } from "../config"

interface Props {
  yearLabel: string
  items: WebficItem[]
  statusMap: Record<string, Status>
  writtenMap: Record<string, boolean>
  autoFeathers: boolean
  showHeatmap: boolean
  heatmap: Record<string, number>
  wKeyPressed: boolean
  onToggleStatus: (key: string) => void
  onToggleWritten: (key: string) => void
}

export function YearRow({
  yearLabel,
  items,
  statusMap,
  writtenMap,
  autoFeathers,
  showHeatmap,
  heatmap,
  wKeyPressed,
  onToggleStatus,
  onToggleWritten,
}: Props) {
  return (
    <div className="flex border-b" key={yearLabel}>
      {/* h-20 matches WebficCell; the narrower width is deliberate. */}
      <div className="bg-gray-50 shrink-0 flex items-center justify-center font-bold p-1 h-20 w-16 md:w-20 border-black">
        <span className="text-sm md:text-base text-center">{yearLabel}</span>
      </div>
      <div className="flex">
        {items.slice(0, COLUMNS).map((item) => (
          <WebficCell
            key={getWebficTitle(item)}
            item={item}
            status={statusMap[getWebficTitle(item)] ?? "none"}
            written={!!writtenMap[getWebficTitle(item)]}
            wKeyPressed={autoFeathers ? true : wKeyPressed}
            showHeatmap={showHeatmap}
            heat={heatmap[getWebficTitle(item)]}
            onToggleStatus={onToggleStatus}
            onToggleWritten={onToggleWritten}
          />
        ))}
        {/* Filler must match WebficCell's box exactly, or a short row leaves a
            step in the grid. */}
        {Array.from({ length: Math.max(0, COLUMNS - items.length) }).map(
          (_, i) => (
            <div key={i} className="h-20 w-24 border-l bg-gray-50" />
          )
        )}
        <div className="w-0 h-20" />
      </div>
    </div>
  )
}
