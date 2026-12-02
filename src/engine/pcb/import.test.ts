import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addPart, createDesign } from '../index.ts'
import type { Design } from '../index.ts'
import { dividerDesign } from '../../testing.ts'
import { serializePcb, validatePcb } from './document.ts'
import { pcbFromDesign } from './import.ts'
import type { PcbFootprint } from './document.ts'

function footprintOf(footprints: PcbFootprint[], ref: string): PcbFootprint {
  const footprint = footprints.find((entry) => entry.ref === ref)
  assert.ok(footprint, `missing footprint ${ref}`)
  return footprint
}

function padOf(footprint: PcbFootprint, id: string) {
  const pad = footprint.pads.find((entry) => entry.id === id)
  assert.ok(pad, `missing pad ${footprint.ref}.${id}`)
  return pad
}

test('a divider becomes two footprints and two skipped power flags', () => {
  const result = pcbFromDesign(dividerDesign())
  assert.deepEqual(result.skipped, ['#PWR1', '#PWR2'])
  assert.deepEqual(result.unconnected, [])
  assert.deepEqual(
    result.pcb.footprints.map((footprint) => footprint.ref),
    ['R1', 'R2'],
  )
  assert.deepEqual(result.pcb.board, { width: 1000, height: 800 })
  assert.equal(validatePcb(result.pcb).ok, true)
})

test('pad nets come from the schematic netlist', () => {
  const { pcb } = pcbFromDesign(dividerDesign())
  const r1 = footprintOf(pcb.footprints, 'R1')
  const r2 = footprintOf(pcb.footprints, 'R2')
  assert.equal(padOf(r1, '1').net, 'VCC')
  assert.equal(padOf(r1, '2').net, 'OUT')
  assert.equal(padOf(r2, '1').net, 'OUT')
  assert.equal(padOf(r2, '2').net, 'GND')
})

test('two-pin symbols get a horizontal pad pair', () => {
  const { pcb } = pcbFromDesign(dividerDesign())
  const r1 = footprintOf(pcb.footprints, 'R1')
  assert.deepEqual(r1.at, { x: 245, y: 215 })
  assert.deepEqual(r1.pads.map((pad) => pad.at), [
    { x: -30, y: 0 },
    { x: 30, y: 0 },
  ])
  const pads = r1.pads
  for (const pad of pads) {
    assert.deepEqual(pad.size, { w: 30, h: 30 })
    assert.equal(pad.layer, 'top')
    assert.equal(pad.shape, 'rect')
  }
  assert.deepEqual(footprintOf(pcb.footprints, 'R2').at, { x: 445, y: 215 })
})

test('a DIP symbol gets two columns of pads', () => {
  let design: Design = createDesign()
  design = addPart(design, { symbol: 'NE555', at: { x: 500, y: 500 }, ref: 'U1' }).design
  const { pcb, unconnected } = pcbFromDesign(design, { padPitch: 60 })
  const u1 = footprintOf(pcb.footprints, 'U1')
  assert.deepEqual(u1.pads.map((pad) => pad.id), ['1', '2', '3', '4', '8', '7', '6', '5'])
  assert.deepEqual(padOf(u1, '1').at, { x: -60, y: -90 })
  assert.deepEqual(padOf(u1, '2').at, { x: -60, y: -30 })
  assert.deepEqual(padOf(u1, '4').at, { x: -60, y: 90 })
  assert.deepEqual(padOf(u1, '8').at, { x: 60, y: -90 })
  assert.deepEqual(padOf(u1, '5').at, { x: 60, y: 90 })
  // Unconnected pins are reported and their pads claim no net.
  assert.equal(unconnected.length, 8)
  assert.ok(unconnected.includes('U1.1'))
  assert.ok(unconnected.includes('U1.5'))
  for (const pad of u1.pads) assert.equal('net' in pad, false)
})

test('import is deterministic and independent of part order', () => {
  const first = pcbFromDesign(dividerDesign())
  const second = pcbFromDesign(dividerDesign())
  assert.equal(serializePcb(first.pcb), serializePcb(second.pcb))

  const shuffled = structuredClone(dividerDesign())
  shuffled.parts.reverse()
  assert.equal(serializePcb(pcbFromDesign(shuffled).pcb), serializePcb(first.pcb))
})

test('an explicit board wins over the automatic size', () => {
  const explicit = pcbFromDesign(dividerDesign(), { board: { width: 2000, height: 1500 } })
  assert.deepEqual(explicit.pcb.board, { width: 2000, height: 1500 })

  const partial = pcbFromDesign(dividerDesign(), { board: { width: 1200 } })
  assert.deepEqual(partial.pcb.board, { width: 1200, height: 800 })
})

test('the board grows when the parts do not fit the default', () => {
  let design: Design = createDesign()
  for (let index = 1; index <= 12; index += 1) {
    design = addPart(design, {
      symbol: 'R',
      at: { x: index * 10, y: index * 10 },
      ref: `R${index}`,
    }).design
  }
  const { pcb } = pcbFromDesign(design, { columns: 2, pitch: 200, padPitch: 60, padSize: 30 })
  assert.equal(pcb.footprints.length, 12)
  // Six rows at 200 ticks: 2 * margin + 2 * half height + 5 * pitch.
  assert.deepEqual(pcb.board, { width: 1000, height: 1430 })
  assert.deepEqual(pcb.footprints[0].at, { x: 245, y: 215 })
  assert.deepEqual(pcb.footprints[11].at, { x: 445, y: 1215 })
})

test('pad geometry options are applied', () => {
  const { pcb } = pcbFromDesign(dividerDesign(), { padPitch: 100, padSize: 20 })
  const r1 = footprintOf(pcb.footprints, 'R1')
  assert.deepEqual(r1.pads.map((pad) => pad.at), [
    { x: -50, y: 0 },
    { x: 50, y: 0 },
  ])
  assert.deepEqual(r1.pads[0].size, { w: 20, h: 20 })
})
