#!/usr/bin/env node
/**
 * stdio entry point for clients that speak the Model Context Protocol.
 *
 * The server is a thin shell over the built engine: build first with
 * `npm run build`, then point an MCP client at this file.
 */

import { runMcpServer } from '../dist/mcp/server.js'

runMcpServer().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`)
  process.exitCode = 1
})
