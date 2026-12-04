/**
 * 一条批注长什么样，一批批注存在哪儿。
 *
 * 批注是草稿，所以只存在这个浏览器里，按会话分开，不写进会话日志——写进去
 * 就要背上格式迁移的义务，而草稿不值得背。
 */
import type { QuoteAnchor } from './anchor.ts'
import type { PercentRect } from './region.ts'

/** 文件里的几行：路径、行号、那几行的原文。 */
export interface LinesAnchor {
  readonly kind: 'lines'
  /** 工作区路径，按打开文件时的写法记。 */
  readonly path: string
  /** 起始行号，从 1 开始。 */
  readonly start: number
  /** 结束行号，两端都算在内。 */
  readonly end: number
  /** 这几行的原文，用来核对有没有改过。 */
  readonly lines: readonly string[]
  /** 用户真正选中的那几行；与整个范围相同时省略。 */
  readonly select?: { readonly start: number; readonly end: number }
}

/** 文件里一页上的一块：第几页、比例矩形、框里有什么。 */
export interface RegionAnchor {
  readonly kind: 'region'
  /** 工作区路径。 */
  readonly path: string
  /** 第几页，从 1 开始。 */
  readonly page: number
  /** 框在页面上的比例位置。 */
  readonly rect: PercentRect
  /** 框里有什么，名字取自文件本身；图片这类没有对象的就是空数组。 */
  readonly inside: readonly string[]
  /** 认得出区域时补上的单元格区间，例如 `Sheet1!B4:F20`。 */
  readonly cells?: string
}

/** 一条批注指向的那一块。 */
export type AnnotationAnchor = QuoteAnchor | LinesAnchor | RegionAnchor

/** 一条批注：指向的那一块，加上用户写的一句话。 */
export interface Annotation {
  /** 会话内唯一，用来增删改。 */
  readonly id: string
  /** 属于哪个会话。 */
  readonly sessionId: string
  readonly anchor: AnnotationAnchor
  /** 用户写的那句话；可以是空的，空的不发。 */
  readonly note: string
  /** 记下的时刻，毫秒。 */
  readonly at: number
  /** 按文字找回来时没找到——面板和消息里都要标出来。 */
  readonly stale?: boolean
}

/** 选中之后、写话之前的那一条，还没进待发队列。 */
export interface Draft {
  readonly sessionId: string
  readonly anchor: AnnotationAnchor
  readonly at: number
}

/** 一批批注的界面状态：这个会话攒了什么、正在写什么、面板开没开。 */
export interface AnnotationState {
  /** 按会话分开的待发队列。 */
  readonly sessions: Readonly<Record<string, readonly Annotation[]>>
  /** 每个会话正在写的那一条。 */
  readonly drafts: Readonly<Record<string, Draft>>
  /** 每个会话的批注面板开没开。 */
  readonly open: Readonly<Record<string, boolean>>
}

/** 本地存储的最小面，测试里拿一个假的顶替。 */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** 存储键的前缀，按会话接上会话 id。 */
export const STORAGE_PREFIX = 'dsh.annotation:'

/**
 * 一个会话的存储键。
 * @param sessionId - 会话 id。
 * @returns 这个会话的批注存在哪个键下面。
 */
export function storageKeyOf(sessionId: string): string {
  return `${STORAGE_PREFIX}${sessionId}`
}

/**
 * 读回一批批注。
 *
 * 存储里的东西可能是上一个版本写的、可能被手改坏，所以这里一律不抛：
 * 认不出的条目直接丢掉，留下的都是能用的。
 * @param raw - 存储里读到的那段文本，没存过时是 null。
 * @returns 这个会话的批注，按记下的顺序。
 */
export function decodeAnnotations(raw: string | null): readonly Annotation[] {
  if (raw === null || raw === '') return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const kept: Annotation[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null) continue
    const value = entry as Partial<Annotation>
    if (typeof value.id !== 'string' || typeof value.sessionId !== 'string') continue
    if (typeof value.note !== 'string' || typeof value.at !== 'number') continue
    const anchor = value.anchor
    if (anchor === undefined || typeof anchor !== 'object') continue
    if (!isAnchor(anchor)) continue
    kept.push({
      id: value.id, sessionId: value.sessionId, anchor, note: value.note, at: value.at,
      ...value.stale === true ? { stale: true } : {},
    })
  }
  return kept
}

/** 认一认这条锚点是不是三种之一，字段够不够用。 */
function isAnchor(value: unknown): value is AnnotationAnchor {
  if (typeof value !== 'object' || value === null) return false
  const anchor = value as Record<string, unknown>
  if (anchor.kind === 'quote') {
    return typeof anchor.text === 'string' && typeof anchor.before === 'string'
      && typeof anchor.after === 'string' && typeof anchor.offset === 'number'
  }
  if (anchor.kind === 'lines') {
    return typeof anchor.path === 'string' && typeof anchor.start === 'number'
      && typeof anchor.end === 'number' && Array.isArray(anchor.lines)
      && anchor.lines.every(line => typeof line === 'string')
  }
  if (anchor.kind === 'region') {
    const rect = anchor.rect as Record<string, unknown> | undefined
    return typeof anchor.path === 'string' && typeof anchor.page === 'number'
      && rect !== undefined && typeof rect === 'object'
      && ['x', 'y', 'w', 'h'].every(key => typeof rect[key] === 'number')
      && Array.isArray(anchor.inside) && anchor.inside.every(name => typeof name === 'string')
      && (anchor.cells === undefined || typeof anchor.cells === 'string')
  }
  return false
}

/**
 * 把一批批注写成存储里的那段文本。
 * @param annotations - 这个会话的批注。
 * @returns 可以直接塞进存储的字符串。
 */
export function encodeAnnotations(annotations: readonly Annotation[]): string {
  return JSON.stringify(annotations)
}

/** 空状态，界面拿它当默认值。 */
export const EMPTY_STATE: AnnotationState = { sessions: {}, drafts: {}, open: {} }

/** 一个会话的批注队列，没攒过时是空数组。 */
export function annotationsOf(state: AnnotationState, sessionId: string): readonly Annotation[] {
  return state.sessions[sessionId] ?? []
}

/** 批注的存储与界面状态，一个会话一摊，一次创建给三处界面共用。 */
export interface AnnotationStore {
  /** 当前状态；没变时返回同一个对象，界面据此判断要不要重画。 */
  getSnapshot(): AnnotationState
  /** 订阅变化。 @param listener - 变化时调用。 @returns 取消订阅。 */
  subscribe(listener: () => void): () => void
  /** 把一条批注加进这个会话的待发队列。 */
  add(annotation: Annotation): void
  /** 改写一条批注上用户写的话。 */
  setNote(sessionId: string, id: string, note: string): void
  /** 把一条批注标成「原文已找不到」或反过来。 */
  setStale(sessionId: string, id: string, stale: boolean): void
  /** 去掉一条批注。 */
  remove(sessionId: string, id: string): void
  /** 清空一个会话的待发队列，发送之后用。 */
  clear(sessionId: string): void
  /** 第一次读某个会话时，把它在存储里的那批读进状态。 */
  hydrate(sessionId: string): void
  /** 正在写的那一条。 */
  draftOf(sessionId: string): Draft | undefined
  /** 记下正在写的那一条。 */
  setDraft(draft: Draft): void
  /** 放下正在写的那一条。 */
  clearDraft(sessionId: string): void
  /** 面板开没开。 */
  panelOpen(sessionId: string): boolean
  /** 开或关面板；不传就是切换。 */
  togglePanel(sessionId: string, open?: boolean): void
}

/** 造一个 id：时间加一段随机，同一个会话里不会撞。 */
function mintId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * 造一份批注存储。
 * @param storage - 浏览器本地存储；给不了（隐私模式、服务端渲染）就只留在内存里。
 * @param now - 取当前时刻，测试里可换。
 * @param mint - 造 id，测试里可换。
 * @returns 界面和插件体共用的那一份。
 */
export function createAnnotationStore(
  storage: StorageLike | undefined,
  now: () => number = Date.now,
  mint: () => string = mintId,
): AnnotationStore {
  const listeners = new Set<() => void>()
  let state: AnnotationState = EMPTY_STATE
  const cache = new Map<string, readonly Annotation[]>()

  const load = (sessionId: string): readonly Annotation[] => {
    const cached = cache.get(sessionId)
    if (cached !== undefined) return cached
    let raw: string | null = null
    try {
      raw = storage?.getItem(storageKeyOf(sessionId)) ?? null
    } catch {
      raw = null
    }
    const loaded = decodeAnnotations(raw)
    cache.set(sessionId, loaded)
    return loaded
  }

  const publish = (next: AnnotationState): void => {
    state = next
    for (const listener of listeners) listener()
  }

  const write = (sessionId: string, list: readonly Annotation[]): void => {
    cache.set(sessionId, list)
    try {
      if (list.length === 0) storage?.removeItem(storageKeyOf(sessionId))
      else storage?.setItem(storageKeyOf(sessionId), encodeAnnotations(list))
    } catch {
      // 存不下（配额满、隐私模式）时界面照用：这一轮的消息还能发出去。
    }
    publish({ ...state, sessions: { ...state.sessions, [sessionId]: list } })
  }

  const listOf = (sessionId: string): readonly Annotation[] => state.sessions[sessionId] ?? load(sessionId)

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    add(annotation) {
      const current = listOf(annotation.sessionId)
      // 同一条锚点连点两次只留一条，批注不重复。
      const withoutSame = current.filter(existing => !sameAnchor(existing.anchor, annotation.anchor))
      const id = annotation.id === '' ? mint() : annotation.id
      write(annotation.sessionId, [...withoutSame, { ...annotation, id, at: annotation.at || now() }])
    },
    setNote(sessionId, id, note) {
      write(sessionId, listOf(sessionId).map(item => item.id === id ? { ...item, note } : item))
    },
    setStale(sessionId, id, stale) {
      write(sessionId, listOf(sessionId).map(item => {
        if (item.id !== id) return item
        const { stale: _dropped, ...rest } = item
        return stale ? { ...rest, stale: true } : rest
      }))
    },
    remove(sessionId, id) {
      write(sessionId, listOf(sessionId).filter(item => item.id !== id))
    },
    clear(sessionId) {
      write(sessionId, [])
    },
    hydrate(sessionId) {
      if (state.sessions[sessionId] !== undefined) return
      const loaded = load(sessionId)
      if (loaded.length === 0) return
      // 第一次读，还没有人订阅，所以只把状态备好，不惊动监听者。
      state = { ...state, sessions: { ...state.sessions, [sessionId]: loaded } }
    },
    draftOf(sessionId) {
      return state.drafts[sessionId]
    },
    setDraft(draft) {
      publish({ ...state, drafts: { ...state.drafts, [draft.sessionId]: draft } })
    },
    clearDraft(sessionId) {
      const { [sessionId]: _dropped, ...rest } = state.drafts
      publish({ ...state, drafts: rest })
    },
    panelOpen(sessionId) {
      return state.open[sessionId] === true
    },
    togglePanel(sessionId, open) {
      const next = open ?? !state.open[sessionId]
      publish({ ...state, open: { ...state.open, [sessionId]: next } })
    },
  }
}

/** 两条锚点是不是指向同一块，用来防止连点两次记两条。 */
function sameAnchor(left: AnnotationAnchor, right: AnnotationAnchor): boolean {
  if (left.kind !== right.kind) return false
  if (left.kind === 'quote' && right.kind === 'quote') {
    return left.text === right.text && left.offset === right.offset
  }
  if (left.kind === 'lines' && right.kind === 'lines') {
    return left.path === right.path && left.start === right.start && left.end === right.end
  }
  if (left.kind === 'region' && right.kind === 'region') {
    return left.path === right.path && left.page === right.page
      && left.rect.x === right.rect.x && left.rect.y === right.rect.y
      && left.rect.w === right.rect.w && left.rect.h === right.rect.h
  }
  return false
}
