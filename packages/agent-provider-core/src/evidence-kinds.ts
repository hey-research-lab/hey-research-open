import type { AgentEvidenceKindCode } from '@hey/scoring/agent-words';

/**
 * What a claim rests on (2026-09-30, round 4): every claim in the agent
 * contract names the kind of basis it restates, whether or not that basis has
 * a typed evidence id.
 *
 * A typed id (`ship:`, `state:`, `source:` …) is cited only where a canonical
 * evidence record exists and resolves at `/api/evidence/{id}`. Many claims
 * have none, honestly: a rule's output, a count over the ledger, a coverage
 * state, a market reading. Those say so here instead of carrying an invented
 * id. The kind never makes a claim stronger than its FACT / DERIVED / UNKNOWN
 * tag.
 */
// The list and its meanings live in `@hey/scoring/agent-words` (2026-11-30, the state registry), re-exported unchanged.
export { AGENT_EVIDENCE_KIND_MEANINGS, AGENT_EVIDENCE_KINDS } from '@hey/scoring/agent-words';
export type AgentEvidenceKind = AgentEvidenceKindCode;
