/**
 * 宿主那一面，按本插件真正用到的成员写下来。
 *
 * 装好的插件手里没有宿主的包，import 它的类型会让这个包只能在仓库里构建。所以
 * 这里是结构性镜像，只写实际用到的成员；源在
 * `packages/client/ui-conversation/src/client/contract/*`、
 * `packages/client/ui-sidebar-right/src/client/contract/*`、
 * `packages/client/ui-sidebar-documentpreview/src/client/document/*`。
 */

/** 一次注册返回的取消函数。 */
export type Dispose = () => void

/** 会话里的一次划选，按会话派发过来。 */
export interface TextInteractionRequest {
  /** `selection` 是拖选，`contextmenu` 是右键。 */
  readonly trigger: 'selection' | 'contextmenu'
  readonly hasSelection: boolean
  /** 这次选区的可见文字；投不出文字时是 null。 */
  readonly readText: () => string | null
  /** 这次手势发生在哪个会话里。 */
  readonly sessionId: string
  /** 选用本插件这次手势的那个面。 */
  open: () => void
  /** 在派发期间取消原始的浏览器事件。 */
  preventDefault: () => void
}

/** 手势还活着时，那个面拿到的东西。 */
export interface TextInteractionSurface {
  readonly trigger: 'selection' | 'contextmenu'
  readonly dismiss: () => void
  readonly readText: () => string | null
  readonly clearSelection: () => void
}

/** 输入区能给一个会话做的事。 */
export interface InputActions {
  insertQuote(text: string, summary?: { label?: string; title?: string; detail?: string; body?: string }): boolean
  setDraft(text: string): void
  submit(mode?: unknown, source?: 'click' | 'enter'): void
  notify(level: 'info' | 'error', text: string): void
}

/** 一次注册的选项，按 slot 渲染器读的样子。 */
export interface SlotRegistration {
  readonly name: string
  /** 列表类 slot 里一行的身份。 */
  readonly id?: string
  /** keyed slot 的键。 */
  readonly key?: string
  readonly order?: number
  readonly locale?: string
  readonly store?: unknown
  /**
   * 这个会话的面：返回的每一样都成为组件的 props；`hooks` 里的每一样会绑成一个
   * `use<Name>` 选择器。只放纯值与回调。
   */
  readonly inject?: ((sessionId: string, actions?: unknown) => Record<string, unknown>) | Record<string, unknown>
  /** 这次注册声明的子 slot。 */
  readonly children?: Record<string, unknown>
}

/** 渲染器绑成选择器的那个可观察对象。 */
export interface Observable<State> {
  getSnapshot(): State
  subscribe(listener: () => void): Dispose
}

/** 右栏 tab 的导航信息，正文只读其中的参数。 */
export interface TabInfo {
  readonly tab: {
    readonly id: string
    readonly signal: AbortSignal
    readonly navigation: { readonly address: string; readonly params?: { readonly line?: number } | undefined }
    readonly actions?: {
      openResource(address: string, options?: { params?: { line?: number } }): void
    }
  }
}

/** 右栏把文件打开到某处的那个服务，只用到这两个方法。 */
export interface SidebarRightService {
  openResource?(address: string, options?: { params?: { line?: number } }): void
  /** 明确指定会话的版本；渲染器在根上下文里拿不到当前会话时用它。 */
  openResourceIn?(sessionId: string, address: string, options?: { params?: { line?: number } }): void
}

/** 客户端根上下文，只限本插件注入的那些服务。 */
export interface ClientContext {
  effect(run: () => Dispose | void, label?: string): void
  /** 在这个上下文里按名字读一个服务；没有时是 undefined。 */
  get(name: string): unknown
  /**
   * 等这些服务出现，再在那个作用域里做事。
   * @param names - 需要的服务名。
   * @param run - 都出现之后在这作用域里跑。
   */
  inject(names: readonly string[], run: (scope: ClientContext) => Dispose | void): void
  /** 听这个作用域上的事件。 */
  on?(event: string, listener: (...args: never[]) => void): Dispose
  readonly locale: {
    register(namespace: string, dictionaries: Record<string, Record<string, string>>): Dispose
    bind(namespace: string): (key: string, params?: Record<string, unknown>) => string
  }
  readonly slots: {
    register(registration: SlotRegistration, component: unknown): Dispose
    inject(name: string, factory: () => Dispose | void): void
  }
  readonly uiConversation: {
    readonly interactions: {
      register(definition: { readonly id: string; onInteraction(request: TextInteractionRequest): void }): Dispose
    }
  }
  readonly sessions: {
    binding(sessionId: string): { readonly session: { getSnapshot(): { readonly removed?: boolean } } } | undefined
    /** 借一个已经开着的会话的 Agent 作用域。 */
    scope(sessionId: string): ClientContext | undefined
  }
  /** 按作用域寻址的会话面；`send` 落到这个作用域自己的会话。 */
  readonly conversation: {
    send(text: string): Promise<void>
  }
  /** 文档预览注册表，由宿主的产品插件提供。 */
  readonly documentPreviews?: {
    register(definition: {
      readonly id: string
      readonly extensions: readonly string[]
      readonly binaryExtensions?: readonly string[]
      readonly priority?: 'builtin' | 'extension'
      readonly title: () => string
      readonly loading: 'text-pages' | 'bytes-complete' | 'renderer'
      readonly wrap?: boolean
      readonly sourceLines?: boolean
    }): Dispose
  }
  /** 远端调用面；Office 转换从这里出去。 */
  readonly remote?: {
    readonly officeKit?: {
      render(
        sessionId: string,
        path: string,
        priority: 'foreground' | 'background',
        signal: AbortSignal,
      ): Promise<
        | { readonly ok: true; readonly value: { readonly data: Uint8Array<ArrayBuffer>; readonly version: string } }
        | { readonly ok: false; readonly error: { readonly code: string; readonly message?: string } }
      >
      generation(signal: AbortSignal): Promise<
        | { readonly ok: true; readonly value: string }
        | { readonly ok: false; readonly error: { readonly code: string; readonly message?: string } }
      >
    }
  }
}
