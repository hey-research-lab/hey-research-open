import { describe, expect, it } from 'vitest';

import { MACHINE_SURFACES_HOME_ONLY } from '@hey/scoring/chain-words';

import { renderAgentResponseText } from '../adapters/text';
import { agentChangeSchema, agentIntelligenceResponseSchema } from '../schema';
import { agentChange, publishedOnAnotherChainRefusal, refusal, type AgentComposeContext } from './common';

/**
 * State-machine words (2026-11-30): a slug the website publishes only on Base answers `not_found` with where it is
 * published (never "HEY holds no published project"), and a change reads the words HEY's pages print.
 */
const NOW = new Date('2026-11-30T09:00:00.000Z');
const BASE = 'https://hey.test';
const ctx: AgentComposeContext = { baseUrl: BASE, chainId: 4663, chainName: 'Robinhood Chain', now: NOW, disclaimer: 'Research only.', selfUrl: `${BASE}/api/agent/research_project?project=aegis`, query: { chainId: 4663, project: 'aegis' } };

describe('a page published only on another chain', () => {
  const elsewhere = { publishedOn: [{ chainId: 8453, chain: 'Base', standing: 'Verified Builder on Base' }], pageUrl: `${BASE}/project/aegis` };

  it('keeps not_found and its code, and adds the reason, the chains and the page (additive)', () => {
    const answer = publishedOnAnotherChainRefusal(ctx, 'research_project', elsewhere);
    expect(agentIntelligenceResponseSchema.parse(answer)).toBeTruthy();
    expect(answer.status).toBe('not_found');
    expect(answer.error).toMatchObject({ code: 'not_found', reason: 'published_on_another_chain', publishedOn: elsewhere.publishedOn, pageUrl: `${BASE}/project/aegis` });
    expect(answer.error?.message.text).toBe(`Verified Builder on Base. ${MACHINE_SURFACES_HOME_ONLY} The page is ${BASE}/project/aegis.`);
    expect(answer.error?.message.text).not.toMatch(/holds no published project/);
  });

  it('keeps the code a name or an address answered (not_published), with the same reason and page (2026-12-04)', () => {
    const answer = publishedOnAnotherChainRefusal(ctx, 'research_project', elsewhere, 'not_published');
    expect(agentIntelligenceResponseSchema.parse(answer)).toBeTruthy();
    expect(answer.status).toBe('not_found');
    expect(answer.error).toMatchObject({ code: 'not_published', reason: 'published_on_another_chain', pageUrl: `${BASE}/project/aegis` });
  });

  it('leaves a plain not_found as it was', () => {
    const plain = refusal(ctx, 'research_project', 'not_found', 'not_found', 'HEY holds no published project with the slug "aegis".');
    expect(plain.error).not.toHaveProperty('reason');
    expect(plain.error).not.toHaveProperty('publishedOn');
  });
});

describe('a change in the reader’s words', () => {
  const event = {
    id: 'state:2ac87a66-1b2c-4d3e-8f90-0123456789ab:verification:9',
    revision: 1,
    type: 'token.verification_changed',
    domain: 'token',
    precision: 'OBSERVED',
    occurredAt: null,
    detectedAt: '2026-11-29T08:00:00.000Z',
    recordedAt: '2026-11-29T08:00:01.000Z',
    summary: 'Token verification moved from Unverified to Verified',
    evidence: [],
    source: 'hey_state',
  };
  const project = { slug: 'chit', url: `${BASE}/project/chit` };

  it('prints readerSummary ?? summaryCurrent ?? summary', () => {
    expect(agentChange({ ...event, readerSummary: 'Token check: now “Project names this contract” (was “Not named by the project”)' }, project, BASE).summary.text).toBe(
      'Token check: now “Project names this contract” (was “Not named by the project”)',
    );
    expect(agentChange({ ...event, summaryCurrent: 'Dated words' }, project, BASE).summary.text).toBe('Dated words');
    expect(agentChange(event, project, BASE).summary.text).toBe('Token verification moved from Unverified to Verified');
  });

  it('carries an entry’s link words beside the backing only where the entry’s links were read', () => {
    const ship = { ...event, id: 'ship:00000000-0000-0000-0000-000000000004', type: 'build.ship', domain: 'build', summary: 'Mint from the dashboard', facts: { verification: 'SOURCE_LINKED' } };
    const linked = agentChange({ ...ship, entryLinks: { links: [{ kind: 'commit' }] } }, project, BASE);
    expect(linked.entryEvidence).toBe('Links a commit');
    expect(agentChangeSchema.parse(linked)).toBeTruthy();
    expect(agentChange({ ...ship, entryLinks: { links: [] } }, project, BASE).entryEvidence).toBe('Project’s own word');
    expect(agentChange(ship, project, BASE)).not.toHaveProperty('entryEvidence');
  });
});

describe('the text adapter', () => {
  it('prints the refusal’s message', () => {
    const text = renderAgentResponseText(publishedOnAnotherChainRefusal(ctx, 'builder_status', { publishedOn: [{ chainId: 8453, chain: 'Base', standing: 'Published on Base' }], pageUrl: `${BASE}/project/aegis` }));
    expect(text).toContain('Published on Base.');
  });
});
