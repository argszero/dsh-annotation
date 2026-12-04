/**
 * 文档预览那张接缝，按本插件用到的部分写下来。
 *
 * 装好的插件手里没有宿主的包，直接 import 它的类型会让这个包只能在仓库里构建。
 * 所以这里是结构性镜像，只写实际用到的成员；宿主那边的源在
 * `packages/client/ui-sidebar-documentpreview/src/client/document/contract.ts` 与
 * `.../document/registry.ts`。
 */

/** 读到的一页文本，带着它在整份文件里的行号起点。 */
export interface DocumentTextPage {
  /** 这一页第一行在整份文件里的行号，从 1 开始。 */
  readonly offset: number
  readonly text: string
  /** 这一页有多少行；末尾换行不算一行。 */
  readonly lines: number
}

/** 正文拿到的内容：文本分页、整份字节，或者「由你自己去取」。 */
export type DocumentContent =
  | { readonly kind: 'text'; readonly text: string; readonly pages: readonly DocumentTextPage[]; readonly eof: boolean }
  | { readonly kind: 'bytes'; readonly data: Uint8Array<ArrayBuffer> }
  | {
    readonly kind: 'renderer'
    /** 换一次文件或换一次实现就换一个号；留着的旧内容只属于旧的一号。 */
    readonly revision: number
    /** 报出显示的是哪个版本的源文件；过期的版本写不进去。 */
    readonly loaded: (version: string) => void
    /** 这一次读取失败了；文件变了之后还能再来一次。 */
    readonly failed: () => void
    /** 取消这一次并换一个新号重来。 */
    readonly reload: () => void
  }

/** 注册一条预览实现时给的那些字段。 */
export interface DocumentPreviewDefinition {
  /** 实现名，同时是正文在这个 keyed slot 里的键。 */
  readonly id: string
  /** 认得的后缀，不带点；`tar.gz` 这种复合后缀也认。 */
  readonly extensions: readonly string[]
  /** `extensions` 里按字节读不看文本的那些；给了就不提供「当纯文本看」这一项。 */
  readonly binaryExtensions?: readonly string[]
  /** 外来的实现压过产品自带的；默认是 `extension`。 */
  readonly priority?: 'builtin' | 'extension'
  /** 查看器菜单里显示的名字。 */
  readonly title: () => string
  /** 内容用哪种方式送到正文。 */
  readonly loading: 'text-pages' | 'bytes-complete' | 'renderer'
  /** 正文吃不吃文档工具栏的换行偏好。 */
  readonly wrap?: boolean
  /** `text-pages` 正文能否把行号当成导航目标。 */
  readonly sourceLines?: boolean
}

/** 文档正文拿到的那些东西，宿主按 owner 交下来。 */
export interface DocumentBodyOwner {
  /** 这一份文件在资源图里的地址，`dsh-resource://file/…`。 */
  readonly resourceAddress: string
  readonly content: DocumentContent
  /** 文档工具栏当前的换行偏好。 */
  readonly wrap: boolean
  /** 报出正文自己的滚动元素；给 `null` 就把滚动还给外层。 */
  readonly scrollportRef: (element: HTMLElement | null) => void
  /** 把一份依赖登记进这个 tab 的资源组。 */
  readonly addResource: (address: string) => void
  /** 换掉这个 tab 的依赖集合。 */
  readonly setResources: (addresses: readonly string[]) => void
}

/** 右栏 tab 的导航参数里，本插件读的那一格。 */
export interface FileNavigationParams {
  /** 打开文件时要落到第几行，从 1 开始。 */
  readonly line?: number
}

/** 远端调用不抛，结果自己带成功还是失败。 */
export type RemoteResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message?: string } }

/** Office 转换要的那几个字段：转换出来的 PDF 字节。 */
export interface ConvertedDocument {
  /** 转换出来的 PDF，整份。 */
  readonly data: Uint8Array<ArrayBuffer>
  /** 源文件的版本，用来判断缓存还能不能用。 */
  readonly version: string
}
