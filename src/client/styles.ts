/**
 * The plugin's whole stylesheet, injected once.
 *
 * It travels as a string rather than a compiled CSS module because an installed
 * plugin has no stylesheet pipeline of its own. Colours are mixed from
 * `currentColor` instead of naming theme tokens, so a mark or a panel follows
 * whatever the surrounding surface already uses, in light and dark alike.
 */

/** Attribute marking the style element, so a reload replaces rather than stacks it. */
const STYLE_ID = 'dsh-annotation-styles'

/** Every rule the plugin draws. */
export const STYLES = `
.dsh-annotation-action {
  position: absolute;
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 260px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: Canvas;
  color: CanvasText;
  box-shadow: 0 8px 24px rgb(0 0 0 / 22%);
  font: inherit;
  font-size: 13px;
}
.dsh-annotation-action__quote {
  max-height: 96px;
  overflow: auto;
  padding: 6px 8px;
  border-left: 3px solid color-mix(in srgb, currentColor 30%, transparent);
  border-radius: 4px;
  background: color-mix(in srgb, currentColor 7%, transparent);
  white-space: pre-wrap;
}
.dsh-annotation-action textarea {
  min-height: 44px;
  resize: vertical;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 4%, transparent);
  color: inherit;
  font: inherit;
}
.dsh-annotation-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
.dsh-annotation-actions button {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 6%, transparent);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.dsh-annotation-actions button[data-primary] {
  border-color: transparent;
  background: color-mix(in srgb, currentColor 82%, transparent);
  color: Canvas;
}
.dsh-annotation-actions button:disabled {
  cursor: default;
  opacity: 0.5;
}
.dsh-annotation-seat {
  position: relative;
  display: inline-flex;
}
.dsh-annotation-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 8%, transparent);
  color: inherit;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dsh-annotation-panel {
  position: absolute;
  z-index: 39;
  inset-inline-end: 0;
  bottom: calc(100% + 8px);
  display: flex;
  flex-direction: column;
  width: 380px;
  max-height: 60vh;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  background: Canvas;
  color: CanvasText;
  box-shadow: 0 12px 32px rgb(0 0 0 / 24%);
  font: inherit;
  font-size: 13px;
}
.dsh-annotation-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent);
  font-weight: 600;
}
.dsh-annotation-panel__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: auto;
  padding: 12px;
}
.dsh-annotation-panel__empty {
  padding: 16px 12px;
  opacity: 0.65;
}
.dsh-annotation-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 5%, transparent);
}
.dsh-annotation-item__where {
  font-size: 12px;
  opacity: 0.7;
  word-break: break-all;
}
.dsh-annotation-item__quote {
  max-height: 72px;
  overflow: auto;
  white-space: pre-wrap;
  padding-left: 8px;
  border-left: 3px solid color-mix(in srgb, currentColor 30%, transparent);
}
.dsh-annotation-item__stale {
  font-size: 12px;
  opacity: 0.7;
}
.dsh-annotation-item textarea {
  min-height: 36px;
  resize: vertical;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: color-mix(in srgb, currentColor 4%, transparent);
  color: inherit;
  font: inherit;
}
.dsh-annotation-panel__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 12px;
  border-top: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}

/* 文件侧：一张文件视图，从右边栏里长出来。 */
.dsh-annotation-file {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  font: inherit;
  font-size: 13px;
}
.dsh-annotation-file__editor {
  position: sticky;
  bottom: 8px;
  align-self: flex-end;
  margin: 8px;
  z-index: 40;
}
.dsh-annotation-file__failure {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 16px;
  opacity: 0.85;
}
.dsh-annotation-hint {
  padding: 6px 10px;
  font-size: 12px;
  opacity: 0.65;
}
.dsh-annotation-text { overflow: auto; min-height: 0; }
.dsh-annotation-text__rows { display: flex; flex-direction: column; }
.dsh-annotation-text__row {
  display: flex;
  gap: 10px;
  align-items: baseline;
  padding: 0 6px;
  white-space: pre-wrap;
  word-break: break-word;
}
.dsh-annotation-text__number {
  flex: none;
  width: 3.5em;
  text-align: end;
  opacity: 0.45;
  user-select: none;
  font-variant-numeric: tabular-nums;
}
.dsh-annotation-text__code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.dsh-annotation-text__row[data-annotation-marked] {
  background: color-mix(in srgb, currentColor 10%, transparent);
  box-shadow: inset 3px 0 0 color-mix(in srgb, currentColor 45%, transparent);
}
.dsh-annotation-text__row[data-annotation-target] {
  outline: 1px solid color-mix(in srgb, currentColor 40%, transparent);
  outline-offset: -1px;
}
.dsh-annotation-table { display: flex; flex-direction: column; min-height: 0; }
.dsh-annotation-table__scroll { overflow: auto; min-height: 0; }
.dsh-annotation-table table {
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
.dsh-annotation-table th,
.dsh-annotation-table td {
  border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  padding: 2px 8px;
  max-width: 24em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-annotation-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: Canvas;
  font-weight: 600;
}
.dsh-annotation-table__row,
.dsh-annotation-table__corner {
  position: sticky;
  left: 0;
  background: Canvas;
  text-align: end;
  opacity: 0.6;
}
.dsh-annotation-table td[data-annotation-marked] {
  background: color-mix(in srgb, currentColor 12%, transparent);
}
.dsh-annotation-image { overflow: auto; min-height: 0; padding: 8px; }
.dsh-annotation-image__frame { position: relative; display: inline-block; max-width: 100%; }
.dsh-annotation-image__frame img { display: block; max-width: 100%; height: auto; }
.dsh-annotation-image__surface,
.dsh-annotation-page__surface {
  position: absolute;
  inset: 0;
  cursor: crosshair;
  touch-action: none;
}
.dsh-annotation-box {
  position: absolute;
  border: 1.5px solid color-mix(in srgb, currentColor 70%, transparent);
  background: color-mix(in srgb, currentColor 12%, transparent);
  border-radius: 2px;
  pointer-events: none;
}
.dsh-annotation-box--live {
  border-style: dashed;
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.dsh-annotation-pages {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: center;
  overflow: auto;
  min-height: 0;
  padding: 8px;
}
.dsh-annotation-page { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.dsh-annotation-page__sheet {
  position: relative;
  max-width: 100%;
  background: Canvas;
  box-shadow: 0 1px 6px rgb(0 0 0 / 22%);
}
.dsh-annotation-page__canvas { display: block; max-width: 100%; height: auto; }
.dsh-annotation-page__number { font-size: 11px; opacity: 0.5; }
`

/**
 * Put the stylesheet on the page, once.
 * @param document - the document to style.
 * @returns a disposer that removes it again.
 */
export function installStyles(document: Document): () => void {
  const existing = document.querySelector(`style[data-plugin='${STYLE_ID}']`)
  if (existing !== null) return () => {}
  const style = document.createElement('style')
  style.dataset['plugin'] = STYLE_ID
  style.textContent = STYLES
  document.head.append(style)
  return () => { style.remove() }
}
