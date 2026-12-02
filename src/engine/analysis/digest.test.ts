import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addPart, addWire, createDesign, type Design } from '../index.ts'
import { dividerDesign } from '../../testing.ts'
import { DEFAULT_MAJOR_NET_LIMIT, DIGEST_VERSION, digestDesign } from './index.ts'

/** Three nets with fanouts 3, 2 and 1, plus two stranded pins. */
function threeNetDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 200, y: 100 }, ref: 'R2', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 300, y: 100 }, ref: 'R3', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 200 }, ref: 'R4', value: '1k' }).design
  design = addWire(design, { x: 100, y: 80 }, { x: 200, y: 80 }).design
  design = addWire(design, { x: 200, y: 80 }, { x: 300, y: 80 }).design
  design = addWire(design, { x: 100, y: 120 }, { x: 100, y: 180 }).design
  design = addWire(design, { x: 200, y: 120 }, { x: 200, y: 160 }).design
  return design
}

test('an empty sheet has an empty digest', () => {
  assert.deepEqual(digestDesign(createDesign()), {
    version: DIGEST_VERSION,
    parts: 0,
    pins: 0,
    wires: 0,
    junctions: 0,
    labels: 0,
    nets: 0,
    byPrefix: [],
    majorNets: [],
    powerNets: [],
    maxFanout: 0,
    isolatedPins: 0,
  })
})

test('a divider digest has the expected counts and ranked nets', () => {
  const digest = digestDesign(dividerDesign())
  assert.equal(digest.version, DIGEST_VERSION)
  assert.equal(digest.parts, 4)
  assert.equal(digest.pins, 6)
  assert.equal(digest.wires, 3)
  assert.equal(digest.junctions, 0)
  assert.equal(digest.labels, 1)
  assert.equal(digest.nets, 3)
  assert.equal(digest.maxFanout, 2)
  assert.equal(digest.isolatedPins, 0)
  assert.deepEqual(digest.byPrefix, [
    { prefix: '#PWR', count: 2 },
    { prefix: 'R', count: 2 },
  ])
  // Every net has the same fanout, so the name breaks the tie.
  assert.deepEqual(digest.majorNets, [
    { name: 'GND', fanout: 2, auto: false, power: true },
    { name: 'OUT', fanout: 2, auto: false, power: false },
    { name: 'VCC', fanout: 2, auto: false, power: true },
  ])
  assert.deepEqual(digest.powerNets, [
    { name: 'GND', fanout: 2, auto: false, power: true },
    { name: 'VCC', fanout: 2, auto: false, power: true },
  ])
})

test('major nets are ranked by fanout and capped', () => {
  const full = digestDesign(threeNetDesign())
  assert.equal(full.nets, 3)
  assert.equal(full.maxFanout, 3)
  assert.deepEqual(
    full.majorNets.map((net) => net.name),
    ['N$1', 'N$2', 'N$3'],
  )
  assert.deepEqual(
    full.majorNets.map((net) => net.fanout),
    [3, 2, 1],
  )
  assert.ok(full.majorNets.every((net) => net.auto && !net.power))

  const capped = digestDesign(threeNetDesign(), { majorNetLimit: 2 })
  assert.deepEqual(
    capped.majorNets.map((net) => net.fanout),
    [3, 2],
  )
  assert.equal(capped.maxFanout, 3)
  assert.deepEqual(digestDesign(threeNetDesign(), { majorNetLimit: 0 }).majorNets, [])
})

test('the default major net list is capped without an explicit option', () => {
  let design = createDesign()
  for (let index = 0; index < DEFAULT_MAJOR_NET_LIMIT + 2; index += 1) {
    const x = 100 + index * 100
    design = addPart(design, { symbol: 'R', at: { x, y: 100 }, value: '1k' }).design
    design = addWire(design, { x, y: 80 }, { x, y: 60 }).design
  }
  const digest = digestDesign(design)
  assert.equal(digest.nets, DEFAULT_MAJOR_NET_LIMIT + 2)
  assert.equal(digest.majorNets.length, DEFAULT_MAJOR_NET_LIMIT)
})

test('stranded pins are counted as isolated', () => {
  const digest = digestDesign(threeNetDesign())
  assert.equal(digest.isolatedPins, 2)
  let lone = createDesign()
  lone = addPart(lone, { symbol: 'R', at: { x: 100, y: 100 }, value: '1k' }).design
  const loneDigest = digestDesign(lone)
  assert.equal(loneDigest.isolatedPins, 2)
  assert.equal(loneDigest.nets, 0)
  assert.equal(loneDigest.pins, 2)
})

test('parts are counted by reference prefix', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 200, y: 100 }, value: '1k' }).design
  design = addPart(design, { symbol: 'C', at: { x: 300, y: 100 }, value: '100n' }).design
  design = addPart(design, { symbol: 'NE555', at: { x: 500, y: 300 }, value: 'LM555' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 100, y: 0 } }).design
  const digest = digestDesign(design)
  assert.equal(digest.parts, 5)
  assert.deepEqual(digest.byPrefix, [
    { prefix: '#PWR', count: 1 },
    { prefix: 'C', count: 1 },
    { prefix: 'R', count: 2 },
    { prefix: 'U', count: 1 },
  ])
})

test('digest is deterministic and JSON serializable', () => {
  const first = digestDesign(threeNetDesign())
  const second = digestDesign(threeNetDesign())
  assert.deepEqual(first, second)
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first)
})

test('a negative majorNetLimit is rejected', () => {
  assert.throws(() => digestDesign(createDesign(), { majorNetLimit: -1 }), RangeError)
})
