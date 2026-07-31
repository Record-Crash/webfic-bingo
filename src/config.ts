/** Shown as a watermark on the exported image. Bump when the work list changes. */
export const TABLE_VERSION = "v3"

/**
 * localStorage namespace. Kept separate from TABLE_VERSION because saved boards
 * are keyed by work *title*, so adding or reordering works does not invalidate
 * them — only bump this when saved state genuinely has to be thrown away.
 */
export const STORAGE_VERSION = "v2"

/**
 * Works shown per year row. The grid is COLUMNS wide; extra works are not rendered.
 *
 * Changing this reindexes allTitles, so any ?s= share code minted under the old
 * width decodes into a different board.
 */
export const COLUMNS = 13
