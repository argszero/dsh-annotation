/**
 * 圈住一块之后写那句话的卡片。
 *
 * 与聊天里那张卡片同一个意思：位置已经记下来了，这里只要那句话。所以卡片里先写出
 * 圈住的是哪儿——读者要能确认自己没圈错——再给一个输入框。
 *
 * 写空的不收：一条批注的价值全在那句话上，空的一条发出去只是噪音。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Translate } from '../view.ts'
import type { Capture } from './surface.ts'

/** 卡片要的两样：圈住了哪儿，以及写完之后怎么办。 */
export interface NoteEditorProps {
  readonly t: Translate
  readonly capture: Capture
  /** 收下这条批注。 */
  readonly commit: (note: string) => void
  /** 放弃这一条。 */
  readonly cancel: () => void
}

/**
 * 画出一张写批注的卡片。
 * @param props - 圈住的位置、收下与放弃。
 * @returns 卡片。
 */
export function NoteEditor({ t, capture, commit, cancel }: NoteEditorProps): ReactNode {
  const [note, setNote] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { field.current?.focus() }, [])
  const ready = note.trim() !== ''
  return <div className="dsh-annotation-action dsh-annotation-file__editor" role="dialog"
    aria-label={t('quote.add')}
    onKeyDown={(event) => {
      if (event.key === 'Escape') { event.stopPropagation(); cancel() }
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && ready) commit(note)
    }}>
    <div className="dsh-annotation-action__quote">{capture.label}</div>
    <textarea ref={field} value={note} placeholder={t('quote.placeholder')}
      onChange={event => { setNote(event.target.value) }} />
    <div className="dsh-annotation-actions">
      <button type="button" onClick={cancel}>{t('quote.cancel')}</button>
      <button type="button" data-primary disabled={!ready} onClick={() => { commit(note) }}>
        {t('quote.add')}
      </button>
    </div>
  </div>
}
