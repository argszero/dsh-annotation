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
} satisfies AnnotationKey
