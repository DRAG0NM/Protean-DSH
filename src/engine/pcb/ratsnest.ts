/** Electrical connectivity and unrouted flywires for known PCB nets. */

import type { Point } from '../geometry.ts'
import { compareNatural } from '../util.ts'
import { resolvePad } from './document.ts'
import type { PcbDesign, PcbLayer, PcbPad, ResolvedPad } from './document.ts'
import { rectAround, segmentDistance, segmentRectangleDistance } from './geometry.ts'
import type { Rect } from './geometry.ts'

export interface RatsnestFlywire {
  net: string
  from: { ref: string; pad: string }
  to: { ref: string; pad: string }
  distance: number
}

export interface PcbConnectivityResult {
  nets: number
  routedNets: number
  unroutedCount: number
  unrouted: RatsnestFlywire[]
}

export function isThroughHole(pad: PcbPad | ResolvedPad): boolean {
  return (pad as { throughHole?: boolean }).throughHole === true
}

/** Preserve the footprint flag even when the document resolver predates it. */
export function listCopperPads(pcb: PcbDesign): ResolvedPad[] {
  return pcb.footprints.flatMap((footprint) =>
    footprint.pads.map((pad) => {
      const resolved = resolvePad(footprint, pad)
      return isThroughHole(pad) ? { ...resolved, throughHole: true } : resolved
    }),
  )
}

export function multiPadNets(pcb: PcbDesign): Array<[string, ResolvedPad[]]> {
  const nets = new Map<string, ResolvedPad[]>()
  for (const pad of listCopperPads(pcb)) {
    if (pad.net === undefined) continue
    const pads = nets.get(pad.net)
    if (pads) pads.push(pad)
    else nets.set(pad.net, [pad])
  }
  const groups = [...nets].filter(([, pads]) => pads.length > 1)
  groups.sort(([a], [b]) => compareNatural(a, b))
  for (const [, pads] of groups) {
    pads.sort((a, b) => compareNatural(a.ref, b.ref) || compareNatural(a.id, b.id))
  }
  return groups
}

type Copper = { layer?: PcbLayer } & (
  | { kind: 'rect'; rect: Rect }
  | { kind: 'segment'; a: Point; b: Point; radius: number }
)

function padCopper(pad: ResolvedPad): Copper {
  const layer = isThroughHole(pad) ? undefined : pad.layer
  return pad.shape === 'circle'
    ? { layer, kind: 'segment', a: pad.at, b: pad.at, radius: pad.size.w / 2 }
    : { layer, kind: 'rect', rect: rectAround(pad.at, pad.size.w, pad.size.h) }
}

function touches(a: Copper, b: Copper): boolean {
  if (a.layer !== undefined && b.layer !== undefined && a.layer !== b.layer) return false
  if (a.kind === 'segment') {
    return b.kind === 'segment'
      ? segmentDistance(a.a, a.b, b.a, b.b) <= a.radius + b.radius
      : segmentRectangleDistance(a.a, a.b, b.rect) <= a.radius
  }
  if (b.kind === 'segment') return segmentRectangleDistance(b.a, b.b, a.rect) <= b.radius
  return a.rect.left <= b.rect.right && b.rect.left <= a.rect.right &&
    a.rect.top <= b.rect.bottom && b.rect.top <= a.rect.bottom
}

class Components {
  private readonly parents: number[]

  constructor(parents: readonly number[]) {
    this.parents = [...parents]
  }

  root(index: number): number {
    while (this.parents[index] !== index) {
      this.parents[index] = this.parents[this.parents[index]]
      index = this.parents[index]
    }
    return index
  }

  join(a: number, b: number): boolean {
    const first = this.root(a)
    const second = this.root(b)
    if (first === second) return false
    this.parents[second] = first
    return true
  }
}

/** Component IDs indexed by pad order, for one known net. */
export function netPadComponents(pcb: PcbDesign, net: string, pads: readonly ResolvedPad[]): number[] {
  const copper = pads.map(padCopper)
  for (const { net: trackNet, a, b, width, layer } of pcb.tracks) {
    if (trackNet === net) copper.push({ layer, kind: 'segment', a, b, radius: width / 2 })
  }
  for (const via of pcb.vias) {
    if (via.net === net) {
      copper.push({ kind: 'segment', a: via.at, b: via.at, radius: via.pad / 2 })
    }
  }
  const components = new Components(copper.map((_, index) => index))
  for (let a = 0; a < copper.length; a += 1) {
    for (let b = a + 1; b < copper.length; b += 1) {
      if (touches(copper[a], copper[b])) components.join(a, b)
    }
  }
  // Normalize roots to pad indices so the spanning tree never depends on copper indices.
  const firstPadByRoot = new Map<number, number>()
  return pads.map((_, index) => {
    const root = components.root(index)
    const first = firstPadByRoot.get(root) ?? index
    firstPadByRoot.set(root, first)
    return first
  })
}

/** Kruskal in Manhattan order, with equal distances broken by sorted pad indices. */
export function spanningPadEdges(
  pads: readonly ResolvedPad[],
  connected: readonly number[] = pads.map((_, index) => index),
): Array<{ from: number; to: number; distance: number }> {
  const needed = new Set(connected).size - 1
  if (needed <= 0) return []
  const edges: Array<{ from: number; to: number; distance: number }> = []
  for (let from = 0; from < pads.length; from += 1) {
    for (let to = from + 1; to < pads.length; to += 1) {
      if (connected[from] === connected[to]) continue
      const a = pads[from].at
      const b = pads[to].at
      edges.push({ from, to, distance: Math.abs(a.x - b.x) + Math.abs(a.y - b.y) })
    }
  }
  edges.sort((a, b) => a.distance - b.distance || a.from - b.from || a.to - b.to)
  const components = new Components(connected)
  const tree: typeof edges = []
  for (const edge of edges) {
    if (components.join(edge.from, edge.to)) tree.push(edge)
    if (tree.length === needed) break
  }
  return tree
}

export function analyzePcbConnectivity(pcb: PcbDesign): PcbConnectivityResult {
  const groups = multiPadNets(pcb)
  const unrouted: RatsnestFlywire[] = []
  let routedNets = 0
  for (const [net, pads] of groups) {
    const tree = spanningPadEdges(pads, netPadComponents(pcb, net, pads))
    if (tree.length === 0) routedNets += 1
    for (const { from, to, distance } of tree) {
      const a = pads[from]
      const b = pads[to]
      unrouted.push({ net, from: { ref: a.ref, pad: a.id }, to: { ref: b.ref, pad: b.id }, distance })
    }
  }
  return { nets: groups.length, routedNets, unroutedCount: unrouted.length, unrouted }
}
