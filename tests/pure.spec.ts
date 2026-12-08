/**
 * The pure half, tested without a host.
 *
 * These four modules decide every coordinate the plugin writes down: which
 * words a quote covers, which lines a selection spans, where a box sits on a
 * page, and what the composed message looks like. Nothing here touches the DOM
 * or the conversation, so the tests run on plain values.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CONTEXT, locate, quoteOf } from '../src/client/anchor.ts'
import { MAX_QUOTE_LINE, composeMessage, quoteLines } from '../src/client/compose.ts'
import { lineRangeOf, lineStartsOf, lineTextsIn } from '../src/client/lines.ts'
import type { Annotation } from '../src/client/model.ts'
import { decodeAnnotations, encodeAnnotations } from '../src/client/model.ts'
import { formatRect, normalizeRect, parseRect, rectContains, rectOfBox } from '../src/client/region.ts'

test('a quote keeps the words and the text on both sides', () => {
  const source = 'alpha beta gamma delta'
  const anchor = quoteOf(source, 6, 10)
  assert.equal(anchor.text, 'beta')
  assert.equal(anchor.before, 'alpha ')
  assert.equal(anchor.after, ' gamma delta')
  assert.equal(anchor.offset, 6)
})

test('a quote trims context that runs off either end', () => {
  const anchor = quoteOf('short', 0, 5, CONTEXT)
  assert.equal(anchor.before, '')
  assert.equal(anchor.after, '')
})

test('a quote is found again by its words and its surroundings', () => {
  const source = 'one two two three'
  const anchor = quoteOf(source, 0, 3)
  const found = locate({ ...anchor, text: 'two', offset: 4 }, source)
  assert.deepEqual(found, { start: 4, end: 7 })
})

test('a quote that moved keeps its identity through its surrounding words', () => {
  // The anchor covers `middle part`, and its `before` is `the `. In the moved
  // text the words start after `prefix the `, which is eleven characters.
  const anchor = quoteOf('the middle part', 4, 15)
  const moved = `prefix ${'the middle part'} suffix`
  assert.equal(locate(anchor, moved)?.start, 11)
})

test('a quote that is gone is reported missing rather than guessed', () => {
  const anchor = quoteOf('vanished words', 0, 13)
  assert.equal(locate(anchor, 'nothing of the sort here'), undefined)
})

test('an empty quote is never located', () => {
  assert.equal(locate({ kind: 'quote', text: '', before: '', after: '', offset: 0 }, 'anything'), undefined)
})

test('line numbers count from one and stay inside the text', () => {
  const text = 'a\nb\nc'
  assert.deepEqual(lineStartsOf(text), [0, 2, 4])
  assert.deepEqual(lineRangeOf(text, 0, 1), { start: 1, end: 1 })
  assert.deepEqual(lineRangeOf(text, 0, 5), { start: 1, end: 3 })
  assert.deepEqual(lineTextsIn(text, 2, 2), ['b'])
})

test('a trailing newline does not create an extra line', () => {
  assert.deepEqual(lineTextsIn('a\nb\n', 1, 9), ['a', 'b'])
})

test('a box is recorded as percentages of the page, whichever corner is first', () => {
  const forward = normalizeRect({ x: 100, y: 50 }, { x: 300, y: 150 }, 1000, 500)
  const backward = normalizeRect({ x: 300, y: 150 }, { x: 100, y: 50 }, 1000, 500)
  assert.deepEqual(forward, backward)
  assert.deepEqual(forward, { x: 10, y: 10, w: 20, h: 20 })
})

test('a box writes and reads back the standard notation', () => {
  const rect = normalizeRect({ x: 0, y: 0 }, { x: 500, y: 250 }, 1000, 500)
  assert.equal(formatRect(rect), 'xywh=percent:0,0,50,50')
  assert.deepEqual(parseRect(formatRect(rect)), rect)
  assert.equal(parseRect('nonsense'), undefined)
})

test('a degenerate page yields an empty box rather than NaN', () => {
  assert.deepEqual(normalizeRect({ x: 1, y: 1 }, { x: 2, y: 2 }, 0, 0), { x: 0, y: 0, w: 0, h: 0 })
})

test('an object is inside a box when all four of its edges are', () => {
  const outer = { x: 10, y: 10, w: 40, h: 40 }
  assert.equal(rectContains(outer, { x: 20, y: 20, w: 10, h: 10 }), true)
  assert.equal(rectContains(outer, { x: 40, y: 40, w: 20, h: 20 }), false)
})

test('a shape position in points becomes the same percentage box', () => {
  const rect = rectOfBox({ x: 72, y: 72, width: 144, height: 72 }, { width: 720, height: 720 })
  assert.deepEqual(rect, { x: 10, y: 10, w: 20, h: 10 })
})

test('one annotation composes to quote, the marked words, then the sentence', () => {
  const annotation: Annotation = {
    id: 'a', sessionId: 's', at: 1, note: 'why twice?',
    anchor: { kind: 'quote', text: 'appear twice', before: 'and ', after: ' here', offset: 4 },
  }
  // The extra line exists so the model knows which of those words was marked:
  // the context is there to locate the quote, not to widen it.
  assert.equal(composeMessage([annotation]),
    '> and appear twice here\n选中：`appear twice`\nwhy twice?')
})

test('a quote that covers the whole context needs no marked-words line', () => {
  const annotation: Annotation = {
    id: 'a', sessionId: 's', at: 1, note: 'look',
    anchor: { kind: 'quote', text: 'whole', before: '', after: '', offset: 0 },
  }
  assert.equal(composeMessage([annotation]), '> whole\nlook')
})

test('several annotations are numbered and separated', () => {
  const one: Annotation = {
    id: 'a', sessionId: 's', at: 1, note: 'first',
    anchor: { kind: 'lines', path: 'src/a.ts', start: 3, end: 4, lines: ['x', 'y'] },
  }
  const two: Annotation = {
    id: 'b', sessionId: 's', at: 2, note: 'second',
    anchor: { kind: 'region', path: 'deck.pptx', page: 3, rect: { x: 10, y: 10, w: 20, h: 20 }, inside: ['legend'], cells: 'Sheet1!B4:F20' },
  }
  const message = composeMessage([one, two])
  assert.match(message, /^1\. src\/a\.ts:3-4/)
  assert.match(message, /2\. deck\.pptx 第 3 页/)
  assert.match(message, /xywh=percent:10,10,20,20/)
  assert.match(message, /区域：Sheet1!B4:F20/)
})

test('an annotation with no sentence is not sent', () => {
  const annotation: Annotation = {
    id: 'a', sessionId: 's', at: 1, note: '   ',
    anchor: { kind: 'quote', text: 'x', before: '', after: '', offset: 0 },
  }
  assert.equal(composeMessage([annotation]), '')
  assert.equal(composeMessage([]), '')
})

test('stored annotations survive a round trip and drop unusable entries', () => {
  const annotation: Annotation = {
    id: 'a', sessionId: 's', at: 1, note: 'n',
    anchor: { kind: 'quote', text: 'x', before: '', after: '', offset: 0 },
  }
  const raw = encodeAnnotations([annotation])
  assert.deepEqual(decodeAnnotations(raw), [annotation])
  assert.deepEqual(decodeAnnotations('not json'), [])
  assert.deepEqual(decodeAnnotations(JSON.stringify([{ id: 1 }, { anchor: { kind: 'nope' } }, null])), [])
})

/**
 * A character made of two code units is one character.
 *
 * `slice()` counts UTF-16 code units, so a range worked out from a click can end
 * between the halves of an astral character — every mathematical italic letter a
 * PDF hands back is one. Half a pair is a lone surrogate: it survives into the
 * session log, and from then on the server rejects every request that carries it.
 * These cases pin the three places a cut can land mid-pair.
 */

/** `𝒙` — MATHEMATICAL ITALIC SMALL X, the character the report's PDF yields. */
const ASTRA = '\u{1D499}'

test('a quote whose context begins mid-pair keeps whole characters', () => {
  // The selection starts right after an astral character, and the context window
  // reaches back one unit too far — into the middle of that character.
  const source = `${ASTRA}${'x'.repeat(CONTEXT - 1)}SELECTED`
  const anchor = quoteOf(source, ASTRA.length + CONTEXT - 1, source.length)
  assert.equal(anchor.text.isWellFormed(), true, 'the quote itself is whole')
  assert.equal(anchor.before.isWellFormed(), true, 'the context before is whole')
  assert.equal(anchor.before.startsWith(ASTRA), true, 'the half pair is grown back into both units')
})

test('a quote whose context ends mid-pair keeps whole characters', () => {
  const source = `SELECTED${'x'.repeat(CONTEXT - 1)}${ASTRA}tail`
  const anchor = quoteOf(source, 0, 'SELECTED'.length)
  assert.equal(anchor.after.isWellFormed(), true, 'the context after is whole')
  assert.equal(anchor.after.endsWith(ASTRA), true)
})

test('a selection that starts or ends mid-pair takes the whole character', () => {
  const source = `${ASTRA} middle ${ASTRA}`
  // Both ends land between the halves, which is what a DOM range can hand over.
  const anchor = quoteOf(source, 1, source.length - 1)
  assert.equal(anchor.text.isWellFormed(), true)
  assert.equal(anchor.text, `${ASTRA} middle ${ASTRA}`)
})

test('a long quote line is clipped between characters, never inside one', () => {
  // The 400th code unit is the high half of the pair, so a blind cut splits it.
  const line = `${'x'.repeat(MAX_QUOTE_LINE - 1)}${ASTRA}tail`
  const [quoted] = quoteLines([line])
  assert.equal(quoted?.isWellFormed(), true)
  assert.equal(quoted?.endsWith('x…'), true, 'the split character is dropped whole')
})
