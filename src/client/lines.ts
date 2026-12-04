/**
 * 字符位置与行号互换。
 *
 * 文件里的批注按行记，不按字符偏移记：行号能直接打开，原文能核对改没改过。
 * 这里只有换算，不碰界面也不存东西，拿一段字符串就能测。
 */

/**
 * 每一行第一个字符在整段文本里的位置。
 * @param text - 整段文本。
 * @returns 从 0 开始的位置表，第一项恒为 0；末尾的空行不算一行。
 */
export function lineStartsOf(text: string): readonly number[] {
  const starts = [0]
  for (let index = 0; index < text.length; index++) {
    if (text.charCodeAt(index) === 10) starts.push(index + 1)
  }
  return starts
}

/**
 * 一个字符位置落在第几行。
 * @param starts - {@link lineStartsOf} 的结果。
 * @param offset - 字符位置，从 0 开始。
 * @returns 行号，从 1 开始；位置在整段之后时返回最后一行的行号。
 */
export function lineAt(starts: readonly number[], offset: number): number {
  if (starts.length === 0) return 1
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if ((starts[middle] as number) <= offset) low = middle
    else high = middle - 1
  }
  return low + 1
}

/**
 * 一段选区覆盖的行号范围。
 * @param text - 整段文本。
 * @param start - 选区起点，从 0 开始。
 * @param end - 选区终点，不含这一个字符。
 * @returns 从 1 开始、两端都算在内的行号范围；空选区是起点所在的那一行。
 */
export function lineRangeOf(
  text: string,
  start: number,
  end: number,
): { readonly start: number; readonly end: number } {
  const starts = lineStartsOf(text)
  const from = lineAt(starts, start)
  const to = end > start ? lineAt(starts, end - 1) : from
  return { start: from, end: to }
}

/**
 * 整段文本按行拆开，末尾多出来的空行不算。
 * @param text - 整段文本。
 * @returns 每一行的内容，不含换行符。
 */
export function lineTextsOf(text: string): readonly string[] {
  const lines = text.split('\n').map(line => line.endsWith('\r') ? line.slice(0, -1) : line)
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

/**
 * 取某几行的原文。
 * @param text - 整段文本。
 * @param from - 起始行号，从 1 开始。
 * @param to - 结束行号，两端都算在内。
 * @returns 这几行的内容；行号越界的那部分略去，全越界时得到一个空数组。
 */
export function lineTextsIn(text: string, from: number, to: number): readonly string[] {
  const lines = lineTextsOf(text)
  const start = Math.max(1, Math.min(from, to))
  const end = Math.min(lines.length, Math.max(from, to))
  if (end < start) return []
  return lines.slice(start - 1, end)
}
