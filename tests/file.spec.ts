/**
 * The file half's pure logic, tested without a browser.
 *
 * A file mark records three things beyond its file: which lines, which cells,
 * and which box on which page. Every one of them is computed from plain values
 * — text, numbers, a path — so the parts that decide what a mark *means* can be
 * checked without rendering a page. What is left out is only the wiring: a
 * component that turns a pointer into those values.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extensionOf, fileAddressOf, fileNameOf, parseFileAddress } from '../src/client/file/address.ts'
import { bytesOf, linesOfPage, textDocumentOf } from '../src/client/file/content.ts'
import {
  cellCount, cellReference, columnLabel, columnOf, normalizeRange, parseDelimited, parseRange,
  rangeCovers, rangeReference, sheetReference, valuesIn,
} from '../src/client/file/grid.ts'
import { MAX_OBJECTS, boxHasText, objectsInside } from '../src/client/file/objects.ts'
import { anchorPath, boxIsUsable, percentRectOf, unionOf } from '../src/client/file/surface.ts'

test('a delimited file keeps quoted separators, quotes, and newlines', () => {
  assert.deepEqual(parseDelimited('a,b\n1,2\n', ','), [['a', 'b'], ['1', '2']])
  assert.deepEqual(parseDelimited('"a,b",c', ','), [['a,b', 'c']])
  assert.deepEqual(parseDelimited('"say ""hi""",x', ','), [['say "hi"', 'x']])
  assert.deepEqual(parseDelimited('"a\nb",c', ','), [['a\nb', 'c']])
  assert.deepEqual(parseDelimited('a,b\r\nc,d\r\n', ','), [['a', 'b'], ['c', 'd']])
})

test('the last cell of a row survives even when it is empty', () => {
  assert.deepEqual(parseDelimited('a,', ','), [['a', '']])
  assert.deepEqual(parseDelimited('', ','), [])
})

test('a tsv splits only on tabs, so commas stay in the value', () => {
  assert.deepEqual(parseDelimited('a,b\tc', '\t'), [['a,b', 'c']])
})

test('column letters go both ways', () => {
  assert.equal(columnLabel(1), 'A')
  assert.equal(columnLabel(26), 'Z')
  assert.equal(columnLabel(27), 'AA')
  assert.equal(columnLabel(53), 'BA')
  assert.equal(columnLabel(0), '')
  assert.equal(columnOf('A'), 1)
  assert.equal(columnOf('Z'), 26)
  assert.equal(columnOf('AA'), 27)
})

test('a block of cells is written the way a spreadsheet writes it', () => {
  const range = normalizeRange({ row: 20, column: 6 }, { row: 4, column: 2 })
  assert.deepEqual(range, { from: { row: 4, column: 2 }, to: { row: 20, column: 6 } })
  assert.equal(cellReference({ row: 4, column: 2 }), 'B4')
  assert.equal(rangeReference(range), 'B4:F20')
  assert.equal(rangeReference({ from: { row: 4, column: 2 }, to: { row: 4, column: 2 } }), 'B4')
  assert.equal(sheetReference('Sheet1', range), 'Sheet1!B4:F20')
  assert.equal(sheetReference('', range), 'B4:F20')
})

test('a written block reads back, with or without a sheet name', () => {
  const expected = { from: { row: 4, column: 2 }, to: { row: 20, column: 6 } }
  assert.deepEqual(parseRange('B4:F20'), expected)
  assert.deepEqual(parseRange('Sheet1!B4:F20'), expected)
  assert.deepEqual(parseRange('F20:B4'), expected)
  assert.deepEqual(parseRange(' B4 '), { from: { row: 4, column: 2 }, to: { row: 4, column: 2 } })
  assert.equal(parseRange('nonsense'), undefined)
  assert.equal(parseRange('B'), undefined)
})

test('the values of a block come out in reading order, blanks dropped', () => {
  const rows = [['', 'name', 'qty'], ['1', 'bolt', ''], ['2', 'nut', '7']]
  assert.deepEqual(valuesIn(rows, normalizeRange({ row: 1, column: 2 }, { row: 3, column: 3 }), 10),
    ['name', 'qty', 'bolt', 'nut', '7'])
  assert.deepEqual(valuesIn(rows, normalizeRange({ row: 1, column: 1 }, { row: 3, column: 3 }), 3),
    ['name', 'qty', '1'])
  assert.deepEqual(valuesIn(rows, normalizeRange({ row: 9, column: 9 }, { row: 9, column: 9 }), 10), [])
})

test('a block knows how many cells it covers and which cells it holds', () => {
  const range = normalizeRange({ row: 4, column: 2 }, { row: 20, column: 6 })
  assert.equal(cellCount(range), 85)
  assert.equal(rangeCovers(range, { row: 4, column: 2 }), true)
  assert.equal(rangeCovers(range, { row: 20, column: 6 }), true)
  assert.equal(rangeCovers(range, { row: 3, column: 2 }), false)
  assert.equal(rangeCovers(range, { row: 4, column: 7 }), false)
  assert.equal(cellCount(normalizeRange({ row: 1, column: 1 }, { row: 1, column: 1 })), 1)
})

test('only whole objects inside the box are reported, in reading order', () => {
  const objects = [
    { text: 'second', rect: { x: 10, y: 40, w: 10, h: 5 } },
    { text: 'first', rect: { x: 10, y: 10, w: 10, h: 5 } },
    { text: 'outside', rect: { x: 80, y: 80, w: 10, h: 10 } },
    { text: 'half out', rect: { x: 10, y: 25, w: 90, h: 5 } },
    { text: '   ', rect: { x: 10, y: 30, w: 5, h: 5 } },
  ]
  assert.deepEqual(objectsInside({ x: 0, y: 0, w: 50, h: 50 }, objects), ['first', 'second'])
})

test('the same words twice in one box are written once', () => {
  const objects = [
    { text: 'total', rect: { x: 1, y: 1, w: 5, h: 2 } },
    { text: ' total ', rect: { x: 1, y: 4, w: 5, h: 2 } },
  ]
  assert.deepEqual(objectsInside({ x: 0, y: 0, w: 50, h: 50 }, objects), ['total'])
})

test('a long object is clipped and the block stops at its limit', () => {
  const long = 'x'.repeat(400)
  assert.equal(objectsInside({ x: 0, y: 0, w: 50, h: 50 },
    [{ text: long, rect: { x: 1, y: 1, w: 5, h: 5 } }])[0]?.length, 161)
  const many = Array.from({ length: MAX_OBJECTS + 5 }, (_, index) => ({
    text: `row ${index}`, rect: { x: 1, y: index, w: 5, h: 1 },
  }))
  assert.equal(objectsInside({ x: 0, y: 0, w: 50, h: 60 }, many).length, MAX_OBJECTS)
})

test('a box with no words in it is reported as empty, not as useless', () => {
  const objects = [{ text: 'elsewhere', rect: { x: 90, y: 90, w: 5, h: 5 } }]
  assert.equal(boxHasText({ x: 0, y: 0, w: 20, h: 20 }, objects), false)
  assert.equal(boxHasText({ x: 85, y: 85, w: 15, h: 15 }, objects), true)
})

test('a pointer box becomes a percentage of the page, and a sliver is refused', () => {
  const rect = percentRectOf({ left: 100, top: 50, width: 200, height: 100 },
    { left: 0, top: 0, width: 1000, height: 500 })
  assert.deepEqual(rect, { x: 10, y: 10, w: 20, h: 20 })
  assert.equal(boxIsUsable(rect), true)
  assert.equal(boxIsUsable({ x: 10, y: 10, w: 1, h: 1 }), false)
})

test('two cell boxes cover exactly the block they span', () => {
  assert.deepEqual(unionOf({ left: 10, top: 10, width: 20, height: 10 },
    { left: 50, top: 40, width: 20, height: 10 }), { left: 10, top: 10, width: 60, height: 40 })
})

test('a file address reads back as the session and the path it was built from', () => {
  assert.deepEqual(parseFileAddress('dsh-resource://file/session/s1/src/a.ts'), { sessionId: 's1', path: 'src/a.ts' })
  assert.deepEqual(parseFileAddress('dsh-resource://file/session/s1/my%20file.txt'),
    { sessionId: 's1', path: 'my file.txt' })
  assert.deepEqual(parseFileAddress('dsh-resource://file/absolute/Users/x/a.txt'),
    { sessionId: '', path: '/Users/x/a.txt' })
  assert.deepEqual(parseFileAddress('dsh-resource://file/absolute/C:/a/b.txt'),
    { sessionId: '', path: 'C:/a/b.txt' })
  assert.deepEqual(parseFileAddress('dsh-resource://file/absolute//server/share/a.txt'),
    { sessionId: '', path: '//server/share/a.txt' })
  assert.deepEqual(parseFileAddress('dsh-resource://file/session/s1/a.ts?line=12'),
    { sessionId: 's1', path: 'a.ts' })
})

test('a broken address is no address', () => {
  assert.equal(parseFileAddress('https://example.com/a.ts'), undefined)
  assert.equal(parseFileAddress('dsh-resource://file/session/s1'), undefined)
  assert.equal(parseFileAddress('dsh-resource://file/session/'), undefined)
  assert.equal(parseFileAddress('dsh-resource://file/session/s1/%E0%A4%A'), undefined)
})

test('a path with spaces survives the trip out and back', () => {
  const address = fileAddressOf('s 1', 'my docs/a b.ts')
  assert.equal(address, 'dsh-resource://file/session/s%201/my%20docs/a%20b.ts')
  assert.deepEqual(parseFileAddress(address), { sessionId: 's 1', path: 'my docs/a b.ts' })
})

test('a path only ever names its own last segment and suffix', () => {
  assert.equal(fileNameOf('a/b/c.ts'), 'c.ts')
  assert.equal(fileNameOf('C:\\a\\b.ts'), 'b.ts')
  assert.equal(extensionOf('a/B.TS'), 'ts')
  assert.equal(extensionOf('no-extension'), '')
  assert.equal(extensionOf('.hidden'), '')
})

test('a page of text is cut into its own lines and padded when short', () => {
  assert.deepEqual(linesOfPage({ offset: 1, text: 'a\nb', lines: 2 }), ['a', 'b'])
  assert.deepEqual(linesOfPage({ offset: 1, text: 'a', lines: 2 }), ['a', ''])
  assert.deepEqual(linesOfPage({ offset: 1, text: 'a\nb', lines: 0 }), [])
})

test('content is read as text, as bytes, or as neither', () => {
  const text = { kind: 'text' as const, text: 'a', pages: [], eof: true }
  assert.deepEqual(textDocumentOf(text), { text: 'a', pages: [], eof: true })
  const bytes = new Uint8Array([1, 2, 3])
  assert.equal(bytesOf({ kind: 'bytes', data: bytes }), bytes)
  assert.equal(textDocumentOf({ kind: 'bytes', data: bytes }), undefined)
  assert.equal(bytesOf({ kind: 'renderer', revision: 1, loaded: () => {}, failed: () => {}, reload: () => {} }),
    undefined)
})

test('a mark on a conversation quote belongs to no file', () => {
  assert.equal(anchorPath({ kind: 'quote', text: 'x', before: '', after: '', offset: 0 }), '')
  assert.equal(anchorPath({ kind: 'lines', path: 'a.ts', start: 1, end: 2, lines: ['x'] }), 'a.ts')
  assert.equal(anchorPath({ kind: 'region', path: 'b.pdf', page: 1, rect: { x: 0, y: 0, w: 1, h: 1 }, inside: [] }),
    'b.pdf')
})
