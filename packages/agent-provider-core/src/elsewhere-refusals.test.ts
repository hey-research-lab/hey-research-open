import { describe, expect, it } from 'vitest';

import { ambiguousElsewhereRefusal, elsewhereNotReadRefusal, NOT_PUBLISHED_CODE, type AgentComposeContext } from './compose/common';
import { agentIntelligenceResponseSchema } from './schema';

/**
 * The agent contract never says "not published" for a page it could not check or for several pages on another chain
 * (2026-12-06, state-machine audit B-3, B-4), and its `error.reason` is an open machine code (B-10).
 */
const BASE = 'https://heyresearch.xyz';
const ctx: AgentComposeContext = {
  baseUrl: BASE,
  chainId: 4663,
  chainName: 'Robinhood Chain',
  now: new Date('2026-12-06T09:00:00.000Z'),
  disclaimer: 'Research only.',
  selfUrl: `${BASE}/api/agent/research_project?q=aerodrome`,
  query: { chainId: 4663, q: 'aerodrome' },
};

describe('the agent contract’s not-found answers for other chains', () => {
  it('other chains not read: the code the path answered, the message qualified, reason published_elsewhere_not_read', () => {
    const response = elsewhereNotReadRefusal(ctx, 'research_project', NOT_PUBLISHED_CODE, 'HEY holds no published project matching that name or ticker.');
    expect(response.status).toBe('not_found');
    expect(response.error).toMatchObject({ code: NOT_PUBLISHED_CODE, reason: 'published_elsewhere_not_read' });
    expect(response.error!.message.text).toContain('Robinhood Chain only: HEY could not check its other chains just now');
    expect(agentIntelligenceResponseSchema.safeParse(response).success).toBe(true);
  });

  it('several pages on another chain: the ambiguity shape, HEY picks none, never not_published', () => {
    const response = ambiguousElsewhereRefusal(ctx, 'research_project', [
      { slug: 'aerodrome-finance', name: 'Aerodrome Finance', url: `${BASE}/project/aerodrome-finance` },
      { slug: 'aerodrome-slipstream', name: 'Aerodrome Slipstream', url: `${BASE}/project/aerodrome-slipstream` },
    ]);
    expect(response.status).toBe('ambiguous');
    expect(response.error).toMatchObject({ code: 'ambiguous', reason: 'published_on_another_chain' });
    expect(response.candidates?.map((candidate) => candidate.slug)).toEqual(['aerodrome-finance', 'aerodrome-slipstream']);
    expect(response.answer.text).toContain('on another chain only, these do: aerodrome-finance, aerodrome-slipstream');
    expect(response.answer.text).not.toMatch(/holds no published project/);
    expect(agentIntelligenceResponseSchema.safeParse(response).success).toBe(true);
  });

  it('a reason added later still passes the contract schema (open, never a closed literal)', () => {
    const response = elsewhereNotReadRefusal(ctx, 'research_project', 'not_found', 'x');
    const later = { ...response, error: { ...response.error!, reason: 'chain_not_live' } };
    expect(agentIntelligenceResponseSchema.safeParse(later).success).toBe(true);
  });
});
