/**
 * 从批注面板跳回它指的那一处。
 *
 * 面板可能已经连着开着一个文件，也可能要新开一个。两种情况都得让读者落在那条批注
 * 上，而不是落在文件的第一页。地址只能带行号（`file` 资源的参数只有这一个），所以
 * 「第几页」这类东西在本进程里传一手：面板记下要跳到哪一条，打开之后文件那边取走
 * 并照办。
 *
 * 这份记录只活在这个浏览器里、只活到被取走为止，不写进任何存储。
 */
import type { AnnotationAnchor } from '../model.ts'

/** 一份待办的跳转。 */
interface FocusRequest {
  readonly anchor: AnnotationAnchor
}

/** 按路径记下的待办。 */
const pending = new Map<string, FocusRequest>()

/** 正在看着某个路径的界面，跳转来了就通知它们。 */
const watchers = new Map<string, Set<(anchor: AnnotationAnchor) => void>>()

/**
 * 记下「打开这个文件之后跳到这一处」。
 * @param path - 工作区路径，与批注里记的写法一致。
 * @param anchor - 要落到的锚点。
 */
export function requestFocus(path: string, anchor: AnnotationAnchor): void {
  const live = watchers.get(path)
  if (live !== undefined && live.size > 0) {
    // 文件已经开着：直接告诉它，不必等下一次挂载。
    for (const listener of live) listener(anchor)
    return
  }
  pending.set(path, { anchor })
}

/**
 * 取走一个路径的待办。
 * @param path - 刚才打开的那个文件。
 * @returns 该跳到的锚点；没有待办时 undefined。
 */
export function takeFocus(path: string): AnnotationAnchor | undefined {
  const request = pending.get(path)
  if (request === undefined) return undefined
  pending.delete(path)
  return request.anchor
}

/**
 * 看着一个路径的跳转。
 * @param path - 文件路径。
 * @param listener - 有跳转时调用。
 * @returns 取消观看。
 */
export function watchFocus(path: string, listener: (anchor: AnnotationAnchor) => void): () => void {
  const live = watchers.get(path)
  if (live === undefined) watchers.set(path, new Set([listener]))
  else live.add(listener)
  return () => {
    const set = watchers.get(path)
    if (set === undefined) return
    set.delete(listener)
    if (set.size === 0) watchers.delete(path)
  }
}
