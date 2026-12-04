/**
 * 分隔符表格的那张视图：带行列名的表，拖着选一片格子。
 *
 * 选格子顺便就得到了三样东西：是哪几个格子（`B4:F20`）、这些格子的值、以及这片
 * 格子占的那一块。前两样是电子表格批注比像素有用的部分，第三样让它和图片、PDF
 * 用同一套记法。
 */
import { useMemo, useRef, type ReactNode } from 'react'
import {
  columnLabel, normalizeRange, parseDelimited, parseRange, rangeCovers, rangeReference, valuesIn,
  type GridAddress, type GridRange,
} from './grid.ts'
import { MAX_OBJECTS } from './objects.ts'
import { percentRectOf, selectedCells, unionOf, type SurfaceProps } from './surface.ts'

/** 表格表面多要的两样：整份文本、按什么切开。 */
export interface TableSurfaceProps extends SurfaceProps {
  readonly text: string
  /** 一个字符的分隔符。 */
  readonly delimiter: string
}

/**
 * 画出一张表。
 * @param props - 内容、分隔符、已记下的批注。
 * @returns 带行列名的表。
 */
export function TableSurface({ t, path, marks, capture, scrollportRef, text, delimiter }: TableSurfaceProps): ReactNode {
  const table = useMemo(() => split(text, delimiter), [text, delimiter])
  const ranges = useMemo(() => marks.flatMap(mark =>
    mark.anchor.kind === 'region' && mark.anchor.cells !== undefined
      ? [parseRange(mark.anchor.cells)].filter((range): range is GridRange => range !== undefined)
      : []), [marks])

  const finish = (root: HTMLElement): void => {
    const picked = selectedCells(root)
    if (picked === undefined) return
    const range = normalizeRange(picked.from, picked.to)
    const first = cellElement(root, range.from)
    const last = cellElement(root, range.to)
    if (first === null || last === null) return
    const rect = percentRectOf(unionOf(first.getBoundingClientRect(), last.getBoundingClientRect()),
      root.getBoundingClientRect())
    window.getSelection()?.removeAllRanges()
    capture({
      anchor: {
        kind: 'region', path, page: 1, rect,
        inside: valuesIn(table.rows, range, MAX_OBJECTS),
        cells: rangeReference(range),
      },
      label: `${path} · ${rangeReference(range)}`,
    })
  }

  return <div className="dsh-annotation-table" ref={scrollportRef}>
    <div className="dsh-annotation-table__scroll" onMouseUp={(event) => { finish(event.currentTarget) }}>
      <table>
        <thead>
          <tr>
            <th className="dsh-annotation-table__corner" aria-hidden="true" />
            {Array.from({ length: table.columns }, (_, index) =>
              <th key={index} className="dsh-annotation-table__column">{columnLabel(index + 1)}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((cells, rowIndex) => <tr key={rowIndex}>
            <th className="dsh-annotation-table__row">{rowIndex + 1}</th>
            {Array.from({ length: table.columns }, (_, columnIndex) => {
              const address = { row: rowIndex + 1, column: columnIndex + 1 }
              return <td key={columnIndex}
                data-annotation-cell=""
                data-annotation-row={address.row}
                data-annotation-column={address.column}
                data-annotation-marked={ranges.some(range => rangeCovers(range, address)) ? 'true' : undefined}>
                {cells[columnIndex] ?? ''}
              </td>
            })}
          </tr>)}
        </tbody>
      </table>
    </div>
    <div className="dsh-annotation-hint">{t('file.cells', { count: table.rows.length, columns: table.columns })}</div>
  </div>
}

/** 切好的表：每一行，以及最宽那行有多少列。 */
function split(text: string, delimiter: string): { rows: readonly (readonly string[])[]; columns: number } {
  const rows = parseDelimited(text, delimiter)
  const columns = rows.reduce((widest, row) => Math.max(widest, row.length), 0)
  return { rows, columns: Math.max(columns, 1) }
}

/** 某个格子对应的那个元素。 */
function cellElement(root: HTMLElement, address: GridAddress): HTMLElement | null {
  return root.querySelector<HTMLElement>(
    `[data-annotation-row="${address.row}"][data-annotation-column="${address.column}"]`,
  )
}
