# Security Policy

## Supported versions

Security fixes apply to the current minor release line (`0.10.x`). Earlier `0.x` previews do not receive backports.

## Trust model and sandbox boundaries

Protean is designed to run inside a host agent sandbox (DeepSeek Harness) or as a local stdio MCP server:

- **No implicit filesystem writes.** Neither the core engine (`src/engine/`) nor the tool layer (`src/tools.ts`) creates, modifies, or deletes files on disk. Export and render tools (`protean_export`, `protean_pcb_export`, `protean_render`, `protean_pcb_render`, `protean_export_edif`, `protean_export_adi`) return text in memory so the host agent performs disk writes through its own sandboxed file tools under `fs/write-intent` policy.
- **Offline execution.** All schematic derivation, ERC, four-valued/clocked simulation, two-layer PCB routing, DRC, and EDIF/ADI export run locally without outbound network calls or telemetry.
- **Bounded stdio surface.** The MCP server (`bin/protean-mcp.js`) accepts JSON-RPC messages over stdio for a single in-memory session and reads only its own `package.json` version metadata at startup.
- **Single-copy peer contract.** `@deepseek-ai/cordis` and `@deepseek-ai/dsh-tools` are declared in `peerDependencies` so a bundle install never loads a conflicting second copy of the Harness tool registry.
- **Input validation and search bounds.** Document parsers (`parseDesign`, `parsePcb`, `parseTestbench`) reject malformed JSON, invalid field types, and non-finite coordinates before evaluation, and the PCB/schematic routers enforce `maxNodes` lattice limits to prevent unbounded resource consumption.

## Reporting a vulnerability

If you discover a security issue (such as parser crash/denial-of-service vectors, unexpected file access, or EDIF/SVG injection issues):

- **Private disclosure:** Use [GitHub Security Advisories](https://github.com/DRAG0NM/Protean-DSH/security/advisories/new) on `DRAG0NM/Protean-DSH` for vulnerabilities that should not be disclosed publicly right away.
- **Non-sensitive bugs:** Open an issue in [GitHub Issues](https://github.com/DRAG0NM/Protean-DSH/issues).

Please include:
1. A minimal reproduction (for example, the JSON design, PCB, testbench, or MCP payload).
2. Expected behavior vs. observed behavior.
3. Your Node.js and DeepSeek Harness versions.
