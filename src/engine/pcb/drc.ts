/**
 * Design rule check for the PCB document.
 *
 * Pads and tracks may carry an optional net name. Where both copper items
 * declare the same net they are one electrical node, so clearance and short
 * rules between them are skipped. When either net is unknown the check stays
 * conservative: ownership is never guessed, and the geometry decides. Two
 * tracks that meet at a shared endpoint are still treated as one continuous
 * route.
 *
 * @module protean/engine/pcb/drc
 */

import { samePoint, type Point } from '../geometry.ts'
import { compareNatural } from '../util.ts'
import {
  listPads,
  validatePcb,
  type PcbDesign,
  type PcbTrack,
  type PcbVia,
  type ResolvedPad,
} from './document.ts'
import {
  pointInCircle,
  pointInRectangle,
  pointOnSegment,
  pointRectangleDistance,
  rectAround,
  segmentCircleDistance,
  segmentDistance,
  segmentRectangleDistance,
} from './geometry.ts'

export type PcbSeverity = 'error' | 'warning' | 'info'

/** Limits the design rule check enforces, all in ticks. */
export interface PcbRules {
  /** Minimum copper edge to copper edge clearance. */
  minClearance: number
  /** Minimum finished drill diameter. */
  minDrill: number
  /** Minimum track width. */
  minWidth: number
}

/**
 * Real-world defaults, in ticks: 20 mil copper clearance, 30 mil drill and
 * 20 mil track width. They are deliberately small: a 0603 or DIP land pattern
 * has only a few ticks between its own pads, so a larger clearance would make
 * every imported footprint violate its own board.
 */
export const DEFAULT_PCB_RULES: Readonly<PcbRules> = Object.freeze({
  minClearance: 2,
  minDrill: 3,
  minWidth: 2,
})

/** One finding. */
export interface PcbIssue {
  /** Stable rule id, usable in a suppression list later. */
  rule: string
  severity: PcbSeverity
  message: string
  at?: Point
  /** Footprint reference designator, for pad findings. */
  ref?: string
  /** Footprint pad id, for pad findings. */
  pad?: string
  /** Track id, for track findings. */
  track?: string
}

export interface PcbCheckResult {
  issues: PcbIssue[]
  summary: {
    errors: number
    warnings: number
    infos: number
    footprints: number
    pads: number
    tracks: number
    vias: number
  }
  /** True when there is at least one error. */
  ok: boolean
}

/** The rules this check can report, for documentation and tool output. */
export const PCB_RULE_CATALOG: ReadonlyArray<{
  rule: string
  severity: PcbSeverity
  title: string
}> = Object.freeze([
  { rule: 'invalid-pcb', severity: 'error', title: 'The document is structurally invalid' },
  { rule: 'pad-short', severity: 'error', title: 'Pads sharing a layer touch without a shared known net' },
  { rule: 'pad-clearance', severity: 'error', title: 'Pads sharing a layer violate copper clearance' },
  { rule: 'pad-off-board', severity: 'error', title: 'A pad leaves the board outline' },
  {
    rule: 'track-clearance',
    severity: 'error',
    title:
      'Two tracks on one layer are closer than the clearance limit, unless they share a known net',
  },
  {
    rule: 'track-pad-clearance',
    severity: 'error',
    title: 'A track passes too close to a pad on its layer, unless they share a known net',
  },
  {
    rule: 'track-short',
    severity: 'error',
    title: 'Two tracks on one layer touch or overlap, unless they share a known net',
  },
  { rule: 'track-off-board', severity: 'error', title: 'A track leaves the board outline' },
  {
    rule: 'via-drill-too-small',
    severity: 'error',
    title: 'A via drill is below the minimum diameter',
  },
  { rule: 'via-off-board', severity: 'error', title: 'A via leaves the board outline' },
  {
    rule: 'via-clearance',
    severity: 'error',
    title: 'Two vias are closer than the clearance limit, unless they share a known net',
  },
  {
    rule: 'via-track-clearance',
    severity: 'error',
    title: 'A track passes too close to a via, unless they share a known net',
  },
  {
    rule: 'via-pad-clearance',
    severity: 'error',
    title: 'A via passes too close to a pad, unless they share a known net',
  },
  {
    rule: 'pad-drill-too-small',
    severity: 'error',
    title: 'A pad drill is below the minimum diameter',
  },
  {
    rule: 'track-width-too-small',
    severity: 'error',
    title: 'A track is narrower than the minimum width',
  },
  { rule: 'track-dangling', severity: 'warning', title: 'A track end connects to nothing' },
])

/**
 * Run the design rule check.
 *
 * @param pcb the document to check
 * @param rules overrides for the clearance, drill and width limits
 */
export function checkPcb(pcb: PcbDesign, rules: Partial<PcbRules> = {}): PcbCheckResult {
  const limits = resolveRules(rules)
  const issues: PcbIssue[] = []

  const validation = validatePcb(pcb)
  if (!validation.ok) {
    for (const problem of validation.problems) {
      issues.push({
        rule: 'invalid-pcb',
        severity: 'error',
        message: `${problem.path}: ${problem.message}`,
      })
    }
    return finish(issues, pcb, 0)
  }

  const pads = listPads(pcb)

  for (const pad of pads) {
    const height = pad.shape === 'circle' ? pad.size.w : pad.size.h
    if (!onBoard(pad.at, pcb, pad.size.w / 2, height / 2)) {
      issues.push({
        rule: 'pad-off-board',
        severity: 'error',
        message: `pad ${pad.ref}.${pad.id} leaves the ${pcb.board.width} by ${pcb.board.height} tick board`,
        at: pad.at,
        ref: pad.ref,
        pad: pad.id,
      })
    }
    if (pad.drill === undefined) continue
    if (pad.drill >= limits.minDrill) continue
    issues.push({
      rule: 'pad-drill-too-small',
      severity: 'error',
      message: `pad ${pad.ref}.${pad.id} has a ${formatTicks(pad.drill)} drill, below the ${formatTicks(limits.minDrill)} minimum`,
      at: pad.at,
      ref: pad.ref,
      pad: pad.id,
    })
  }

  for (let i = 0; i < pads.length; i += 1) {
    const first = pads[i]
    for (let j = i + 1; j < pads.length; j += 1) {
      const second = pads[j]
      if (first.layer !== second.layer && !first.throughHole && !second.throughHole) continue
      if (sameKnownNet(first, second)) continue
      const gap = padPairGap(first, second)
      if (gap > 0 && gap >= limits.minClearance) continue
      const names = `pads ${first.ref}.${first.id} and ${second.ref}.${second.id}`
      issues.push({
        rule: gap <= 0 ? 'pad-short' : 'pad-clearance',
        severity: 'error',
        message: gap <= 0
          ? `${names} touch or overlap`
          : `${names} are ${formatTicks(gap)} apart, below the ${formatTicks(limits.minClearance)} minimum`,
        at: first.at,
        ref: first.ref,
        pad: first.id,
      })
    }
  }

  for (const track of pcb.tracks) {
    if (track.width < limits.minWidth) {
      issues.push({
        rule: 'track-width-too-small',
        severity: 'error',
        message: `track ${track.id} is ${formatTicks(track.width)} wide, below the ${formatTicks(limits.minWidth)} minimum`,
        at: track.a,
        track: track.id,
      })
    }
    const outside = [track.a, track.b].find((point) => !onBoard(point, pcb, track.width / 2))
    if (outside) {
      issues.push({
        rule: 'track-off-board',
        severity: 'error',
        message: `track ${track.id} leaves the ${pcb.board.width} by ${pcb.board.height} tick board at ${outside.x},${outside.y}`,
        at: outside,
        track: track.id,
      })
    }
  }

  for (const via of pcb.vias) {
    if (via.drill < limits.minDrill) {
      issues.push({
        rule: 'via-drill-too-small',
        severity: 'error',
        message: `via at ${via.at.x},${via.at.y} has a ${formatTicks(via.drill)} drill, below the ${formatTicks(limits.minDrill)} minimum`,
        at: via.at,
      })
    }
    if (!onBoard(via.at, pcb, via.pad / 2)) {
      issues.push({
        rule: 'via-off-board',
        severity: 'error',
        message: `via at ${via.at.x},${via.at.y} leaves the ${pcb.board.width} by ${pcb.board.height} tick board`,
        at: via.at,
      })
    }
  }

  for (let i = 0; i < pcb.vias.length; i += 1) {
    const first = pcb.vias[i] as PcbVia
    for (let j = i + 1; j < pcb.vias.length; j += 1) {
      const second = pcb.vias[j] as PcbVia
      if (sameKnownNet(first, second)) continue
      const gap = Math.hypot(first.at.x - second.at.x, first.at.y - second.at.y) - (first.pad + second.pad) / 2
      if (gap < limits.minClearance) {
        issues.push({
          rule: 'via-clearance',
          severity: 'error',
          message: `vias at ${first.at.x},${first.at.y} and ${second.at.x},${second.at.y} are ${formatTicks(gap)} apart, below the ${formatTicks(limits.minClearance)} minimum`,
          at: first.at,
        })
      }
    }
  }

  for (const via of pcb.vias) {
    for (const track of pcb.tracks) {
      if (sameKnownNet(via, track)) continue
      // A track end inside the via pad has reached a connection target, so it
      // is not copper passing by. The exemption only holds when the two items
      // do not name conflicting nets: two known, different nets touching is a
      // short no matter where the copper meets.
      if (
        !knownNetConflict(via, track) &&
        (pointInCircle(track.a, via.at, via.pad / 2) || pointInCircle(track.b, via.at, via.pad / 2))
      ) {
        continue
      }
      const gap = segmentCircleDistance(track.a, track.b, via.at, via.pad / 2) - track.width / 2
      if (gap < limits.minClearance) {
        issues.push({
          rule: 'via-track-clearance',
          severity: 'error',
          message: `track ${track.id} is ${formatTicks(gap)} from via at ${via.at.x},${via.at.y}, below the ${formatTicks(limits.minClearance)} minimum`,
          at: via.at,
          track: track.id,
        })
      }
    }
    for (const pad of pads) {
      if (sameKnownNet(via, pad)) continue
      const gap = circlePadGap(via.at, via.pad / 2, pad)
      if (gap < limits.minClearance) {
        issues.push({
          rule: 'via-pad-clearance',
          severity: 'error',
          message: `via at ${via.at.x},${via.at.y} is ${formatTicks(gap)} from pad ${pad.ref}.${pad.id}, below the ${formatTicks(limits.minClearance)} minimum`,
          at: via.at,
          ref: pad.ref,
          pad: pad.id,
        })
      }
    }
  }

  // Clearance is measured copper edge to copper edge: the centreline distance
  // is reduced by the two half widths, so wide tracks need more separation.
  for (let i = 0; i < pcb.tracks.length; i += 1) {
    const first = pcb.tracks[i]
    for (let j = i + 1; j < pcb.tracks.length; j += 1) {
      const second = pcb.tracks[j]
      if (first.layer !== second.layer) continue
      // Two tracks that declare the same net are one electrical node, so their
      // copper may join or run close. A missing net keeps the conservative
      // checks below: unknown ownership is never treated as same-net.
      if (sameKnownNet(first, second)) continue
      const gap = trackCopperGap(first, second)
      if (gap <= 0) {
        // A joint is only a route corner when neither track claims a net, as
        // in an anonymous sketch. Two different nets or one declared net plus
        // one unknown cannot be proven to be one node, so they short instead.
        if (
          first.net === undefined &&
          second.net === undefined &&
          isSharedEndpointJoint(first, second)
        ) {
          continue
        }
        issues.push({
          rule: 'track-short',
          severity: 'error',
          message: `tracks ${first.id} and ${second.id} touch on layer ${first.layer} (copper clearance ${formatTicks(gap)})`,
          at: first.a,
          track: first.id,
        })
      } else if (gap < limits.minClearance) {
        issues.push({
          rule: 'track-clearance',
          severity: 'error',
          message: `tracks ${first.id} and ${second.id} are ${formatTicks(gap)} apart on layer ${first.layer}, below the ${formatTicks(limits.minClearance)} minimum`,
          at: first.a,
          track: first.id,
        })
      }
    }
  }

  for (const track of pcb.tracks) {
    for (const pad of pads) {
      // Through-hole pads have copper on both layers, so a track on either
      // layer can pass too close to them; a surface-mount pad only exists on
      // the layer it declares.
      if (pad.layer !== track.layer && pad.throughHole !== true) continue
      // A track that declares the pad's net has reached a connection target
      // rather than passing copper; the unknown-net case stays conservative.
      if (sameKnownNet(track, pad)) continue
      // A track that terminates inside a pad has reached its connection
      // target; clearance is about copper passing by, not copper joining.
      // Two known, different nets are the exception: the copper has joined
      // the wrong net, which is exactly what the rule exists to report.
      if (
        !knownNetConflict(track, pad) &&
        (padContainsPoint(pad, track.a) || padContainsPoint(pad, track.b))
      ) {
        continue
      }
      const gap = padCopperGap(track, pad)
      if (gap < limits.minClearance) {
        issues.push({
          rule: 'track-pad-clearance',
          severity: 'error',
          message: `track ${track.id} is ${formatTicks(gap)} from pad ${pad.ref}.${pad.id} on layer ${track.layer}, below the ${formatTicks(limits.minClearance)} minimum`,
          at: pad.at,
          track: track.id,
          ref: pad.ref,
          pad: pad.id,
        })
      }
    }
  }

  for (const track of pcb.tracks) {
    const ends: Array<[string, Point]> = [
      ['a', track.a],
      ['b', track.b],
    ]
    for (const [name, point] of ends) {
      const degree = 1 + connectionCount(pcb, pads, track, point)
      if (degree < 2) {
        issues.push({
          rule: 'track-dangling',
          severity: 'warning',
          message: `track ${track.id} ${name} end at ${point.x},${point.y} on layer ${track.layer} has connection degree ${degree}`,
          at: point,
          track: track.id,
        })
      }
    }
  }

  return finish(issues, pcb, pads.length)
}

function resolveRules(rules: Partial<PcbRules>): PcbRules {
  const pick = (value: number | undefined, fallback: number): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
  return {
    minClearance: pick(rules.minClearance, DEFAULT_PCB_RULES.minClearance),
    minDrill: pick(rules.minDrill, DEFAULT_PCB_RULES.minDrill),
    minWidth: pick(rules.minWidth, DEFAULT_PCB_RULES.minWidth),
  }
}

/** True when both copper items declare the same, known net. */
function sameKnownNet(first: { net?: string }, second: { net?: string }): boolean {
  return first.net !== undefined && second.net !== undefined && first.net === second.net
}

/**
 * True when both copper items declare a net and the two nets differ.
 *
 * This is the one case where a geometric connection cannot be an intended
 * connection: the author said the copper belongs to two different nets.
 */
function knownNetConflict(first: { net?: string }, second: { net?: string }): boolean {
  return first.net !== undefined && second.net !== undefined && first.net !== second.net
}

/** Edge to edge distance between two track segments' copper. */
function trackCopperGap(first: PcbTrack, second: PcbTrack): number {
  const centreline = segmentDistance(first.a, first.b, second.a, second.b)
  return centreline - (first.width + second.width) / 2
}

/** Edge to edge distance between a track's copper and a pad's copper. */
function padCopperGap(track: PcbTrack, pad: ResolvedPad): number {
  const halfWidth = track.width / 2
  if (pad.shape === 'circle') {
    return segmentCircleDistance(track.a, track.b, pad.at, pad.size.w / 2) - halfWidth
  }
  const rect = rectAround(pad.at, pad.size.w, pad.size.h)
  return segmentRectangleDistance(track.a, track.b, rect) - halfWidth
}

function circlePadGap(at: Point, radius: number, pad: ResolvedPad): number {
  if (pad.shape === 'circle') {
    return Math.hypot(at.x - pad.at.x, at.y - pad.at.y) - radius - pad.size.w / 2
  }
  return pointRectangleDistance(at, rectAround(pad.at, pad.size.w, pad.size.h)) - radius
}

function padPairGap(a: ResolvedPad, b: ResolvedPad): number {
  if (a.shape === 'circle') return circlePadGap(a.at, a.size.w / 2, b)
  if (b.shape === 'circle') return circlePadGap(b.at, b.size.w / 2, a)
  return Math.hypot(
    Math.max(0, Math.abs(a.at.x - b.at.x) - (a.size.w + b.size.w) / 2),
    Math.max(0, Math.abs(a.at.y - b.at.y) - (a.size.h + b.size.h) / 2),
  )
}

function padContainsPoint(pad: ResolvedPad, point: Point): boolean {
  if (pad.shape === 'circle') return pointInCircle(point, pad.at, pad.size.w / 2)
  return pointInRectangle(point, rectAround(pad.at, pad.size.w, pad.size.h))
}

/**
 * True when the two tracks only meet at one shared endpoint and neither runs
 * back over the other, which is what a continuous route joint looks like.
 */
function isSharedEndpointJoint(first: PcbTrack, second: PcbTrack): boolean {
  const shared = endpointsOf(first).filter((point) =>
    endpointsOf(second).some((other) => samePoint(point, other)),
  )
  if (shared.length !== 1) return false
  const joint = shared[0] as Point
  const freeFirst = endpointsOf(first).find((point) => !samePoint(point, joint))
  const freeSecond = endpointsOf(second).find((point) => !samePoint(point, joint))
  if (!freeFirst || !freeSecond) return false
  return (
    !pointOnSegment(freeFirst, second.a, second.b) &&
    !pointOnSegment(freeSecond, first.a, first.b)
  )
}

function endpointsOf(track: PcbTrack): Point[] {
  return [track.a, track.b]
}

/**
 * Count the copper items other than the track itself that reach `point` on the
 * track's layer. Vias reach both layers, so they always connect.
 */
function connectionCount(
  pcb: PcbDesign,
  pads: ResolvedPad[],
  track: PcbTrack,
  point: Point,
): number {
  let count = 0
  for (const other of pcb.tracks) {
    if (other === track) continue
    if (other.layer !== track.layer) continue
    if (pointOnSegment(point, other.a, other.b)) count += 1
  }
  for (const pad of pads) {
    // A through-hole pad is reachable from both layers, so its copper owner
    // connects a track end on either one.
    if (pad.layer !== track.layer && pad.throughHole !== true) continue
    if (padContainsPoint(pad, point)) count += 1
  }
  for (const via of pcb.vias) {
    if (pointInCircle(point, via.at, via.pad / 2)) count += 1
  }
  return count
}

/** Copper may touch the outline, but its full extent must fit. */
function onBoard(point: Point, pcb: PcbDesign, halfWidth: number, halfHeight = halfWidth): boolean {
  const { width, height } = pcb.board
  return point.x >= halfWidth && point.y >= halfHeight &&
    point.x <= width - halfWidth && point.y <= height - halfHeight
}

function formatTicks(value: number): string {
  const trimmed = Math.round(value * 100) / 100
  return `${trimmed} tick${trimmed === 1 ? '' : 's'}`
}

function count(value: unknown): number {
  return Array.isArray(value) ? value.length : 0
}

function finish(issues: PcbIssue[], pcb: PcbDesign, padCount: number): PcbCheckResult {
  const rank: Record<PcbSeverity, number> = { error: 0, warning: 1, info: 2 }
  issues.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0) ||
      compareNatural(a.track ?? '', b.track ?? '') ||
      compareNatural(a.ref ?? '', b.ref ?? '') ||
      (a.at?.x ?? 0) - (b.at?.x ?? 0) ||
      (a.at?.y ?? 0) - (b.at?.y ?? 0),
  )
  const errors = issues.filter((issue) => issue.severity === 'error').length
  const warnings = issues.filter((issue) => issue.severity === 'warning').length
  const infos = issues.filter((issue) => issue.severity === 'info').length
  return {
    issues,
    summary: {
      errors,
      warnings,
      infos,
      footprints: count(pcb.footprints),
      pads: padCount,
      tracks: count(pcb.tracks),
      vias: count(pcb.vias),
    },
    ok: errors === 0,
  }
}
