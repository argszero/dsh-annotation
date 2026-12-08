/**
 * 切字的时候别把一个字符劈成两半。
 *
 * 索引和 `slice()` 数的都是 UTF-16 码元，而占两个码元的字符——数学斜体、emoji、
 * 带变体选择的符号——在索引上看起来就是两个位置。按算出来的位置切下去，只要切
 * 在中间，切出来的一头就带着一个孤立的代理字符。
 *
 * 这种半截字符不会在屏幕上报警：它长得像一个空白或者一个问号。但消息里带上一个，
 * 落进会话日志之后每一轮请求都会被服务端判成残缺的 JSON，那个会话就再也发不出话。
 * 所以凡是「从一段话里取一块」的地方，边界都要先挪到完整字符上。
 */

/** 这个码元是一个字符的前一半吗。 */
function isHigh(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff
}

/** 这个码元是一个字符的后一半吗。 */
function isLow(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff
}

/**
 * 把起点挪到完整字符上。
 *
 * 起点落在某个字符的后半截时，退回到它前面那半——取出来的这一块因此包含整个
 * 字符，而不是它的一半。
 * @param source - 这一块所在的整段文本。
 * @param start - 算出来的起点，从 0 开始。
 * @returns 挪好之后的起点，可能比传入的小 1。
 */
export function alignStart(source: string, start: number): number {
  if (start <= 0 || start >= source.length) return start
  return isLow(source.charCodeAt(start)) && isHigh(source.charCodeAt(start - 1)) ? start - 1 : start
}

/**
 * 把终点挪到完整字符上。
 *
 * 终点停在一个字符的前半截之后时，把后一半也带进来。
 * @param source - 这一块所在的整段文本。
 * @param end - 算出来的终点，不含这一个字符。
 * @returns 挪好之后的终点，可能比传入的大 1。
 */
export function alignEnd(source: string, end: number): number {
  if (end <= 0 || end >= source.length) return end
  return isHigh(source.charCodeAt(end - 1)) && isLow(source.charCodeAt(end)) ? end + 1 : end
}

/**
 * 按码元长度裁剪一段文字，但不切在字符中间。
 *
 * 上限是上限：放到上限的那个位置正好切在一个字符中间时，少留一个码元把那个字符
 * 整个舍掉，而不是多留半个。行宽上限是为了不让消息撑爆，多出来那个码元没有意义，
 * 半截字符有。
 * @param text - 要裁剪的文字。
 * @param max - 最多保留多少码元。
 * @returns 不超过 {@link max} 个码元、且结尾是完整字符的这段文字。
 */
export function clipText(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, isHigh(text.charCodeAt(max - 1)) ? max - 1 : max)
}
