# Design

This document records the decisions behind Protean, and the ones that look odd
until you know what they are protecting.

## The problem

A schematic editor is a GUI program that happens to store a circuit. An agent
cannot open a GUI, cannot read pixels, and cannot review a change to one. Every
capability has to be reachable as a function over data.

So the order is inverted: the circuit is the data, and every view of it — the
netlist, the rules report, the bill of materials, the drawing — is a function of
that data.

## Layers

```
src/
  engine/     no imports outside src/engine: pure functions over a design
  tools.ts    tool specs, one per capability; no Harness import
  plugin.ts   the only file that imports the Harness, and it only adapts
  mcp/        JSON-RPC over stdio, reusing tools.ts
```

The dependency direction is strict and one-way. `engine` knows nothing about
tools. `tools` knows nothing about the Harness. `plugin.ts` imports
`@deepseek-ai/dsh-tools` and does nothing else. That is what makes the whole
product testable in plain Node, and what lets the MCP server reuse the tool
layer without a second implementation of anything.

## Coordinates are integers

Every point is an integer number of ticks, one tick being 0.01 inch (10 mil).

Connectivity in a schematic is a question about whether two points are *the
same point*. With floating point, that question needs an epsilon, and the
epsilon is always wrong somewhere: two wires that visually meet, two pins a
thousandth apart, a rotation that lands at 99.999999. With integers, "the same
point" is a string key. There is nothing to tune and nothing to be surprised by.

A part's pin position is:

```
rotate(mirror(pin.at, mirror), rotation) + part.at
```

Mirroring happens in the symbol's own frame, then rotation about the part
origin, then translation. This order has a consequence worth knowing: rotating
a mirrored part does not produce the same result as mirroring a rotated part.
The order is fixed so that a document means one thing.

One detail that bites: a quarter turn of a point with a zero coordinate
produces `-0`, which is distinct from `0` under `Object.is` and survives into
JSON. Rotation and mirroring normalize it away, because two designs that are
equal must serialize to equal bytes.

## Connectivity rules

The netlist is derived, never stored. The rules are the ones a schematic editor
uses, written down so they can be tested:

| Situation | Result |
|---|---|
| Two wires share an endpoint | Connected |
| A wire endpoint lands on another wire's interior | Connected (T joint) |
| A junction lands on a wire's interior | Connected |
| Two wires cross in their interiors, no junction | **Not** connected |
| A pin lands on a wire endpoint or on a junction | Connected |
| A pin lands in a wire's interior with no junction | **Not** connected, and reported |
| Two pins sit at the same point | Connected, and reported |

The last two rows are the interesting ones. Both are legal geometry, and both
are almost never what the author meant. Rather than silently connecting them or
silently ignoring them, the netlist reports a diagnostic and the rules check
turns it into a finding. An agent that reads "R1 pin 2 sits in the middle of
wire w3 with no junction" can fix it; an agent that sees a net quietly missing a
pin cannot.

## Net naming

A net is named by the first of these that applies:

1. a label attached to it,
2. a power flag attached to it (`PWR_VCC` names its net `VCC`),
3. a generated name, `N$1`, `N$2`, numbered by the top-left-most point of each
   unnamed net.

Generated names depend only on geometry, so the same document always yields the
same names. Conflicting labels or conflicting power names on one net are errors,
not a silent winner.

## Edits are values

Every operation takes a design and returns a new one. Nothing mutates in place.

This buys three things at once: undo is a stack of documents rather than a
hand-written inverse operation per edit (and cannot drift out of sync with the
document); a caller can diff before and after to report what changed; and two
edits composed in the wrong order fail visibly instead of corrupting state.

The journal keeps whole snapshots, capped at 100. A schematic is small and edits
are rare — the memory is not worth optimizing against the correctness of a
hand-written inverse.

## Serialization is canonical

`serializeDesign` sorts parts by reference designator, wires by id, junctions and
labels by position, normalizes every point and fills every default. The output
is stable, ends with a newline, and round-trips through `parseDesign` byte for
byte.

The reason is review. A schematic stored as JSON can be reviewed in a pull
request only if an unchanged schematic produces an unchanged file. Canonical
ordering makes "did this edit change anything I did not intend" a real question.

## Determinism

Nothing in the engine reads the clock, generates a random id, or iterates a
`Map` whose insertion order depends on input ordering. Given the same document,
the netlist, the rules report, the bill of materials and the SVG are identical.
The test suite asserts this rather than assuming it.

## What is deliberately absent

- **No file I/O.** Tools return text; the agent writes it with its own
  filesystem tool, which goes through the Harness sandbox and its
  `fs/write-intent` policy. A plugin that writes files with `node:fs` would be
  running beside that policy rather than under it.
- **No schemastery config yet.** Nothing needs configuring at this size, and a
  config schema that is never exercised is a claim, not a feature.
- **No vendor library import yet.** The symbol library is built in. Reading a
  vendor `.LIB` is a real problem with real edge cases, and pretending to solve
  it would be worse than not offering it.

## Testing

`src/**/*.test.ts` runs against the TypeScript sources; Node strips the types,
so there is no build step between an edit and a result. Tests run with
`--test-isolation=none` so the runner stays in one process.

`scripts/smoke.js` runs against `dist` and checks the built artifact, including
the MCP handshake and a full build-a-divider scenario. The source tests cannot
catch a broken build; the smoke script cannot catch a broken function. Both run
in `npm run check`.
