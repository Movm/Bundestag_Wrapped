import { describe, it, expect } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { allTools } from '../src/tools/search.js';
import { semanticSearchTools } from '../src/tools/semanticSearch.js';
import { analysisTools } from '../src/tools/analysis.js';
import { aggregateTools } from '../src/tools/aggregate.js';
import { abgeordnetenwatchTools } from '../src/tools/abgeordnetenwatch.js';
import { filterCatalogTools } from '../src/tools/filterCatalog.js';
import { weeklySummaryTool } from '../src/tools/weeklySummary.js';
import { clientConfigTool } from '../src/tools/clientConfig.js';
import { createMcpServer, MUTATING_TOOLS, ADMIN_TOOLS } from '../src/server.js';

const everyTool = [...allTools, ...semanticSearchTools, ...analysisTools, ...aggregateTools, ...abgeordnetenwatchTools, ...filterCatalogTools, weeklySummaryTool, clientConfigTool];

describe('tool definitions', () => {
  it('registers a non-trivial number of tools', () => {
    expect(everyTool.length).toBeGreaterThanOrEqual(30);
  });

  it('every tool has the fields the MCP registration requires', () => {
    for (const tool of everyTool) {
      expect(typeof tool.name, `name for ${tool.name}`).toBe('string');
      // description is REQUIRED: server.tool(name, description, schema, annotations, cb)
      // silently mis-parses (callback becomes undefined) if description is missing.
      expect(typeof tool.description, `description for ${tool.name}`).toBe('string');
      expect(tool.description.length, `description for ${tool.name}`).toBeGreaterThan(0);
      expect(typeof tool.inputSchema, `inputSchema for ${tool.name}`).toBe('object');
      expect(typeof tool.handler, `handler for ${tool.name}`).toBe('function');
    }
  });

  it('tool names are unique', () => {
    const names = everyTool.map(t => t.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('MCP registration actually carries descriptions + annotations', () => {
  it('server.tool(name, description, schema, annotations, cb) records the description', () => {
    const server = new McpServer({ name: 'test', version: '0.0.0' });
    const sample = allTools[0];
    server.tool(
      sample.name,
      sample.description,
      sample.inputSchema,
      { readOnlyHint: true, openWorldHint: true },
      async () => ({ content: [{ type: 'text', text: 'ok' }] })
    );
    // Introspect the SDK's internal registry to prove the description landed
    // (the previous 3-arg form dropped it).
    const registered = server._registeredTools?.[sample.name];
    expect(registered).toBeTruthy();
    expect(registered.description).toBe(sample.description);
    expect(registered.annotations?.readOnlyHint).toBe(true);
  });
});

// Anthropic's connector review (claude.com/docs/connectors/building/review-criteria):
// title + hint on every tool, names ≤ 64 chars, descriptions that describe
// rather than instruct, and no operator tools on the public surface.
describe('connector directory criteria', () => {
  const server = createMcpServer('https://mcp.example.test');
  const registered = Object.entries(server._registeredTools);

  it('exposes the public tool set', () => {
    expect(registered.length).toBeGreaterThanOrEqual(30);
  });

  it('every tool has a title, annotations.title and a read/destructive hint', () => {
    for (const [name, tool] of registered) {
      expect(tool.title, `title for ${name}`).toBeTruthy();
      expect(tool.annotations?.title, `annotations.title for ${name}`).toBe(tool.title);
      expect(
        tool.annotations?.readOnlyHint === true || tool.annotations?.destructiveHint === true,
        `readOnlyHint or destructiveHint for ${name}`
      ).toBe(true);
    }
  });

  it('tool names are at most 64 characters', () => {
    for (const [name] of registered) expect(name.length, name).toBeLessThanOrEqual(64);
  });

  it('descriptions do not instruct the model', () => {
    const imperative = /\b(IMPORTANT|REQUIRED|ALWAYS|NEVER)\b|call this first|do both steps yourself|without asking the user/i;
    for (const [name, tool] of registered) {
      expect(tool.description, name).not.toMatch(imperative);
    }
  });

  it('hides indexing and operator tools by default', () => {
    const names = new Set(registered.map(([name]) => name));
    for (const hidden of [...MUTATING_TOOLS, ...ADMIN_TOOLS]) {
      expect(names.has(hidden), hidden).toBe(false);
    }
  });
});
