/**
 * 框里有什么。
 *
 * 一个框只说出「这一块」，读者还要自己去找这块里有什么；把框里的字写进消息，模型
 * 就知道你说的是哪个数、哪句话。所以框落下去的时候，把页面文字层里落在框内的条目
 * 取出来，按页面上从上到下、从左到右的顺序排。
 *
 * 图片没有文字层，框里就是空的——设计里那条阶梯的最后一级。空不等于没用：位置本身
 * 仍然指向同一块。
 */
import { rectContains, type PercentRect } from '../region.ts'

/** 页面上的一条文字，位置按页宽页高的比例记。 */
export interface PageObject {
  /** 这一条本身的字。 */
  readonly text: string
  /** 它占的那一小块。 */
  readonly rect: PercentRect
}

/** 一条批注里最多写多少个框内对象，再多就把消息撑长了。 */
export const MAX_OBJECTS = 24

/** 一条对象最多多少字，长段落截断。 */
const MAX_OBJECT_TEXT = 160

/**
 * 落在框里的字，按阅读顺序。
 *
 * 判据是整条都在框内，不按「中心落在框里」：半条字伸到框外时，说明这个框不是围着
 * 它画的，读者要的是框得住的那些。
 * @param box - 用户画的框。
 * @param objects - 这一页的文字层。
 * @param limit - 最多取几条，默认 {@link MAX_OBJECTS}。
 * @returns 去重后按阅读顺序排好的字；一条都没有时是空数组。
 */
export function objectsInside(
  box: PercentRect,
  objects: readonly PageObject[],
  limit = MAX_OBJECTS,
): readonly string[] {
  const rows = objects.filter(object => object.text.trim() !== '' && rectContains(box, object.rect))
  rows.sort((left, right) => left.rect.y - right.rect.y || left.rect.x - right.rect.x)
  const kept: string[] = []
  for (const object of rows) {
    const text = object.text.replace(/\s+/gu, ' ').trim()
    if (text === '') continue
    const clipped = text.length > MAX_OBJECT_TEXT ? `${text.slice(0, MAX_OBJECT_TEXT)}…` : text
    if (kept.includes(clipped)) continue
    kept.push(clipped)
    if (kept.length >= limit) break
  }
  return kept
}

/**
 * 框里一个对象都没有时，这一页上离它最近的东西是否值得提一句。
 *
 * 不写进批注，只在界面上说「这一块里没有文字」：用户拉歪了框时，能立刻看出来，
 * 而不是发出去之后才发现框住的是一块空白。
 * @param box - 用户画的框。
 * @param objects - 这一页的文字层。
 * @returns 框里有没有文字。
 */
export function boxHasText(box: PercentRect, objects: readonly PageObject[]): boolean {
  return objectsInside(box, objects, 1).length > 0
}
