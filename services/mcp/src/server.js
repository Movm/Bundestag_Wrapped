/**
 * MCP server factory and tool metadata — no boot side effects, so tests can
 * build the exact server that /mcp serves.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { allTools } from './tools/search.js';
import { semanticSearchTools } from './tools/semanticSearch.js';
import { analysisTools } from './tools/analysis.js';
import { aggregateTools } from './tools/aggregate.js';
import { abgeordnetenwatchTools } from './tools/abgeordnetenwatch.js';
import { filterCatalogTools } from './tools/filterCatalog.js';
import { weeklySummaryTool } from './tools/weeklySummary.js';
import { clientConfigTool } from './tools/clientConfig.js';
import { debug, error, errDetail } from './utils/logger.js';
import { allResources, SERVER_INSTRUCTIONS } from './resources/info.js';
import { registerResourceTemplates } from './resources/templates.js';
import { registerPrompts } from './prompts/index.js';

// === TOOL METADATA (single source of truth) ===

// Tools that mutate server state (indexing jobs) — everything else is read-only.
export const MUTATING_TOOLS = new Set([
  'bundestag_reindex_protocols',
  'bundestag_trigger_indexing',
  'bundestag_trigger_document_indexing',
  'bundestag_trigger_protocol_indexing'
]);

// Destructive mutations (data loss) — clients should gate these behind confirmation.
const DESTRUCTIVE_TOOLS = new Set([
  'bundestag_reindex_protocols' // deletes all protocol chunks before rebuilding
]);

// Operator tools: cache internals and config snippets for other MCP clients.
// They answer no question about the Bundestag, so the public surface (and the
// Claude directory listing) leaves them out.
export const ADMIN_TOOLS = new Set([
  'bundestag_cache_stats',
  'get_client_config'
]);

// The indexing/reindex tools kick off (and reindex_protocols wipes) server-side
// jobs — operational actions that a public MCP client should not be able to
// trigger. The background indexer runs on its own schedule, so these manual
// triggers are hidden from the tool surface by default; set
// EXPOSE_INDEXING_TOOLS=true on a local/admin instance to expose them, and
// EXPOSE_ADMIN_TOOLS=true for the operator tools above.
function isExposedTool(name) {
  if (MUTATING_TOOLS.has(name)) return process.env.EXPOSE_INDEXING_TOOLS === 'true';
  if (ADMIN_TOOLS.has(name)) return process.env.EXPOSE_ADMIN_TOOLS === 'true';
  return true;
}

// Every exposed tool, in registration order. clientConfigTool is local-only
// (generates config text, no external calls) — the rest hit the DIP/Qdrant APIs.
export function exposedTools() {
  return [...allTools, ...semanticSearchTools, ...analysisTools, ...aggregateTools, ...abgeordnetenwatchTools, ...filterCatalogTools, weeklySummaryTool, clientConfigTool]
    .filter((tool) => isExposedTool(tool.name));
}

// Titles where the name alone reads poorly outside this server's context.
const TITLES = {
  bundestag_count: 'Count Bundestag Records',
  bundestag_semantic_search: 'Semantic Search Bundestag',
  bundestag_search_speeches: 'Search Plenary Speeches',
  bundestag_search_vorgaenge: 'Search Vorgänge',
  bundestag_search_aktivitaeten: 'Search Aktivitäten',
  bundestag_get_aktivitaet: 'Get Aktivität',
  bundestag_get_filters: 'List Search Filters',
  bundestag_estimate_size: 'Estimate Document Size',
  abgeordnetenwatch_sidejobs: 'Abgeordnetenwatch Side Jobs'
};

// Directory-required tool title, derived from the name unless overridden
// (e.g. bundestag_search_drucksachen → "Search Drucksachen").
export function titleFor(name) {
  if (TITLES[name]) return TITLES[name];
  return name
    .replace(/^bundestag_/, '')
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// Standard MCP annotations for a tool, derived from the mutation sets above.
export function annotationsFor(name) {
  const readOnly = !MUTATING_TOOLS.has(name);
  return {
    title: titleFor(name),
    readOnlyHint: readOnly,
    destructiveHint: DESTRUCTIVE_TOOLS.has(name),
    idempotentHint: readOnly,
    // Tools either read public/open datasets or operate on this server's private
    // indexes; none publish, send, or otherwise change public internet state.
    openWorldHint: false
  };
}

// Compact tool catalog for the discovery/info endpoints — generated from the
// live registry so it can never drift from the actually-registered tools.
export function toolCatalog() {
  return exposedTools().map((tool) => ({
    name: tool.name,
    description: tool.description.split('\n')[0].trim(),
    annotations: annotationsFor(tool.name)
  }));
}

function toolResult(result, isError) {
  return {
    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    isError
  };
}

// MCP Server Factory
export function createMcpServer(baseUrl) {
  const server = new McpServer({
    name: 'bundestag-mcp',
    version: '1.0.0'
  }, {
    // Injected into the client's system prompt via the initialize result, so the
    // model gets tool-selection guidance without having to read a resource first.
    instructions: SERVER_INSTRUCTIONS
  });

  // === MCP RESOURCES ===

  for (const resource of allResources) {
    server.resource(
      resource.uri,
      resource.description,
      async () => {
        const content = await resource.handler();
        const text = typeof content === 'string'
          ? content
          : JSON.stringify(content, null, 2);

        return {
          contents: [{
            uri: resource.uri,
            mimeType: resource.mimeType,
            text
          }]
        };
      }
    );
  }

  // === MCP TOOLS ===
  // registerTool carries the top-level `title` the Claude directory requires
  // next to annotations.title. Indexing/admin tools are excluded unless exposed.
  for (const tool of exposedTools()) {
    server.registerTool(
      tool.name,
      {
        title: titleFor(tool.name),
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: annotationsFor(tool.name)
      },
      async (params) => {
        const startedAt = Date.now();
        try {
          // clientConfigTool needs the public base URL to build its snippets.
          const result = await tool.handler(params, baseUrl);
          debug('Tool', `${tool.name} completed`, {
            ms: Date.now() - startedAt,
            isError: !!result.error
          });
          return toolResult(result, !!result.error);
        } catch (err) {
          error('Tool', `${tool.name} failed: ${errDetail(err)}`, { ms: Date.now() - startedAt });
          return toolResult({ error: true, message: errDetail(err), tool: tool.name }, true);
        }
      }
    );
  }

  // === MCP PROMPTS ===
  registerPrompts(server);

  // === MCP RESOURCE TEMPLATES ===
  registerResourceTemplates(server);

  return server;
}
