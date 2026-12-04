/**
 * One session's slice of the annotation state, and the mutations its
 * components may perform.
 *
 * Three slot components share one store: the card beside the reply, the badge
 * beside the composer, and the panel under it. Each of them is scoped to a
 * session and must re-render only when that session moved. Handing every one
 * of them the whole state would wake all three on every keystroke in any other
 * session, so each registration gets a view that reshapes the state once per
 * change and returns that same object until the next one.
 */
import { annotationsOf, type Annotation, type AnnotationStore, type Draft } from './model.ts'
import type { Dispose } from './host.ts'

/** What one session-scope component reads. */
export interface SessionView {
  /** The pending queue, in the order the marks were added. */
  readonly annotations: readonly Annotation[]
  /** The mark being written, if any. */
  readonly draft: Draft | undefined
  /** Whether the panel is open. */
  readonly open: boolean
}

/** Translate, as the renderer's locale seat supplies it. */
export type Translate = (key: string, params?: Record<string, unknown>) => string

/** Bind a selector over one session's view; the renderer builds this hook. */
export type Selector = <T>(select: (view: SessionView) => T) => T

/** The props every component of this plugin receives. */
export interface AnnotationProps {
  readonly t: Translate
  readonly useAnnotations: Selector
  readonly face: SessionFace
}

/** The mutations the components are allowed to perform. */
export interface SessionFace {
  /** Start a draft for a mark the reader has just made (a selected line range, a drawn box). */
  start(anchor: import('./model.ts').AnnotationAnchor): void
  /** Put the reader back where one queued mark points; false when it cannot be opened. */
  jump(anchor: import('./model.ts').AnnotationAnchor): boolean
  /** Turn the draft into a queued annotation carrying this sentence. */
  commit(note: string): void
  /** Drop the draft without queueing anything. */
  discard(): void
  /** Rewrite the sentence on one queued annotation. */
  note(id: string, text: string): void
  /** Drop one queued annotation. */
  remove(id: string): void
  /** Empty the queue. */
  clear(): void
  /** Open or close the panel; no argument toggles it. */
  toggle(open?: boolean): void
  /** Deliver the composed batch; false when it could not be sent. */
  send(text: string): Promise<boolean>
}

/**
 * Build the observable view of one session.
 * @param store - the session-keyed store created once in `apply`.
 * @param sessionId - the session this view is scoped to.
 * @returns an observable whose snapshot is a new object only when the state moved.
 */
export function sessionSource(store: AnnotationStore, sessionId: string): {
  getSnapshot(): SessionView
  subscribe(listener: () => void): Dispose
} {
  let cached: SessionView = { annotations: [], draft: undefined, open: false }
  let seen: unknown = undefined
  return {
    getSnapshot() {
      const state = store.getSnapshot()
      if (state === seen) return cached
      seen = state
      cached = {
        annotations: annotationsOf(state, sessionId),
        draft: state.drafts[sessionId],
        open: state.open[sessionId] === true,
      }
      return cached
    },
    subscribe: listener => store.subscribe(listener),
  }
}

/**
 * Build the inject face a session-scope registration hands its component.
 * @param store - the session-keyed store.
 * @param sessionId - the session this registration is scoped to.
 * @param deliver - sends the composed batch into that session.
 * @param now - reads the clock; tests may replace it.
 * @returns the hooks compartment the renderer binds, plus the callbacks.
 */
export function sessionInject(
  store: AnnotationStore,
  sessionId: string,
  deliver: (sessionId: string, text: string) => Promise<boolean>,
  now: () => number = Date.now,
  jump: (anchor: import('./model.ts').AnnotationAnchor) => boolean = () => false,
): { hooks: { annotations: ReturnType<typeof sessionSource> }; face: SessionFace } {
  return {
    hooks: { annotations: sessionSource(store, sessionId) },
    face: {
      start(anchor) { store.setDraft({ sessionId, anchor, at: now() }) },
      jump(anchor) { return jump(anchor) },
      commit(note) {
        const draft = store.draftOf(sessionId)
        if (draft === undefined) return
        store.add({ id: '', sessionId, anchor: draft.anchor, note, at: now() })
        store.clearDraft(sessionId)
      },
      discard() { store.clearDraft(sessionId) },
      note(id, text) { store.setNote(sessionId, id, text) },
      remove(id) { store.remove(sessionId, id) },
      clear() { store.clear(sessionId) },
      toggle(open) { store.togglePanel(sessionId, open) },
      async send(text) {
        if (text.trim() === '') return false
        return deliver(sessionId, text)
      },
    },
  }
}
