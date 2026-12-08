/**
 * 把一批批注写成一条消息。
 *
 * 这是整个插件存在的理由：一条消息里带十个批注，比十条消息省九轮。所以这里的
 * 排版由一个目的决定——模型读完不用回头找地方。
 *
 * 先给位置，再给原文，最后给用户写的话。位置让模型知道在哪儿，不必先读完证据
 * 再回头找；原文和「选中：」那一行让模型知道你指的是哪几个字；最后才是要它做
 * 什么。
 */
import { quoteBlockOf } from './anchor.ts'
import { clipText } from './well-formed.ts'
import type { Annotation, AnnotationAnchor } from './model.ts'
import { formatRect } from './region.ts'

/** 一条批注的引文最多多少行。再多就把消息本身撑爆了。 */
export const MAX_QUOTE_LINES = 20

/** 引文里一行最多多少字。 */
export const MAX_QUOTE_LINE = 400

/** 多条的编号后面，续行缩进多少空格。 */
const INDENT = '   '

/** 引文被截断之后，末尾那一句。 */
function truncated(total: number): string {
  return `…共 ${total} 行`
}

/**
 * 把引文写成带 `> ` 的那几行，超出的截掉并在末尾标出原有多少行。
 * @param lines - 引文的每一行。
 * @returns 可以逐行放进消息的文本。
 */
export function quoteLines(lines: readonly string[]): readonly string[] {
  const quoted = lines.slice(0, MAX_QUOTE_LINES)
    .map(line => `> ${line.length > MAX_QUOTE_LINE ? `${clipText(line, MAX_QUOTE_LINE)}…` : line}`)
  if (lines.length > MAX_QUOTE_LINES) quoted.push(truncated(lines.length))
  return quoted
}

/** 一条批注位置在文件里的写法。 */
function positionOf(path: string, anchor: AnnotationAnchor): string {
  if (anchor.kind === 'lines') return `${path}:${anchor.start}-${anchor.end}`
  if (anchor.kind === 'region') return `${path} 第 ${anchor.page} 页`
  return path
}

/**
 * 一条批注拆成消息里的那几行，不带编号也不带缩进。
 * @param annotation - 一条批注。
 * @returns 按顺序排好的行。
 */
export function composeItem(annotation: Annotation): readonly string[] {
  const { anchor } = annotation
  const lines: string[] = []
  if (anchor.kind === 'quote') {
    // 聊天里的批注不写位置行：那段引用本身就是位置。
    const block = quoteBlockOf(anchor)
    lines.push(...quoteLines(block.split('\n')))
    if (needsSelection(block, anchor.text)) lines.push(`选中：\`${inline(anchor.text)}\``)
  } else {
    lines.push(positionOf(anchor.path, anchor))
    if (anchor.kind === 'lines') {
      lines.push(...quoteLines(anchor.lines))
      const selected = selectedLinesOf(anchor)
      if (selected !== undefined) lines.push(`选中：\`${inline(selected)}\``)
    } else {
      lines.push(formatRect(anchor.rect))
      lines.push(`框内：${anchor.inside.length === 0 ? '无对象' : anchor.inside.join('、')}`)
      if (anchor.cells !== undefined) lines.push(`区域：${anchor.cells}`)
    }
  }
  if (annotation.stale === true) lines.push('（原话已找不到，以上是当时的原文）')
  const note = annotation.note.trim()
  if (note !== '') lines.push(...note.split('\n'))
  return lines
}

/**
 * 把一批批注写成一条消息。
 *
 * 只有一条时不编号——编号对一条没有信息，反而多占一行；没写内容的批注不发，
 * 一条都不剩时返回空字符串，发送按钮据此不可用。
 * @param annotations - 待发队列。
 * @returns 一条可以直接发出去的消息；一条都不剩时是空字符串。
 */
export function composeMessage(annotations: readonly Annotation[]): string {
  const written = annotations.filter(annotation => annotation.note.trim() !== '')
  if (written.length === 0) return ''
  const items = written.map(composeItem)
  if (items.length === 1) return (items[0] as readonly string[]).join('\n')
  return items.map((lines, index) => {
    const [first, ...rest] = lines as readonly [string, ...string[]]
    return [`${index + 1}. ${first}`, ...rest.map(line => `${INDENT}${line}`)].join('\n')
  }).join('\n\n')
}

/** 消息里用的那一行字：把里面的反引号换成单引号，免得把整段格式弄坏。 */
function inline(text: string): string {
  return text.replace(/`/gu, "'").replace(/\n/gu, ' ')
}

/** 选中的是不是整段——是就不写「选中：」那一行了，重复一遍没有新信息。 */
function needsSelection(block: string, text: string): boolean {
  return text.trim() !== '' && text.trim() !== block
}

/** 文件批注里真正选中的那几行；没单独选过就是整个范围。 */
function selectedLinesOf(anchor: Extract<AnnotationAnchor, { kind: 'lines' }>): string | undefined {
  const select = anchor.select
  if (select === undefined) return anchor.lines.length === 1 ? anchor.lines[0] : undefined
  if (select.start === anchor.start && select.end === anchor.end) return undefined
  const offset = select.start - anchor.start
  const count = select.end - select.start + 1
  const picked = anchor.lines.slice(Math.max(0, offset), Math.max(0, offset) + count)
  return picked.length === 0 ? undefined : picked.join('\n')
}
