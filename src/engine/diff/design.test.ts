import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createDesign, type Design } from '../design.ts'
import {
  addJunction,
  addLabel,
  addPart,
  addWire,
  deletePart,
  deleteWire,
  rotatePart,
  setPartValue,
} from '../edits.ts'
import { diffDesigns } from './index.ts'

/** A supply-to-ground divider: VCC - R1 - OUT - R2 - GND. */
function dividerDesign(secondSymbol = 'R'): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 100, y: 100 } }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 140 }, ref: 'R1', value: '10k' }).design
  design = addPart(design, { symbol: secondSymbol, at: { x: 100, y: 220 }, ref: 'R2', value: '22k' }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 100, y: 280 } }).design
  design = addWire(design, { x: 100, y: 100 }, { x: 100, y: 120 }).design
  design = addWire(design, { x: 100, y: 160 }, { x: 100, y: 200 }).design
  design = addWire(design, { x: 100, y: 240 }, { x: 100, y: 280 }).design
  design = addLabel(design, 'OUT', { x: 100, y: 160 })
  return design
}

/** R1 and R2 in series on one net named `A`, joined by one wire. */
function seriesDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 140 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 220 }, ref: 'R2', value: '1k' }).design
  design = addWire(design, { x: 100, y: 160 }, { x: 100, y: 200 }).design
  design = addLabel(design, 'A', { x: 100, y: 160 })
  return design
}

/** R1.2 and R2.1 each on their own labelled net, with no wire between them. */
function separatedDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 140 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 220 }, ref: 'R2', value: '1k' }).design
  design = addLabel(design, 'A', { x: 100, y: 160 })
  design = addLabel(design, 'B', { x: 100, y: 200 })
  return design
}

/** Shift every object of a design, keeping its connectivity exactly as it is. */
function translate(design: Design, dx: number, dy: number): Design {
  const copy = structuredClone(design)
  for (const part of copy.parts) part.at = { x: part.at.x + dx, y: part.at.y + dy }
  for (const wire of copy.wires) {
    wire.a = { x: wire.a.x + dx, y: wire.a.y + dy }
    wire.b = { x: wire.b.x + dx, y: wire.b.y + dy }
  }
  copy.junctions = copy.junctions.map((point) => ({ x: point.x + dx, y: point.y + dy }))
  copy.labels = copy.labels.map((label) => ({
    net: label.net,
    at: { x: label.at.x + dx, y: label.at.y + dy },
  }))
  return copy
}

test('identical designs produce an empty diff', () => {
  assert.deepEqual(diffDesigns(dividerDesign(), dividerDesign()), {
    parts: { added: [], removed: [], changed: [] },
    nets: { added: [], removed: [], changed: [] },
    geometry: { wiresAdded: 0, wiresRemoved: 0, junctionsAdded: 0, junctionsRemoved: 0 },
    summary: {
      partsAdded: 0,
      partsRemoved: 0,
      partsChanged: 0,
      netsAdded: 0,
      netsRemoved: 0,
      netsChanged: 0,
      connectivityChanged: false,
    },
  })
})

test('an added part is reported with its canonical fields', () => {
  let after = dividerDesign()
  after = addPart(after, { symbol: 'C', ref: 'C1', at: { x: 400, y: 400 }, value: '100n' }).design

  const diff = diffDesigns(dividerDesign(), after)
  assert.deepEqual(diff.parts.added, [
    {
      ref: 'C1',
      symbol: 'C',
      at: { x: 400, y: 400 },
      rotation: 0,
      mirror: 'none',
      value: '100n',
      properties: {},
    },
  ])
  assert.deepEqual(diff.parts.removed, [])
  assert.deepEqual(diff.parts.changed, [])
  assert.equal(diff.summary.partsAdded, 1)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('a removed part is reported and leaves connectivity alone', () => {
  let before = dividerDesign()
  before = addPart(before, { symbol: 'C', ref: 'C1', at: { x: 400, y: 400 }, value: '100n' }).design

  const diff = diffDesigns(before, dividerDesign())
  assert.deepEqual(diff.parts.removed.map((part) => part.ref), ['C1'])
  assert.deepEqual(diff.parts.added, [])
  assert.equal(diff.summary.partsRemoved, 1)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('a value change is a changed part and not a connectivity change', () => {
  const diff = diffDesigns(dividerDesign(), setPartValue(dividerDesign(), 'R1', '22k'))
  assert.deepEqual(diff.parts.changed, [
    { ref: 'R1', fields: [{ field: 'value', before: '10k', after: '22k' }] },
  ])
  assert.equal(diff.summary.partsChanged, 1)
  assert.equal(diff.summary.netsChanged, 0)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('a symbol change is reported without touching connectivity', () => {
  // R and C have the same pin geometry, so swapping the symbol keeps every net.
  const diff = diffDesigns(dividerDesign(), dividerDesign('C'))
  assert.deepEqual(diff.parts.changed, [
    { ref: 'R2', fields: [{ field: 'symbol', before: 'R', after: 'C' }] },
  ])
  assert.equal(diff.summary.netsChanged, 0)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('moving the whole circuit changes positions but not connectivity', () => {
  const diff = diffDesigns(dividerDesign(), translate(dividerDesign(), 100, 50))
  assert.equal(diff.summary.partsChanged, 4)
  assert.deepEqual(
    diff.parts.changed.map((change) => change.ref),
    ['#PWR1', '#PWR2', 'R1', 'R2'],
  )
  for (const change of diff.parts.changed) {
    assert.deepEqual(
      change.fields.map((field) => field.field),
      ['at'],
    )
  }
  assert.deepEqual(diff.parts.changed[3], {
    ref: 'R2',
    fields: [{ field: 'at', before: '100,220', after: '200,270' }],
  })
  assert.equal(diff.summary.netsChanged, 0)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('rotating a part that swaps pins between nets is a connectivity change', () => {
  // A half turn puts R2 pin 1 on the ground wire and pin 2 on the OUT wire.
  const diff = diffDesigns(dividerDesign(), rotatePart(dividerDesign(), 'R2', 2))
  assert.deepEqual(diff.parts.changed, [
    { ref: 'R2', fields: [{ field: 'rotation', before: '0', after: '180' }] },
  ])
  assert.equal(diff.summary.partsChanged, 1)
  assert.equal(diff.summary.netsChanged, 2)
  assert.equal(diff.summary.connectivityChanged, true)
  assert.deepEqual(diff.nets.changed, [
    {
      kind: 'pins-moved',
      before: ['GND'],
      after: ['OUT'],
      pins: [{ ref: 'R2', pin: '2', before: 'GND', after: 'OUT' }],
    },
    {
      kind: 'pins-moved',
      before: ['OUT'],
      after: ['GND'],
      pins: [{ ref: 'R2', pin: '1', before: 'OUT', after: 'GND' }],
    },
  ])
})

test('a renamed net is one rename, not an added plus a removed net', () => {
  let after = dividerDesign()
  after = addLabel(after, 'VMID', { x: 100, y: 160 })

  const diff = diffDesigns(dividerDesign(), after)
  assert.deepEqual(diff.nets.added, [])
  assert.deepEqual(diff.nets.removed, [])
  assert.deepEqual(diff.nets.changed, [
    { kind: 'renamed', before: ['OUT'], after: ['VMID'], pins: [] },
  ])
  assert.equal(diff.summary.netsChanged, 1)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('rename detection can be turned off, leaving pin moves', () => {
  let after = dividerDesign()
  after = addLabel(after, 'VMID', { x: 100, y: 160 })

  const diff = diffDesigns(dividerDesign(), after, { detectRenames: false })
  assert.deepEqual(diff.nets.changed, [
    {
      kind: 'pins-moved',
      before: ['OUT'],
      after: ['VMID'],
      pins: [
        { ref: 'R1', pin: '2', before: 'OUT', after: 'VMID' },
        { ref: 'R2', pin: '1', before: 'OUT', after: 'VMID' },
      ],
    },
  ])
  assert.equal(diff.summary.connectivityChanged, true)
})

test('a net that only exists after the edit is reported as added', () => {
  let after = dividerDesign()
  after = addPart(after, { symbol: 'R', ref: 'R3', at: { x: 400, y: 200 }, value: '1k' }).design
  after = addLabel(after, 'AUX', { x: 400, y: 180 })

  const diff = diffDesigns(dividerDesign(), after)
  assert.deepEqual(diff.nets.added, [{ name: 'AUX', pins: 1, auto: false, power: null }])
  assert.deepEqual(diff.nets.removed, [])
  assert.equal(diff.summary.netsAdded, 1)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('a net that only exists before the edit is reported as removed', () => {
  let before = dividerDesign()
  before = addPart(before, { symbol: 'R', ref: 'R3', at: { x: 400, y: 200 }, value: '1k' }).design
  before = addLabel(before, 'AUX', { x: 400, y: 180 })

  const diff = diffDesigns(before, dividerDesign())
  assert.deepEqual(diff.nets.removed, [{ name: 'AUX', pins: 1, auto: false, power: null }])
  assert.deepEqual(diff.nets.added, [])
  assert.equal(diff.summary.netsRemoved, 1)
  assert.equal(diff.summary.connectivityChanged, false)
})

test('a pin left stranded by a deleted wire is reported as a move', () => {
  const after = deleteWire(dividerDesign(), 'w2')

  const diff = diffDesigns(dividerDesign(), after)
  assert.deepEqual(diff.nets.changed, [
    {
      kind: 'pins-moved',
      before: ['OUT'],
      after: [],
      pins: [{ ref: 'R2', pin: '1', before: 'OUT', after: null }],
    },
  ])
  assert.equal(diff.geometry.wiresRemoved, 1)
  assert.equal(diff.summary.connectivityChanged, true)
})

test('splitting a net is one split with its moved pins', () => {
  // Delete the link and label the far half; the old net becomes two nets.
  let after = deleteWire(seriesDesign(), 'w1')
  after = addLabel(after, 'B', { x: 100, y: 200 })

  const diff = diffDesigns(seriesDesign(), after)
  assert.deepEqual(diff.nets.changed, [
    {
      kind: 'split',
      before: ['A'],
      after: ['A', 'B'],
      pins: [{ ref: 'R2', pin: '1', before: 'A', after: 'B' }],
    },
  ])
  assert.deepEqual(diff.nets.added, [])
  assert.deepEqual(diff.nets.removed, [])
  assert.equal(diff.summary.netsChanged, 1)
  assert.equal(diff.summary.connectivityChanged, true)
})

test('merging two nets is one merge with its moved pins', () => {
  let after = separatedDesign()
  after = addWire(after, { x: 100, y: 160 }, { x: 100, y: 200 }).design

  const diff = diffDesigns(separatedDesign(), after)
  assert.deepEqual(diff.nets.changed, [
    {
      kind: 'merged',
      before: ['A', 'B'],
      after: ['A'],
      pins: [{ ref: 'R2', pin: '1', before: 'B', after: 'A' }],
    },
  ])
  assert.deepEqual(diff.nets.added, [])
  assert.deepEqual(diff.nets.removed, [])
  assert.equal(diff.summary.netsChanged, 1)
  assert.equal(diff.summary.connectivityChanged, true)
})

test('geometry counts added and removed wires and junctions', () => {
  let after = addWire(dividerDesign(), { x: 100, y: 60 }, { x: 100, y: 100 }).design
  after = addJunction(after, { x: 100, y: 100 })

  const diff = diffDesigns(dividerDesign(), after)
  assert.deepEqual(diff.geometry, {
    wiresAdded: 1,
    wiresRemoved: 0,
    junctionsAdded: 1,
    junctionsRemoved: 0,
  })
  assert.equal(diff.summary.connectivityChanged, false)
})

test('the diff is deterministic, order independent and JSON serializable', () => {
  const before = dividerDesign()
  const after = rotatePart(dividerDesign(), 'R2', 2)

  const first = diffDesigns(before, after)
  const second = diffDesigns(dividerDesign(), rotatePart(dividerDesign(), 'R2', 2))
  assert.deepEqual(first, second)
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first)

  // Canonicalization sorts every array, so input order cannot leak into output.
  const shuffled = structuredClone(after)
  shuffled.parts.reverse()
  shuffled.wires.reverse()
  shuffled.junctions.reverse()
  shuffled.labels.reverse()
  assert.deepEqual(diffDesigns(before, shuffled), first)
})
