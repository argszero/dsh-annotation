/**
 * 取引文，按文字找回来。
 *
 * 聊天里的文字是重建出来的：每更新一次，节点就换一批，一个数字偏移量指向的
 * 早已不是原来那段字。所以记下的是原话加上前后文，偏移量只当找回来的线索。
 *
 * 按文字找回来时一字不差才算找到。只是相似的一段一律不认——悄悄挪了位置的
 * 批注比「原文已变」更糟，因为屏幕上没有任何东西告诉读者这个标记指错了。
 */

import { alignEnd, alignStart } from './well-formed.ts'

/** 前后各留多少字。32 个字足够把位置夹住，又不至于把整段话搬走。 */
export const CONTEXT = 32

/** 一段话里被圈出来的那一块：原话，加前后文，加当时的偏移量。 */
export interface QuoteAnchor {
  readonly kind: 'quote'
  /** 用户选中的原话。 */
  readonly text: string
  /** 原话前面紧挨着的 {@link CONTEXT} 个字，不够就少一些。 */
  readonly before: string
  /** 原话后面紧挨着的 {@link CONTEXT} 个字。 */
  readonly after: string
  /** 选中时原话在整段文本里的位置，只当找回来的线索。 */
  readonly offset: number
}

/**
 * 从整段文本和一段范围里取出一条引文锚点。
 * @param source - 这段话所在的整段文本。
 * @param start - 选区起点，从 0 开始。
 * @param end - 选区终点，不含这一个字符。
 * @param context - 前后各留多少字，默认 {@link CONTEXT}。
 * @returns 引文锚点；范围越界时先夹回文本之内。
 */
export function quoteOf(source: string, start: number, end: number, context = CONTEXT): QuoteAnchor {
  // 选区是浏览器按码元给的，前后文是按长度算出来的，三处都可能切在字符中间。
  const from = alignStart(source, Math.max(0, Math.min(start, source.length)))
  const to = alignEnd(source, Math.max(from, Math.min(end, source.length)))
  return {
    kind: 'quote',
    text: source.slice(from, to),
    before: source.slice(alignStart(source, Math.max(0, from - context)), from),
    after: source.slice(to, alignEnd(source, Math.min(source.length, to + context))),
    offset: from,
  }
}

/** 一段话在整段文本里的位置，两端都不含终点。 */
export interface Located {
  readonly start: number
  readonly end: number
}

/**
 * 按原话把锚点找回来。
 *
 * 先找前后文也对得上的那一处；前后文对不上（比如前后也被改过）时，退而取离
 * 当时偏移量最近的那一处。一处都没有就是没找到，返回 undefined。
 * @param anchor - 当初记下的引文锚点。
 * @param source - 现在这段文本。
 * @returns 找到的位置；找不到、或原话为空时 undefined。
 */
export function locate(anchor: QuoteAnchor, source: string): Located | undefined {
  const { text } = anchor
  if (text === '') return undefined
  if (anchor.before === '' && anchor.after === '' && source === text) return { start: 0, end: text.length }
  const occurrences: number[] = []
  for (let index = source.indexOf(text); index !== -1; index = source.indexOf(text, index + 1)) {
    occurrences.push(index)
    if (occurrences.length > 64) break
  }
  if (occurrences.length === 0) return undefined
  const contextual = occurrences.find(index =>
    source.slice(Math.max(0, index - anchor.before.length), index) === anchor.before
    && source.slice(index + text.length, index + text.length + anchor.after.length) === anchor.after)
  const chosen = contextual ?? occurrences.reduce((best, index) =>
    Math.abs(index - anchor.offset) < Math.abs(best - anchor.offset) ? index : best)
  return { start: chosen, end: chosen + text.length }
}

/**
 * 引文连同前后文，用来显示和送出。
 * @param anchor - 引文锚点。
 * @returns 去掉两头空白的这一段话。
 */
export function quoteBlockOf(anchor: QuoteAnchor): string {
  return `${anchor.before}${anchor.text}${anchor.after}`.trim()
}
