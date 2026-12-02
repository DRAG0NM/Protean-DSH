/**
 * Advisory design review.
 *
 * The electrical rules check in `erc.ts` is the hard gate: it decides whether a
 * sheet is *wrong*. The heuristics here answer the softer question an engineer
 * asks while reading one — is the IC decoupled, does the LED have a current
 * limiter, is that input floating, will a reader understand this net. A review
 * finding is advice, never a verdict, so a reviewed design can carry warnings
 * and still be valid.
 *
 * Nothing here guesses at intent beyond what the document says. An IC pin that
 * is not on any net may be deliberately unused, which is why that case is
 * `info` and worded as a question, not as a defect.
 *
 * Every rule is a pure function of the document: the same design produces the
 * same findings, in the same order, as plain JSON members. None of the rules
 * repeats a rule already enforced by `checkDesign`.
 *
 * @module protean/engine/analysis/review
 */

import type { Design, DesignPart } from '../design.ts'
import type { Point } from '../geometry.ts'
import { deriveNetlist, type Net, type Netlist } from '../nets.ts'
import { getSymbol, type SymbolDefinition, type SymbolPin } from '../symbols.ts'
import { compareNatural } from '../util.ts'

/** How loud a review finding is. Advisory findings never carry `error`. */
export type ReviewSeverity = 'warning' | 'info'

/** Stable rule ids reported by {@link reviewDesign}. */
export type ReviewRule =
  | 'ic-without-decoupling'
  | 'led-without-series-resistor'
  | 'floating-input'
  | 'unused-ic-pin'
  | 'net-without-label'
  | 'part-without-value'

/** One piece of review advice. */
export interface ReviewFinding {
  rule: ReviewRule
  severity: ReviewSeverity
  message: string
  /** Reference designators the finding concerns, sorted for determinism. */
  refs: string[]
  /** Where to look on the sheet, when the finding has a location. */
  at?: Point
}

/** Counts and context for the findings of one review. */
export interface ReviewSummary {
  total: number
  warnings: number
  infos: number
  /** Findings per rule, sorted by rule id; rules with no finding are omitted. */
  byRule: Array<{ rule: ReviewRule; count: number }>
  parts: number
  nets: number
}

export interface DesignReview {
  findings: ReviewFinding[]
  summary: ReviewSummary
}

export interface ReviewOptions {
  /** Reuse an already derived netlist instead of deriving one. */
  netlist?: Netlist
  /** Include `info` findings; warnings are always included. Defaults to `true`. */
  includeInfo?: boolean
  /**
   * Maximum Manhattan distance, in ticks, between an IC supply pin and the
   * decoupling capacitor pin on the same net. Defaults to
   * {@link DEFAULT_DECOUPLING_RADIUS}.
   */
  decouplingRadius?: number
}

/** Default reach of the decoupling heuristic: 3 inches of schematic distance. */
export const DEFAULT_DECOUPLING_RADIUS = 300

export interface ReviewRuleInfo {
  rule: ReviewRule
  severity: ReviewSeverity
  title: string
}

/** The rules this review can report, for documentation and tool output. */
export const REVIEW_RULES: ReadonlyArray<ReviewRuleInfo> = Object.freeze([
  {
    rule: 'ic-without-decoupling',
    severity: 'warning',
    title: 'An IC supply pin has no nearby decoupling capacitor',
  },
  {
    rule: 'led-without-series-resistor',
    severity: 'warning',
    title: 'An LED has no series current-limiting resistor',
  },
  {
    rule: 'floating-input',
    severity: 'warning',
    title: 'An input pin is the only pin on its net',
  },
  {
    rule: 'unused-ic-pin',
    severity: 'info',
    title: 'An IC signal pin is left unconnected',
  },
  {
    rule: 'net-without-label',
    severity: 'info',
    title: 'A multi-pin net has no label',
  },
  {
    rule: 'part-without-value',
    severity: 'info',
    title: 'A purchasable part has no value',
  },
])

const CAPACITOR_PREFIX = 'C'
const RESISTOR_PREFIX = 'R'
const LED_SYMBOL = 'LED'
const SEVERITY_RANK: Record<ReviewSeverity, number> = { warning: 0, info: 1 }

/** A placed part together with the symbol it resolved to. */
interface PlacedPart {
  part: DesignPart
  symbol: SymbolDefinition
}

/** A pin resolved to the net it landed on; `null` when it is on no net at all. */
interface PinOnNet {
  at: Point
  net: Net | null
}

interface ReviewContext {
  netlist: Netlist
  pinOnNet: ReadonlyMap<string, PinOnNet>
  placed: PlacedPart[]
  radius: number
  findings: ReviewFinding[]
}

function pinKey(ref: string, pin: string): string {
  return `${ref}\u0000${pin}`
}

/** Manhattan distance on the tick grid. */
function manhattan(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

/**
 * An integrated circuit is a `U`-prefixed symbol or any symbol that carries a
 * logic or analog pin role. Passive two-terminal parts and power flags are not
 * ICs, so the IC rules stay quiet on them.
 */
function isIntegratedCircuit(symbol: SymbolDefinition): boolean {
  if (symbol.prefix === 'U') return true
  return symbol.pins.some(
    (pin) => pin.kind === 'input' || pin.kind === 'output' || pin.kind === 'bidir',
  )
}

/** The anode and cathode pins of an LED, when the symbol names them. */
function ledTerminals(symbol: SymbolDefinition): { anode: SymbolPin; cathode: SymbolPin } | null {
  const anode = symbol.pins.find((pin) => pin.name.toUpperCase() === 'A')
  const cathode = symbol.pins.find((pin) => pin.name.toUpperCase() === 'K')
  if (!anode || !cathode) return null
  return { anode, cathode }
}

/**
 * Index every pin of the netlist by `ref\0pin`. The netlist's net *names* are
 * not unique — two unconnected islands can each carry a `PWR_VCC` flag — so
 * membership is looked up per pin instead of per name.
 */
function buildPinIndex(netlist: Netlist): Map<string, PinOnNet> {
  const index = new Map<string, PinOnNet>()
  for (const pin of netlist.pins) {
    index.set(pinKey(pin.ref, pin.pin), { at: pin.at, net: null })
  }
  for (const net of netlist.nets) {
    for (const pin of net.pins) {
      const entry = index.get(pinKey(pin.ref, pin.pin))
      if (entry) entry.net = net
    }
  }
  return index
}

/**
 * True when some capacitor bridges the supply net within `radius` of the supply
 * pin: one pin on the supply net and another pin on a different net. A cap with
 * one pin open, or with both pins shorted to the same net, decouples nothing.
 */
function hasNearbyDecouplingCapacitor(
  supplyNet: Net,
  supplyPinAt: Point,
  capacitors: PlacedPart[],
  pinOnNet: ReadonlyMap<string, PinOnNet>,
  radius: number,
): boolean {
  for (const capacitor of capacitors) {
    const touches: Array<{ net: Net; at: Point }> = []
    for (const pinDef of capacitor.symbol.pins) {
      const resolved = pinOnNet.get(pinKey(capacitor.part.ref, pinDef.id))
      if (!resolved?.net) continue
      touches.push({ net: resolved.net, at: resolved.at })
    }
    if (new Set(touches.map((touch) => touch.net)).size < 2) continue
    for (const touch of touches) {
      if (touch.net === supplyNet && manhattan(touch.at, supplyPinAt) <= radius) return true
    }
  }
  return false
}

/**
 * True when a resistor sits in series with one of the LED terminals: one pin on
 * that terminal's net, the other on a third net. A resistor across the LED (both
 * pins on the two terminal nets) is a shunt, not a current limiter.
 */
function resistorBridges(
  resistor: PlacedPart,
  terminalNet: Net,
  otherTerminalNet: Net,
  pinOnNet: ReadonlyMap<string, PinOnNet>,
): boolean {
  const pins = resistor.symbol.pins
  if (pins.length !== 2) return false
  const first = pinOnNet.get(pinKey(resistor.part.ref, pins[0].id))
  const second = pinOnNet.get(pinKey(resistor.part.ref, pins[1].id))
  const firstNet = first?.net ?? null
  const secondNet = second?.net ?? null
  if (!firstNet || !secondNet) return false
  const bridges = (from: Net, to: Net): boolean =>
    from === terminalNet && to !== terminalNet && to !== otherTerminalNet
  return bridges(firstNet, secondNet) || bridges(secondNet, firstNet)
}

function reviewDecoupling(context: ReviewContext): void {
  const capacitors = context.placed.filter(
    (entry) => entry.symbol.prefix === CAPACITOR_PREFIX,
  )
  for (const { part, symbol } of context.placed) {
    if (!isIntegratedCircuit(symbol)) continue
    for (const pinDef of symbol.pins) {
      if (pinDef.kind !== 'power') continue
      const pin = context.pinOnNet.get(pinKey(part.ref, pinDef.id))
      const net = pin?.net ?? null
      // A supply pin on no net is the electrical rules check's business; a
      // second finding about its missing capacitor would only be noise.
      if (!net) continue
      if (hasNearbyDecouplingCapacitor(net, pin?.at ?? part.at, capacitors, context.pinOnNet, context.radius)) {
        continue
      }
      context.findings.push({
        rule: 'ic-without-decoupling',
        severity: 'warning',
        message: `${part.ref} pin ${pinDef.id} (${pinDef.name}) on net ${net.name} has no decoupling capacitor within ${context.radius} ticks`,
        refs: [part.ref],
        at: pin?.at ?? part.at,
      })
    }
  }
}

function reviewLedSeries(context: ReviewContext): void {
  const resistors = context.placed.filter((entry) => entry.symbol.prefix === RESISTOR_PREFIX)
  for (const { part, symbol } of context.placed) {
    if (symbol.name !== LED_SYMBOL) continue
    const terminals = ledTerminals(symbol)
    if (!terminals) continue
    const anode = context.pinOnNet.get(pinKey(part.ref, terminals.anode.id))
    const cathode = context.pinOnNet.get(pinKey(part.ref, terminals.cathode.id))
    const anodeNet = anode?.net ?? null
    const cathodeNet = cathode?.net ?? null
    // An unconnected LED terminal is an electrical rules error, not a review
    // point: there is nothing to reason about on that side of the device.
    if (!anodeNet || !cathodeNet) continue
    const limited = (terminalNet: Net, otherTerminalNet: Net): boolean =>
      resistors.some((resistor) =>
        resistorBridges(resistor, terminalNet, otherTerminalNet, context.pinOnNet),
      )
    if (limited(anodeNet, cathodeNet) || limited(cathodeNet, anodeNet)) continue
    context.findings.push({
      rule: 'led-without-series-resistor',
      severity: 'warning',
      message: `${part.ref} has no series resistor: its anode sits on ${anodeNet.name} and its cathode on ${cathodeNet.name}, so nothing limits the current`,
      refs: [part.ref],
      at: part.at,
    })
  }
}

function reviewFloatingInputs(context: ReviewContext): void {
  for (const { part, symbol } of context.placed) {
    if (!isIntegratedCircuit(symbol)) continue
    for (const pinDef of symbol.pins) {
      if (pinDef.kind !== 'input') continue
      const pin = context.pinOnNet.get(pinKey(part.ref, pinDef.id))
      const net = pin?.net ?? null
      // A pin that reaches no net at all is reported by `unused-ic-pin`.
      if (!net) continue
      if (net.pins.length >= 2) continue
      context.findings.push({
        rule: 'floating-input',
        severity: 'warning',
        message: `${part.ref} pin ${pinDef.id} (${pinDef.name}) is a floating input: net ${net.name} reaches only this pin`,
        refs: [part.ref],
        at: pin?.at ?? part.at,
      })
    }
  }
}

function reviewUnusedPins(context: ReviewContext): void {
  for (const { part, symbol } of context.placed) {
    if (!isIntegratedCircuit(symbol)) continue
    for (const pinDef of symbol.pins) {
      if (pinDef.kind !== 'input' && pinDef.kind !== 'output') continue
      const pin = context.pinOnNet.get(pinKey(part.ref, pinDef.id))
      if (!pin || pin.net !== null) continue
      context.findings.push({
        rule: 'unused-ic-pin',
        severity: 'info',
        message: `${part.ref} pin ${pinDef.id} (${pinDef.name}) is unused; tie it off or confirm it is intentionally open`,
        refs: [part.ref],
        at: pin.at,
      })
    }
  }
}

function reviewUnlabeledNets(context: ReviewContext): void {
  for (const net of context.netlist.nets) {
    if (net.pins.length < 3) continue
    if (net.labels.length > 0) continue
    if (net.power !== null) continue
    const refs = [...new Set(net.pins.map((pin) => pin.ref))].sort(compareNatural)
    context.findings.push({
      rule: 'net-without-label',
      severity: 'info',
      message: `net ${net.name} joins ${net.pins.length} pins (${refs.join(', ')}) but has no label`,
      refs,
      at: net.anchor,
    })
  }
}

function reviewMissingValues(context: ReviewContext): void {
  for (const { part, symbol } of context.placed) {
    // Power flags and other non-purchasable symbols have no value to show.
    if (symbol.excludeFromBom) continue
    if (String(part.value ?? '').trim() !== '') continue
    context.findings.push({
      rule: 'part-without-value',
      severity: 'info',
      message: `${part.ref} (${symbol.title}) has no value`,
      refs: [part.ref],
      at: part.at,
    })
  }
}

function compareFindings(a: ReviewFinding, b: ReviewFinding): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    compareNatural(a.rule, b.rule) ||
    compareNatural(a.refs[0] ?? '', b.refs[0] ?? '') ||
    (a.at?.y ?? 0) - (b.at?.y ?? 0) ||
    (a.at?.x ?? 0) - (b.at?.x ?? 0) ||
    compareNatural(a.message, b.message)
  )
}

function summarize(context: ReviewContext, findings: ReviewFinding[]): ReviewSummary {
  const counts = new Map<ReviewRule, number>()
  let warnings = 0
  let infos = 0
  for (const finding of findings) {
    counts.set(finding.rule, (counts.get(finding.rule) ?? 0) + 1)
    if (finding.severity === 'warning') warnings += 1
    else infos += 1
  }
  const byRule = [...counts.entries()]
    .map(([rule, count]) => ({ rule, count }))
    .sort((a, b) => compareNatural(a.rule, b.rule))
  return {
    total: findings.length,
    warnings,
    infos,
    byRule,
    parts: context.placed.length,
    nets: context.netlist.nets.length,
  }
}

function normalizeRadius(radius: number | undefined): number {
  if (radius === undefined) return DEFAULT_DECOUPLING_RADIUS
  const value = Number(radius)
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `decouplingRadius must be a non-negative number of ticks, got ${String(radius)}`,
    )
  }
  return value
}

/**
 * Review a design for the things an engineer would comment on.
 *
 * @param design the document to review
 * @param options `includeInfo`, a custom `decouplingRadius`, or a pre-derived
 *   netlist
 * @returns findings, warnings first, and a summary of them
 * @throws when the document references an unknown symbol
 */
export function reviewDesign(design: Design, options: ReviewOptions = {}): DesignReview {
  const netlist = options.netlist ?? deriveNetlist(design)
  const context: ReviewContext = {
    netlist,
    pinOnNet: buildPinIndex(netlist),
    placed: design.parts.map((part) => ({ part, symbol: getSymbol(part.symbol) })),
    radius: normalizeRadius(options.decouplingRadius),
    findings: [],
  }
  reviewDecoupling(context)
  reviewLedSeries(context)
  reviewFloatingInputs(context)
  reviewUnusedPins(context)
  reviewUnlabeledNets(context)
  reviewMissingValues(context)

  const kept =
    options.includeInfo === false
      ? context.findings.filter((finding) => finding.severity !== 'info')
      : [...context.findings]
  kept.sort(compareFindings)
  return { findings: kept, summary: summarize(context, kept) }
}
