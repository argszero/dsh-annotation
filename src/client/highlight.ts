/**
 * Painting the mark on words we do not own.
 *
 * `CSS.highlights` colours a text range without touching the element tree, so
 * the conversation keeps rendering exactly as it did and the mark disappears
 * with one call. A browser without the API gets no marks; every other part of
 * the plugin still works, which is the point — a mark is a convenience, the
 * annotation is the feature.
 */

/** Name of the highlight this plugin registers, one per annotation set. */
const HIGHLIGHT = 'dsh-annotation'

/** What the browser needs to hold a highlight; absent in unsupported browsers. */
interface HighlightsLike {
  set(name: string, highlight: unknown): void
  delete(name: string): boolean
}

/** The constructor the browser exposes next to `CSS.highlights`. */
interface HighlightConstructor {
  new (...ranges: Range[]): unknown
}

/**
 * Whether this browser can paint marks at all.
 * @returns true when both the registry and the range container exist.
 */
export function canHighlight(): boolean {
  const caps = globalThis as { CSS?: { highlights?: HighlightsLike; Highlight?: HighlightConstructor } }
  return caps.CSS?.highlights !== undefined && caps.CSS?.Highlight !== undefined
}

/**
 * Replace the painted marks.
 * @param ranges - ranges to paint; an empty list clears them.
 * @returns whether the browser accepted the marks.
 */
export function paint(ranges: readonly Range[]): boolean {
  const caps = globalThis as { CSS?: { highlights?: HighlightsLike; Highlight?: HighlightConstructor } }
  const registry = caps.CSS?.highlights
  const Highlight = caps.CSS?.Highlight
  if (registry === undefined || Highlight === undefined) return false
  if (ranges.length === 0) {
    registry.delete(HIGHLIGHT)
    return true
  }
  registry.set(HIGHLIGHT, new Highlight(...ranges))
  return true
}

/** Remove every mark this plugin painted. */
export function clearPaint(): void {
  const caps = globalThis as { CSS?: { highlights?: HighlightsLike } }
  caps.CSS?.highlights?.delete(HIGHLIGHT)
}
