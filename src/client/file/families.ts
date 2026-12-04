/**
 * 按文件族分开：同一份模型，表面不一样。
 *
 * 一个文件怎么标注，只取决于它里面是什么，而不是扩展名本身：有页的画框，有行的
 * 选行，有格子的选格子。所以这里把扩展名归成五个族，每个族对应一种取页面的办法
 * 和一种划选的手势。
 *
 * 同一份批注模型（页号、比例矩形、框里的值、行号、单元格区间）对每个族都成立，
 * 差别只在能填满几格：图片只有框，PDF 和 Office 有框和框里的文字，表格还能认出
 * `B4:F20`。
 */
import { extensionOf } from './address.ts'

/** 一种文件族，决定用哪个渲染器和哪种手势。 */
export type Family =
  /** 纯文本：选行。 */
  | 'text'
  /** 分隔符表格：选格子，能认出 A1 区间。 */
  | 'table'
  /** 只读源码的文档（Markdown、HTML）：选行，作为产品渲染器之外的另一个选择。 */
  | 'source'
  /** 位图：在图上画框。 */
  | 'image'
  /** PDF：翻页画框，框里的文字从文字层取。 */
  | 'pdf'
  /** Office 文档：先转成 PDF，之后与 PDF 同路。 */
  | 'office'

/** 纯文本族占用的扩展名。 */
export const TEXT_EXTENSIONS = ['txt', 'text', 'log', 'rst', 'adoc', 'me'] as const

/** 分隔符表格族占用的扩展名。 */
export const TABLE_EXTENSIONS = ['csv', 'tsv'] as const

/** 只作为另一个可选项出现的文档扩展名；产品的渲染器仍是默认。 */
export const SOURCE_EXTENSIONS = ['md', 'markdown', 'mdx', 'html', 'htm'] as const

/** 位图族占用的扩展名；SVG 留在产品渲染器里，因为它的源码更值得看。 */
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif'] as const

/** PDF 族占用的扩展名。 */
export const PDF_EXTENSIONS = ['pdf'] as const

/**
 * Office 族占用的扩展名。
 *
 * 只有这六种：宿主面向客户端的 `officeKit.render` 只接这六种，OpenDocument 家族
 * 的另一半要走 `document_convert` 工具，那条路客户端到不了。这里列了也没有页面。
 */
export const OFFICE_EXTENSIONS = ['doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'] as const

/** 表格族的分隔符：制表符优先，其余按逗号。 */
export function delimiterOf(path: string): string {
  return extensionOf(path) === 'tsv' ? '\t' : ','
}

/** 每个扩展名归哪个族。 */
const FAMILIES: ReadonlyMap<string, Family> = new Map<string, Family>([
  ...TEXT_EXTENSIONS.map(extension => [extension, 'text'] as const),
  ...TABLE_EXTENSIONS.map(extension => [extension, 'table'] as const),
  ...SOURCE_EXTENSIONS.map(extension => [extension, 'source'] as const),
  ...IMAGE_EXTENSIONS.map(extension => [extension, 'image'] as const),
  ...PDF_EXTENSIONS.map(extension => [extension, 'pdf'] as const),
  ...OFFICE_EXTENSIONS.map(extension => [extension, 'office'] as const),
])

/**
 * 一个路径属于哪个族。
 * @param path - 任意写法的文件路径。
 * @returns 认得出的族；不认识这个扩展名时 undefined，那种文件仍走产品的渲染器。
 */
export function familyOf(path: string): Family | undefined {
  return FAMILIES.get(extensionOf(path))
}

/**
 * 一个族的页面从哪儿来。
 *
 * 这是设计里那条阶梯的入口：能自己读的就自己读，要页面的转成 PDF 再说，转不出来
 * 就只剩框。
 * @param family - 文件族。
 * @returns `text` 走宿主的文本分页，`bytes` 由这一族自己读字节，`renderer` 由这一族
 *   自己发起转换。
 */
export function loadingOf(family: Family): 'text-pages' | 'bytes-complete' | 'renderer' {
  if (family === 'text' || family === 'source' || family === 'table') return 'text-pages'
  if (family === 'office') return 'renderer'
  return 'bytes-complete'
}

/**
 * 一个族的默认优先级带。
 *
 * 纯文本、表格、图片、PDF、Office 用 `extension`：这一族的批注视图就是它原本的视图
 * 加上标注，不丢东西。Markdown 与 HTML 用 `builtin`：产品那份渲染出来的样子比源码
 * 有用得多，所以本插件只作为查看器菜单里的第二个选择出现。
 * @param family - 文件族。
 * @returns 注册时用的优先级。
 */
export function priorityOf(family: Family): 'extension' | 'builtin' {
  return family === 'source' ? 'builtin' : 'extension'
}
