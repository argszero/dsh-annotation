/**
 * 页面上的一个框，按页宽页高的比例记。
 *
 * 比例而不是像素，是这一块唯一的决定：同一块位置在放大、缩小、换台机器之后
 * 仍然指向同一块，与页面多大无关。写出去的记法是 `xywh=percent:l,t,w,h`，
 * 网页批注标准（W3C Web Annotation）里已有的写法，不是自己起的名字。
 */

/** 一个按比例记录的矩形，四个数都是 0–100 的百分数，精度一位小数。 */
export interface PercentRect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** 比例的精度：一位小数，约等于一千像素宽的一页上十分之一像素。 */
const PRECISION = 0.1

/** 把一次换算收进 0–100，并按 {@link PRECISION} 取整。 */
function percentOf(value: number, span: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(span) || span <= 0) return 0
  const ratio = (value / span) * 100
  const clamped = Math.min(100, Math.max(0, ratio))
  return Math.round(clamped / PRECISION) * PRECISION
}

/**
 * 把一次拉框的两个角换算成比例矩形。
 *
 * 两个角从哪往哪拉都算：先排好上下左右，所以从左下往右上拉和反过来得到同一个框。
 * @param from - 起手的那个角在页面上的坐标，单位为像素。
 * @param to - 松手的那个角在页面上的坐标，单位为像素。
 * @param width - 这一页在图上的宽度，单位为像素。
 * @param height - 这一页在图上的高度，单位为像素。
 * @returns 换算后的比例矩形；页宽或页高不是正数时得到一个空框。
 */
export function normalizeRect(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  width: number,
  height: number,
): PercentRect {
  const left = Math.min(from.x, to.x)
  const top = Math.min(from.y, to.y)
  const right = Math.max(from.x, to.x)
  const bottom = Math.max(from.y, to.y)
  const x = percentOf(left, width)
  const y = percentOf(top, height)
  return {
    x,
    y,
    w: percentOf(right, width) - x,
    h: percentOf(bottom, height) - y,
  }
}

/** 一个数在记法里的样子：最多一位小数，末尾的零不写。 */
function decimal(value: number): string {
  const fixed = (Math.round(value / PRECISION) * PRECISION).toFixed(1)
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed
}

/**
 * 把矩形写成标准的 `xywh=percent:l,t,w,h`。
 * @param rect - 比例矩形。
 * @returns 可以直接写进消息、别人也读得懂的那个字符串。
 */
export function formatRect(rect: PercentRect): string {
  return `xywh=percent:${decimal(rect.x)},${decimal(rect.y)},${decimal(rect.w)},${decimal(rect.h)}`
}

/** 一条 `xywh=percent:` 记法，允许前后有空白。 */
const RECT_PATTERN = /^\s*xywh=percent:\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*$/u

/**
 * 读回 {@link formatRect} 写出的那个字符串。
 * @param text - `xywh=percent:` 开头的记法。
 * @returns 比例矩形；不是这个记法、或四个数不是有限数时返回 undefined。
 */
export function parseRect(text: string): PercentRect | undefined {
  const match = RECT_PATTERN.exec(text)
  if (match === null) return undefined
  const numbers = match.slice(1, 5).map(Number)
  if (numbers.some(number => !Number.isFinite(number))) return undefined
  const [x, y, w, h] = numbers as [number, number, number, number]
  return { x, y, w, h }
}

/**
 * 一个框是不是整个落在另一个框里。
 * @param outer - 外层的框，通常是用户拉的那个。
 * @param inner - 要判定的框，通常是文件里某个对象自己的位置。
 * @returns inner 的四条边都在 outer 之内时为 true；贴着边界算在里面。
 */
export function rectContains(outer: PercentRect, inner: PercentRect): boolean {
  return inner.x >= outer.x
    && inner.y >= outer.y
    && inner.x + inner.w <= outer.x + outer.w
    && inner.y + inner.h <= outer.y + outer.h
}

/**
 * 文件里一个对象的位置换算成比例矩形，用来判定它落没落在用户画的框里。
 * @param box - 对象在页上的位置，单位为点（1/72 英寸）。
 * @param page - 这一页的宽高，单位与 `box` 相同。
 * @returns 比例矩形；页宽或页高不是正数时得到一个空框。
 */
export function rectOfBox(
  box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number },
  page: { readonly width: number; readonly height: number },
): PercentRect {
  return normalizeRect(
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
    page.width,
    page.height,
  )
}
