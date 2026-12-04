/**
 * 文本文件的那张视图：一行一行地看，拖着选几行。
 *
 * 行号从文件开头算，不从头一页算：批注里写 `src/a.ts:12-14`，打开文件就该落到
 * 第 12 行，与看了几屏无关。所以每一行都带着自己的行号，选区也只是两端的行号。
 *
 * 已记下的批注画在行上：同一个文件的批注回到这个文件时，读者看到的是那几行本身
 * 被标着，而不是要自己去数。
 */
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { lineTextsIn } from '../lines.ts'
import type { Annotation } from '../model.ts'
import type { DocumentTextPage } from './contract.ts'
import { linesOfPage } from './content.ts'
import { selectedLines, type SurfaceProps } from './surface.ts'

/** 文本表面多要的两样：读到的分页，以及读到哪儿了。 */
export interface TextSurfaceProps extends SurfaceProps {
  readonly pages: readonly DocumentTextPage[]
  /** 整份文件的文本，按分页顺序接起来。 */
  readonly text: string
  readonly eof: boolean
}

/**
 * 画出一份文本文件。
 * @param props - 分页、已记下的批注、以及划选之后怎么办。
 * @returns 行列表，或读到哪儿了的那一行字。
 */
export function TextSurface({ t, path, marks, capture, scrollportRef, focus, pages, text, eof }: TextSurfaceProps): ReactNode {
  const body = useRef<HTMLDivElement | null>(null)
  const rows = useMemo(() => pages.flatMap(page =>
    linesOfPage(page).map((line, index) => ({ number: page.offset + index, text: line }))), [pages])
  const marked = useMemo(() => markedLines(marks), [marks])
  const target = focus?.kind === 'line' ? focus.line : undefined

  useEffect(() => {
    if (target === undefined) return
    body.current?.querySelector(`[data-annotation-line="${target}"]`)?.scrollIntoView({ block: 'center' })
  }, [focus?.token])

  const finish = (root: HTMLElement): void => {
    // 选区是此刻唯一的信息来源：晚一步浏览器就把它交还了。
    const range = selectedLines(root)
    if (range === undefined) return
    const lines = lineTextsIn(text, range.start, range.end)
    if (lines.length === 0) return
    window.getSelection()?.removeAllRanges()
    capture({
      anchor: { kind: 'lines', path, start: range.start, end: range.end, lines },
      label: `${path}:${range.start}-${range.end}`,
    })
  }

  return <div className="dsh-annotation-text" ref={(element) => {
    body.current = element
    scrollportRef(element)
  }}>
    <div className="dsh-annotation-text__rows" onMouseUp={(event) => { finish(event.currentTarget) }}>
      {rows.map(row => <div key={row.number} className="dsh-annotation-text__row"
        data-annotation-line={row.number}
        data-annotation-target={row.number === target ? 'true' : undefined}
        data-annotation-marked={isMarked(marked, row.number) ? 'true' : undefined}>
        <span className="dsh-annotation-text__number" aria-hidden="true">{row.number}</span>
        <span className="dsh-annotation-text__code">{row.text === '' ? '\u00a0' : row.text}</span>
      </div>)}
    </div>
    {eof ? null : <div className="dsh-annotation-hint">{t('file.more')}</div>}
  </div>
}

/** 这个文件上被标过的行号区间。 */
function markedLines(marks: readonly Annotation[]): readonly (readonly [number, number])[] {
  return marks.flatMap(mark => mark.anchor.kind === 'lines'
    ? [[mark.anchor.start, mark.anchor.end] as const]
    : [])
}

/** 这一行在不在任何一段被标过的范围里。 */
function isMarked(marked: readonly (readonly [number, number])[], line: number): boolean {
  return marked.some(([start, end]) => line >= start && line <= end)
}
