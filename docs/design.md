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
    analysis/   engineer-style review and a machine-readable digest
    diff/       compare two revisions: document changes vs meaning changes
    layout/     grid placement and obstacle-avoiding orthogonal routing
    pcb/        a second document type: board, pads, tracks, vias, DRC,
                unrouted-flywire analysis and routing
    sim/        four-valued combinational evaluation and the clocked layer
    interop/    writers for other tools: the OrCAD EDIF dialect Proteus imports,
                plus the ADI script that gives the imported parts simulator models
  tools.ts    tool specs, one per capability; no Harness import
  plugin.ts   the only file that imports the Harness, and it only adapts
  mcp/        JSON-RPC over stdio, reusing tools.ts
```

The dependency direction is strict and one-way. `engine` knows nothing about
tools. `tools` knows nothing about the Harness. `plugin.ts` imports
`@deepseek-ai/dsh-tools` and does nothing else. That is what makes the whole
product testable in plain Node, and what lets the MCP server reuse the tool
layer without a second implementation of anything.

The subdirectories are suggestions inside the engine, not layers: `analysis`
reads a `Design` and returns findings, `layout` returns a new `Design`, `pcb`
owns a separate `PcbDesign`. None of them imports the Harness, and the barrel in
`engine/index.ts` is the only place that joins them.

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

### One journal type, two documents

The journal is generic: `Journal<T>` owns a stack of snapshots of whatever
document type it guards, with the clone injected (`structuredClone` by default).
A schematic is `Journal<Design>`, which is the shape every schematic caller
already had; a PCB is `Journal<PcbDesign>`.

Two journals, not one, and that is the point. Undoing a schematic edit must not
also rewind the copper, and undoing a footprint move must not disturb the
schematic. Each history has its own labels — "move U1", "route PCB net(s)" — so
`protean_status` and `protean_pcb_status` can say what the next undo would
reverse without asking the other document. Building a board from the schematic
(`pcbFromDesign`) starts a fresh PCB journal, because the previous board was
derived from a different sheet and its history no longer describes this one.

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
  it would be worse than not offering it. The EDIF bridge writes a document
  Proteus can import; it does not read a Proteus library back, and the
  properties that would map a part to a vendor model are not guessed at.

## Review is advisory, checks are hard

There are two kinds of finding, and they are kept in separate modules on purpose.

`engine/erc.ts` holds the **hard rules**: a pin connected to nothing, two outputs
driving one net, two labels fighting over one net. These are wrong regardless of
intent, they gate `ok`, and an agent should fix them without asking.

`engine/analysis/review.ts` holds **advisory heuristics**: an IC supply pin with
no decoupling capacitor within reach, an LED across the rails with no series
resistor, an input left floating, an IC pin nobody uses, a wide net with no name,
a part with no value. Every one of them has an innocent explanation, so they are
warnings and infos and never set `ok` to false.

Merging the two would have made the review feel like a build error, and agents
(and people) start ignoring rules that cry wolf. The heuristic also has to stay
cheap: the decoupling rule reasons about net membership and Manhattan distance,
not about whether the capacitor is physically in the right place, because a
schematic does not know that.

## Layout is a search, not a heuristic

`engine/layout/routing.ts` runs A* over a sparse Manhattan lattice with a bend
cost, rather than drawing the first corner that fits. Two reasons:

- A plain corner route (`engine/edits.ts` still does this for `protean_connect`)
  is predictable and correct for adjacent pins, but it will run straight through
  a neighbouring symbol body once the sheet gets dense.
- A greedy detour that tries one direction then the other has no way to report
  failure. A* either finds a path or proves there is none, and "proves there is
  none" is the useful answer — the tool reports which connection failed instead
  of drawing a wire that looks plausible and is electrically wrong.

Bends cost an order of magnitude more than length, so the router prefers one
straight flight over a staircase. The endpoint is exempt from obstacle contact,
because a pin always sits on the body edge it belongs to.

`autoPlace` is deliberately separate and deliberately dumb: a grid, sorted by
reference designator with connectivity used only to keep related parts in the
same neighbourhood. It drops wiring by default. A wire was routed to the old pin
positions, so keeping it after a move would silently change what the schematic
means — worse than losing it.

Batch routing is the same search repeated, not a different one. `routeAll` builds
one obstacle list from the symbol bodies and routes every connection against it
independently, so a connection's result depends on the sheet and not on its
position in the batch. Connections it cannot route come back by name instead of
aborting the call; `protean_route_all` commits the successful wires and, with
`stopOnFailure`, refuses the whole batch so the placement can be fixed first.

## PCB is a second document

`engine/pcb/` does not extend `Design`. A PCB has different nouns (pads, tracks,
vias, layers) and different invariants, and forcing both into one type would make
every function ask which kind of document it is holding. It is its own document
with its own validator, canonicalizer and serializer, following the same rules as
the schematic: integer ticks, deterministic order, byte-stable output.

The clearances are real geometry. Distance between two tracks is the distance
between two segments, with parallel, collinear, crossing and endpoint cases
handled separately; track-to-pad subtracts the copper width and the pad radius.
A bounding-box approximation would be simpler and would be wrong at exactly the
places a clearance check matters — the corners.

## Copper knows its net, but never guesses

A PCB document carries a net name on every pad and every track. The field is
optional and `undefined` means *unknown*, which is the important half of the
design.

Unknown is not a synonym for "matches anything". Every rule that can be relaxed
by a shared net is relaxed only when **both** sides carry the same known name:

- two tracks on one layer that touch are a short, unless they share a known net;
- two tracks closer than the clearance are reported, unless they share a known
  net;
- a track hugging its own pad is a connection, not a clearance problem.

If either side is unknown, the strict behaviour stays. A document that lost its
net information — stripped by a converter, hand-edited, produced by an older
version — must not silently pass a rule check because everything became
"possibly the same net". Being quietly wrong is worse than being noisy.

One case deserves calling out. A track that stops inside a pad is normally a
connection, not a clearance problem, so the track-to-pad rule steps aside. When
both the track and the pad carry *known and different* nets, the copper has
joined the wrong net, and the usual deference would hide exactly the defect the
rule exists for — so `knownNetConflict` keeps the finding. Known-and-different
is the only combination that reports; known-and-unknown and
unknown-and-unknown stay quiet, as everywhere else.

A through-hole pad is not a top-layer rectangle with a flag on it. Its copper
exists on both layers, so a track on either layer may connect to it and a track
on either layer must clear it. The pad carries `throughHole` and a finished
`drill`, the DRC gained `pad-drill-too-small` beside `via-drill-too-small`, and
the renderer draws the pad in both layer groups with the hole on top. The drill
is a property of the copper rather than a separate table, which is why the
checker and the router need nothing else to know the board is drilled.

The netlist import is a bootstrap, and says so: it creates one placeholder
footprint per schematic part, lays the pads out from the symbol's pin count and
assigns the nets that the netlist already knows. It is not a real footprint
library, and it is not pretending to be one — but it is enough to produce a board
whose copper carries the right nets, which is what the rule check and the router
need.

Routing reuses the schematic router rather than growing a second one. The
obstacle model is the adapter: other-net tracks become segments inflated by half
a track width plus the clearance, other-net pads become rectangles inflated the
same way, and same-net copper is simply not an obstacle. One algorithm now serves
two documents, which is the payoff of keeping the router free of schematic
concepts.

## A board is routed on a bounded lattice

A PCB route is a search over two layers at once. The lattice is the same
Manhattan grid as the schematic router, but a node is a point *and* a layer, so a
path can continue on the layer it is on, and the layer is part of the state
rather than a property of the whole run.

The search starts on a layer both terminal pads can reach. A through-hole pad
reaches both layers; a surface-mount pad reaches only its own. If no layer is
shared, the connection is reported unreachable rather than routed through a
layer one of the pads cannot touch.

With `allowVias` the router may change layers at a via, which costs a fixed
budget in ticks (250 by default) on top of the length and bend costs. A via needs
a drill and a copper diameter; both default from the design rules (30 mil drill,
60 mil copper, raised when the drill needs more room), and a same-net via already
at that point is reused instead of stacked. Vias are also obstacles to every
other net on both layers, because their copper exists on both.

Two bounds keep a wrong board from turning into a hung call. The lattice is
clipped to the board rectangle: a route that would have to leave the board is
unreachable by construction, not accepted and then reported by the rule check.
And the node budget (`maxNodes`, 250,000 by default) is checked against the
lattice before its arrays are allocated, and caps the number of expanded search
states as well; either limit returns `unreachable` instead of growing without
bound. The caller sees a failed connection naming the pads, which is a usable
answer; a route guessed through copper is not.

## Connectivity is measured with a spanning tree

`protean_pcb_check` says whether the copper is legal. It does not say whether the
circuit is actually wired, because a board can pass every clearance rule with
half its nets unconnected. `engine/pcb/ratsnest.ts` answers the other question.

The analysis builds components from geometry alone: pads, tracks and vias that
belong to a known net are one node, and two pieces of copper are joined when
their real shapes touch, with a through-hole pad counting on both layers. The
result is per net a set of components; the pads on distinct components are
unrouted, and a Kruskal minimum spanning tree in Manhattan distance — with ties
broken by sorted pad indices so the order never depends on map iteration —
produces one deterministic flywire per missing connection. `protean_pcb_ratsnest`
prints those flywires; `protean_pcb_status` prints the one-line verdict.

Batch routing uses the same tree as its work list. `routeAllPcb` computes each
net's spanning edges, skips edges whose endpoints are already copper-connected
(so it never re-routes a net that was wired by hand), routes the rest, and — when
some edges fail — retries once with the failed edges first, because a later edge
can open a lane for an earlier one. It reports every edge it could not route,
and `stopOnFailure` returns the original board untouched rather than a
half-routed one. A board is a snapshot, not a promise: after routing, the
ratsnest is what tells the caller whether the board is electrically whole.

## Diffs are first class

If a circuit is data, two circuits can be compared, and a change can be reviewed
instead of merely observed. `engine/diff/` compares two `Design` documents and
reports two different kinds of change:

- **document changes** — a part was added, removed, moved, rotated, mirrored or
  revalued;
- **meaning changes** — a pin moved from one net to another, nets were split,
  merged or renamed.

They are reported separately because they answer different questions. Moving a
part does not change what the circuit does; moving a pin from `OUT` to `GND`
does. `connectivityChanged` is the single flag a reviewer or an agent can gate on
before reading the details.

The rename case is where a naive implementation embarrasses itself. Renaming
`OUT` to `OUTPUT` changes every pin's net name; compared literally it looks like a
net was deleted and another created, with every pin on it rewritten. The diff
compares pin *sets* first: if a net after the change holds exactly the pins that
some net held before, only its name differs, and it is reported as a rename.

## Simulation is a fixed point, not a clock

`engine/sim/` evaluates a schematic as a combinational logic network. There is no
time step, no event queue and no delay model: every net carries one of four
levels, every gate computes from its input nets, and the whole sheet is iterated
until nothing changes.

That sounds like a toy, and for a real timing-accurate simulation it is. But it
is the right model for the question an agent usually asks — *does this circuit
produce what I think, for these input states* — and it has properties a clocked
simulator does not:

- It is deterministic. The same document and the same stimuli produce the same
  answer, with no dependence on step size or event ordering.
- It terminates by construction, in a number of rounds bounded by the number of
  nets.
- It is honest about what it does not know, because there is no clock to hide
  behind.

The four levels matter. `Z` means *nothing drives this net* and `X` means *the
drive is indeterminate*. They are not the same and they are not interchangeable:
a floating gate input is `Z` and makes its output `X`, a net with a `0` driver and
a `1` driver is `X` because it is contended, and a gate whose supply pins are not
powered is `X` because it cannot be trusted. Collapsing them into one "unknown"
level would make the findings much less useful.

The fixed point is also how oscillation is detected, and this is the reason the
loop is not just "iterate a hundred times". Every round records the vector of net
levels. If a vector repeats while the state is still changing, the circuit has
entered a cycle — a ring of three inverters, for instance. A real combinational
circuit cannot oscillate; reporting it as a finding is more useful than spinning
to a limit and reporting "did not converge", because the finding names the nets
involved.

Unsupported parts are reported, never guessed at. `NE555` has outputs, but a
timer model needs time, which this simulator deliberately does not have. It
produces an `unsupported-part` finding and contributes no drive, so a circuit
that depends on it shows up as undriven rather than as a plausible wrong answer.

## Time is a sequence of samples

The clocked layer sits on top of the combinational one instead of replacing it.
A cycle is two phases: settle the network with the clock low, then raise the
clock, let every edge-triggered part latch the value its data input had at that
moment, settle again, and record the nets. State lives across cycles; everything
else is still the same fixed-point evaluation.

This is a discrete model and it is worth being blunt about what that means. It
answers *after N clock edges, what are the levels* — which is the question an
agent building a counter or a divider actually asks. It does not answer *what
happens three nanoseconds after the edge*, because there are no propagation
delays, no setup or hold windows and no races. A gate-level timing simulator it
is not, and a result that looks like a waveform must not be read as one.

The phase order is not arbitrary. Settling with the clock low first means the
data input already reflects the settled network when the edge arrives; updating
state *before* the second settle means a toggle flip-flop (QN wired back to D)
flips exactly once per edge instead of twice. Async clear and preset dominate the
edge, as they do in the silicon.

The output is a table rather than a waveform image because the reader is an
agent: one row per cycle, one character per net, and the same values also
available as structured data. A picture is for a human reviewing a design, not
for a program deciding whether the counter counts.

## Models are table entries, not branches

`engine/sim/models.ts` is the bridge between a symbol and the evaluator, and it
is data. A part model is a list of drivers; each driver names the pin it drives
and the pins it reads, and an evaluator dispatches on its `kind`. Adding a device
is a table entry, and the evaluation loop never learns its name.

The combinable kinds cover the arithmetic of a datasheet without special cases:

- a `GateDriverModel` is one primitive gate — `NOT` … `NOR_3` — evaluated with the
  same four-valued truth table as everything else;
- a `FunctionDriverModel` is a pure evaluator for anything wider or irregular.
  The 74HC138 decoder is eight of them, one per output, each reading the same six
  pins. Its four-value rule is the part that matters: a definitively disabled
  decoder drives every output high even while the address is unknown, a
  definitively enabled one decodes only a fully known address, and everything in
  between drives `X` instead of inventing an address;
- the quad packages (`74HC00/02/04/08/32/86`) are four gate rows each, and the
  hex inverter is six, with `power` naming VCC and GND so an unpowered output
  reads `X` rather than a plausible level.

The clocked packages are described the same way, with two shapes for two kinds of
device. A `FlipFlopPartModel` lists independent storage units — `74HC74` has two,
each with clock, data, clear, preset, Q and QN — because the units genuinely do
not interact. A `StateMachinePartModel` carries arbitrary state plus `step` and
`evaluate` for devices whose bits are shared: the 74HC161 counter and the 74HC595
shift register with its separate output latch. Both describe state as a map of
levels rather than as integers, so an unknown input propagates honestly: a
counter holding an unknown bit reports an unknown count, not the last number it
saw.

Two conventions are worth writing down because they look like bugs until they are
not. First, the enable and clear inputs are active-low, and a floating one counts
as deasserted — `Z` is the level of a pin nothing drives, and a floating
asynchronous clear must not clear a part. Second, an undecided enable is `X` and
becomes unknown state, because "maybe it counted" is the true answer. Neither
convention guesses; both keep the simulator's central claim that it reports what
it does not know.

## Footprints are data, and the units have consequences

A package in `engine/pcb/library.ts` is a name, a title and a list of pad
geometries. It carries no nets, no part number and no notion of which symbol
will use it: the importer assigns the symbol's pin ids to the pads by position,
in order, and refuses when the counts disagree. Refusing matters — silently
dropping the fourth pad of a four-pin part, or inventing a fifth, produces a
board that looks plausible and is wrong.

The unit is a tick of 0.01 inch, so 100 mil is 10 ticks and 50 mil is 5. That
makes most land patterns land on integers, with one honest exception: a 50 mil
pitch starting at the origin puts the outer pads at ±7.5 ticks for a four-pin
side. `SOIC-8` therefore starts at -8 and runs -8, -3, 2, 7. The footprint is
half a tick off-centre from its origin instead of having fractional coordinates
smuggled into the document. Integer coordinates are the invariant everything
else is built on; a cosmetic half-tick is the cheaper compromise.

Introducing real land patterns forced the design rule defaults to change, from
5/8/4 ticks to 2/3/2 — 20 mil clearance, 30 mil drill, 20 mil track. This was not
tidying. With the old defaults, a 0603 footprint's own two pads sit 3 ticks
apart, so *every* board built from real parts would report a clearance error on
the footprint itself. The defaults were fine for the placeholder geometry they
were chosen for and wrong for anything real. Rules that fire on correct input
train people to ignore the rule checker.

What the library deliberately does not claim: these are standard packages, not a
vendor library. The through-hole packages (`DIP-8`, `DIP-14`, `DIP-16`, `THT-2`,
`TO-92`) do carry a plated hole and its drill, defaulting to 40 mil — legal
against the 30 mil minimum, so the library never ships a package its own rule
check rejects. What they still do not carry is a supplier's annular-ring or
plating specification; the drill is a number the rules can check, not a
fabrication drawing.

## A footprint moves, the copper stays behind

`engine/pcb/edits.ts` adds the two edits a board actually needs before routing is
worth anything: move a footprint to an absolute point, and rotate it by a quarter
turn about its own origin. Both are pure and both return a new document, like
every other edit in the engine.

They are simple because of a representation decision made earlier: a footprint
stores its pads as offsets from the footprint origin, so moving one is a single
coordinate change, and rotation is applied to the offsets rather than kept as a
separate field. Only quarter turns are allowed, which keeps the arithmetic exact:
a 90 or 270 degree turn swaps a rectangular pad's width and height, four turns
return every pad to where it started, and no document ever holds a fractional
coordinate or a matrix stack.

The consequence is deliberate and is repeated in the tool's own description:
already-routed copper does not follow a moved part. A track was routed to the old
pad position, and silently bending it to the new one would change the copper
without anyone declaring it. The ratsnest list and the DRC both show the damage
after a move, which is the honest failure mode — the board is visibly
half-routed rather than quietly wrong.

## A testbench is a file, not a habit

If the circuit is data, then claims about the circuit can be data too. A
testbench is a list of cases: set these stimuli, expect these net levels. It
lives next to the design in the repository, it is reviewed in the same pull
request, and it runs in CI as a non-zero exit code when the circuit stops doing
what it did.

That is the difference between Protean and a schematic editor. In an editor,
"does this still work after my change" is answered by opening the simulator and
looking. Here it is answered by `node scripts/verify-design.js design.json
tests.json`, and the answer is a number.

Two decisions make the testbench worth keeping:

- **A missing net is a failure, not a skip.** If a net is renamed, the expectation
  that named it has nothing to compare against. Silently passing would let a
  rename quietly delete coverage; failing forces the rename to be acknowledged.
- **The expected levels are written down, not photographed.** Comparing against a
  previously recorded waveform would fail on every harmless change and pass on a
  similar-looking bug. Explicit levels say what the circuit is supposed to do.

The primitive has two forms. A combinational case sets stimuli and asserts the
steady-state levels they produce. A clocked case names a number of cycles and
asserts the levels sampled after the last rising edge — "after two edges, Q is
0". Both live in the same file and the same list, because a circuit usually has
a supply-and-idle check next to its sequence check.

A clocked case is still an observation, not a timing assertion. It says what the
net settled at after N edges; it does not say when within the cycle it changed,
and it cannot express a race or a setup violation, because the model has no
delays to violate.

## A bridge is a file format, not an API

The obvious way to open a Protean design in Proteus would be to drive Proteus.
There is nothing to drive: the suite has no COM automation, no scripting entry
point and no batch mode. `PDS.exe` accepts only a project path on the command
line, and the one door for foreign data is `File > Import ECAD Files`, which
accepts an OrCAD graphical EDIF 2.0.0 export or a PDIF *project* file.

PDIF PROJECT 1.0 is Labcenter's own interchange format; the importer parses it
(`PDIFProjectImporter`), but no specification, sample or exporter for it exists
outside Labcenter, and Proteus itself only imports it. EDIF is the documented
route — Labcenter's help explicitly names OrCAD 9.2 and 17.2 exports — and a
real 9.2 export is enough of a reference to write a compatible document. So
`engine/interop/edif.ts` is a writer for one dialect of one format, not a
driver.

The file has to be the *graphical* EDIF export, not the netlist one. OrCAD has
two exporters: `Create Netlist > EDIF 2.0.0` produces `.edn` with no drawing,
while `File > Export Design > EDIF` produces `.edf` with symbols, placement and
wire geometry. Proteus uses the drawing too: after importing it generates its
own netlist from the imported schematic and compares it with the netlist stored
in the EDIF file, so a clean import proves that the drawing and the
connectivity agree.

Several details of the dialect are not what a reader of the EDIF specification
would guess, and each was found by importing a file into Proteus 9 and reading
the result:

- **The `design` form decides whether anything happens at all.** A file whose
  libraries parse correctly but which has no
  `(design (rename <name> "<name>") (cellRef <name> (libraryRef <name>)))` at
  the end is accepted with `Parsing COMPLETE`, imports no devices, places no
  sheet and compares two empty netlists. The design form is what points at the
  root schematic.
- **The symbol drawing lives inside `interface`**, next to the ports, not next
  to it. Emitting `(symbol …)` as a sibling of `(interface …)` makes the
  importer warn `No 'symbol' or 'contents' in the cell` and drop the drawing.
- **The unit is chosen so pin pitch lands on 100 mil.** The 9.2 export uses
  1/100 mil units; a schematic tick is 10 mil, so the writer scales a tick to
  100 units instead of the arithmetically obvious 1000. That puts the built-in
  DIP symbols' 100-tick pin pitch on the standard 100 mil grid the importer
  assumes, and keeps every drawing coordinate an integer.
- **Power flags become design ports, not parts.** OrCAD has no part for a rail:
  a power symbol is a `CAPSYM` graphic cell placed as a page-level
  `portImplementation`, and the net it names is declared as a port in the design
  view's interface and referenced from nets as a bare `(portRef <name>)`. That
  is reproduced exactly; a power flag is not emitted as an instance.
- **Wire geometry belongs to the net.** The engine already derives which wire
  ids belong to each net, so each net's `figure WIRE` carries exactly those
  segments, and every pin on the net appears once in `joined`.
- **Output is canonical, including the status block.** The design is run through
  the same canonicalizer as `protean_export` and the timestamp is fixed by
  default, so the same schematic produces byte-identical EDIF. That is what lets
  `npm run verify:edif` compare the checked-in example files with the engine.
- **A pin carries one wire.** A `LOGICSTATE` whose pin has two wires ending on it
  loses that pin in the imported netlist (`Missing connection of pin 'OUT'`),
  while the same pin with one wire verifies. Fan-out is therefore drawn from a
  junction on a wire interior — a T joint, which the importer does reconstruct —
  instead of from the pin itself.
- **Wires may not cross a symbol body.** A branch lane routed through a
  neighbouring symbol's rectangle is accepted at parse time but the imported
  netlist no longer matches; lanes must run outside every body.

## Models have to be carried by a second file

The importer rebuilds the drawing and the connectivity, and that is all it
rebuilds: a device created from an EDIF symbol is a plain library device. Cell
and instance properties do not become simulator models (tried: `PRIMITIVE` and
`MODFILE` at cell level, inside `interface`, inside `view` and on the instance),
so there is nothing the EDIF writer can put in the sheet to make it simulate.

Proteus does have a supported mechanism for assigning properties in bulk:
`Tools > ASCII Data Import Tool`, which runs an ADI script. The ADI language
matches components on their properties and assigns new ones — and the simulator
reads `PRIMITIVE` from the placed component. So the bridge is two files:
`design.edf` for the drawing and the netlist, `design.adi` for the model
assignment. The ADI script is generated from the same design, matches by
`DEVICE` name and hides the property so the schematic stays readable.

That works because the symbol library was given the names and pin names Proteus
uses for its own simulator primitives: `LOGICSTATE`, `LOGICPROBE`, `NOT`,
`AND_2` … `NOR_3`, with inputs `D0`, `D1`, `D2` and output `Q`. The devices are
named identically, so after the ADI pass the simulator resolves the built-in
model without any user mapping. It is a name-and-shape agreement, which is why
the symbol library changes in the same commit as the ADI writer.

Vendor packages are outside that agreement. `74HC00` needs `74NAND2.MDF` and
the `TTLHC` interface model from Labcenter's own libraries and a multi-element
device structure the importer does not create from a flat EDIF symbol. Assigning
that automatically would mean writing Proteus's device database, not its
interchange format, so the bridge states the limitation instead of guessing.

Verification for the little that a closed-source GUI permits: the import log
must say `Netlist verification complete - schematic matches imported netlist.`
with no `Missing connection` warnings, and starting the simulation must not open
an error window. Both were checked against Proteus 9.0 SP2 on a real installation
for the `majority` example; the truth table itself is verified by the engine's
testbench, which runs in CI.

What the EDIF pass deliberately does not claim: the parts Proteus creates are
new library devices, and a vendor IC still needs a real model. An imported sheet
opens, draws and netlist-verifies; a sheet built from the primitives also
simulates after the ADI pass. Asking for a round trip first, and pretending every
simulation came free, would have hidden the difference.

## Testing

`src/**/*.test.ts` runs against the TypeScript sources; Node strips the types,
so there is no build step between an edit and a result. Tests run with
`--test-isolation=none` so the runner stays in one process.

`scripts/smoke.js` runs against `dist` and checks the built artifact, including
the MCP handshake and a full build-a-divider scenario. The source tests cannot
catch a broken build; the smoke script cannot catch a broken function. Both run
in `npm run check`.
