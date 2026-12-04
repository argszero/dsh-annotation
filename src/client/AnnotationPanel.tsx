/**
 * The pending queue, and the one button that turns it into a message.
 *
 * Everything here is draft state: the list lives in this browser, keyed by
 * session, and only the composed message reaches the model. Removing a mark or
 * clearing the queue costs nothing on the host side, which is why both are
 * available without confirmation.
 */
import { composeMessage } from './compose.ts'
import type { Annotation } from './model.ts'
import type { AnnotationProps } from './view.ts'

/** The face the slot renderer hands this component. */
export type PanelProps = AnnotationProps

/**
 * Render the panel.
 * @param props - copy, the queue, and its mutations.
 * @returns the panel, or nothing while it is closed.
 */
export function AnnotationPanel({ t, useAnnotations, face }: PanelProps) {
  const open = useAnnotations(view => view.open)
  const annotations = useAnnotations(view => view.annotations)
  if (!open) return null
  const message = composeMessage(annotations)
  return <div className="dsh-annotation-panel" role="dialog" aria-label={t('panel.title')}>
    <div className="dsh-annotation-panel__head">
      <span>{t('panel.title')}</span>
      <button type="button" className="dsh-annotation-chip" aria-label={t('panel.close')}
        onClick={() => { face.toggle(false) }}>×</button>
    </div>
    {annotations.length === 0
      ? <div className="dsh-annotation-panel__empty">{t('panel.empty')}</div>
      : <div className="dsh-annotation-panel__list">
        {annotations.map(item => <Item key={item.id} item={item} t={t} face={face} />)}
      </div>}
    <div className="dsh-annotation-panel__foot dsh-annotation-actions">
      <button type="button" disabled={annotations.length === 0} onClick={() => { face.clear() }}>
        {t('panel.clear')}
      </button>
      <button type="button" data-primary disabled={message === ''}
        onClick={() => {
          // Clear only once the Host took the message: a failed send must leave
          // the queue where it is, or the batch is gone with nothing sent.
          void face.send(message).then(accepted => { if (accepted) face.clear() })
        }}>{t('panel.send')}</button>
    </div>
  </div>
}

/** One annotation: where it points, what it said, and the sentence about it. */
function Item({ item, t, face }: { item: Annotation; t: PanelProps['t']; face: PanelProps['face'] }) {
  return <div className="dsh-annotation-item">
    <button type="button" className="dsh-annotation-item__where"
      onClick={() => { face.jump(item.anchor) }}>{whereOf(item)}</button>
    <div className="dsh-annotation-item__quote">{quoteOf(item)}</div>
    {item.stale === true && <div className="dsh-annotation-item__stale">{t('panel.stale')}</div>}
    <textarea value={item.note} placeholder={t('quote.placeholder')}
      onChange={event => { face.note(item.id, event.target.value) }} />
    <div className="dsh-annotation-actions">
      <button type="button" onClick={() => { face.remove(item.id) }}>{t('panel.remove')}</button>
    </div>
  </div>
}

/** The position line: a path and a line range, a path and a page, or the words. */
function whereOf(item: Annotation): string {
  const { anchor } = item
  if (anchor.kind === 'lines') return `${anchor.path}:${anchor.start}-${anchor.end}`
  if (anchor.kind === 'region') {
    return `${anchor.path} · ${anchor.page}${anchor.cells === undefined ? '' : ` · ${anchor.cells}`}`
  }
  return anchor.text.slice(0, 80)
}

/** What was marked: quoted words, or what the file says is inside the box. */
function quoteOf(item: Annotation): string {
  const { anchor } = item
  if (anchor.kind === 'quote') return anchor.text
  if (anchor.kind === 'lines') return anchor.lines.join('\n')
  return anchor.inside.length === 0 ? '—' : anchor.inside.join('、')
}
