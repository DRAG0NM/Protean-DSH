/**
 * Version diff for schematic documents.
 *
 * A design is data, so two versions of it can be compared the way source files
 * are: `diffDesigns` takes a before and an after document and reports what was
 * added, removed and changed. It is a pure function of the two documents and
 * returns plain JSON values only (strings, numbers, booleans, arrays and plain
 * objects), so a tool layer can serialize the result directly.
 *
 * Identity, not position, drives the comparison:
 *
 * - parts are matched by reference designator;
 * - pins are matched by `ref` plus pin designator, using the netlist each
 *   document derives;
 * - wires are matched by wire id, junctions by their point.
 *
 * That identity model is what makes a net rename one rename instead of a net
 * added plus a net removed: a before net and an after net carrying the same
 * pins (and wires, when the net has no pins) are the same net under a new
 * name. A pin that lands on another net is reported as a pin move, and a net
 * that splits or merges is reported as such.
 *
 * Positions and values are compared field by field, so moving a part or
 * changing a value never counts as a connectivity change. Free-form
 * `properties` are outside the diff schema: a metadata-only change is not
 * reported.
 *
 * @module protean/engine/diff/design
 */

import { canonicalize, type Design, type DesignPart } from '../design.ts'
import { deriveNetlist, type Net, type Netlist } from '../nets.ts'
import { compareNatural } from '../util.ts'

/** One changed field of a part that exists in both documents. */
export interface PartFieldChange {
  field: 'symbol' | 'at' | 'rotation' | 'mirror' | 'value'
  /** Field value in the before document, already canonicalized. */
  before: string
  /** Field value in the after document, already canonicalized. */
  after: string
}

/** A part present in both documents whose printed fields differ. */
export interface PartChange {
  ref: string
  fields: PartFieldChange[]
}

/** A net reduced to the counts and flags a diff reports. */
export interface NetSummary {
  name: string
  /** Number of pins on the net. */
  pins: number
  /** True when the name was generated because nothing named the net. */
  auto: boolean
  /** Net name forced by a power flag, when one is attached. */
  power: string | null
}

/** A pin that landed on a different net. */
export interface PinMove {
  ref: string
  pin: string
  /** Net name before the edit, or `null` when the pin was stranded. */
  before: string | null
  /** Net name after the edit, or `null` when the pin is now stranded. */
  after: string | null
}

/** What happened to a net between the two documents. */
export type NetChangeKind = 'renamed' | 'split' | 'merged' | 'pins-moved'

/**
 * One net-level change.
 *
 * `before` and `after` hold the net names involved on either side, sorted; a
 * rename has one name on each side, a split has one name before and several
 * after, a merge the other way around, and a pin move group has the name of
 * the net each pin left and joined (an empty array means "was stranded" or
 * "is stranded now").
 */
export interface NetChange {
  kind: NetChangeKind
  before: string[]
  after: string[]
  /** Pins attributed to this change, sorted by reference then pin. */
  pins: PinMove[]
}

/** The part-level view of a diff. */
export interface PartsDiff {
  added: DesignPart[]
  removed: DesignPart[]
  changed: PartChange[]
}

/** The net-level view of a diff. */
export interface NetsDiff {
  added: NetSummary[]
  removed: NetSummary[]
  changed: NetChange[]
}

/**
 * Pure geometry counts. Wires are matched by wire id, so a wire that keeps its
 * id is not counted as added or removed even when it moved; this section only
 * tracks growth and shrink, while `parts.changed` covers position changes.
 */
export interface GeometryDiff {
  wiresAdded: number
  wiresRemoved: number
  junctionsAdded: number
  junctionsRemoved: number
}

/** Counts that summarize a diff without reading its lists. */
export interface DesignDiffSummary {
  partsAdded: number
  partsRemoved: number
  partsChanged: number
  netsAdded: number
  netsRemoved: number
  netsChanged: number
  /** True when a pin changed net or a net split or merged. */
  connectivityChanged: boolean
}

/** A deterministic, JSON-serializable comparison of two designs. */
export interface DesignDiff {
  parts: PartsDiff
  nets: NetsDiff
  geometry: GeometryDiff
  summary: DesignDiffSummary
}

export interface DiffOptions {
  /**
   * Report a net whose pins are unchanged but whose name changed as one
   * `renamed` entry. Defaults to `true`; when disabled, the pins of such a net
   * are reported as pin moves instead.
   */
  detectRenames?: boolean
}

/** Field order used when two versions of a part are compared. */
const PART_FIELDS = ['symbol', 'at', 'rotation', 'mirror', 'value'] as const

type PartField = PartFieldChange['field']

/** Rank that keeps `nets.changed` grouped by kind and stable in output. */
const NET_CHANGE_ORDER: Record<NetChangeKind, number> = {
  renamed: 0,
  split: 1,
  merged: 2,
  'pins-moved': 3,
}

/** Stable identity of a pin: a reference designator and a pin designator. */
function pinKeyOf(ref: string, pin: string): string {
  return JSON.stringify([ref, pin])
}

function pointKeyOf(point: { x: number; y: number }): string {
  return `${point.x},${point.y}`
}

/** Text form of every diffed field of a part. */
function partFieldValues(part: DesignPart): Record<PartField, string> {
  return {
    symbol: part.symbol,
    at: `${part.at.x},${part.at.y}`,
    rotation: String(part.rotation),
    mirror: part.mirror,
    value: part.value,
  }
}

function toNetSummary(net: Net): NetSummary {
  return {
    name: net.name,
    pins: net.pins.length,
    auto: net.auto,
    power: net.power,
  }
}

/** A netlist plus the lookups the diff needs. */
interface NetBook {
  netlist: Netlist
  /** Pin key to the index of the net that lists it; absent when stranded. */
  pinNet: Map<string, number>
  /** Wire id to the index of the net that lists it. */
  wireNet: Map<string, number>
}

function indexNetlist(netlist: Netlist): NetBook {
  const pinNet = new Map<string, number>()
  const wireNet = new Map<string, number>()
  netlist.nets.forEach((net, index) => {
    for (const pin of net.pins) pinNet.set(pinKeyOf(pin.ref, pin.pin), index)
    for (const id of net.wires) wireNet.set(id, index)
  })
  return { netlist, pinNet, wireNet }
}

/**
 * Signature of the elements a net still shares with the other document.
 *
 * Pins decide the signature; a net with no surviving pin falls back to its
 * surviving wire ids, which is enough to recognize a renamed net that carries
 * no pins at all.
 */
function netSignature(net: Net, commonPins: Set<string>, commonWires: Set<string>): string {
  const pins = net.pins
    .map((pin) => pinKeyOf(pin.ref, pin.pin))
    .filter((key) => commonPins.has(key))
    .sort()
  if (pins.length > 0) return `p:${pins.join('\n')}`
  const wires = net.wires.filter((id) => commonWires.has(id)).sort()
  return wires.length > 0 ? `w:${wires.join('\n')}` : ''
}

/** Minimal union-find over net indices. */
function createUnionFind(size: number): {
  find: (index: number) => number
  union: (a: number, b: number) => void
} {
  const parent = Array.from({ length: size }, (_, index) => index)

  const find = (index: number): number => {
    let root = index
    while (parent[root] !== root) root = parent[root] as number
    let cursor = index
    while (parent[cursor] !== cursor) {
      const next = parent[cursor] as number
      parent[cursor] = root
      cursor = next
    }
    return root
  }

  const union = (a: number, b: number): void => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) parent[rootA] = rootB
  }

  return { find, union }
}

/** One connected group of before and after nets that still share elements. */
interface NetComponent {
  before: number[]
  after: number[]
}

/** A pin move with the net indices it needs for attribution. */
interface TrackedPinMove extends PinMove {
  beforeIndex: number | null
  afterIndex: number | null
}

function toPinMove(move: TrackedPinMove): PinMove {
  return { ref: move.ref, pin: move.pin, before: move.before, after: move.after }
}

function byPinThenRef(a: PinMove, b: PinMove): number {
  return compareNatural(a.ref, b.ref) || compareNatural(a.pin, b.pin)
}

function byNetName(a: NetSummary, b: NetSummary): number {
  return compareNatural(a.name, b.name) || a.pins - b.pins
}

function byNetChange(a: NetChange, b: NetChange): number {
  const rank = NET_CHANGE_ORDER[a.kind] - NET_CHANGE_ORDER[b.kind]
  if (rank !== 0) return rank
  const before = compareNatural(a.before[0] ?? '', b.before[0] ?? '')
  if (before !== 0) return before
  const after = compareNatural(a.after[0] ?? '', b.after[0] ?? '')
  if (after !== 0) return after
  if (a.pins.length !== b.pins.length) return a.pins.length - b.pins.length
  const first = a.pins[0]
  const second = b.pins[0]
  if (first && second) return compareNatural(`${first.ref}.${first.pin}`, `${second.ref}.${second.pin}`)
  return 0
}

function diffParts(before: Design, after: Design): PartsDiff {
  const beforeByRef = new Map(before.parts.map((part) => [part.ref, part]))
  const afterByRef = new Map(after.parts.map((part) => [part.ref, part]))

  const added = after.parts
    .filter((part) => !beforeByRef.has(part.ref))
    .map((part) => structuredClone(part))
  const removed = before.parts
    .filter((part) => !afterByRef.has(part.ref))
    .map((part) => structuredClone(part))

  const changed: PartChange[] = []
  for (const part of after.parts) {
    const previous = beforeByRef.get(part.ref)
    if (!previous) continue
    const fieldsBefore = partFieldValues(previous)
    const fieldsAfter = partFieldValues(part)
    const fields: PartFieldChange[] = []
    for (const field of PART_FIELDS) {
      if (fieldsBefore[field] === fieldsAfter[field]) continue
      fields.push({ field, before: fieldsBefore[field], after: fieldsAfter[field] })
    }
    if (fields.length > 0) changed.push({ ref: part.ref, fields })
  }

  added.sort((a, b) => compareNatural(a.ref, b.ref))
  removed.sort((a, b) => compareNatural(a.ref, b.ref))
  changed.sort((a, b) => compareNatural(a.ref, b.ref))

  return { added, removed, changed }
}

function diffGeometry(before: Design, after: Design): GeometryDiff {
  const beforeWireIds = new Set(before.wires.map((wire) => wire.id))
  const afterWireIds = new Set(after.wires.map((wire) => wire.id))
  const beforeJunctions = new Set(before.junctions.map(pointKeyOf))
  const afterJunctions = new Set(after.junctions.map(pointKeyOf))

  return {
    wiresAdded: after.wires.filter((wire) => !beforeWireIds.has(wire.id)).length,
    wiresRemoved: before.wires.filter((wire) => !afterWireIds.has(wire.id)).length,
    junctionsAdded: after.junctions.filter((point) => !beforeJunctions.has(pointKeyOf(point))).length,
    junctionsRemoved: before.junctions.filter((point) => !afterJunctions.has(pointKeyOf(point))).length,
  }
}

interface NetDiffResult {
  added: NetSummary[]
  removed: NetSummary[]
  changed: NetChange[]
  connectivityChanged: boolean
}

/**
 * Compare the nets of two already-indexed netlists.
 *
 * The union-find groups before and after nets that still share at least one
 * common pin or wire. A group that only contains before nets is a removed net,
 * a group that only contains after nets is an added net, a one-to-one group is
 * the same net (possibly renamed), and a one-to-many or many-to-one group is a
 * split or a merge. Everything else surfaces as pin moves.
 */
function diffNets(before: NetBook, after: NetBook, detectRenames: boolean): NetDiffResult {
  const afterPinKeys = new Set(after.netlist.pins.map((pin) => pinKeyOf(pin.ref, pin.pin)))
  const commonPins = before.netlist.pins.filter((pin) => afterPinKeys.has(pinKeyOf(pin.ref, pin.pin)))
  const commonPinKeys = new Set(commonPins.map((pin) => pinKeyOf(pin.ref, pin.pin)))

  const commonWireIds: string[] = []
  const commonWireKeys = new Set<string>()
  for (const id of before.wireNet.keys()) {
    if (!after.wireNet.has(id)) continue
    commonWireIds.push(id)
    commonWireKeys.add(id)
  }

  const beforeNetCount = before.netlist.nets.length
  const afterNetCount = after.netlist.nets.length
  const unionFind = createUnionFind(beforeNetCount + afterNetCount)

  for (const pin of commonPins) {
    const key = pinKeyOf(pin.ref, pin.pin)
    const from = before.pinNet.get(key)
    const to = after.pinNet.get(key)
    if (from !== undefined && to !== undefined) unionFind.union(from, beforeNetCount + to)
  }
  for (const id of commonWireIds) {
    const from = before.wireNet.get(id)
    const to = after.wireNet.get(id)
    if (from !== undefined && to !== undefined) unionFind.union(from, beforeNetCount + to)
  }

  const components = new Map<number, NetComponent>()
  const componentFor = (root: number): NetComponent => {
    let component = components.get(root)
    if (!component) {
      component = { before: [], after: [] }
      components.set(root, component)
    }
    return component
  }
  for (let index = 0; index < beforeNetCount; index += 1) {
    componentFor(unionFind.find(index)).before.push(index)
  }
  for (let index = 0; index < afterNetCount; index += 1) {
    componentFor(unionFind.find(beforeNetCount + index)).after.push(index)
  }

  const beforeSignatures = before.netlist.nets.map((net) =>
    netSignature(net, commonPinKeys, commonWireKeys),
  )

  const added: NetSummary[] = []
  const removed: NetSummary[] = []
  const renamed: NetChange[] = []
  const structural: NetComponent[] = []
  /** Before net index to after net index, for nets matched as a rename. */
  const renameByBefore = new Map<number, number>()

  for (const component of components.values()) {
    if (component.before.length === 0) {
      for (const index of component.after) added.push(toNetSummary(after.netlist.nets[index] as Net))
      continue
    }
    if (component.after.length === 0) {
      for (const index of component.before) {
        removed.push(toNetSummary(before.netlist.nets[index] as Net))
      }
      continue
    }
    if (component.before.length === 1 && component.after.length === 1) {
      const from = component.before[0] as number
      const to = component.after[0] as number
      const beforeNet = before.netlist.nets[from] as Net
      const afterNet = after.netlist.nets[to] as Net
      const sameShape = beforeSignatures[from] === netSignature(afterNet, commonPinKeys, commonWireKeys)
      if (!detectRenames || !sameShape || beforeNet.name === afterNet.name) continue
      renameByBefore.set(from, to)
      renamed.push({ kind: 'renamed', before: [beforeNet.name], after: [afterNet.name], pins: [] })
      continue
    }
    if (component.before.length === 1 || component.after.length === 1) {
      structural.push(component)
    }
  }

  const moves: TrackedPinMove[] = []
  for (const pin of commonPins) {
    const key = pinKeyOf(pin.ref, pin.pin)
    const beforeIndex = before.pinNet.get(key) ?? null
    const afterIndex = after.pinNet.get(key) ?? null
    const beforeName =
      beforeIndex === null ? null : (before.netlist.nets[beforeIndex] as Net).name
    const afterName = afterIndex === null ? null : (after.netlist.nets[afterIndex] as Net).name
    // A rename maps every pin that stayed on the net; compare mapped names, not
    // net indices, because the two documents number their nets independently.
    const renamedTo =
      beforeIndex === null ? undefined : renameByBefore.get(beforeIndex)
    const mappedBeforeName =
      renamedTo === undefined ? beforeName : (after.netlist.nets[renamedTo] as Net).name
    if (mappedBeforeName === afterName) continue
    moves.push({
      ref: pin.ref,
      pin: pin.pin,
      before: beforeName,
      after: afterName,
      beforeIndex,
      afterIndex,
    })
  }

  const consumed = new Set<TrackedPinMove>()
  const structuralChanges: NetChange[] = []
  for (const component of structural) {
    const beforeNames = component.before
      .map((index) => (before.netlist.nets[index] as Net).name)
      .sort(compareNatural)
    const afterNames = component.after
      .map((index) => (after.netlist.nets[index] as Net).name)
      .sort(compareNatural)
    const pins = moves.filter(
      (move) => move.beforeIndex !== null && component.before.includes(move.beforeIndex),
    )
    for (const move of pins) consumed.add(move)
    structuralChanges.push({
      kind: component.before.length === 1 ? 'split' : 'merged',
      before: beforeNames,
      after: afterNames,
      pins: pins.map(toPinMove),
    })
  }

  const groups = new Map<string, TrackedPinMove[]>()
  for (const move of moves) {
    if (consumed.has(move)) continue
    const key = `${move.beforeIndex ?? 'none'}:${move.afterIndex ?? 'none'}`
    const group = groups.get(key)
    if (group) group.push(move)
    else groups.set(key, [move])
  }
  const movedChanges: NetChange[] = [...groups.values()].map((group) => {
    const first = group[0] as TrackedPinMove
    return {
      kind: 'pins-moved' as const,
      before: first.before === null ? [] : [first.before],
      after: first.after === null ? [] : [first.after],
      pins: group.map(toPinMove),
    }
  })

  const changed = [...renamed, ...structuralChanges, ...movedChanges].sort(byNetChange)
  for (const change of changed) change.pins.sort(byPinThenRef)
  added.sort(byNetName)
  removed.sort(byNetName)

  return {
    added,
    removed,
    changed,
    connectivityChanged: moves.length > 0 || structuralChanges.length > 0,
  }
}

/**
 * Compare two designs.
 *
 * Both documents are canonicalized before comparison, so the result is
 * deterministic and does not depend on the order of the arrays in the input.
 *
 * @param before the document as it was
 * @param after the document as it is now
 * @param options `detectRenames`, on by default
 * @returns parts, nets, geometry counts and a summary, as plain JSON
 * @throws when either document references an unknown symbol or an invalid point
 */
export function diffDesigns(before: Design, after: Design, options: DiffOptions = {}): DesignDiff {
  const beforeDesign = canonicalize(before)
  const afterDesign = canonicalize(after)
  const detectRenames = options.detectRenames !== false

  const parts = diffParts(beforeDesign, afterDesign)
  const beforeBook = indexNetlist(deriveNetlist(beforeDesign))
  const afterBook = indexNetlist(deriveNetlist(afterDesign))
  const nets = diffNets(beforeBook, afterBook, detectRenames)
  const geometry = diffGeometry(beforeDesign, afterDesign)

  return {
    parts,
    nets: { added: nets.added, removed: nets.removed, changed: nets.changed },
    geometry,
    summary: {
      partsAdded: parts.added.length,
      partsRemoved: parts.removed.length,
      partsChanged: parts.changed.length,
      netsAdded: nets.added.length,
      netsRemoved: nets.removed.length,
      netsChanged: nets.changed.length,
      connectivityChanged: nets.connectivityChanged,
    },
  }
}
