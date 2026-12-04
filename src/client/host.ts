/**
 * The host faces this plugin talks to, written out locally.
 *
 * An installed plugin has no copy of the harness packages, so importing their
 * types would make the package unbuildable outside a checkout. These are
 * structural mirrors of the published contracts this plugin uses, kept to the
 * members it actually touches. A member that is not here is not used.
 *
 * Source of truth, for anyone syncing these:
 * `packages/client/ui-conversation/src/client/contract/{slots,input,text-interaction}.ts`.
 */

/** A cancelling function returned by every registration. */
export type Dispose = () => void

/** One scoped gesture, as the conversation dispatches it. */
export interface TextInteractionRequest {
  /** `selection` for a drag selection, `contextmenu` for the right button. */
  readonly trigger: 'selection' | 'contextmenu'
  readonly hasSelection: boolean
  /** Visible text of the selection; null when it projects to nothing. */
  readonly readText: () => string | null
  /** The conversation this gesture happened in. */
  readonly sessionId: string
  /** Choose this plugin's keyed surface for the current gesture. */
  open: () => void
  /** Cancel the originating browser event, during dispatch only. */
  preventDefault: () => void
}

/** What the surface component receives while its gesture is live. */
export interface TextInteractionSurface {
  readonly trigger: 'selection' | 'contextmenu'
  readonly dismiss: () => void
  readonly readText: () => string | null
  readonly clearSelection: () => void
}

/** The composer edits available to a session-scope slot component. */
export interface InputActions {
  insertQuote(text: string, summary?: { label?: string; title?: string; detail?: string; body?: string }): boolean
  setDraft(text: string): void
  submit(mode?: unknown, source?: 'click' | 'enter'): void
  notify(level: 'info' | 'error', text: string): void
}

/** A registration option object, as the slot renderer reads it. */
export interface SlotRegistration {
  readonly name: string
  /** Stable identity for a list slot row. */
  readonly id?: string
  /** Key for a keyed slot. */
  readonly key?: string
  readonly order?: number
  readonly locale?: string
  readonly store?: unknown
  /** Session-scope data face; return only plain values and callbacks. */
  readonly inject?: (sessionId: string) => Record<string, unknown>
}

/** A bare observable the renderer binds as a `use<Name>` selector hook. */
export interface Observable<State> {
  getSnapshot(): State
  subscribe(listener: () => void): Dispose
}

/** The client root context, limited to the services this plugin injects. */
export interface ClientContext {
  effect(run: () => Dispose | void, label?: string): void
  /** Read a service by name in this context; undefined when it is absent. */
  get(name: string): unknown
  readonly locale: {
    register(namespace: string, dictionaries: Record<string, Record<string, string>>): Dispose
    bind(namespace: string): (key: string, params?: Record<string, unknown>) => string
  }
  readonly slots: {
    register(registration: SlotRegistration, component: unknown): Dispose
    inject(name: string, factory: () => Dispose | void): void
  }
  readonly uiConversation: {
    readonly interactions: {
      register(definition: { readonly id: string; onInteraction(request: TextInteractionRequest): void }): Dispose
    }
  }
  readonly sessions: {
    binding(sessionId: string): { readonly session: { getSnapshot(): { readonly removed?: boolean } } } | undefined
    /** Borrow the live Agent-scoped context of an already retained session. */
    scope(sessionId: string): ClientContext | undefined
  }
  /** The scope-addressed conversation face; `send` reaches the scope's own session. */
  readonly conversation: {
    send(text: string): Promise<void>
  }
}
