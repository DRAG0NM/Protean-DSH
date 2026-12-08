<p align="center">
  <img src="docs/images/banner.svg" alt="Protean — circuit design as data" width="100%">
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.fr.md">Français</a> · <a href="README.de.md">Deutsch</a>
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-0.10.0-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="DeepSeek Harness" src="https://img.shields.io/badge/DeepSeek%20Harness-0.2.2--rc.5-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="node" src="https://img.shields.io/badge/node-%E2%89%A522.19-3a3a3a?style=flat-square&labelColor=1b1b1b">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-3a3a3a?style=flat-square&labelColor=1b1b1b">
</p>

Protean gives a DeepSeek Harness (DSH) agent a circuit it can read, edit and check. A schematic is kept as a plain JSON document — integer grid coordinates, a symbol library, wires, junctions and labels — and the netlist, the electrical rules check, the bill of materials and the drawing are all derived from that document.

The engine has no dependency on the Harness or on any editor. The DSH plugin is one door into it; a Model Context Protocol server is the other. Nothing here opens a GUI, so every operation is testable, diffable and reviewable in a normal code review.

## What it does today

| Area | Covered |
|---|---|
| Schematic | Symbol library, placement, rotation and mirroring, orthogonal wiring, junctions, net labels |
| Connectivity | Netlist derivation with T joints, junctions, crossing rules and stranded-pin detection |
| Checks | Unconnected pins, output conflicts, conflicting labels and power names, single-pin and floating nets, pins off the sheet |
| Review | Decoupling capacitors, LED current limiting, floating inputs, unused IC pins, unlabelled nets, parts without a value |
| Layout | Grid placement without overlaps, obstacle-avoiding orthogonal routing, and one call that routes a batch of connections |
| PCB | Board, footprint, pad, track and via document; a package library (DIP-8/14/16, SOIC-8, SOT-23, 0603, 0805, THT-2, TO-92) with plated through holes and their drills, mapped from the schematic; each pad and track can carry its net; two-layer rendering |
| PCB checks | Clearance, shorts, track width, via and pad drill, off-board copper and dangling track ends, plus a geometric connectivity check that lists one flywire per unrouted pad pair |
| PCB routing | Obstacle-avoiding pad-to-pad routing on a chosen layer or through vias, and batch routing of every pad of a net along a minimum spanning tree; footprint move and rotate; an undo history separate from the schematic's |
| Diff | Compare two revisions: parts added, removed, moved or revalued, and pins moving between nets |
| Simulation | Four-valued evaluation: net levels, gate outputs, contention, floating inputs and oscillation; clocked sampling into a waveform over N cycles; built-in models for the Proteus primitives and for `74HC00/02/04/08/32/74/86/138/161/595` |
| Verification | A testbench file: stimulus states and expected net levels, either combinational or after N clock edges, reported per case and as a CI exit code; six checked-in examples run on every check |
| Output | Bill of materials as a table or CSV, standalone SVG rendering, canonical JSON export |
| Interchange | A graphical EDIF 2.0.0 document in the OrCAD 9.2 dialect that Proteus imports with `File > Import ECAD Files`, carrying symbols, placement, wires and the netlist, plus the ASCII Data Import script that attaches Proteus's built-in simulator models to the imported parts |
| Editing | Immutable edits, undo and redo over whole documents (the schematic and the PCB keep independent histories), import and export |

The package library is a fixed set of standard packages, not a vendor library. Through-hole packages carry a plated hole with an explicit drill diameter, so the board has a hole table and the rule check can enforce it; the land patterns are still generic, not a supplier's. The engine does not import a device library from a vendor `.LIB`, and it does not read a Proteus project back. It does write an EDIF document that Proteus opens — and Proteus verifies the imported schematic's netlist against the one in the file — plus an ADI script that gives the imported parts the simulator models Proteus already ships for `LOGICSTATE`, `LOGICPROBE` and the primitive gates. Vendor IC packages still need a real model assigned in Proteus; the bridge does not pretend otherwise. The clocked simulation is discrete: there are no propagation delays or setup and hold windows, an unknown level propagates as `X` instead of being guessed, and an unused gate inside a multi-gate package is reported as unconnected because the rules have no no-connect concept yet. The PCB side is a working document and rule check, not a fabrication handoff: it has no silkscreen, solder mask or panelisation. Those are the next steps, not claims.

## Install

Protean is not on npm yet. Install it from a checkout:

```sh
git clone https://github.com/DRAG0NM/Protean.git
cd Protean
npm ci
npm run build
dsh plugin --profile web add .
```

Restart the profile (`dsh web`, or the Desktop app) so the Host loads the built plugin. The tools appear as `protean_*` in the next session.

The package declares `dsh.bundle.patch`, so `dsh plugin add` treats it as a bundle. The Harness packages it imports are peer dependencies on purpose: a second physical copy of `@deepseek-ai/dsh-tools` would shadow the running Harness copy and split the tool registry.

## Tools

| Tool | What it does |
|---|---|
| `protean_library` | List the schematic symbols that can be placed, with their pin counts |
| `protean_package_list` | List the footprints in the PCB package library, with their pad counts |
| `protean_new` | Start an empty schematic in this session |
| `protean_status` | Report what is on the sheet and whether undo or redo is available |
| `protean_add_part` | Place a part and return its reference designator |
| `protean_update_part` | Move, rotate, mirror or revalue a placed part |
| `protean_delete_part` | Remove a part and the wires that ended on its pins |
| `protean_connect` | Wire two pins together, adding junctions where needed |
| `protean_wire` | Draw orthogonal wires between two points |
| `protean_junction` | Add a junction so crossing or overlapping wires join |
| `protean_label` | Name a net |
| `protean_netlist` | Derive the nets and list the pins on each |
| `protean_check` | Run the electrical rules check |
| `protean_bom` | Group the parts into a bill of materials, as a table or CSV |
| `protean_review` | Review the design like an engineer: decoupling, LED current, floating inputs |
| `protean_digest` | Summarise the schematic as machine-readable JSON |
| `protean_simulate` | Evaluate the logic network and report every net's level and contention |
| `protean_simulate_clocked` | Step the circuit through clock cycles and record a waveform |
| `protean_testbench` | Run expected net levels against the schematic and report pass or fail |
| `protean_autoplace` | Lay the parts out on a grid without overlapping bodies |
| `protean_route` | Route one connection around symbol bodies |
| `protean_route_all` | Route a batch of connections around symbol bodies in one call |
| `protean_pcb_check` | Run the design rule check on the session board or a given document |
| `protean_pcb_render` | Render a PCB document as a standalone SVG document |
| `protean_pcb_from_design` | Build a PCB from the schematic's nets, using the package library |
| `protean_pcb_status` | Report the board, its rule summary, its flywires and PCB undo state |
| `protean_pcb_ratsnest` | List one flywire per unconnected pad pair of every multi-pad net |
| `protean_pcb_move_footprint` | Move one footprint to an absolute board position |
| `protean_pcb_rotate_footprint` | Rotate one footprint by 90, 180 or 270 degrees about its origin |
| `protean_pcb_route` | Route one pad-to-pad connection, clear of other nets, optionally through vias |
| `protean_pcb_route_all` | Route every pad of the selected nets along a minimum spanning tree |
| `protean_pcb_undo` | Step the PCB back one edit, leaving schematic history alone |
| `protean_pcb_redo` | Step the PCB forward one undone edit |
| `protean_pcb_export` | Return the board as canonical JSON text |
| `protean_diff` | Compare two revisions, separating document changes from connectivity changes |
| `protean_render` | Render the sheet as a standalone SVG document |
| `protean_export` | Return the whole design as canonical JSON text |
| `protean_export_edif` | Write the sheet as OrCAD-compatible graphical EDIF 2.0.0 for Proteus to import |
| `protean_export_adi` | Write the Proteus ASCII Data Import script that attaches simulator models to the imported parts |
| `protean_import` | Replace the open design with an exported document |
| `protean_undo` | Step the schematic back one edit |
| `protean_redo` | Step the schematic forward one undone edit |

Forty-two tools, all through the same engine. Designs live in memory, keyed by session. Protean does not write files: `protean_export`, `protean_pcb_export`, `protean_render` and `protean_export_edif` hand back text, and the agent saves it with its own filesystem tool, so every write stays under the Harness sandbox policy instead of beside it.

## The design document

```json
{
  "version": 1,
  "sheet": { "width": 1100, "height": 850 },
  "parts": [
    { "ref": "R1", "symbol": "R", "at": { "x": 100, "y": 140 }, "rotation": 0, "mirror": "none", "value": "10k", "properties": {} }
  ],
  "wires": [{ "id": "w1", "a": { "x": 100, "y": 100 }, "b": { "x": 100, "y": 120 } }],
  "junctions": [],
  "labels": [{ "net": "OUT", "at": { "x": 100, "y": 160 } }]
}
```

Coordinates are integer ticks of 0.01 inch. Integers keep connectivity exact: a junction and a wire end at the same place share a key, with no floating-point tolerance to tune. Serialization is canonical — parts, wires, junctions and labels are sorted and normalized — so the same schematic always produces the same bytes and a diff means something.

### Verify a design

All six checked-in examples are the whole workflow in one directory each: a schematic, a testbench beside it, the same schematic exported for Proteus together with the model script, and one command.

| Example | What it is |
|---|---|
| `nand` | One 74HC00 NAND gate fed by two logic states; asserts the truth table |
| `toggle` | A 74HC74 wired back on itself; asserts Q after one, two and four rising edges |
| `majority` | The textbook NAND-only `Y = AB + AC + BC` built from Proteus simulator primitives |
| `half-adder` | A 74HC08 and a 74HC86; covers the whole truth table |
| `counter` | A 74HC74 and a 74HC86 on one shared supply pair; a supply case plus four rising edges |
| `decoder` | A 74HC138; the 3-to-8 truth table plus every disable path |

```sh
npm run build
npm run verify:design
npm run verify:edif
npm run verify:pack
```

```text
testbench: 4 passed, 0 failed
ok both inputs low
ok only first input high
ok only second input high
ok both inputs high
```

`npm run verify:design` runs the testbench of every example and prints its cases; it exits non-zero when a circuit stops matching its expectations, which is what lets a schematic be reviewed in CI like any other artefact. `npm run verify:edif` checks that each checked-in `design.edf` and `design.adi` still matches the engine's output byte for byte and has the shape Proteus expects. `npm run verify:pack` asks `npm pack --dry-run` what would ship and fails when a file a consumer needs is missing or repository state leaked in.

The format and the decisions behind it are in [docs/design.md](https://github.com/DRAG0NM/Protean/blob/main/docs/design.md).

## Open the sheet in Proteus

The same design data can leave the engine as an EDIF 2.0.0 document in the
OrCAD Capture 9.2 dialect, which is the one Labcenter documents for
`File > Import ECAD Files` in Proteus. The exported file carries the symbol
drawing, the placement, the wires and the netlist; Proteus rebuilds the
schematic and then compares its own netlist against the one in the file.

| | |
|---|---|
| ![The imported majority sheet in Proteus](docs/images/proteus-majority.png) | The `examples/majority` design imported into Proteus 9 Professional and simulated: three two-input NANDs and one three-input NAND wired as `Y = AB + AC + BC`, with three logic states and a probe. |

```sh
node scripts/export-edif.js examples/majority/design.json examples/majority/design.edf
# or, from an agent session: protean_export_edif and protean_export_adi,
# then save the returned text as design.edf and design.adi
```

Importing is the first half. Proteus creates plain library devices from the
EDIF symbols — the drawing and the connectivity are correct, but the built-in
simulator model is not part of an imported symbol. The engine therefore also
writes an ASCII Data Import script beside the sheet (`protean_export_adi`,
`design.adi`), which attaches the matching Proteus primitive model by device
name:

1. `File > Import ECAD Files` → choose `design.edf`, click **Continue**.
2. Close the ECAD Importer tab so the project is handed over.
3. `Tools > ASCII Data Import Tool` → choose `design.adi`.
4. Start the simulation (**F12**); click a `LOGICSTATE` to toggle it.

The script covers the parts whose names Proteus itself defines —
`LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`, `OR_2`, `NAND_2`, `NOR_2`,
`XOR_2`, `AND_3`, `OR_3`, `NAND_3`, `NOR_3` — so a design built from those
parts simulates without any manual model assignment. Vendor packages such as
`74HC00` are a different problem: Proteus has no primitive for them, they need
a real device model, and the bridge does not pretend otherwise yet.

Two layout rules matter for the import, and the examples follow them: a pin
carries one wire (Proteus drops a pin that has two wires ending on it when the
document is imported), and wires must not be drawn through a symbol body.

All six examples each ship a `design.edf` and a `design.adi` beside the JSON, and `npm run verify:edif` checks that the checked-in files still match the engine byte for byte.

## Model Context Protocol

Clients that speak MCP can use the same engine through a stdio server:

```json
{
  "mcpServers": {
    "protean": {
      "command": "node",
      "args": ["D:\\path\\to\\Protean\\bin\\protean-mcp.js"]
    }
  }
}
```

The server answers `initialize`, `tools/list` and `tools/call`, and one process holds one design.

## Development

Node 24 is what the toolchain is tested on; the published `dist` is plain JavaScript and runs on Node 22.19 or newer.

```sh
npm ci
npm run build      # tsc: src/*.ts -> dist/*.js with rewritten .js imports
npm run typecheck
npm test           # unit tests, run straight from TypeScript
npm run verify     # end-to-end checks against dist, including the MCP channel
npm run verify:design  # every example's testbench
npm run verify:edif    # every example's EDIF and ADI against the engine
npm run verify:pack    # the files npm would publish
npm run examples   # regenerate the example JSON, SVG, EDF and ADI files
npm run check      # typecheck, tests, build, smoke and all six examples
```

The unit tests import the TypeScript sources directly: Node strips the types, so there is no build step between an edit and a result. They run with `--test-isolation=none`, which keeps the runner in one process — that is required in sandboxes that refuse to spawn subprocesses, and it is faster everywhere.

## Roadmap

- Device libraries: read a vendor `.LIB` into the symbol model, with pin mapping and properties.
- No-connect semantics: mark an unused gate pin as deliberately unconnected so the rules check can stay quiet about it.
- PCB authoring: scripted footprint placement exists (move, rotate, batch routing), but two copper layers are all there is; silkscreen, solder mask, more layers and a fabrication handoff are not built yet.
- Layout assistance: placement that reasons about routing cost, and routing that avoids existing wires as well as symbol bodies and pins.
- Firmware: a compiler round trip, so a program can drive the simulated nets.
- Proteus models for vendor ICs: the primitive gates and the interactive stimuli already carry their simulator models across, but a `74HC00` or a `74HC74` still needs a real device model assigned in Proteus.
- Reverse interchange: read an OrCAD EDIF or a Proteus project/netlist back into the design document.

## License

MIT, see [LICENSE](LICENSE). Third-party notes are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Official DSH resources

- [DeepSeek Harness repository](https://github.com/deepseek-ai/deepseek-harness)
- [First plugin guide](https://deepseek-harness.github.io/deepseek-harness/develop/basic/)
- [Packaging and installing a plugin](https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish)
