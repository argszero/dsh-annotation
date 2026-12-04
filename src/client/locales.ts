/**
 * Copy for both languages.
 *
 * The dictionaries live in TypeScript rather than in `locale/*.json` because
 * this package carries no build step that would type the JSON files; a plain
 * object literal is checked by the compiler and costs nothing at runtime.
 */

/** Every string the plugin shows. */
export interface AnnotationKey {
  'quote.add': string
  'quote.placeholder': string
  'quote.cancel': string
  'region.add': string
  'region.inside': string
  'region.cells': string
  'region.none': string
  'lines.add': string
  'panel.title': string
  'panel.empty': string
  'panel.send': string
  'panel.clear': string
  'panel.remove': string
  'panel.close': string
  'panel.stale': string
  'chip.label': string
  'chip.count': string
  'preview.loading': string
  'preview.unsupported': string
  'preview.failed': string
  'preview.open': string
  'preview.select': string
  'preview.cancel': string
  'file.more': string
  'file.cells': string
  'file.box': string
  'file.page': string
  'file.retry': string
  'file.workerFailed': string
  'file.noConverter': string
  'file.tooLarge': string
  'file.invalid': string
  'file.timeout': string
  'file.unavailable': string
  'file.busy': string
  'file.changed': string
  'file.viewer.text': string
  'file.viewer.source': string
  'file.viewer.table': string
  'file.viewer.image': string
  'file.viewer.pdf': string
  'file.viewer.office': string
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'annotation'

/** English copy. */
export const en = {
  'quote.add': 'Annotate',
  'quote.placeholder': 'What about this?',
  'quote.cancel': 'Cancel',
  'region.add': 'Add region',
  'region.inside': 'In the box',
  'region.cells': 'Range',
  'region.none': 'No objects',
  'lines.add': 'Add lines',
  'panel.title': 'Annotations',
  'panel.empty': 'Nothing marked yet.',
  'panel.send': 'Send',
  'panel.clear': 'Clear',
  'panel.remove': 'Remove',
  'panel.close': 'Close',
  'panel.stale': 'The original text is gone; this is what it said.',
  'chip.label': 'Annotations',
  'chip.count': '{count} marked',
  'preview.loading': 'Rendering page…',
  'preview.unsupported': 'This file type has no page view.',
  'preview.failed': 'Could not render this file.',
  'preview.open': 'Open the built-in preview',
  'preview.select': 'Drag a box over the page',
  'preview.cancel': 'Cancel',
  'file.more': 'Scroll for more lines',
  'file.cells': '{count} rows · {columns} columns — drag across cells',
  'file.box': 'Drag a box over the image',
  'file.page': 'Page {page}',
  'file.retry': 'Try again',
  'file.workerFailed': 'The PDF reader could not start its worker.',
  'file.noConverter': 'This window cannot convert Office documents.',
  'file.tooLarge': 'This document is too large to convert.',
  'file.invalid': 'This document could not be read.',
  'file.timeout': 'Conversion took too long.',
  'file.unavailable': 'Document conversion is unavailable here.',
  'file.busy': 'The converter is busy; try again in a moment.',
  'file.changed': 'The file changed while it was being converted.',
  'file.viewer.text': 'Text with annotations',
  'file.viewer.source': 'Source with annotations',
  'file.viewer.table': 'Table with annotations',
  'file.viewer.image': 'Image with annotations',
  'file.viewer.pdf': 'PDF with annotations',
  'file.viewer.office': 'Office document with annotations',
} satisfies AnnotationKey

/** Chinese copy. */
export const zh = {
  'quote.add': '批注',
  'quote.placeholder': '这里要说什么？',
  'quote.cancel': '取消',
  'region.add': '加入',
  'region.inside': '框内',
  'region.cells': '区域',
  'region.none': '无对象',
  'lines.add': '加入',
  'panel.title': '批注',
  'panel.empty': '还没有标记。',
  'panel.send': '发送',
  'panel.clear': '清空',
  'panel.remove': '移除',
  'panel.close': '关闭',
  'panel.stale': '原话已找不到，以下是当时的原文。',
  'chip.label': '批注',
  'chip.count': '已标记 {count} 处',
  'preview.loading': '正在渲染这一页…',
  'preview.unsupported': '这种文件没有页面视图。',
  'preview.failed': '打不开这个文件。',
  'preview.open': '打开发厂预览',
  'preview.select': '在页面上拉一个框',
  'preview.cancel': '取消',
  'file.more': '继续滚动可读更多行',
  'file.cells': '{count} 行 · {columns} 列 — 拖着选一片格子',
  'file.box': '在图上拉一个框',
  'file.page': '第 {page} 页',
  'file.retry': '重试',
  'file.workerFailed': 'PDF 阅读器没能启动它的 Worker。',
  'file.noConverter': '这个窗口不能转换 Office 文档。',
  'file.tooLarge': '这份文档太大，转不了。',
  'file.invalid': '这份文档读不出来。',
  'file.timeout': '转换超时了。',
  'file.unavailable': '这里没有可用的文档转换。',
  'file.busy': '转换器正忙，稍等一下再试。',
  'file.changed': '转换过程中文件变了。',
  'file.viewer.text': '带批注的文本',
  'file.viewer.source': '带批注的源码',
  'file.viewer.table': '带批注的表格',
  'file.viewer.image': '带批注的图片',
  'file.viewer.pdf': '带批注的 PDF',
  'file.viewer.office': '带批注的 Office 文档',
} satisfies AnnotationKey
