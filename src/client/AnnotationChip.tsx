/**
 * The badge beside the composer.
 *
 * It exists only while something has been marked, and its only job is to say
 * how many marks are waiting and to open the panel. A count of zero renders
 * nothing: a control that says "0 marked" is a control nobody needs.
 */
import type { AnnotationProps } from './view.ts'

/** The session-scope face the slot renderer hands this component. */
export type ChipProps = AnnotationProps

/**
 * Render the badge.
 * @param props - copy, the pending queue, and the panel state.
 * @returns the badge, or nothing when the queue is empty.
 */
export function AnnotationChip({ t, useAnnotations, face }: ChipProps) {
  const count = useAnnotations(view => view.annotations.length)
  const open = useAnnotations(view => view.open)
  if (count === 0) return null
  return <button type="button" className="dsh-annotation-chip" aria-expanded={open}
    aria-label={t('chip.label')} onClick={() => { face.toggle() }}>
    <span aria-hidden="true">▣</span>
    {t('chip.count', { count })}
  </button>
}
