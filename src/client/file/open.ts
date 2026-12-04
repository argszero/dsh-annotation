/**
 * 从批注跳回它指的那一处。
 *
 * 面板可能已经连着开着一个文件，也可能要新开一个。两种情况都得让读者落在那条批注
 * 上，而不是落在文件的第一页。
 *
 * 行号走宿主自己的导航参数：`file` 资源的参数里有一个 `line`，正文读得到。页号没有
 * 参数可用，所以在本进程里传一手：记下要跳到哪一条，文件打开之后取走并照办。
 */
import type { ClientContext, SidebarRightService, TabInfo } from '../host.ts'
import type { AnnotationAnchor } from '../model.ts'
import { fileAddressOf } from './address.ts'
import { requestFocus, takeFocus, watchFocus } from './focus.ts'

export { takeFocus, watchFocus }

/**
 * 把一个文件里的锚点变成右栏地址与导航参数。
 * @param sessionId - 打开时用哪个会话的工作区。
 * @param anchor - 要落到的锚点。
 * @returns 地址与参数；行号进参数，页号走进程内的一手。
 */
export function targetOf(sessionId: string, anchor: AnnotationAnchor): { address: string; params?: { line: number } } {
  if (anchor.kind === 'quote') return { address: '' }
  const address = fileAddressOf(sessionId, anchor.path)
  if (anchor.kind === 'lines') return { address, params: { line: anchor.start } }
  // 页号没有导航参数：把「落到第几页」记在进程里，文件打开时取走。
  requestFocus(anchor.path, anchor)
  return { address }
}

/**
 * 打开一个批注指向的地方。
 *
 * 文件本来就开着时也走这条路：右栏会把它提到前面来，正文再从进程内那一手里取
 * 页号。
 * @param ctx - 客户端根上下文，用来拿右栏服务。
 * @param sessionId - 这条批注属于哪个会话。
 * @param anchor - 要落到的锚点。
 * @returns 打开成功时为 true；右栏服务不在、或锚点是聊天里的引用时为 false。
 */
export function openAnchor(ctx: ClientContext, sessionId: string, anchor: AnnotationAnchor): boolean {
  if (anchor.kind === 'quote') return false
  const target = targetOf(sessionId, anchor)
  const service = ctx.get('sidebarRight') as SidebarRightService | undefined
  if (service === undefined) return false
  const options = target.params === undefined ? {} : { params: target.params }
  try {
    if (service.openResourceIn !== undefined) service.openResourceIn(sessionId, target.address, options)
    else if (service.openResource !== undefined) service.openResource(target.address, options)
    else return false
    return true
  } catch {
    // 会话还没被右栏接住、地址不合法：跳不过去而已，不该让面板炸掉。
    return false
  }
}

/**
 * 正文打开时该落到哪一行。
 *
 * 两处都可能给：宿主带过来的导航参数（从文件树点开时），以及本插件自己记下的
 * 页号（从批注面板点过来时）。两处都没有时什么都不做。
 * @param tab - 这个正文所属的 tab。
 * @param path - 这个文件的路径，与批注里记的写法一致。
 * @returns 要落到的位置，`token` 用来让同一个位置再点一次也生效。
 */
export function focusTargetOf(tab: TabInfo['tab'], path: string): { token: number; kind: 'line'; line: number }
  | { token: number; kind: 'page'; page: number } | undefined {
  const pending = takeFocus(path)
  if (pending !== undefined && pending.kind === 'region') {
    return { token: Date.now(), kind: 'page', page: pending.page }
  }
  const line = tab.navigation.params?.line
  if (typeof line === 'number' && Number.isInteger(line)) return { token: Date.now(), kind: 'line', line }
  return undefined
}
