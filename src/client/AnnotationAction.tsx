/**
 * The card that appears beside the reply once a selection is admitted.
 *
 * By the time this renders, the words are already recorded: the gesture handler
 * captured them while the selection was still on the page. So the card reads
 * the draft rather than the selection, and the user may click anywhere and lose
 * the highlight without losing the annotation.
 */
import { useEffect, useRef, useState } from 'react'
import type { AnnotationAnchor } from './model.ts'
import type { AnnotationProps } from './view.ts'

/** The face the slot renderer hands this component, plus its own dismiss. */
export type ActionProps = AnnotationProps & { readonly dismiss: () => void }

/**
 * Render the annotate card.
 * @param props - copy, the captured anchor, and the two ways out.
 * @returns the card body, or nothing when no selection was captured.
 */
export function AnnotationAction({ t, useAnnotations, face, dismiss }: ActionProps) {
  const draft = useAnnotations(view => view.draft)
  const [note, setNote] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    // Focus once on mount so typing starts immediately; the card is transient.
    field.current?.focus()
  }, [])
  const anchor: AnnotationAnchor | undefined = draft?.anchor
  if (anchor === undefined) return null
  const leave = (): void => { face.discard(); dismiss() }
  return <div className="dsh-annotation-action" role="dialog" aria-label={t('quote.add')}
    onKeyDown={(event) => {
      if (event.key === 'Escape') leave()
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && note.trim() !== '') {
        face.commit(note); dismiss()
      }
    }}>
    <div className="dsh-annotation-action__quote">{describe(anchor)}</div>
    <textarea ref={field} value={note} placeholder={t('quote.placeholder')}
      onChange={event => { setNote(event.target.value) }} />
    <div className="dsh-annotation-actions">
      <button type="button" onClick={leave}>{t('quote.cancel')}</button>
      <button type="button" data-primary disabled={note.trim() === ''}
        onClick={() => { face.commit(note); dismiss() }}>{t('quote.add')}</button>
    </div>
  </div>
}

/** What the card shows above the field: the words, or where the mark points. */
function describe(anchor: AnnotationAnchor): string {
  if (anchor.kind === 'quote') return anchor.text
  if (anchor.kind === 'lines') return `${anchor.path}:${anchor.start}-${anchor.end}`
  return `${anchor.path} · ${anchor.page}`
}
