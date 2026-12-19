/** Orthogonal PCB routing with copper clearance and optional layer changes. */

import { pointKey, samePoint } from '../geometry.ts'
import type { Point } from '../geometry.ts'
import type { RouteRect } from '../layout/routing.ts'
import { clonePcb } from './document.ts'
import type { PcbDesign, PcbLayer, PcbTrack, PcbVia, ResolvedPad } from './document.ts'
import { DEFAULT_PCB_RULES } from './drc.ts'
import { rectAround, segmentCircleDistance, segmentDistance, segmentRectangleDistance } from './geometry.ts'
import { isThroughHole, listCopperPads, multiPadNets, netPadComponents, spanningPadEdges } from './ratsnest.ts'

export interface PcbRouteOptions {
  /** Force a layer for single-layer routing. Defaults to a layer both pads can reach. */
  layer?: PcbLayer
  /** Track width, in ticks. Default `2`. */
  width?: number
  /** Edge to edge clearance from other nets' copper, in ticks. */
  clearance?: number
  /** Router lattice pitch, in ticks. Default `10`. */
  grid?: number
  /** Extra cost of a bend, in ticks. Default `grid * 10`. */
  turnCost?: number
  /** Search budget for lattice points and expanded states. Default `250_000`. */
  maxNodes?: number
  /** Route on the terminals' actual layers and allow layer transitions. Default `false`. */
  allowVias?: boolean
  /** Finished drill diameter, in ticks. Defaults to the DRC minimum. */
  viaDrill?: number
  /** Via copper diameter, in ticks. Default `6`, increased if needed to fit the drill. */
  viaPad?: number
  /** Extra cost of placing a via, in ticks. Default `grid * 25`. */
  viaCost?: number
}

interface PadAddress {
  ref: string
  pad: string
}

export interface PcbRouteResult {
  /** The document with the new copper appended; the input is never modified. */
  pcb: PcbDesign
  tracks: PcbTrack[]
  vias: PcbVia[]
  failed: boolean
  reason?: 'same-position' | 'unreachable' | 'unknown-pad'
}

export interface PcbRouteAllOptions extends PcbRouteOptions {
  nets?: readonly string[]
  stopOnFailure?: boolean
}

export interface PcbRouteAllResult {
  pcb: PcbDesign
  tracks: PcbTrack[]
  vias: PcbVia[]
  /** Satisfied MST edges, including edges already connected by same-net copper. */
  routed: number
  failed: Array<{ net: string; from: PadAddress; to: PadAddress; reason: string }>
}

const DEFAULT_ROUTER_GRID = 10

function ticks(value: number | undefined, fallback: number, minimum = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback
  const rounded = Math.round(value)
  return rounded >= minimum ? rounded : fallback
}

function routeSettings(options: PcbRouteOptions) {
  const grid = ticks(options.grid, DEFAULT_ROUTER_GRID, 1)
  const viaDrill = ticks(options.viaDrill, DEFAULT_PCB_RULES.minDrill, 1)
  return {
    grid,
    maxNodes: ticks(options.maxNodes, 250_000, 1),
    width: ticks(options.width, DEFAULT_PCB_RULES.minWidth, 1),
    clearance: ticks(options.clearance, DEFAULT_PCB_RULES.minClearance),
    turnCost: ticks(options.turnCost, grid * 10),
    viaDrill,
    viaPad: Math.max(ticks(options.viaPad, 6, 1), viaDrill + 1),
    viaCost: ticks(options.viaCost, grid * 25),
  }
}

type RouteSettings = ReturnType<typeof routeSettings>

function sameKnownNet(copper: { net?: string }, net: string | undefined): boolean {
  return net !== undefined && copper.net === net
}

interface CopperObstacle {
  bounds: RouteRect
  layer?: PcbLayer
  terminal?: boolean
  /** A through-hole terminal already provides a legal layer transition. */
  viaAllowed?: boolean
  gap: (a: Point, b: Point) => number
}

function inflate(bounds: RouteRect, amount: number): RouteRect {
  return {
    x1: Math.floor(bounds.x1 - amount),
    y1: Math.floor(bounds.y1 - amount),
    x2: Math.ceil(bounds.x2 + amount),
    y2: Math.ceil(bounds.y2 + amount),
  }
}

function circleObstacle(at: Point, radius: number): CopperObstacle {
  return {
    bounds: { x1: at.x - radius, y1: at.y - radius, x2: at.x + radius, y2: at.y + radius },
    gap: (a, b) => segmentCircleDistance(a, b, at, radius),
  }
}

function padObstacle(pad: ResolvedPad, terminal: boolean): CopperObstacle {
  const throughHole = isThroughHole(pad)
  const layer = throughHole ? undefined : pad.layer
  if (pad.shape === 'circle') {
    return { ...circleObstacle(pad.at, pad.size.w / 2), layer, terminal, viaAllowed: terminal && throughHole }
  }
  const rect = rectAround(pad.at, pad.size.w, pad.size.h)
  return {
    bounds: { x1: rect.left, y1: rect.top, x2: rect.right, y2: rect.bottom },
    layer,
    terminal,
    viaAllowed: terminal && throughHole,
    gap: (a, b) => segmentRectangleDistance(a, b, rect),
  }
}

function trackObstacle(track: PcbTrack): CopperObstacle {
  const radius = track.width / 2
  return {
    bounds: {
      x1: Math.min(track.a.x, track.b.x) - radius,
      y1: Math.min(track.a.y, track.b.y) - radius,
      x2: Math.max(track.a.x, track.b.x) + radius,
      y2: Math.max(track.a.y, track.b.y) + radius,
    },
    layer: track.layer,
    gap: (a, b) => segmentDistance(a, b, track.a, track.b) - radius,
  }
}

function intersectsBounds(a: Point, b: Point, bounds: RouteRect): boolean {
  return (
    Math.min(a.x, b.x) <= bounds.x2 && Math.max(a.x, b.x) >= bounds.x1 &&
    Math.min(a.y, b.y) <= bounds.y2 && Math.max(a.y, b.y) >= bounds.y1
  )
}

function manhattan(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

interface RoutePoint {
  at: Point
  layer: PcbLayer
}

interface RouteTerminal {
  at: Point
  layers: readonly PcbLayer[]
}

interface QueueEntry {
  state: number
  cost: number
  h: number
}

function comesBefore(a: QueueEntry, b: QueueEntry): boolean {
  return (a.cost + a.h - b.cost - b.h || a.h - b.h || a.state - b.state) < 0
}

class RouteQueue {
  private readonly entries: QueueEntry[] = []

  push(entry: QueueEntry): void {
    const entries = this.entries
    let index = entries.length
    entries.push(entry)
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2)
      if (!comesBefore(entry, entries[parent])) break
      entries[index] = entries[parent]
      index = parent
    }
    entries[index] = entry
  }

  pop(): QueueEntry | undefined {
    const entries = this.entries
    const first = entries[0]
    const last = entries.pop()
    if (!last || entries.length === 0) return first
    let index = 0
    while (index * 2 + 1 < entries.length) {
      let child = index * 2 + 1
      if (child + 1 < entries.length && comesBefore(entries[child + 1], entries[child])) child += 1
      if (!comesBefore(entries[child], last)) break
      entries[index] = entries[child]
      index = child
    }
    entries[index] = last
    return first
  }
}

const ROUTE_LAYERS = ['top', 'bottom'] as const
const MOVES = [
  { dx: 1, dy: 0, axis: 1 },
  { dx: -1, dy: 0, axis: 1 },
  { dx: 0, dy: 1, axis: 2 },
  { dx: 0, dy: -1, axis: 2 },
] as const
const AXIS_COUNT = 3 // no incoming segment, horizontal, vertical

function onBoard(point: Point, width: number, height: number, inset: number): boolean {
  return point.x >= inset && point.y >= inset && point.x <= width - inset && point.y <= height - inset
}

function gridAxis(limit: number, step: number, features: number[], inset: number): number[] {
  const values = new Set([inset, limit - inset])
  for (const value of features) {
    if (value >= inset && value <= limit - inset) values.add(value)
  }
  for (let value = step; value < limit - inset; value += step) {
    if (value >= inset) values.add(value)
  }
  return [...values].sort((a, b) => a - b)
}

/** Search on board-bounded lattice lines and exact terminal and obstacle coordinates. */
function searchBoard(
  pcb: PcbDesign,
  from: RouteTerminal,
  to: RouteTerminal,
  obstacles: CopperObstacle[],
  existingVias: ReadonlyMap<string, PcbVia>,
  settings: RouteSettings,
  allowLayerChanges: boolean,
): RoutePoint[] | null {
  const width = Math.floor(pcb.board.width)
  const height = Math.floor(pcb.board.height)
  const trackAmount = settings.width / 2 + settings.clearance
  const viaAmount = settings.viaPad / 2 + settings.clearance
  // Board fit is about copper extent, not clearance to another net.
  const routeInset = Math.ceil(settings.width / 2)
  if (!onBoard(from.at, width, height, routeInset) || !onBoard(to.at, width, height, routeInset)) return null
  const trackObstacles: Record<PcbLayer, CopperObstacle[]> = { top: [], bottom: [] }
  const viaObstacles: CopperObstacle[] = []
  const xFeatures = [from.at.x, to.at.x]
  const yFeatures = [from.at.y, to.at.y]
  const addBounds = ({ x1, y1, x2, y2 }: RouteRect): void => {
    xFeatures.push(x1, x2)
    yFeatures.push(y1, y2)
  }
  let maxViaAmount = viaAmount
  if (allowLayerChanges) {
    const viaInset = Math.ceil(settings.viaPad / 2)
    xFeatures.push(viaInset, width - viaInset)
    yFeatures.push(viaInset, height - viaInset)
    for (const via of existingVias.values()) {
      xFeatures.push(via.at.x)
      yFeatures.push(via.at.y)
      maxViaAmount = Math.max(maxViaAmount, via.pad / 2 + settings.clearance)
    }
  }
  for (const obstacle of obstacles) {
    if (allowLayerChanges) {
      addBounds(inflate(obstacle.bounds, viaAmount))
      viaObstacles.push({ ...obstacle, bounds: inflate(obstacle.bounds, maxViaAmount) })
    }
    if (obstacle.terminal) continue
    if (!allowLayerChanges && obstacle.layer !== undefined && !from.layers.includes(obstacle.layer)) continue
    const bounds = inflate(obstacle.bounds, trackAmount)
    const indexed = { ...obstacle, bounds }
    addBounds(bounds)
    if (obstacle.layer !== 'bottom') trackObstacles.top.push(indexed)
    if (obstacle.layer !== 'top') trackObstacles.bottom.push(indexed)
  }

  // Keep the regular lattice sparse for large boards while retaining all feature lines.
  const step = settings.grid * Math.max(1, Math.ceil((width / settings.grid + height / settings.grid) / 4096))
  const xs = gridAxis(width, step, xFeatures, routeInset)
  const ys = gridAxis(height, step, yFeatures, routeInset)
  const rowSize = xs.length
  const nodeCount = rowSize * ys.length

  const nodeAt = ({ x, y }: Point): number => ys.indexOf(y) * rowSize + xs.indexOf(x)
  const encode = (node: number, layer: PcbLayer, axis: number): number =>
    (node + ROUTE_LAYERS.indexOf(layer) * nodeCount) * AXIS_COUNT + axis
  const decode = (state: number) => {
    const layerNode = Math.floor(state / AXIS_COUNT)
    const node = layerNode % nodeCount
    const x = node % rowSize
    const y = Math.floor(node / rowSize)
    return { node, x, y, at: { x: xs[x], y: ys[y] }, layer: ROUTE_LAYERS[Math.floor(layerNode / nodeCount)] }
  }

  const startNode = nodeAt(from.at)
  const goalNode = nodeAt(to.at)
  const starts = new Set(from.layers.map((layer) => encode(startNode, layer, 0)))
  const queue = new RouteQueue()
  const best = new Map<number, number>()
  const parents = new Map<number, number>()
  const switchCosts = new Map<number, number>()
  const startEstimate = manhattan(from.at, to.at)
  for (const state of starts) {
    best.set(state, 0)
    queue.push({ state, cost: 0, h: startEstimate })
  }

  let expanded = 0
  for (let entry = queue.pop(); entry; entry = queue.pop()) {
    const { state, cost } = entry
    if (cost !== best.get(state)) continue
    const { at, layer, node, x, y } = decode(state)
    const axis = state % AXIS_COUNT
    if (node === goalNode && to.layers.includes(layer)) {
      const path: RoutePoint[] = []
      for (let cursor: number | undefined = state; cursor !== undefined; cursor = parents.get(cursor)) {
        const { at, layer } = decode(cursor)
        path.push({ at, layer })
      }
      return path.reverse()
    }
    expanded += 1
    if (expanded > settings.maxNodes) return null

    const relax = (next: number, nextCost: number, h: number): void => {
      if (nextCost >= (best.get(next) ?? Infinity)) return
      best.set(next, nextCost)
      parents.set(next, state)
      queue.push({ state: next, cost: nextCost, h })
    }
    for (const move of MOVES) {
      const nextX = xs[x + move.dx]
      const nextY = ys[y + move.dy]
      if (nextX === undefined || nextY === undefined) continue
      const next = { x: nextX, y: nextY }
      if (trackObstacles[layer].some((obstacle) =>
        intersectsBounds(at, next, obstacle.bounds) && obstacle.gap(at, next) < trackAmount)) continue
      const bend = axis !== 0 && axis !== move.axis ? settings.turnCost : 0
      const nextNode = (y + move.dy) * rowSize + x + move.dx
      relax(encode(nextNode, layer, move.axis), cost + manhattan(at, next) + bend, manhattan(next, to.at))
    }

    // Changing straight back at the same point cannot advance the connection.
    if (!allowLayerChanges || (axis === 0 && !starts.has(state))) continue
    let switchCost = switchCosts.get(node)
    if (switchCost === undefined) {
      const existing = existingVias.get(pointKey(at))
      const required = existing ? existing.pad / 2 + settings.clearance : viaAmount
      const blocked = !onBoard(at, width, height, (existing?.pad ?? settings.viaPad) / 2) ||
        viaObstacles.some((obstacle) =>
        !obstacle.viaAllowed &&
        intersectsBounds(at, at, obstacle.bounds) &&
        obstacle.gap(at, at) < required)
      switchCost = blocked ? Infinity : existing ? 0 : settings.viaCost
      switchCosts.set(node, switchCost)
    }
    const otherLayer = layer === 'top' ? 'bottom' : 'top'
    relax(encode(node, otherLayer, 0), cost + switchCost, entry.h)
  }
  return null
}

function appendRoute(
  pcb: PcbDesign,
  path: RoutePoint[],
  existingVias: ReadonlyMap<string, PcbVia>,
  settings: RouteSettings,
  net: string | undefined,
): PcbRouteResult {
  const usedTrackIds = new Set(pcb.tracks.map(({ id }) => id))
  const usedViaPoints = new Set(existingVias.keys())
  const netField = net === undefined ? {} : { net }
  const tracks: PcbTrack[] = []
  const vias: PcbVia[] = []
  let nextId = 1
  let run: PcbTrack | undefined
  for (let index = 1; index < path.length; index += 1) {
    const { at: a, layer } = path[index - 1]
    const { at: b, layer: nextLayer } = path[index]
    if (layer !== nextLayer) {
      run = undefined
      const key = pointKey(a)
      if (!usedViaPoints.has(key)) {
        vias.push({ at: { ...a }, drill: settings.viaDrill, pad: settings.viaPad, from: 'top', to: 'bottom', ...netField })
        usedViaPoints.add(key)
      }
    } else if (run && ((run.a.x === a.x && a.x === b.x) || (run.a.y === a.y && a.y === b.y))) {
      run.b = { ...b }
    } else {
      while (usedTrackIds.has(`t${nextId}`)) nextId += 1
      run = { id: `t${nextId++}`, layer, a: { ...a }, b: { ...b }, width: settings.width, ...netField }
      tracks.push(run)
    }
  }
  if (tracks.length === 0 && vias.length === 0) return { pcb, tracks, vias, failed: false }
  const next = clonePcb(pcb)
  next.tracks.push(...tracks)
  next.vias.push(...vias)
  return { pcb: next, tracks, vias, failed: false }
}

/** Route one pad-to-pad connection and append its tracks and vias. */
export function routePcbConnection(
  pcb: PcbDesign,
  from: PadAddress,
  to: PadAddress,
  options: PcbRouteOptions = {},
): PcbRouteResult {
  const failure = (reason: NonNullable<PcbRouteResult['reason']>): PcbRouteResult =>
    ({ pcb, tracks: [], vias: [], failed: true, reason })
  const pads = listCopperPads(pcb)
  const fromPad = pads.find((pad) => pad.ref === from.ref && pad.id === from.pad)
  const toPad = pads.find((pad) => pad.ref === to.ref && pad.id === to.pad)
  if (!fromPad || !toPad) return failure('unknown-pad')
  const fromLayers = isThroughHole(fromPad) ? ROUTE_LAYERS : [fromPad.layer]
  const toLayers = isThroughHole(toPad) ? ROUTE_LAYERS : [toPad.layer]
  const sharedLayers = fromLayers.filter((layer) =>
    toLayers.includes(layer) && (options.allowVias || options.layer === undefined || options.layer === layer))
  if (samePoint(fromPad.at, toPad.at) && (!options.allowVias || sharedLayers.length > 0)) {
    return failure('same-position')
  }
  if (!options.allowVias && sharedLayers.length === 0) return failure('unreachable')

  const settings = routeSettings(options)
  const net = sameKnownNet(fromPad, toPad.net) ? fromPad.net : undefined
  const obstacles: CopperObstacle[] = []
  for (const pad of pads) {
    const terminal = pad === fromPad || pad === toPad
    // Terminals remain via obstacles even when they share the requested net:
    // a surface-mount pad is not a legal place to begin or end a new via.
    if (terminal || !sameKnownNet(pad, net)) obstacles.push(padObstacle(pad, terminal))
  }
  for (const track of pcb.tracks) {
    if (!sameKnownNet(track, net)) obstacles.push(trackObstacle(track))
  }
  const existingVias = new Map<string, PcbVia>()
  for (const via of pcb.vias) {
    if (sameKnownNet(via, net)) {
      const key = pointKey(via.at)
      const previous = existingVias.get(key)
      if (!previous || previous.pad < via.pad) existingVias.set(key, via)
    } else {
      obstacles.push(circleObstacle(via.at, via.pad / 2))
    }
  }

  const start = { at: fromPad.at, layers: sharedLayers }
  const end = { at: toPad.at, layers: sharedLayers }
  let path = sharedLayers.length > 0 ? searchBoard(pcb, start, end, obstacles, existingVias, settings, false) : null
  if (!path && options.allowVias) {
    path = searchBoard(pcb, { ...start, layers: fromLayers }, { ...end, layers: toLayers }, obstacles, existingVias, settings, true)
  }
  return path ? appendRoute(pcb, path, existingVias, settings, net) : failure('unreachable')
}

interface NetEdge {
  net: string
  pads: readonly ResolvedPad[]
  from: number
  to: number
}

function routeRound(
  pcb: PcbDesign,
  edges: readonly NetEdge[],
  options: PcbRouteAllOptions,
): { summary: PcbRouteAllResult; failures: NetEdge[] } {
  const summary: PcbRouteAllResult = { pcb, tracks: [], vias: [], routed: 0, failed: [] }
  const failures: NetEdge[] = []
  const componentsByNet = new Map<string, number[]>()
  const isConnected = ({ net, pads, from, to }: NetEdge): boolean => {
    let components = componentsByNet.get(net)
    if (!components) {
      components = netPadComponents(summary.pcb, net, pads)
      componentsByNet.set(net, components)
    }
    return components[from] === components[to]
  }

  const unsuccessful: Array<{ edge: NetEdge; failure: PcbRouteAllResult['failed'][number] }> = []
  for (const edge of edges) {
    if (isConnected(edge)) {
      summary.routed += 1
      continue
    }
    const { net, pads, from, to } = edge
    const fromAddress = { ref: pads[from].ref, pad: pads[from].id }
    const toAddress = { ref: pads[to].ref, pad: pads[to].id }
    const result = routePcbConnection(summary.pcb, fromAddress, toAddress, options)
    if (result.failed) {
      const failure = { net, from: fromAddress, to: toAddress, reason: result.reason ?? 'unreachable' }
      if (options.stopOnFailure) {
        return { summary: { pcb, tracks: [], vias: [], routed: 0, failed: [failure] }, failures: [edge] }
      }
      unsuccessful.push({ edge, failure })
      continue
    }
    summary.pcb = result.pcb
    summary.tracks.push(...result.tracks)
    summary.vias.push(...result.vias)
    summary.routed += 1
    componentsByNet.delete(net)
  }

  // Later edges can connect a failed edge's endpoints through another path.
  for (const { edge, failure } of unsuccessful) {
    if (isConnected(edge)) summary.routed += 1
    else {
      failures.push(edge)
      summary.failed.push(failure)
    }
  }
  return { summary, failures }
}

/** Route each known net's spanning edges, accumulating copper in routing order. */
export function routeAllPcb(pcb: PcbDesign, options: PcbRouteAllOptions = {}): PcbRouteAllResult {
  const selected = options.nets === undefined ? undefined : new Set(options.nets)
  const edges: NetEdge[] = []
  for (const [net, pads] of multiPadNets(pcb)) {
    if (selected && !selected.has(net)) continue
    for (const { from, to } of spanningPadEdges(pads)) edges.push({ net, pads, from, to })
  }

  const first = routeRound(pcb, edges, options)
  if (options.stopOnFailure || first.failures.length === 0) return first.summary

  const edgeKey = (edge: NetEdge): string => {
    const from = edge.pads[edge.from]
    const to = edge.pads[edge.to]
    return `${edge.net}\u0000${from.ref}\u0000${from.id}\u0000${to.ref}\u0000${to.id}`
  }
  const failed = new Set(first.failures)
  const failedFirst = first.failures
  const orders: NetEdge[][] = [
    [...failedFirst, ...edges.filter((edge) => !failed.has(edge))],
    [...failedFirst].reverse().concat(edges.filter((edge) => !failed.has(edge))),
    [...edges].sort((a, b) => {
      const left = edgeKey(a)
      const right = edgeKey(b)
      return left === right ? 0 : left < right ? -1 : 1
    }),
  ]
  const seenOrders = new Set<string>()
  const candidates: PcbRouteAllResult[] = [first.summary]
  const cost = (result: PcbRouteAllResult): number =>
    result.tracks.reduce((sum, track) => sum + manhattan(track.a, track.b), 0) +
    result.vias.length * routeSettings(options).viaCost
  const better = (a: PcbRouteAllResult, b: PcbRouteAllResult): boolean =>
    a.routed > b.routed || (a.routed === b.routed && cost(a) < cost(b))
  for (const order of orders) {
    const key = order.map(edgeKey).join('|')
    if (seenOrders.has(key) || order.every((edge, index) => edge === edges[index])) continue
    seenOrders.add(key)
    // Keep retries bounded and always route from the original board so each
    // ordering is an independent, reproducible attempt.
    candidates.push(routeRound(pcb, order, options).summary)
  }
  let best = candidates[0]
  for (const candidate of candidates.slice(1)) if (better(candidate, best)) best = candidate
  return best
}
