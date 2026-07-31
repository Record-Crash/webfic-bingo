import { getWebficTitle } from "../utils/webfic"
import type { Status, WebficItem } from "../types"

interface Props {
  item: WebficItem
  status: Status
  written: boolean
  onToggleStatus: (key: string) => void
  onToggleWritten: (key: string) => void
  wKeyPressed: boolean
  showHeatmap: boolean
  /** 0..1 popularity, or undefined for works with no analytics data yet */
  heat: number | undefined
}

export function WebficCell({
  item,
  status,
  written,
  onToggleStatus,
  onToggleWritten,
  wKeyPressed,
  showHeatmap,
  heat,
}: Props) {
  const key = getWebficTitle(item)
  let bgClass = ""
  if (status === "completed") bgClass = "bg-green-500"
  else if (status === "inprogress") bgClass = "bg-yellow-500"
  else if (status === "dropped") bgClass = "bg-red-500"

  const heatmapStyle =
    showHeatmap && !bgClass
      ? { backgroundColor: `rgba(59,130,246,${heat ?? 0})` }
      : {}

  function handleClick() {
    if (wKeyPressed) return onToggleWritten(key)
    return onToggleStatus(key)
  }

  return (
    <button
      className={[
        "relative h-20 w-24 border-l",
        "text-center shrink-0 p-1 cursor-pointer text-xs",
        bgClass,
      ].join(" ")}
      style={heatmapStyle}
      title={key}
      onClick={handleClick}
    >
      <span className="leading-normal w-full whitespace-normal line-clamp-4">
        {key}
      </span>
      {written && (
        <span className="absolute top-0 right-0 text-lg transform scale-x-[-1] pointer-events-none">
          🪶
        </span>
      )}
    </button>
  )
}
