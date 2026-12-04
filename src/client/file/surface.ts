/**
 * 三种表面共用的一点点东西：选区落在第几行、第几个格子，以及一块屏幕坐标变成比例。
 *
 * 浏览器给的选区端点是一个节点加一个偏移量，节点又是渲染出来的元素。这里把它们
 * 换回行号或格子地址——也就是批注真正记下来的东西——中间那层 DOM 只在这一刻有用。
 */
import { normalizeRect, type PercentRect } from '../region.ts'
import type { Annotation, AnnotationAnchor } from '../model.ts'
import type { Translate } from '../view.ts'
import type { GridAddress } from './grid.ts'

/** 一次划选定下来、还没写话的那一条。 */
export interface Capture {
  readonly anchor: AnnotationAnchor
  /** 卡片上给读者看的一句：他刚才圈住的是哪儿。 */
  readonly label: string
}

/** 要跳到的那一处，`token` 每次请求都换。 */
export type FocusTarget =
  | { readonly token: number; readonly kind: 'line'; readonly line: number }
  | { readonly token: number; readonly kind: 'page'; readonly page: number }

/** 每个表面都拿到的那一份。 */
export interface SurfaceProps {
  readonly t: Translate
  /** 文件路径，与批注里记的写法一致。 */
  readonly path: string
  /** 这个文件上已经记下的批注。 */
  readonly marks: readonly Annotation[]
  readonly capture: (capture: Capture) => void
  readonly scrollportRef: (element: HTMLElement | null) => void
  readonly focus?: FocusTarget | undefined
}

/**
 * 一条批注指向哪个文件。
 * @param anchor - 批注锚点。
 * @returns 文件路径；聊天里的引用不属于任何文件，返回空串。
 */
export function anchorPath(anchor: AnnotationAnchor): string {
  return anchor.kind === 'quote' ? '' : anchor.path
}

/** 一个节点所在的元素：文本节点往上找一层。 */
function elementOf(node: Node | null): Element | null {
  if (node === null) return null
  return node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement
}

/**
 * 一个节点落在哪一行。
 * @param node - 选区端点所在的节点。
 * @param root - 这份文本的容器，端点必须落在里面。
 * @returns 行号，从 1 开始；不在任何一行里时 undefined。
 */
export function lineOfNode(node: Node | null, root: HTMLElement): number | undefined {
  const element = elementOf(node)?.closest('[data-annotation-line]')
  if (element === null || element === undefined || !root.contains(element)) return undefined
  const raw = element.getAttribute('data-annotation-line')
  const line = raw === null ? Number.NaN : Number(raw)
  return Number.isInteger(line) ? line : undefined
}

/**
 * 现在的选区覆盖了哪几行。
 * @param root - 这份文本的容器。
 * @returns 两端的行号，已排好序；没有选区、或选区不在这个容器里时 undefined。
 */
export function selectedLines(root: HTMLElement): { readonly start: number; readonly end: number } | undefined {
  const selection = window.getSelection()
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return undefined
  const range = selection.getRangeAt(0)
  const from = lineOfNode(range.startContainer, root)
  const to = lineOfNode(range.endContainer, root)
  if (from === undefined || to === undefined) return undefined
  return { start: Math.min(from, to), end: Math.max(from, to) }
}

/**
 * 一个节点落在哪个格子。
 * @param node - 选区端点所在的节点。
 * @param root - 这张表的容器。
 * @returns 行号与列号，都从 1 开始；不在任何格子里时 undefined。
 */
export function cellOfNode(node: Node | null, root: HTMLElement): GridAddress | undefined {
  const element = elementOf(node)?.closest('[data-annotation-cell]')
  if (element === null || element === undefined || !root.contains(element)) return undefined
  const row = Number(element.getAttribute('data-annotation-row'))
  const column = Number(element.getAttribute('data-annotation-column'))
  if (!Number.isInteger(row) || !Number.isInteger(column)) return undefined
  return { row, column }
}

/**
 * 现在的选区覆盖了哪几个格子。
 * @param root - 这张表的容器。
 * @returns 两端的格子地址；没有选区、或选区不在这个容器里时 undefined。
 */
export function selectedCells(root: HTMLElement): { readonly from: GridAddress; readonly to: GridAddress } | undefined {
  const selection = window.getSelection()
  if (selection === null || selection.isCollapsed || selection.rangeCount === 0) return undefined
  const range = selection.getRangeAt(0)
  const from = cellOfNode(range.startContainer, root)
  const to = cellOfNode(range.endContainer, root)
  if (from === undefined || to === undefined) return undefined
  return { from, to }
}

/** 一块看得见的区域，与 `DOMRect` 同形的那几个字段。 */
export interface Frame {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/**
 * 两个矩形合起来的那一块。
 * @param left - 一个矩形。
 * @param right - 另一个矩形。
 * @returns 刚好装下两者的矩形。
 */
export function unionOf(left: Frame, right: Frame): Frame {
  const x = Math.min(left.left, right.left)
  const y = Math.min(left.top, right.top)
  const rightEdge = Math.max(left.left + left.width, right.left + right.width)
  const bottomEdge = Math.max(left.top + left.height, right.top + right.height)
  return { left: x, top: y, width: rightEdge - x, height: bottomEdge - y }
}

/**
 * 屏幕上的一块换成比例矩形。
 * @param box - 要换算的那一块。
 * @param frame - 拿它当 0–100% 的那一页、那一张图、那张表。
 * @returns 比例矩形，四个数都收在 0–100。
 */
export function percentRectOf(box: Frame, frame: Frame): PercentRect {
  if (frame.width <= 0 || frame.height <= 0) return { x: 0, y: 0, w: 0, h: 0 }
  return normalizeRect(
    { x: box.left - frame.left, y: box.top - frame.top },
    { x: box.left - frame.left + box.width, y: box.top - frame.top + box.height },
    frame.width,
    frame.height,
  )
}

/**
 * 一次拉框放下去，这个框太小了就不算数。
 * @param rect - 换算好的比例矩形。
 * @returns 宽和高都超过 1% 时为 true。
 */
export function boxIsUsable(rect: PercentRect): boolean {
  return rect.w > 1 && rect.h > 1
}
