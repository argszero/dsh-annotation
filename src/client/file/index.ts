/**
 * 文件侧的注册：六种族各自的元数据与正文，以及 Office 转换那一路。
 *
 * 注册分两半，宿主就是这么要求的：`ctx.documentPreviews.register` 说明这个实现
 * 认得哪些后缀、内容怎么送来；正文再以同一个 id 向 keyed 的
 * `sidebar.right.tab.document` 注册。两半都由 effect 持有，插件卸掉时一起退掉。
 *
 * 谁优先：文本、表格、图片、PDF、Office 用 `extension`，压过产品自带的那一份；
 * Markdown 与 HTML 用 `builtin`，与产品那份同级，只作为查看器菜单里的第二个选择
 * ——产品渲染出来的样子比源码有用，不该被顶掉。
 */
import type { ClientContext } from '../host.ts'
import type { AnnotationStore } from '../model.ts'
import type { SessionFace, Translate } from '../view.ts'
import { sessionInject } from '../view.ts'
import { FileBody, type ConvertedFile } from './body.tsx'
import type { DocumentPreviewDefinition } from './contract.ts'
import { IMAGE_EXTENSIONS, OFFICE_EXTENSIONS, PDF_EXTENSIONS, SOURCE_EXTENSIONS, TABLE_EXTENSIONS, TEXT_EXTENSIONS } from './families.ts'
import { openAnchor } from './open.ts'

/** 本插件在文档预览里占的 id 前缀。 */
const ID = '@argszero/dsh-annotation'

/** 每一种族一套 id 与元数据。 */
interface Entry {
  readonly family: DocumentPreviewDefinition extends never ? never : 'text' | 'source' | 'table' | 'image' | 'pdf' | 'office'
  readonly id: string
  readonly extensions: readonly string[]
  readonly binaryExtensions?: readonly string[]
  readonly priority: 'builtin' | 'extension'
  readonly loading: DocumentPreviewDefinition['loading']
  readonly wrap: boolean
  readonly sourceLines?: boolean
}

/** 一个实体文件里能标注的六种样子。 */
const ENTRIES: readonly Entry[] = [
  {
    family: 'text', id: `${ID}/text`, extensions: TEXT_EXTENSIONS, priority: 'extension',
    loading: 'text-pages', wrap: true, sourceLines: true,
  },
  {
    family: 'source', id: `${ID}/source`, extensions: SOURCE_EXTENSIONS, priority: 'builtin',
    loading: 'text-pages', wrap: true, sourceLines: true,
  },
  {
    family: 'table', id: `${ID}/table`, extensions: TABLE_EXTENSIONS, priority: 'extension',
    loading: 'text-pages', wrap: false, sourceLines: true,
  },
  {
    family: 'image', id: `${ID}/image`, extensions: IMAGE_EXTENSIONS, binaryExtensions: IMAGE_EXTENSIONS,
    priority: 'extension', loading: 'bytes-complete', wrap: false,
  },
  {
    family: 'pdf', id: `${ID}/pdf`, extensions: PDF_EXTENSIONS, binaryExtensions: PDF_EXTENSIONS,
    priority: 'extension', loading: 'bytes-complete', wrap: false,
  },
  {
    family: 'office', id: `${ID}/office`, extensions: OFFICE_EXTENSIONS, binaryExtensions: OFFICE_EXTENSIONS,
    priority: 'extension', loading: 'renderer', wrap: false,
  },
]

/**
 * Register every file surface, the metadata half and the body half alike.
 * @param ctx - the client root context.
 * @param store - the session-keyed annotation store shared with the chat side.
 */
export function applyFile(ctx: ClientContext, store: AnnotationStore): void {
  ctx.inject(['documentPreviews'], (scope) => {
    const registry = scope.documentPreviews
    if (registry === undefined) return
    const t = scope.locale.bind('annotation')
    for (const entry of ENTRIES) {
      if (entry.family === 'office') continue
      scope.effect(() => registry.register(definitionOf(entry, t)), `annotation: ${entry.family} metadata`)
      bodyOf(scope, entry, store, undefined)
    }
  })

  // Office 还多要一样：把源文件转成 PDF 的那条远程。转不了就不注册这一族，
  // 文件落回产品自带的预览，别的族照常。
  ctx.inject(['documentPreviews', 'remote', 'remote.officeKit'], (scope) => {
    const registry = scope.documentPreviews
    const officeKit = scope.remote?.officeKit
    if (registry === undefined || officeKit === undefined) return
    const t = scope.locale.bind('annotation')
    const entry = ENTRIES.find(candidate => candidate.family === 'office')
    if (entry === undefined) return
    scope.effect(() => registry.register(definitionOf(entry, t)), 'annotation: office metadata')
    bodyOf(scope, entry, store, async (file, signal) => {
      const result = await officeKit.render(file.sessionId, file.path, 'foreground', signal)
      signal.throwIfAborted()
      if (!result.ok) throw new Error(messageOf(t, result.error.code))
      return { data: result.value.data, version: result.value.version } satisfies ConvertedFile
    })
  })
}

/** 一条实现的元数据。 */
function definitionOf(entry: Entry, t: Translate): DocumentPreviewDefinition {
  return {
    id: entry.id,
    extensions: entry.extensions,
    ...entry.binaryExtensions === undefined ? {} : { binaryExtensions: entry.binaryExtensions },
    priority: entry.priority,
    title: () => t(`file.viewer.${entry.family}`),
    loading: entry.loading,
    wrap: entry.wrap,
    ...entry.sourceLines === true ? { sourceLines: true } : {},
  }
}

/** 一种族的正文，连同它拿到的那一份注入。 */
function bodyOf(
  ctx: ClientContext,
  entry: Entry,
  store: AnnotationStore,
  convert: ((file: { readonly sessionId: string; readonly path: string }, signal: AbortSignal) => Promise<ConvertedFile>) | undefined,
): void {
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document',
    key: entry.id,
    locale: 'annotation',
    inject: (sessionId: string) => {
      const { hooks, face } = sessionInject(store, sessionId, async () => false, Date.now,
        anchor => openAnchor(ctx, sessionId, anchor))
      const jump: SessionFace = {
        ...face,
        jump: anchor => openAnchor(ctx, sessionId, anchor),
      }
      return { sessionId, family: entry.family, hooks, face: jump, ...convert === undefined ? {} : { convert } }
    },
  }, FileBody)), `annotation: ${entry.family} body`)
}

/** 转换失败时给读者看的那一句。 */
function messageOf(t: Translate, code: string): string {
  switch (code) {
    case 'input-too-large':
    case 'output-too-large':
      return t('file.tooLarge')
    case 'invalid-document':
    case 'unsupported-format':
      return t('file.invalid')
    case 'timeout':
      return t('file.timeout')
    case 'unavailable':
      return t('file.unavailable')
    case 'busy':
      return t('file.busy')
    case 'source-changed':
      return t('file.changed')
    default:
      return t('preview.failed')
  }
}
