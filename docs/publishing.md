# Publishing and discovery

How a Protean release reaches someone else's machine, and how people find it.

## The three delivery channels

| Channel | Install command | Build needed on the user's side | When to use |
|---|---|---|---|
| npm | `dsh plugin --profile web add @drag0nm/protean` | No — `dist/` ships prebuilt | Default. This is the only frictionless path |
| tarball | `dsh plugin --profile web add ./drag0nm-protean-0.12.0.tgz` | No | Offline or air-gapped machines, or a machine that already has the checkout |
| git | `dsh plugin --profile web add github:DRAG0NM/Protean-DSH` | Yes — pnpm runs `prepare` | Source users only; the user must allow the build script first |

The git path is deliberately not the recommended one. pnpm refuses to run a
dependency's `prepare` script until the user allows it in the profile's
`pnpm-workspace.yaml`:

```yaml
allowBuilds:
  '@drag0nm/protean': true
```

That permission lets the package execute code at install time, outside any
sandbox the agent runs in. Publishing to npm avoids asking for it: the tarball
already contains `dist/`.

The tarball path is the same idea and needs no permission at all:

```sh
npm pack              # produces drag0nm-protean-<version>.tgz
```

`npm pack` runs `prepare`, so the tarball contains the built `dist/` plus
`cordis.patch.yml`. This is the right artefact to carry to a machine that has no
network or no toolchain.

## Release checklist

1. `npm run check` — typecheck, unit tests, build, and the smoke run over `dist`.
2. Confirm every claim in the READMEs still holds. The English README is the
   source of truth; the localized ones mirror it.
3. Bump `version` in `package.json`.
4. `npm pack --dry-run` — read the file list. It should contain `dist/**`,
   `bin/`, `cordis.patch.yml`, `LICENSE`, `THIRD_PARTY_NOTICES.md` and the two
   READMEs, and no sources or tests.
5. `npm publish --access public`.
6. Tag the release: `git tag v0.12.0 && git push --tags`.

The package is scoped (`@drag0nm/`), so it stays private by default and needs
`--access public` the first time.

## Version compatibility

DSH is a developer preview and its interfaces move. Two mechanisms decide
whether an install is accepted:

- `engines.dsh` — a SemVer range of Harness versions the bundle supports. This
  is what the plugin index displays and what the installer checks.
- with no `engines.dsh`, the ranges in the `@deepseek-ai/dsh*` peer dependencies.

Protean declares both `engines.dsh` and matching peer dependencies so installers
and the Harness launcher agree:

```json
"engines": { "node": ">=22.19.0", "dsh": "0.2.2-rc.5 || 0.3.0-rc.4 || 0.4.0-rc.2" },
"peerDependencies": {
  "@deepseek-ai/cordis": "~4.1.0 || ~4.2.1 || ~4.3.0",
  "@deepseek-ai/dsh-tools": "0.2.2-rc.5 || 0.3.0-rc.4 || 0.4.0-rc.2"
}
```

Exact prerelease versions are listed explicitly because npm/pnpm match
prereleases strictly within the same `major.minor.patch` tuple, while DSH's
`evaluatePluginCompatibility` enables `includePrerelease: true` and checks
`engines.dsh` alone when present. DeepSeek Harness `0.3.0-rc.4` and
`0.4.0-rc.2` require Node `^24.22.3 || >=26.13.1`, whereas Protean's standalone
engine and MCP server remain compatible with Node `>=22.19.0`.

The peer dependencies stay. They are what keeps a second physical copy of
`@deepseek-ai/dsh-tools` out of the process — two copies split the tool
registry.

## Listing in a plugin index

DSH has no curated official store. Discovery works through plugin indexes: one
UTF-8 JSON file on any static host, browsed in the Plugins page under the
experimental **Custom plugin indexes** bundle. Anyone can publish an index; DSH
validates the format but does not verify the claims.

The published artefact for Protean can live on any static host that serves the
repository's `docs/` tree, for example `https://<host>/protean/index.json`, with
the plugin icon at the repository's own `docs/images/icon.svg`:

```json
{
  "format": 1,
  "title": { "en": "Protean", "zh": "Protean" },
  "plugins": [
    {
      "name": "@drag0nm/protean",
      "title": { "en": "Protean — circuit design as data", "zh": "Protean — 把电路变成数据" },
      "description": {
        "en": "Schematic, netlist and ERC tools for DeepSeek Harness.",
        "zh": "给 DeepSeek Harness 的原理图、网表与电气规则检查工具。"
      },
      "icon": "docs/images/icon.svg",
      "author": "DRAG0NM",
      "homepage": "https://github.com/DRAG0NM/Protean-DSH#readme",
      "repository": { "url": "https://github.com/DRAG0NM/Protean-DSH" },
      "versions": [
        {
          "version": "0.12.0",
          "publishTimestamp": 1790000000,
          "source": { "type": "npm" },
          "engines": { "dsh": "0.2.2-rc.5 || 0.3.0-rc.4 || 0.4.0-rc.2" }
        }
      ]
    }
  ]
}
```

`publishTimestamp` must be the real npm publish time in Unix seconds. `icon` is
either a URL or an inline `data:` URL (SVG, PNG, JPEG or WebP, at most 32 KiB).
DSH rejects the whole index if any entry violates the format, and shows the
failing JSON path per source, so a malformed entry costs the entire listing.

The Harness repository ships a generator that builds an index from a plain list
of npm names or Git URLs, which is less error-prone than hand-editing once there
is more than one plugin.

## Discoverability checklist

Ordered by what actually moves the needle:

1. **GitHub topic `dsh-plugin`.** This is the official suggestion for plugin
   repositories and the main browsable signal in the DSH ecosystem.
2. **npm metadata.** `keywords` containing `dsh-plugin` and `deepseek-harness`,
   plus working `repository`, `homepage` and `bugs` links. npm search and most
   hub sites index these.
3. **A plugin index entry**, once the package is on npm — this is what puts the
   plugin in front of people inside DSH itself.
4. **README quality.** Badges, a one-line statement of what it does, an install
   command that works, and an honest "what it does not do yet" section. A plugin
   that overclaims in its README is worse than one that scopes itself.
5. **Community.** The Harness Discussions and the community plugin hubs are
   where early users look. A short post that links the repository and says what
   problem it solves.

## Withdrawing a release

`npm unpublish @drag0nm/protean@0.12.0` is allowed by npm for a short window and
leaves a residue in the registry. Prefer `npm deprecate` to mark a broken version
and publish a fixed one. Then remove the version from the index entry and update
the `versions` array; the index is the only place that needs editing.
