/**
 * Undo and redo over whole documents.
 *
 * The journal keeps snapshots rather than inverse operations. A schematic is
 * small, edits are rare, and a snapshot cannot drift out of sync with the
 * document the way a hand-written inverse can.
 *
 * @module protean/engine/journal
 */

import { cloneDesign, type Design } from './design.ts'

export interface JournalOptions {
  /** Maximum number of undo steps kept, including the current document. */
  limit?: number
}

export interface Journal {
  /** The document as it is now. */
  current(): Design
  /** Apply an edit and record it under a label. */
  apply(label: string, edit: (design: Design) => Design): Design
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
  reset(design: Design): void
}

/**
 * Create a journal around an initial document.
 *
 * @param initial the starting design, copied so the caller keeps ownership
 * @param options
 */
export function createJournal(initial: Design, options: JournalOptions = {}): Journal {
  const limit = Math.max(1, Math.trunc(options.limit ?? 100))
  let snapshots: Design[] = [cloneDesign(initial)]
  let labels: string[] = []
  let cursor = 0

  const current = (): Design => {
    const snapshot = snapshots[cursor]
    if (!snapshot) throw new Error('journal lost its current document')
    return snapshot
  }

  const trim = (): void => {
    if (snapshots.length <= limit) return
    const overflow = snapshots.length - limit
    snapshots = snapshots.slice(overflow)
    labels = labels.slice(Math.max(0, overflow - 1))
    cursor = Math.max(0, cursor - overflow)
  }

  return {
    current,
    apply(label, edit) {
      const base = current()
      const result = edit(cloneDesign(base))
      // Drop the redo tail: a new edit forks the history.
      snapshots = snapshots.slice(0, cursor + 1)
      labels = labels.slice(0, cursor)
      snapshots.push(cloneDesign(result))
      labels.push(label)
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
    reset(design) {
      snapshots = [cloneDesign(design)]
      labels = []
      cursor = 0
    },
  }
}
