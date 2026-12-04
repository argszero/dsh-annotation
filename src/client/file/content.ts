/**
 * 把正文拿到的内容读成两种形状：整段文本，或者整份字节。
 *
 * 宿主有三种送法：文本一页一页地给、整份字节一次给、或者让正文自己去取。这里
 * 只做前一种的读取与判断；第三种由调用方自己发起转换。
 */
import type { DocumentContent, DocumentTextPage } from './contract.ts'

/** 一份读到手里的文本：整段、分页、以及读到没读到末尾。 */
export interface TextDocument {
  readonly text: string
  readonly pages: readonly DocumentTextPage[]
  readonly eof: boolean
}

/**
 * 文本内容。
 * @param content - 正文拿到的内容。
 * @returns 文本那一支；其余（字节、由自己取）返回 undefined。
 */
export function textDocumentOf(content: DocumentContent): TextDocument | undefined {
  if (content.kind !== 'text') return undefined
  return { text: content.text, pages: content.pages, eof: content.eof }
}

/**
 * 整份字节。
 * @param content - 正文拿到的内容。
 * @returns 字节那一支；其余返回 undefined。
 */
export function bytesOf(content: DocumentContent): Uint8Array<ArrayBuffer> | undefined {
  return content.kind === 'bytes' ? content.data : undefined
}

/**
 * 一页里那几行字。
 *
 * 分页给的是起点与行数，页里的文本仍然是连续的；行号要按整份文件算，所以这里
 * 按页切，切不够就用空串补。
 * @param page - 一页。
 * @returns 这一页的每一行，不含换行符。
 */
export function linesOfPage(page: DocumentTextPage): readonly string[] {
  if (page.lines <= 0) return []
  const lines = page.text.split('\n')
  return Array.from({ length: page.lines }, (_, index) => lines[index] ?? '')
}
