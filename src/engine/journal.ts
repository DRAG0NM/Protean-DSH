/**
 * Undo and redo over whole documents.
 *
 * The journal keeps snapshots rather than inverse operations. A document is
 * small, edits are rare, and a snapshot cannot drift out of sync with the
 * document the way a hand-written inverse can.
 *
 * The journal is generic over the document it guards. A schematic is the
 * default (`Journal<Design>`), and every existing caller keeps that shorthand,
 * but a caller may journal any cloneable value by passing its own `clone`.
 *
 * @module protean/engine/journal
 */

import type { Design } from './design.ts'

/** Options accepted by {@link createJournal}. */
export interface JournalOptions<T = Design> {
  /** Maximum number of undo steps kept, including the current document. */
  limit?: number
  /**
   * Copy one document. Defaults to `structuredClone`, which is what the
   * schematic journal has always used.
   */
  clone?: (value: T) => T
}

/** A snapshot history over one document type. */
export interface Journal<T = Design> {
  /** The document as it is now. */
  current(): T
  /** Apply an edit and record it under a label. */
  apply(label: string, edit: (document: T) => T): T
  /** Step back one edit; returns false when there is nothing to undo. */
  undo(): boolean
  /** Step forward one edit; returns false when there is nothing to redo. */
  redo(): boolean
  canUndo(): boolean
  canRedo(): boolean
  /** Labels of the applied edits, oldest first. */
  labels(): string[]
  /** The label an `undo` would reverse, when there is one. */
  nextUndoLabel(): string | null
  /** Replace the document and clear the history. */
  reset(document: T): void
}

/** Default history depth, in steps including the current document. */
const DEFAULT_JOURNAL_LIMIT = 100

/** Normalize a caller-supplied limit into a usable history depth. */
function resolveLimit(value: unknown): number {
  const numeric = Number(value ?? DEFAULT_JOURNAL_LIMIT)
  if (!Number.isFinite(numeric)) return DEFAULT_JOURNAL_LIMIT
  return Math.max(1, Math.trunc(numeric))
}

/**
 * Create a journal around an initial document.
 *
 * The document is copied on the way in, and again on the way into history, so
 * neither the caller's object nor the object handed to an edit can rewrite a
 * snapshot that is already stored.
 *
 * @param initial the starting document, copied so the caller keeps ownership
 * @param options history depth and the clone used for isolation
 */
export function createJournal<T = Design>(
  initial: T,
  options: JournalOptions<T> = {},
): Journal<T> {
  const limit = resolveLimit(options.limit)
  const clone = options.clone ?? ((value: T): T => structuredClone(value))
  let snapshots: T[] = [clone(initial)]
  let labels: string[] = []
  let cursor = 0

  const current = (): T => {
    const snapshot = snapshots[cursor]
    if (snapshot === undefined) throw new Error('journal lost its current document')
    return snapshot
  }

  /**
   * Keep at most `limit` snapshots. Each label describes the transition into
   * the snapshot above it, so dropping `overflow` snapshots drops the same
   * number of leading labels: the label of the oldest surviving transition.
   */
  const trim = (): void => {
    if (snapshots.length <= limit) return
    const overflow = snapshots.length - limit
    snapshots = snapshots.slice(overflow)
    labels = labels.slice(overflow)
    cursor = Math.max(0, cursor - overflow)
  }

  return {
    current,
    apply(label, edit) {
      const base = current()
      // The edit works on its own copy: mutating it must not touch history.
      const result = edit(clone(base))
      // Drop the redo tail: a new edit forks the history.
      snapshots = snapshots.slice(0, cursor + 1)
      labels = labels.slice(0, cursor)
      snapshots.push(clone(result))
      labels.push(String(label))
      cursor = snapshots.length - 1
      trim()
      return current()
    },
    undo() {
      if (cursor === 0) return false
      cursor -= 1
      return true
    },
    redo() {
      if (cursor >= snapshots.length - 1) return false
      cursor += 1
      return true
    },
    canUndo() {
      return cursor > 0
    },
    canRedo() {
      return cursor < snapshots.length - 1
    },
    labels() {
      return [...labels]
    },
    nextUndoLabel() {
      return cursor > 0 ? (labels[cursor - 1] ?? null) : null
    },
    reset(document) {
      snapshots = [clone(document)]
      labels = []
      cursor = 0
    },
  }
}
