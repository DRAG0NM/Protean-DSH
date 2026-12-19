import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  assertPcb,
  canonicalizePcb,
  createPcb,
  DEFAULT_PCB_BOARD,
  listPads,
  parsePcb,
  placePad,
  resolvePad,
  serializePcb,
  validatePcb,
} from './index.ts'
import type { PcbDesign, PcbPad, PcbTrack, PcbVia } from './index.ts'
import type { Point } from '../geometry.ts'

function track(
  id: string,
  a: Point,
  b: Point,
  width = 10,
  layer: 'top' | 'bottom' = 'top',
  net?: string,
): PcbTrack {
  return { id, layer, a, b, width, ...(net === undefined ? {} : { net }) }
}

function via(at: Point, drill = 20, pad = 30): PcbVia {
  return { at, drill, pad, from: 'top', to: 'bottom' }
}

function pcb(parts: Partial<PcbDesign> = {}): PcbDesign {
  return {
    version: 1,
    board: { width: DEFAULT_PCB_BOARD.width, height: DEFAULT_PCB_BOARD.height },
    footprints: [],
    tracks: [],
    vias: [],
    ...parts,
  }
}

test('a fresh pcb validates', () => {
  const design = createPcb()
  assert.deepEqual(validatePcb(design), { ok: true, problems: [] })
  assert.deepEqual(design.board, {
    width: DEFAULT_PCB_BOARD.width,
    height: DEFAULT_PCB_BOARD.height,
  })
  assert.deepEqual(design.footprints, [])
  assert.deepEqual(createPcb({ board: { width: 400 } }).board, {
    width: 400,
    height: DEFAULT_PCB_BOARD.height,
  })
})

test('PCB dimensions and drill sizes cannot round to zero', () => {
  const document = (size: number): PcbDesign => pcb({
    board: { width: size, height: size },
    footprints: [{
      ref: 'U1', at: { x: 0, y: 0 },
      pads: [{
        id: '1', at: { x: 0, y: 0 }, size: { w: size, h: size },
        layer: 'top', shape: 'circle', throughHole: true, drill: size,
      }],
    }],
    tracks: [track('t1', { x: 0, y: 0 }, { x: 1, y: 0 }, size)],
    vias: [via({ x: 0, y: 0 }, size, size)],
  })
  const invalid = document(0.1)
  assert.deepEqual(validatePcb(invalid).problems.map((problem) => problem.path), [
    'board.width', 'board.height',
    'footprints[0].pads[0].size.w', 'footprints[0].pads[0].size.h', 'footprints[0].pads[0].drill',
    'tracks[0].width', 'vias[0].drill', 'vias[0].pad',
  ])
  assert.throws(() => createPcb({ board: { height: 0.1 } }), /board\.height/)
  assert.throws(() => parsePcb(JSON.stringify(invalid)), /vias\[0\]\.drill/)
  assert.deepEqual(canonicalizePcb(document(0.5)), document(1))
})

test('validation reports the path of every problem', () => {
  const result = validatePcb({
    version: 2,
    board: {},
    footprints: [
      {
        ref: 'U1',
        at: { x: 0, y: 0 },
        pads: [
          {
            id: '',
            at: { x: 0, y: 0 },
            size: { w: 0, h: 0 },
            layer: 'mid',
            shape: 'oval',
          },
        ],
      },
    ],
    tracks: [{ id: '', layer: 'middle', a: { x: 5, y: 5 }, b: { x: 5, y: 5 }, width: 0 }],
    vias: [{ at: { x: 0, y: 0 }, drill: 0, pad: 0, from: 'bottom', to: 'top' }],
  })
  assert.equal(result.ok, false)
  const paths = result.problems.map((problem) => problem.path)
  for (const path of [
    'version',
    'board.width',
    'board.height',
    'footprints[0].pads[0].id',
    'footprints[0].pads[0].size.w',
    'footprints[0].pads[0].size.h',
    'footprints[0].pads[0].layer',
    'footprints[0].pads[0].shape',
    'tracks[0].id',
    'tracks[0].layer',
    'tracks[0]',
    'tracks[0].width',
    'vias[0].drill',
    'vias[0].pad',
    'vias[0]',
  ]) {
    assert.ok(paths.includes(path), `missing a problem at ${path}`)
  }
})

test('duplicate references, track ids and pad ids are rejected', () => {
  const footprint = {
    ref: 'U1',
    at: { x: 0, y: 0 },
    pads: [
      {
        id: '1',
        at: { x: 0, y: 0 },
        size: { w: 10, h: 10 },
        layer: 'top',
        shape: 'rect',
      },
    ],
  }
  const duplicated = validatePcb(
    pcb({
      footprints: [footprint, footprint],
      tracks: [
        track('T1', { x: 0, y: 0 }, { x: 100, y: 0 }),
        track('T1', { x: 0, y: 10 }, { x: 100, y: 10 }),
      ],
    }),
  )
  assert.equal(duplicated.ok, false)
  assert.ok(duplicated.problems.some((problem) => /duplicate reference/.test(problem.message)))
  assert.ok(duplicated.problems.some((problem) => /duplicate track id/.test(problem.message)))

  const duplicatePad = validatePcb(
    pcb({
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [
            { id: '1', at: { x: 0, y: 0 }, size: { w: 10, h: 10 }, layer: 'top', shape: 'rect' },
            { id: '1', at: { x: 20, y: 0 }, size: { w: 10, h: 10 }, layer: 'top', shape: 'rect' },
          ],
        },
      ],
    }),
  )
  assert.equal(duplicatePad.ok, false)
  assert.ok(duplicatePad.problems.some((problem) => /duplicate pad id/.test(problem.message)))
})

test('a zero-length track is structurally invalid', () => {
  const result = validatePcb(pcb({ tracks: [track('T1', { x: 5, y: 5 }, { x: 5, y: 5 })] }))
  assert.equal(result.ok, false)
  assert.ok(result.problems.some((problem) => /non-zero segment/.test(problem.message)))
})

test('serialization is canonical and round-trips', () => {
  const first = pcb({
    footprints: [
      {
        ref: 'R10',
        at: { x: 500, y: 300 },
        pads: [
          { id: '2', at: { x: 20, y: 0 }, size: { w: 20, h: 20 }, layer: 'top', shape: 'rect' },
          { id: '1', at: { x: 0, y: 0 }, size: { w: 20, h: 20 }, layer: 'top', shape: 'rect' },
        ],
      },
      { ref: 'R2', at: { x: 200, y: 300 }, pads: [] },
    ],
    tracks: [
      track('T2', { x: 600, y: 400 }, { x: 400, y: 400 }),
      track('T1', { x: 400, y: 200 }, { x: 100, y: 200 }),
    ],
    vias: [via({ x: 600, y: 400 }), via({ x: 100, y: 200 })],
  })
  const reordered = structuredClone(first)
  reordered.footprints.reverse()
  const r10 = reordered.footprints.find((footprint) => footprint.ref === 'R10')
  if (r10) r10.pads.reverse()
  reordered.tracks = reordered.tracks.reverse().map((entry) => ({
    ...entry,
    a: entry.b,
    b: entry.a,
  }))
  reordered.vias.reverse()

  const text = serializePcb(first)
  assert.equal(text, serializePcb(reordered))
  assert.ok(text.endsWith('\n'))
  assert.equal(serializePcb(parsePcb(text)), text)

  const canonical = canonicalizePcb(first)
  assert.deepEqual(canonical.footprints.map((entry) => entry.ref), ['R2', 'R10'])
  assert.deepEqual(canonical.footprints[1].pads.map((pad) => pad.id), ['1', '2'])
  assert.deepEqual(canonical.tracks.map((entry) => entry.id), ['T1', 'T2'])
  assert.deepEqual(canonical.tracks[0].a, { x: 100, y: 200 })
})

test('track endpoints are normalized before comparing bytes', () => {
  const forward = pcb({
    tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
    vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
  })
  const backward = pcb({
    tracks: [track('T1', { x: 400, y: 100 }, { x: 100, y: 100 })],
    vias: [via({ x: 400, y: 100 }), via({ x: 100, y: 100 })],
  })
  assert.equal(serializePcb(forward), serializePcb(backward))
  assert.deepEqual(canonicalizePcb(backward).tracks[0].a, { x: 100, y: 100 })
})

test('canonicalization rounds fractional ticks', () => {
  const design = pcb({
    board: { width: 1000.6, height: 799.4 },
    tracks: [track('T1', { x: 10.6, y: 20.4 }, { x: 30.5, y: 40.5 })],
    vias: [via({ x: 0.4, y: 0.4 })],
  })
  const canonical = canonicalizePcb(design)
  assert.deepEqual(canonical.board, { width: 1001, height: 799 })
  assert.deepEqual(canonical.tracks[0].a, { x: 11, y: 20 })
  assert.deepEqual(canonical.tracks[0].b, { x: 31, y: 41 })
  assert.deepEqual(canonical.vias[0].at, { x: 0, y: 0 })
})

test('rounding never leaves negative zero in the document', () => {
  const canonical = canonicalizePcb(pcb({ vias: [via({ x: -0.4, y: -0.4 })] }))
  assert.ok(Object.is(canonical.vias[0].at.x, 0))
  assert.ok(Object.is(canonical.vias[0].at.y, 0))
})

test('via net is preserved when present and omitted when absent', () => {
  const withoutNet = canonicalizePcb(pcb({ vias: [via({ x: 100, y: 100 })] }))
  assert.equal('net' in withoutNet.vias[0], false)

  const withNet = canonicalizePcb(pcb({ vias: [{ ...via({ x: 100, y: 100 }), net: 'VCC' }] }))
  assert.equal(withNet.vias[0].net, 'VCC')
  assert.equal(serializePcb(parsePcb(serializePcb(withNet))), serializePcb(withNet))
})

test('pads resolve from footprint offsets to board coordinates', () => {
  const footprint = {
    ref: 'U1',
    at: { x: 100, y: 200 },
    pads: [
      { id: '1', at: { x: 10, y: -20 }, size: { w: 20, h: 10 }, layer: 'top', shape: 'rect' },
      { id: '2', at: { x: 0, y: 0 }, size: { w: 8, h: 8 }, layer: 'bottom', shape: 'circle' },
    ],
  }
  const design = pcb({ footprints: [footprint] })
  const pads = listPads(design)
  assert.deepEqual(pads[0].at, { x: 110, y: 180 })
  assert.equal(pads[0].ref, 'U1')
  assert.equal(pads[1].layer, 'bottom')
  assert.deepEqual(placePad(footprint, footprint.pads[1]), { x: 100, y: 200 })
})

test('parsing rejects malformed input with a design error', () => {
  assert.throws(() => parsePcb('not json'), /not valid JSON/)
  assert.throws(() => parsePcb({ version: 2 }), /invalid pcb/)
  assert.throws(() => assertPcb({}), /invalid pcb/)
})

test('net is validated when present', () => {
  const emptyPadNet = validatePcb(
    pcb({
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [
            {
              id: '1',
              at: { x: 0, y: 0 },
              size: { w: 10, h: 10 },
              layer: 'top',
              shape: 'rect',
              net: '',
            },
          ],
        },
      ],
    }),
  )
  assert.equal(emptyPadNet.ok, false)
  assert.ok(emptyPadNet.problems.some((problem) => problem.path === 'footprints[0].pads[0].net'))

  const emptyTrackNet = validatePcb(
    pcb({ tracks: [track('T1', { x: 0, y: 0 }, { x: 100, y: 0 }, 10, 'top', '')] }),
  )
  assert.equal(emptyTrackNet.ok, false)
  assert.ok(emptyTrackNet.problems.some((problem) => problem.path === 'tracks[0].net'))

  const wrongType = validatePcb(
    pcb({
      tracks: [
        { id: 'T1', layer: 'top', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, width: 10, net: null },
      ],
    }),
  )
  assert.equal(wrongType.ok, false)
  assert.ok(wrongType.problems.some((problem) => problem.path === 'tracks[0].net'))

  const valid = pcb({
    footprints: [
      {
        ref: 'U1',
        at: { x: 0, y: 0 },
        pads: [
          {
            id: '1',
            at: { x: 0, y: 0 },
            size: { w: 10, h: 10 },
            layer: 'top',
            shape: 'rect',
            net: 'OUT',
          },
        ],
      },
    ],
    tracks: [track('T1', { x: 0, y: 0 }, { x: 100, y: 0 }, 10, 'top', 'OUT')],
  })
  assert.deepEqual(validatePcb(valid), { ok: true, problems: [] })
})

test('net survives canonicalization and serialization', () => {
  const design = pcb({
    footprints: [
      {
        ref: 'U1',
        at: { x: 100, y: 100 },
        pads: [
          {
            id: '1',
            at: { x: 0, y: 0 },
            size: { w: 20, h: 20 },
            layer: 'top',
            shape: 'rect',
            net: 'OUT',
          },
        ],
      },
    ],
    tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT')],
  })
  const canonical = canonicalizePcb(design)
  assert.equal(canonical.footprints[0].pads[0].net, 'OUT')
  assert.equal(canonical.tracks[0].net, 'OUT')

  const text = serializePcb(design)
  // The net is appended after the pad's shape and after the track's width.
  assert.ok(text.includes('"shape": "rect",\n          "net": "OUT"'))
  assert.ok(text.includes('"width": 10,\n      "net": "OUT"'))

  const parsed = parsePcb(text)
  assert.equal(parsed.footprints[0].pads[0].net, 'OUT')
  assert.equal(parsed.tracks[0].net, 'OUT')
  assert.equal(serializePcb(parsed), text)
})

test('documents without nets keep their canonical shape', () => {
  const design = pcb({ tracks: [track('T1', { x: 0, y: 0 }, { x: 100, y: 0 })] })
  const canonical = canonicalizePcb(design)
  assert.equal(Object.hasOwn(canonical.tracks[0], 'net'), false)
  assert.ok(!serializePcb(design).includes('"net"'))
})

test('resolved pads carry the net', () => {
  const footprint = {
    ref: 'U1',
    at: { x: 100, y: 200 },
    pads: [
      {
        id: '1',
        at: { x: 0, y: 0 },
        size: { w: 10, h: 10 },
        layer: 'top',
        shape: 'rect',
        net: 'VCC',
      },
    ],
  }
  const pads = listPads(pcb({ footprints: [footprint] }))
  assert.equal(pads[0].net, 'VCC')
  assert.equal(resolvePad(footprint, footprint.pads[0]).net, 'VCC')
})

test('throughHole and drill are validated when present', () => {
  const padWith = (fields: Record<string, unknown>): PcbPad => ({
    id: '1',
    at: { x: 0, y: 0 },
    size: { w: 10, h: 10 },
    layer: 'top',
    shape: 'rect',
    ...fields,
  })
  const validate = (fields: Record<string, unknown>) =>
    validatePcb(
      pcb({
        footprints: [{ ref: 'U1', at: { x: 0, y: 0 }, pads: [padWith(fields)] }],
      }),
    )

  const wrongFlag = validate({ throughHole: 'yes' })
  assert.equal(wrongFlag.ok, false)
  assert.ok(wrongFlag.problems.some((problem) => problem.path === 'footprints[0].pads[0].throughHole'))

  for (const drill of [0, -4, Number.NaN, Number.POSITIVE_INFINITY, '4']) {
    const result = validate({ drill })
    assert.equal(result.ok, false, `drill=${String(drill)} must be rejected`)
    assert.ok(
      result.problems.some((problem) => problem.path === 'footprints[0].pads[0].drill'),
      `drill=${String(drill)} needs a path`,
    )
  }

  const valid = validate({ throughHole: true, drill: 4 })
  assert.deepEqual(valid, { ok: true, problems: [] })
  // A surface-mount pad may still declare a drill; only its value is checked.
  assert.deepEqual(validate({ drill: 4 }), { ok: true, problems: [] })
})

test('through-hole fields survive canonicalization only when declared', () => {
  const footprint = (padFields: Record<string, unknown>) => ({
    ref: 'U1',
    at: { x: 100, y: 100 },
    pads: [
      {
        id: '1',
        at: { x: 0, y: 0 },
        size: { w: 20, h: 20 },
        layer: 'top' as const,
        shape: 'rect' as const,
        ...padFields,
      },
    ],
  })

  const surface = canonicalizePcb(pcb({ footprints: [footprint({})] }))
  assert.equal(Object.hasOwn(surface.footprints[0].pads[0], 'throughHole'), false)
  assert.equal(Object.hasOwn(surface.footprints[0].pads[0], 'drill'), false)

  const through = canonicalizePcb(pcb({ footprints: [footprint({ throughHole: true, drill: 4 })] }))
  assert.equal(through.footprints[0].pads[0].throughHole, true)
  assert.equal(through.footprints[0].pads[0].drill, 4)

  // An explicit false is information too, so it is preserved verbatim.
  const smd = canonicalizePcb(pcb({ footprints: [footprint({ throughHole: false })] }))
  assert.equal(smd.footprints[0].pads[0].throughHole, false)

  // Rounding normalizes a fractional drill to the tick grid.
  const fractional = canonicalizePcb(pcb({ footprints: [footprint({ drill: 3.6 })] }))
  assert.equal(fractional.footprints[0].pads[0].drill, 4)
})

test('a through-hole pad serializes without disturbing legacy bytes', () => {
  // The exact canonical text of a pad-only document from before through holes
  // existed. It must not gain the new keys or change formatting.
  const legacy = pcb({
    footprints: [
      {
        ref: 'R1',
        at: { x: 100, y: 100 },
        pads: [
          { id: '1', at: { x: 0, y: 0 }, size: { w: 10, h: 10 }, layer: 'top', shape: 'rect' },
        ],
      },
    ],
  })
  const expected = `{
  "version": 1,
  "board": {
    "width": 1000,
    "height": 800
  },
  "footprints": [
    {
      "ref": "R1",
      "at": {
        "x": 100,
        "y": 100
      },
      "pads": [
        {
          "id": "1",
          "at": {
            "x": 0,
            "y": 0
          },
          "size": {
            "w": 10,
            "h": 10
          },
          "layer": "top",
          "shape": "rect"
        }
      ]
    }
  ],
  "tracks": [],
  "vias": []
}
`
  assert.equal(serializePcb(legacy), expected)

  const withHole = pcb({
    footprints: [
      {
        ref: 'R1',
        at: { x: 100, y: 100 },
        pads: [
          {
            id: '1',
            at: { x: 0, y: 0 },
            size: { w: 10, h: 10 },
            layer: 'top',
            shape: 'rect',
            throughHole: true,
            drill: 4,
          },
        ],
      },
    ],
  })
  const text = serializePcb(withHole)
  assert.ok(text.includes('"shape": "rect",\n          "throughHole": true,\n          "drill": 4'))
  assert.equal(serializePcb(parsePcb(text)), text)
})

test('resolved pads carry through-hole fields only when declared', () => {
  const footprint = {
    ref: 'U1',
    at: { x: 100, y: 200 },
    pads: [
      { id: '1', at: { x: 0, y: 0 }, size: { w: 10, h: 10 }, layer: 'top', shape: 'rect' },
      {
        id: '2',
        at: { x: 20, y: 0 },
        size: { w: 10, h: 10 },
        layer: 'top',
        shape: 'rect',
        throughHole: true,
        drill: 4,
      },
    ],
  }
  const [surface, through] = listPads(pcb({ footprints: [footprint] }))
  assert.equal(surface && Object.hasOwn(surface, 'throughHole'), false)
  assert.equal(surface && Object.hasOwn(surface, 'drill'), false)
  assert.equal(through?.throughHole, true)
  assert.equal(through?.drill, 4)
  assert.equal(resolvePad(footprint, footprint.pads[1]).throughHole, true)
})
