/**
 * 分隔符表格：把几行字变成带地址的格子。
 *
 * 电子表格的批注要说出「哪一块」——`B4:F20` 这种写法人和模型都认。要认出它，就
 * 得先知道每个值在第几行第几列。这里做三件事：切分、编号、把一块变成一个区间。
 *
 * 只处理分隔符表格（CSV、TSV）。二进制的 xlsx/xls 客户端这边认不出格子，那类文件
 * 走转换后的页面，框里的值从文字层取——设计里那条阶梯的第二级。
 */

/** 一个格子：第几行、第几列，都从 1 开始。 */
export interface GridAddress {
  readonly row: number
  readonly column: number
}

/** 一块格子：左上角和右下角，两端都算在内。 */
export interface GridRange {
  readonly from: GridAddress
  readonly to: GridAddress
}

/**
 * 切分分隔符文本。
 *
 * 认得引号里的分隔符和换行、两个引号当转义、以及 CRLF。末尾多出来的空行不算一行，
 * 与文本分页那里的约定一致。
 * @param text - 整份文件的内容。
 * @param delimiter - 一个字符的分隔符。
 * @returns 每一行的每个格子；末尾的换行不会造出多余的一行。
 */
export function parseDelimited(text: string, delimiter: string): readonly (readonly string[])[] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index++) {
    const character = text[index] as string
    if (quoted) {
      if (character !== '"') { cell += character; continue }
      if (text[index + 1] === '"') { cell += '"'; index++; continue }
      quoted = false
      continue
    }
    if (character === '"' && cell === '') { quoted = true; continue }
    if (character === delimiter) { row.push(cell); cell = ''; continue }
    if (character === '\n') {
      row.push(cell.endsWith('\r') ? cell.slice(0, -1) : cell)
      rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += character
  }
  const tail = cell.endsWith('\r') ? cell.slice(0, -1) : cell
  if (tail !== '' || row.length > 0) { row.push(tail); rows.push(row) }
  return rows
}

/**
 * 第几列的字母写法：1 → `A`，26 → `Z`，27 → `AA`。
 * @param column - 列号，从 1 开始。
 * @returns 列的字母名；列号不是正整数时是空串。
 */
export function columnLabel(column: number): string {
  if (!Number.isInteger(column) || column < 1) return ''
  let rest = column
  let label = ''
  while (rest > 0) {
    const remainder = (rest - 1) % 26
    label = String.fromCharCode(65 + remainder) + label
    rest = Math.floor((rest - 1) / 26)
  }
  return label
}

/**
 * 一个格子的 A1 写法。
 * @param address - 行号与列号，都从 1 开始。
 * @returns 例如 `B4`。
 */
export function cellReference(address: GridAddress): string {
  return `${columnLabel(address.column)}${address.row}`
}

/**
 * 两个格子之间的一整块，四角顺序随便给。
 * @param left - 一侧的格子。
 * @param right - 另一侧的格子。
 * @returns 左上角与右下角排好的区间。
 */
export function normalizeRange(left: GridAddress, right: GridAddress): GridRange {
  return {
    from: { row: Math.min(left.row, right.row), column: Math.min(left.column, right.column) },
    to: { row: Math.max(left.row, right.row), column: Math.max(left.column, right.column) },
  }
}

/**
 * 一整块的 A1 区间写法。
 * @param range - 排好的区间。
 * @returns 单个格子写成一个地址，多格写成 `B4:F20`。
 */
export function rangeReference(range: GridRange): string {
  const from = cellReference(range.from)
  const to = cellReference(range.to)
  return from === to ? from : `${from}:${to}`
}

/**
 * 写进消息的区间，带上工作表名。
 * @param sheet - 工作表名；分隔符表格没有工作表名，给空串。
 * @param range - 排好的区间。
 * @returns `Sheet1!B4:F20`，没有表名时是 `B4:F20`。
 */
export function sheetReference(sheet: string, range: GridRange): string {
  const reference = rangeReference(range)
  return sheet === '' ? reference : `${sheet}!${reference}`
}

/**
 * 区间里的值，按行优先的顺序。
 * @param rows - 整张表。
 * @param range - 排好的区间。
 * @param limit - 最多取多少个值，超出的部分不取。
 * @returns 非空的值；越界的格子略去。
 */
export function valuesIn(
  rows: readonly (readonly string[])[],
  range: GridRange,
  limit: number,
): readonly string[] {
  const values: string[] = []
  for (let row = range.from.row; row <= range.to.row && values.length < limit; row++) {
    const line = rows[row - 1]
    if (line === undefined) continue
    for (let column = range.from.column; column <= range.to.column && values.length < limit; column++) {
      const text = (line[column - 1] ?? '').trim()
      if (text !== '') values.push(text)
    }
  }
  return values
}

/**
 * 一次划选覆盖了哪些格子。
 * @param range - 排好的区间。
 * @returns 选中的格子数；区间退化成一个格子时是 1。
 */
export function cellCount(range: GridRange): number {
  return (range.to.row - range.from.row + 1) * (range.to.column - range.from.column + 1)
}

/** 一段 `B4:F20` 或 `B4` 记法。 */
const RANGE_PATTERN = /^\s*([A-Z]+)(\d+)(?:\s*:\s*([A-Z]+)(\d+))?\s*$/u

/**
 * 列的字母名换回列号：`A` → 1，`AA` → 27。
 * @param label - 纯大写字母。
 * @returns 列号；不是字母时空串对应的 0。
 */
export function columnOf(label: string): number {
  let column = 0
  for (const character of label) column = column * 26 + (character.charCodeAt(0) - 64)
  return column
}

/**
 * 读回一段 A1 区间，用来把已存下的批注重新画在表上。
 * @param text - `B4:F20`、`B4`，或带工作表名的 `Sheet1!B4:F20`。
 * @returns 排好的区间；不是这个记法时 undefined。
 */
export function parseRange(text: string): GridRange | undefined {
  const body = text.includes('!') ? text.slice(text.lastIndexOf('!') + 1) : text
  const match = RANGE_PATTERN.exec(body)
  if (match === null) return undefined
  const [, firstColumn, firstRow, lastColumn, lastRow] = match
  const left = { row: Number(firstRow), column: columnOf(firstColumn as string) }
  const right = {
    row: Number(lastRow ?? firstRow),
    column: columnOf(lastColumn ?? (firstColumn as string)),
  }
  if (!Number.isInteger(left.row) || !Number.isInteger(right.row) || left.column < 1) return undefined
  return normalizeRange(left, right)
}

/**
 * 一个格子落不落在一个区间里。
 * @param range - 排好的区间。
 * @param address - 要判定的格子。
 * @returns 在区间内时为 true，两端都算在内。
 */
export function rangeCovers(range: GridRange, address: GridAddress): boolean {
  return address.row >= range.from.row && address.row <= range.to.row
    && address.column >= range.from.column && address.column <= range.to.column
}
