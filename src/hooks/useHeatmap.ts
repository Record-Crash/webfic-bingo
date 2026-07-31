import { useState, useEffect } from "react"

type OpacityMap = Record<string, number>

// module-level cache so we only ever fetch once
let heatmapPromise: Promise<OpacityMap> | null = null

/**
 * Popularity per work, normalised to 0..1 against the most-selected work.
 *
 * Call this once and pass the result down — calling it per cell gives every
 * cell its own copy of the map and its own effect. Works absent from
 * heatmap.json (a freshly added year row) simply have no entry.
 *
 * @param enabled fetch only when the heatmap setting is actually on
 */
export function useHeatmap(enabled: boolean): OpacityMap {
  const [map, setMap] = useState<OpacityMap>({})

  useEffect(() => {
    if (!enabled) return
    let active = true

    if (!heatmapPromise) {
      heatmapPromise = fetch("/heatmap.json")
        .then((r) => {
          if (!r.ok) throw new Error(`heatmap.json: HTTP ${r.status}`)
          return r.json()
        })
        .then((arr: { work_title: string; popularity: number }[]) => {
          const max = Math.max(...arr.map((e) => e.popularity), 1)
          const normalized: OpacityMap = {}
          arr.forEach(({ work_title, popularity }) => {
            normalized[work_title] = popularity / max
          })
          return normalized
        })
        .catch((err) => {
          // Drop the rejected promise so toggling the setting can retry
          // instead of latching onto a permanently failed fetch.
          heatmapPromise = null
          throw err
        })
    }

    heatmapPromise
      .then((m) => {
        if (active) setMap(m)
      })
      .catch((err) => {
        console.error("Failed to load heatmap.json", err)
      })

    return () => {
      active = false
    }
  }, [enabled])

  return map
}
