/**
 * The browser half of the plugin: what the shell loads from `lib/client.js`.
 *
 * One store is created here and handed to three slot components through the
 * inject face each of their registrations declares. Nothing else is shared
 * between them, and nothing reaches the Host except the composed message.
 */
import type { ClientContext, Dispose } from './host.ts'
import { locate } from './anchor.ts'
import { captureSelection } from './capture.ts'
import { canHighlight, clearPaint, paint } from './highlight.ts'
import { NS, en, zh } from './locales.ts'
import { createAnnotationStore, type AnnotationStore, type StorageLike } from './model.ts'
import { installStyles } from './styles.ts'
import { rangeOfSpan, textOf } from './text-map.ts'
import { sessionInject, type AnnotationProps } from './view.ts'
import { AnnotationAction } from './AnnotationAction.tsx'
import { AnnotationChip } from './AnnotationChip.tsx'
import { AnnotationPanel } from './AnnotationPanel.tsx'
import { applyFile } from './file/index.ts'
import { openAnchor } from './file/open.ts'

/** Services this plugin needs before it can register anything. */
export const inject = ['slots', 'locale', 'sessions', 'uiConversation']

/** The interaction id; it also keys this plugin's surface in the Chat slot. */
const INTERACTION = 'annotation'

/**
 * Register the store, the marks, the gesture, and the three surfaces.
 * @param ctx - the client root context.
 */
export function apply(ctx: ClientContext): void {
  const store = createAnnotationStore(browserStorage())
  ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'annotation: dictionaries')
  ctx.effect(() => installStyles(document), 'annotation: stylesheet')
  ctx.effect(() => watchMarks(store), 'annotation: marks')
  ctx.effect(() => ctx.uiConversation.interactions.register({
    id: INTERACTION,
    onInteraction(request) {
      if (request.trigger !== 'selection' || !request.hasSelection) return
      const binding = ctx.sessions.binding(request.sessionId)
      if (binding === undefined || binding.session.getSnapshot().removed === true) return
      // The selection is alive exactly now; everything the anchor needs is read
      // in this one pass, so losing it afterwards costs nothing.
      const captured = captureSelection(null)
      if (captured === undefined) return
      store.setDraft({ sessionId: request.sessionId, anchor: captured.anchor, at: Date.now() })
      request.open()
    },
  }), 'annotation: selection gesture')

  // 文件侧与聊天侧共用这一份队列：两边记下的批注一起发、一起数。
  applyFile(ctx, store)

  const faceOf = (sessionId: string): { hooks: Record<string, unknown>; face: unknown } =>
    sessionInject(store, sessionId, deliver.bind(null, ctx), Date.now,
      anchor => openAnchor(ctx, sessionId, anchor))

  ctx.slots.inject('conversation.chat.text-interaction', () => ctx.slots.register({
    name: 'conversation.chat.text-interaction',
    key: INTERACTION,
    locale: NS,
    inject: (sessionId: string) => faceOf(sessionId),
  }, AnnotationAction))

  ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
    name: 'conversation.input.right',
    id: 'annotation-seat',
    order: -20,
    locale: NS,
    inject: (sessionId: string) => faceOf(sessionId),
  }, ComposerSeat))
}

/**
 * The badge and, under it, the panel.
 *
 * Both live in one registration because the panel is positioned against the
 * badge: one wrapper gives them the box they are laid out in, and keeps a
 * second slot entry from having to agree about where the other one sits.
 * @param props - copy, the queue, and its mutations.
 * @returns the seat.
 */
function ComposerSeat({ t, useAnnotations, face }: AnnotationProps) {
  return <div className="dsh-annotation-seat">
    <AnnotationChip t={t} useAnnotations={useAnnotations} face={face} />
    <AnnotationPanel t={t} useAnnotations={useAnnotations} face={face} />
  </div>
}

/**
 * Send the composed batch into one session.
 *
 * The conversation service is scope-addressed: at the root it has no session
 * and refuses, so the call goes through the session's own scope.
 * @param ctx - the client root context.
 * @param sessionId - the session to send into.
 * @param text - the composed message.
 * @returns whether the Host accepted it.
 */
async function deliver(ctx: ClientContext, sessionId: string, text: string): Promise<boolean> {
  const scope = ctx.sessions.scope(sessionId)
  const service = scope?.get('conversation') as { send(text: string): Promise<void> } | undefined
  if (service === undefined) return false
  try {
    await service.send(text)
    return true
  } catch {
    return false
  }
}

/** Browser storage, or nothing where reading it throws (privacy mode). */
function browserStorage(): StorageLike | undefined {
  try {
    return (globalThis as { localStorage?: StorageLike }).localStorage
  } catch {
    return undefined
  }
}

/**
 * Keep the painted marks in step with the queue.
 *
 * `CSS.highlights` colours a text range without touching the element tree, so
 * the conversation keeps rendering exactly as it did. The queue is folded into
 * a fingerprint first: rewriting a sentence must not repaint anything.
 * @param store - the annotation store.
 * @returns a disposer stopping the watch.
 */
function watchMarks(store: AnnotationStore): Dispose {
  if (!canHighlight()) return () => {}
  let frame = 0
  let painted = ''
  const schedule = (): void => {
    if (frame !== 0) return
    const run = (): void => { frame = 0; painted = repaint(store, painted) }
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(run)
    else run()
  }
  schedule()
  const stop = store.subscribe(schedule)
  return () => { stop(); clearPaint() }
}

/**
 * Paint every queued quote that can still be found on the page.
 * @param store - the annotation store.
 * @param painted - the fingerprint the last pass painted.
 * @returns the fingerprint this pass painted.
 */
function repaint(store: AnnotationStore, painted: string): string {
  const quotes = Object.values(store.getSnapshot().sessions)
    .flat()
    .filter(annotation => annotation.anchor.kind === 'quote')
    .map(annotation => annotation.anchor)
  const fingerprint = JSON.stringify(quotes.map(quote => [quote.kind === 'quote' ? quote.text : '', quote.kind === 'quote' ? quote.offset : 0]))
  if (fingerprint === painted) return painted
  const roots = [...document.querySelectorAll<HTMLElement>('[data-text-interaction-source]')]
  const ranges: Range[] = []
  for (const quote of quotes) {
    if (quote.kind !== 'quote') continue
    for (const root of roots) {
      const found = locate(quote, textOf(root))
      if (found === undefined) continue
      const range = rangeOfSpan(root, found.start, found.end)
      if (range !== undefined) ranges.push(range)
      break
    }
  }
  paint(ranges)
  return fingerprint
}
