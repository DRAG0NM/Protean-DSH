import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addPart,
  addWire,
  createDesign,
  createJournal,
  type Design,
  type Journal,
} from './index.ts'

/** A plain non-design document, to prove the journal is generic. */
interface Counter {
  value: number
  steps: number[]
}

/** A journal over the default `Design` document still type-checks. */
function designJournal(): Journal<Design> {
  return createJournal(createDesign())
}

function counterJournal(limit?: number): Journal<Counter> {
  const options = limit === undefined ? {} : { limit }
  return createJournal<Counter>({ value: 0, steps: [] }, options)
}

test('the journal still journals a Design by default', () => {
  const journal = designJournal()
  const start = journal.current()
  assert.deepEqual(start.parts, [])

  const edited = journal.apply('add R1', (design) => addPart(design, {
    symbol: 'R',
    ref: 'R1',
    at: { x: 100, y: 100 },
  }).design)
  assert.equal(edited.parts.length, 1)
  assert.deepEqual(journal.current().parts.map((part) => part.ref), ['R1'])
  assert.equal(journal.nextUndoLabel(), 'add R1')

  assert.equal(journal.undo(), true)
  assert.deepEqual(journal.current().parts, [])
  assert.equal(journal.redo(), true)
  assert.deepEqual(journal.current().parts.map((part) => part.ref), ['R1'])
})

test('the journal is generic over any document type', () => {
  const journal = counterJournal()
  journal.apply('one', (document) => ({ value: document.value + 1, steps: [1] }))
  journal.apply('two', (document) => ({ value: document.value + 1, steps: [1, 2] }))
  const current: Counter = journal.current()
  assert.equal(current.value, 2)
  assert.deepEqual(current.steps, [1, 2])
})

test('a document stays isolated from the caller and from the edit', () => {
  const initial: Counter = { value: 0, steps: [] }
  const journal = createJournal(initial)
  // Mutating the caller's object must not reach the journal.
  initial.value = 99
  assert.equal(journal.current().value, 0)

  // An edit that mutates its argument must not rewrite stored history either.
  journal.apply('mutating edit', (document) => {
    document.value = 7
    document.steps.push(7)
    return document
  })
  assert.equal(journal.current().value, 7)
  assert.deepEqual(journal.current().steps, [7])
  journal.undo()
  assert.equal(journal.current().value, 0)
  assert.deepEqual(journal.current().steps, [])

  // Replacing the current document through reset is copied too.
  const replacement: Counter = { value: 5, steps: [5] }
  journal.reset(replacement)
  replacement.value = 42
  assert.equal(journal.current().value, 5)
})

test('a custom clone is used for every snapshot', () => {
  let clones = 0
  const journal = createJournal<Counter>(
    { value: 0, steps: [] },
    {
      clone: (document) => {
        clones += 1
        return { value: document.value, steps: [...document.steps] }
      },
    },
  )
  journal.apply('one', (document) => ({ value: document.value + 1, steps: [...document.steps, 1] }))
  // One clone on creation, one for the edit argument, one for the result.
  assert.equal(clones, 3)
})

test('undo and redo walk the history and stop at the ends', () => {
  const journal = counterJournal()
  assert.equal(journal.canUndo(), false)
  assert.equal(journal.canRedo(), false)
  assert.equal(journal.undo(), false)
  assert.equal(journal.redo(), false)
  assert.equal(journal.nextUndoLabel(), null)

  journal.apply('one', (document) => ({ value: 1, steps: document.steps }))
  journal.apply('two', (document) => ({ value: 2, steps: document.steps }))
  assert.deepEqual(journal.labels(), ['one', 'two'])

  assert.equal(journal.undo(), true)
  assert.equal(journal.current().value, 1)
  assert.equal(journal.nextUndoLabel(), 'one')
  assert.equal(journal.canRedo(), true)

  assert.equal(journal.undo(), true)
  assert.equal(journal.current().value, 0)
  assert.equal(journal.nextUndoLabel(), null)
  assert.equal(journal.undo(), false)

  assert.equal(journal.redo(), true)
  assert.equal(journal.redo(), true)
  assert.equal(journal.current().value, 2)
  assert.equal(journal.redo(), false)
})

test('a new edit after undo truncates the redo tail', () => {
  const journal = counterJournal()
  journal.apply('one', (document) => ({ value: 1, steps: document.steps }))
  journal.apply('two', (document) => ({ value: 2, steps: document.steps }))
  journal.apply('three', (document) => ({ value: 3, steps: document.steps }))

  journal.undo()
  journal.undo()
  assert.equal(journal.current().value, 1)
  assert.equal(journal.canRedo(), true)
  // The undone edits stay in the history until a new edit forks it.
  assert.deepEqual(journal.labels(), ['one', 'two', 'three'])

  journal.apply('fork', (document) => ({ value: 10, steps: document.steps }))
  assert.equal(journal.canRedo(), false)
  assert.deepEqual(journal.labels(), ['one', 'fork'])
  assert.equal(journal.current().value, 10)
  journal.undo()
  assert.equal(journal.current().value, 1)
})

test('the limit drops the oldest snapshots and their labels', () => {
  const journal = counterJournal(2)
  journal.apply('one', (document) => ({ value: 1, steps: document.steps }))
  journal.apply('two', (document) => ({ value: 2, steps: document.steps }))
  // Two snapshots are kept: the value-1 state and the value-2 state.
  assert.deepEqual(journal.labels(), ['two'])
  assert.equal(journal.nextUndoLabel(), 'two')
  assert.equal(journal.undo(), true)
  assert.equal(journal.current().value, 1)
  assert.equal(journal.undo(), false)

  journal.apply('three', (document) => ({ value: 3, steps: document.steps }))
  assert.deepEqual(journal.labels(), ['three'])
  assert.equal(journal.current().value, 3)
  assert.equal(journal.undo(), true)
  assert.equal(journal.current().value, 1)
})

test('a limit of one keeps only the current document', () => {
  const journal = counterJournal(1)
  journal.apply('one', (document) => ({ value: 1, steps: document.steps }))
  journal.apply('two', (document) => ({ value: 2, steps: document.steps }))
  assert.equal(journal.current().value, 2)
  assert.equal(journal.canUndo(), false)
  assert.equal(journal.undo(), false)
  assert.deepEqual(journal.labels(), [])
})

test('reset replaces the document and clears the history', () => {
  const journal = counterJournal()
  journal.apply('one', (document) => ({ value: 1, steps: document.steps }))
  journal.reset({ value: 7, steps: [7] })
  assert.equal(journal.current().value, 7)
  assert.deepEqual(journal.labels(), [])
  assert.equal(journal.canUndo(), false)
  assert.equal(journal.canRedo(), false)
  assert.equal(journal.nextUndoLabel(), null)
})

test('two journals with the same edits agree', () => {
  const build = (): Journal<Design> => {
    const journal = createJournal(createDesign())
    journal.apply('part', (design) =>
      addPart(design, { symbol: 'R', ref: 'R1', at: { x: 100, y: 100 } }).design,
    )
    journal.apply('wire', (design) => addWire(design, { x: 100, y: 120 }, { x: 300, y: 120 }).design)
    return journal
  }
  assert.deepEqual(build().current(), build().current())
  assert.deepEqual(build().labels(), build().labels())
})
