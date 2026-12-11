import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';

import { HeyClient } from '@hey-research-lab/sdk';

import * as fx from './fixtures/api';
import { createHeyMcpServer } from './server';
import { HEY_MCP_GATED_TOOLS, HEY_MCP_TOOLS } from './tools';

/**
 * I7 (multichain phase 1, 2026-11-12; D9): every MCP `chainId` input is optional and defaults to Robinhood Chain (4663),
 * the tool names are unchanged, and `hey://contract/{chainId}/{address}` resolves on 4663. Phase 3 (WP3.3, 2026-11-30)
 * makes it an enum of 4663, 8453, (since 2026-12-07) 1 and (since 2026-12-11) 56 and 99901: nothing a client sends reaches another chain unless it names one.
 */
const NOW = new Date('2026-11-12T12:00:00Z');
const respond = (body: unknown): Response => ({ ok: true, status: 200, headers: new Headers(), json: async () => body }) as Response;

async function connect(requested: URL[]) {
  const fetchImpl = async (input: string) => {
    const url = new URL(input);
    requested.push(url);
    if (url.pathname.startsWith('/api/contracts/')) return respond(fx.contract);
    if (url.pathname.startsWith('/api/token/')) return respond(fx.lookupPublished);
    if (url.pathname === '/api/projects') return respond(url.searchParams.get('chain') === '8453' ? chainPage : fx.projectsPage);
    if (url.pathname === '/api/changes') return respond({ query: {}, items: [], nextCursor: null, hasMore: false, ledger: { collectionStart: null, transitionsFrom: null, newestRecordedAt: null, projectorRanAt: null }, disclaimer: 'D' });
    if (url.pathname === '/api/chain') return respond(url.searchParams.get('chain') === '8453' ? baseDays : { chainId: 4663, days: [], volumeNote: 'V', launchesNote: 'L', shipsNote: 'S', disclaimer: 'D' });
    throw new Error(`no fixture for ${url.pathname}`);
  };
  const server = createHeyMcpServer(new HeyClient({ baseUrl: 'https://hey.test', fetchImpl }), () => NOW, { marketIntegrity: true });
  const client = new Client({ name: 'test', version: '0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

/** `GET /api/projects?chain=8453` (WP3.3): one page published on Base only. */
const chainPage = {
  query: { chain: 8453, limit: 24, offset: 0 },
  total: 1,
  items: [
    {
      slug: 'aegis',
      name: 'Aegis',
      url: 'https://hey.test/project/aegis',
      chainId: 8453,
      chain: 'Base',
      standing: 'VERIFIED_BUILDER',
      standingLabel: 'Verified Builder on Base',
      verifiedBuilderOnChain: true,
      verifiedBuilderAt: '2026-11-20T00:00:00.000Z',
      trackedSince: '2026-11-10T00:00:00.000Z',
      alsoOnRobinhoodChain: false,
      activityStatus: null,
      activityStatusWithheld: 'not_scored_on_chain',
      activityStatusLabel: 'Activity status not scored yet',
      activityStatusHelp: 'H',
      evidence: { token: null, contractDeploys: 2, contractSources: 1, registryListed: false },
      latestShip: { title: 'v1.2.0', url: null, publishedAt: '2026-11-28T00:00:00.000Z', eventType: 'GITHUB_RELEASE' },
      githubUrls: [],
      notMeasured: { reason: 'not_measured_on_chain', fields: ['market'], message: 'HEY reads no market on Base yet.' },
    },
  ],
  catalogue: {
    chainId: 8453,
    chain: 'Base',
    published: 1,
    verifiedBuilders: 1,
    stillBuilding: null,
    underTheRadar: null,
    notMeasured: { reason: 'not_measured_on_chain', fields: ['stillBuilding', 'underTheRadar'], message: 'M' },
    asOf: '2026-11-30T00:00:00.000Z',
    listScope: 'published_on_chain',
    definitions: 'https://hey.test/methodology#counts',
    byChain: [],
  },
  disclaimer: 'D',
  chainNote: 'Pages HEY publishes on Base.',
};
const baseDays = { chainId: 8453, days: [], volumeNote: 'V', launchesNote: 'L', shipsNote: 'S', notCollected: { reason: 'chain_days_not_collected', message: 'HEY collects no chain days on Base yet. Absent is not zero.' }, disclaimer: 'D' };

describe('MCP chain inputs (I7)', () => {
  it('lists the same tool names, and every chainId input is optional with Robinhood Chain as its default', async () => {
    const requested: URL[] = [];
    const client = await connect(requested);
    const tools = (await client.listTools()).tools;
    expect(tools.map((tool) => tool.name).sort()).toEqual([...HEY_MCP_TOOLS, ...HEY_MCP_GATED_TOOLS].map((tool) => tool.name).sort());
    const withChain = tools.filter((tool) => 'chainId' in ((tool.inputSchema.properties ?? {}) as Record<string, unknown>));
    expect(withChain.length).toBeGreaterThan(0);
    for (const tool of withChain) {
      expect(tool.inputSchema.required ?? [], tool.name).not.toContain('chainId');
      const property = (tool.inputSchema.properties as Record<string, { description?: string }>).chainId!;
      expect(property.description ?? '', tool.name).toMatch(/4663/);
    }
    expect(requested).toHaveLength(0);
  });

  it('offers exactly 4663, 8453, 1, 56 and 99901 on every chainId input (WP3.3; Ethereum 2026-12-07; BNB Smart Chain and Elysium 2026-12-11)', async () => {
    const client = await connect([]);
    const tools = (await client.listTools()).tools;
    const withChain = tools.filter((tool) => 'chainId' in ((tool.inputSchema.properties ?? {}) as Record<string, unknown>));
    expect(withChain.map((tool) => tool.name).sort()).toEqual(expect.arrayContaining(['chain_overview', 'find_projects', 'get_changes', 'get_contract']));
    for (const tool of withChain) {
      const property = (tool.inputSchema.properties as Record<string, { anyOf?: { const?: unknown }[]; enum?: unknown[] }>).chainId!;
      const values = property.enum ?? (property.anyOf ?? []).map((option) => option.const);
      expect([...values].sort((a, b) => Number(a) - Number(b)), tool.name).toEqual([1, 56, 4663, 8453, 99901]);
    }
  });

  it('reads Base only where a call names it: projects, changes and the chain days', async () => {
    const requested: URL[] = [];
    const client = await connect(requested);
    const listed = await client.callTool({ name: 'find_projects', arguments: { chainId: 8453, query: 'aegis', sort: 'marketCap' } });
    const text = (listed.content as { text: string }[])[0]!.text;
    expect(text).toMatch(/Verified Builder on Base/);
    expect(text).toMatch(/Not applied on chain 8453: sort/);
    expect(text).toMatch(/Activity status not scored yet/);
    await client.callTool({ name: 'get_changes', arguments: { chainId: 8453 } });
    await client.callTool({ name: 'get_changes', arguments: {} });
    const days = await client.callTool({ name: 'chain_overview', arguments: { chainId: 8453 } });
    expect((days.content as { text: string }[])[0]!.text).toMatch(/UNKNOWN: HEY collects no chain days on Base/);
    expect(requested.map((url) => `${url.pathname}?${url.searchParams.get('chain') ?? ''}`)).toEqual(['/api/projects?8453', '/api/changes?8453', '/api/changes?', '/api/chain?8453']);
    // Nothing a call did not name went to another chain: the default find_projects reads Robinhood Chain's catalogue.
    requested.length = 0;
    await client.callTool({ name: 'find_projects', arguments: { query: 'aegis' } });
    expect(requested[0]!.searchParams.has('chain')).toBe(false);
  });

  it('reads Ethereum only where a call names chain 1 (2026-12-07): changes and the chain days carry it, the default does not', async () => {
    const requested: URL[] = [];
    const client = await connect(requested);
    await client.callTool({ name: 'get_changes', arguments: { chainId: 1 } });
    await client.callTool({ name: 'chain_overview', arguments: { chainId: 1 } });
    await client.callTool({ name: 'get_changes', arguments: {} });
    expect(requested.map((url) => `${url.pathname}?${url.searchParams.get('chain') ?? ''}`)).toEqual(['/api/changes?1', '/api/chain?1', '/api/changes?']);
  });

  it('reads BNB Smart Chain and Elysium only where a call names chain 56 or 99901 (2026-12-11): changes and the chain days carry it, the default does not', async () => {
    const requested: URL[] = [];
    const client = await connect(requested);
    await client.callTool({ name: 'get_changes', arguments: { chainId: 56 } });
    await client.callTool({ name: 'chain_overview', arguments: { chainId: 99901 } });
    await client.callTool({ name: 'get_changes', arguments: {} });
    expect(requested.map((url) => `${url.pathname}?${url.searchParams.get('chain') ?? ''}`)).toEqual(['/api/changes?56', '/api/chain?99901', '/api/changes?']);
  });

  it('reads a contract on 4663 when the call names no chain, and resolves hey://contract/4663/<address>', async () => {
    const requested: URL[] = [];
    const client = await connect(requested);
    const address = '0xcab100000000000000000000000000000000cb07';
    await client.callTool({ name: 'get_contract', arguments: { address } });
    expect(requested.map((url) => url.pathname)).toEqual([`/api/contracts/4663/${address}`]);
    const resource = await client.readResource({ uri: `hey://contract/4663/${address}` });
    expect((resource.contents[0] as { text: string }).text.length).toBeGreaterThan(0);
    expect(requested.map((url) => url.pathname)).toEqual([`/api/contracts/4663/${address}`, `/api/contracts/4663/${address}`]);
  });
});
