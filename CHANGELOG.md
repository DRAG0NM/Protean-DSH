# Changelog

All notable changes to `@drag0nm/protean` are documented here.

## 0.12.0

- Support DeepSeek Harness `0.4.0-rc.2` (`@deepseek-ai/dsh-tools@0.4.0-rc.2` and `@deepseek-ai/cordis@~4.3.0`) while retaining `0.2.2-rc.5` and `0.3.0-rc.4` compatibility.
- Guard tool execution against cancelled `AbortSignal`s before opening or mutating a session design, with defensive fallback when `exec` omits `signal` or `agent`.
- Verify live plugin registration (all 42 tools), normal batched calls, and aborted calls against `@deepseek-ai/cordis@4.3.0` and `@deepseek-ai/dsh-tools@0.4.0-rc.2`.

## 0.11.0

- Support DeepSeek Harness `0.3.0-rc.4` (`@deepseek-ai/cordis@~4.2.1`) and declare `host: 'independent'` on all 42 tools.
- Harden MCP server request framing, PCB DRC checks, PCB routing bounds, and design/tool input validation.

## 0.10.1

- Release metadata, cross-platform CI, security policy, and README showcase updates.
