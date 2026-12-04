/**
 * Where a piece of text sits inside a rendered element.
 *
 * A `Range` records the same string a walk of the element's text nodes
 * produces: the concatenation of every text node, in order, with nothing
 * inserted between them. That equality is what makes this file worth having —
 * offsets measured while the selection is live, and offsets measured later
 * when the reply is redrawn, are the same numbers as long as both sides walk
 * text nodes the same way.
 */

/** One text node and where its first character sits in the element's text. */
export interface TextNodeSpan {
  readonly node: Text
  readonly start: number
}

/**
 * Every text node under an element, in document order, with its offset.
 * @param root - element to walk.
 * @returns the spans; the offsets are positions in {@link textOf}.
 */
export function textNodesOf(root: Node): readonly TextNodeSpan[] {
  const spans: TextNodeSpan[] = []
  const walker = root.ownerDocument?.createTreeWalker(root, NodeFilter.SHOW_TEXT) ?? null
  if (walker === null) return spans
  let cursor = 0
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node as Text
    spans.push({ node: text, start: cursor })
    cursor += text.data.length
  }
  return spans
}

/**
 * The element's whole text, as `Range.toString()` sees it.
 * @param root - element to read.
 * @returns every text node's data, concatenated.
 */
export function textOf(root: Node): string {
  let text = ''
  for (const span of textNodesOf(root)) text += span.node.data
  return text
}

/**
 * The offset of a range endpoint within the element's text.
 * @param root - element the offset is measured in.
 * @param container - node the endpoint sits in.
 * @param offset - endpoint offset within that node.
 * @returns the position in {@link textOf}, or undefined when the node is not
 *   inside `root`.
 */
export function offsetOf(root: Node, container: Node, offset: number): number | undefined {
  const spans = textNodesOf(root)
  if (container.nodeType === Node.TEXT_NODE) {
    const span = spans.find(candidate => candidate.node === container)
    return span === undefined ? undefined : span.start + Math.min(offset, span.node.data.length)
  }
  // An element endpoint addresses a child index. The offset is the start of
  // the first text node at or after that child.
  const children = [...container.childNodes]
  const child = children[offset] ?? null
  if (child === null) {
    for (let index = spans.length - 1; index >= 0; index--) {
      const span = spans[index] as TextNodeSpan
      if (container.contains(span.node)) return span.start + span.node.data.length
    }
    return undefined
  }
  const next = spans.find(span => child === span.node || child.contains(span.node))
  return next?.start
}

/**
 * A range covering one span of the element's text.
 * @param root - element the offsets are measured in.
 * @param start - first character, inclusive.
 * @param end - last character, exclusive.
 * @returns the range, or undefined when either end falls outside the text.
 */
export function rangeOfSpan(root: Node, start: number, end: number): Range | undefined {
  const spans = textNodesOf(root)
  const point = (offset: number, tail: boolean): { node: Text; offset: number } | undefined => {
    for (const span of spans) {
      const stop = span.start + span.node.data.length
      // The tail answers where a span ending exactly on a boundary lands: the
      // end of the earlier node, so a selection never swallows the next one.
      if (offset < stop || (tail && offset === stop && span.node.data.length > 0)) {
        return { node: span.node, offset: offset - span.start }
      }
    }
    const last = spans[spans.length - 1]
    return last === undefined ? undefined : { node: last.node, offset: last.node.data.length }
  }
  const from = point(start, false)
  const to = point(end, true)
  if (from === undefined || to === undefined) return undefined
  const range = root.ownerDocument?.createRange()
  if (range === undefined || range === null) return undefined
  range.setStart(from.node, from.offset)
  range.setEnd(to.node, to.offset)
  return range
}
