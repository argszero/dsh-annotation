/**
 * Turning a live browser selection into an anchor, at the one moment it exists.
 *
 * The conversation dispatches a gesture synchronously, and that dispatch is the
 * last moment the selection is still on the page. So everything the anchor
 * needs — the selected words, the text around them, and where the selection sat
 * in the reply — is read here, in one pass, and nothing is deferred.
 *
 * The reply is not addressed by a DOM node or a character index of its own.
 * Both are rebuilt from scratch whenever the conversation re-renders, so the
 * anchor keeps words instead: the quote, plus 32 characters on each side. The
 * offset is recorded too, but only as the tie-breaker when the same words
 * appear twice.
 */
import { alignEnd, alignStart } from './well-formed.ts'
import { CONTEXT, type QuoteAnchor } from './anchor.ts'
import { offsetOf, textOf } from './text-map.ts'

/** What a captured selection knows beyond the anchor itself. */
export interface Captured {
  readonly anchor: QuoteAnchor
  /** The element the words were selected in, for highlighting while it lives. */
  readonly source: HTMLElement
}

/**
 * Read the selection the browser currently holds inside one interaction area.
 * @param area - the mounted text interaction area to stay within.
 * @returns the captured anchor and its source element, or undefined when there
 *   is no single usable selection inside the area.
 */
export function captureSelection(area: HTMLElement | null): Captured | undefined {
  const selection = window.getSelection()
  if (selection === null || selection.rangeCount !== 1 || selection.isCollapsed) return undefined
  const range = selection.getRangeAt(0)
  const source = sourceOf(range.startContainer, area)
  if (source === undefined || source !== sourceOf(range.endContainer, area)) return undefined
  const whole = textOf(source)
  const start = offsetOf(source, range.startContainer, range.startOffset)
  const end = offsetOf(source, range.endContainer, range.endOffset)
  if (start === undefined || end === undefined || end <= start) return undefined
  const quote = whole.slice(start, end)
  // Trim outside whitespace but keep the offsets pointing at real characters.
  const lead = quote.length - quote.trimStart().length
  const text = quote.trim()
  if (text === '') return undefined
  const from = alignStart(whole, start + lead)
  const to = alignEnd(whole, from + text.length)
  return {
    source,
    anchor: {
      kind: 'quote',
      text,
      before: whole.slice(alignStart(whole, Math.max(0, from - CONTEXT)), from),
      after: whole.slice(to, alignEnd(whole, to + CONTEXT)),
      offset: from,
    },
  }
}

/** The nearest text interaction source containing a node, if it is in the area. */
function sourceOf(node: Node, area: HTMLElement | null): HTMLElement | undefined {
  const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element)
  const source = element?.closest<HTMLElement>('[data-text-interaction-source]') ?? undefined
  if (source === undefined) return undefined
  if (source.closest('[hidden], [inert], [data-text-interaction-exclude]') !== null) return undefined
  return area === null || area.contains(source) ? source : undefined
}
