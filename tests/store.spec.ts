/**
 * The store is the plugin's own memory, so it is tested against its observable
 * contract: a snapshot that does not move until something changes, and
 * listeners told once per change.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAnnotationStore, type StorageLike } from '../src/client/model.ts'
import { sessionInject } from '../src/client/view.ts'

/** An in-memory stand-in for browser storage. */
function memory(): StorageLike & { readonly data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value) },
    removeItem: (key) => { data.delete(key) },
  }
}

/** One annotation pointing at its own line range, so two of them stay distinct. */
function lines(id: string, note: string) {
  const start = id.charCodeAt(0)
  return {
    id, sessionId: 's', note, at: 1,
    anchor: { kind: 'lines' as const, path: 'a.ts', start, end: start, lines: ['x'] },
  }
}

test('adding an annotation publishes once and keeps the queue order', () => {
  const store = createAnnotationStore(memory())
  let published = 0
  store.subscribe(() => { published++ })
  store.add(lines('a', 'first'))
  store.add(lines('b', 'second'))
  assert.equal(published, 2)
  assert.deepEqual(store.getSnapshot().sessions['s']?.map(item => item.note), ['first', 'second'])
})

test('the snapshot is the same object until something changes', () => {
  const store = createAnnotationStore(memory())
  const first = store.getSnapshot()
  assert.equal(store.getSnapshot(), first)
  store.add(lines('a', 'x'))
  assert.notEqual(store.getSnapshot(), first)
})

test('a blank id is minted and the mark is written through to storage', () => {
  const storage = memory()
  const store = createAnnotationStore(storage, () => 7, () => 'minted')
  store.add({ ...lines('', 'x'), at: 0 })
  const kept = store.getSnapshot().sessions['s'] ?? []
  assert.equal(kept[0]?.id, 'minted')
  assert.equal(kept[0]?.at, 7)
  assert.ok(storage.data.has('dsh.annotation:s'))
})

test('the same mark added twice is kept once', () => {
  const store = createAnnotationStore(memory())
  const mark = lines('a', 'x')
  store.add(mark)
  // A second click on the same words mints a second id; the anchor is what
  // decides they are one mark.
  store.add({ ...mark, id: 'b' })
  assert.equal(store.getSnapshot().sessions['s']?.length, 1)
})

test('clearing a session removes its stored copy too', () => {
  const storage = memory()
  const store = createAnnotationStore(storage)
  store.add(lines('a', 'x'))
  store.clear('s')
  assert.equal(store.getSnapshot().sessions['s']?.length, 0)
  assert.equal(storage.data.has('dsh.annotation:s'), false)
})

test('a session reads back what a previous run stored', () => {
  const storage = memory()
  const first = createAnnotationStore(storage)
  first.add(lines('a', 'kept'))
  const second = createAnnotationStore(storage)
  second.hydrate('s')
  assert.equal(second.getSnapshot().sessions['s']?.[0]?.note, 'kept')
})

test('unreadable storage leaves the plugin working in memory', () => {
  const hostile: StorageLike = {
    getItem() { throw new Error('denied') },
    setItem() { throw new Error('denied') },
    removeItem() { throw new Error('denied') },
  }
  const store = createAnnotationStore(hostile)
  store.add(lines('a', 'x'))
  assert.equal(store.getSnapshot().sessions['s']?.length, 1)
})

test('the draft and the panel are per session', () => {
  const store = createAnnotationStore(memory())
  store.setDraft({ sessionId: 'a', anchor: lines('', '').anchor, at: 1 })
  assert.equal(store.draftOf('a')?.sessionId, 'a')
  assert.equal(store.draftOf('b'), undefined)
  store.togglePanel('a')
  assert.equal(store.panelOpen('a'), true)
  assert.equal(store.panelOpen('b'), false)
})

test('the inject face queues a committed draft and hands the batch to the sender', async () => {
  const store = createAnnotationStore(memory())
  const delivered: string[] = []
  const { hooks, face } = sessionInject(store, 's', async (_sessionId, text) => {
    delivered.push(text)
    return true
  }, () => 7)

  // No draft, no annotation: the card and the queue never disagree.
  face.commit('orphan')
  assert.deepEqual(hooks.annotations.getSnapshot().annotations, [])

  store.setDraft({ sessionId: 's', anchor: lines('a', '').anchor, at: 1 })
  face.commit('why twice?')
  const queued = hooks.annotations.getSnapshot().annotations
  assert.equal(queued.length, 1)
  assert.equal(queued[0]?.note, 'why twice?')
  assert.equal(queued[0]?.at, 7)
  assert.equal(store.draftOf('s'), undefined)

  assert.equal(await face.send('   '), false)
  assert.equal(await face.send('composed'), true)
  assert.deepEqual(delivered, ['composed'])
})
