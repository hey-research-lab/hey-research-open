/**
 * `@hey-research-lab/sdk` (2026-09-19): HEY Research's public API as typed calls.
 *
 * Everything exported here is either a call the API answers, a shape it
 * answers with, or the error it throws. There is nothing that ranks by
 * price, values a token or names a wallet, because HEY does not do those.
 */
export { DEFAULT_BASE_URL, HeyClient, USER_AGENT, type FetchLike, type HeyClientOptions, type HeyRateLimitOptions, type QueryParams } from './client';
export { HeyApiError, retryAfterSeconds, type HeyApiErrorCode, type HeyApiErrorOptions } from './error';
export { cursorPages, itemsOf, nextOffsetPages, totalPages } from './paging';
export { SDK_VERSION } from './version';
/* How an agent answer ended (2026-11-09, additive): `status` narrowed. */
export { HEY_AGENT_STATUSES, isAmbiguous, isNotFound, isOk, type HeyAgentKnownStatus, type HeyAgentStatus } from './agent-status';
/* The public state vocabularies' known values (2026-11-13, additive): open lists, never closed unions. */
export {
  HEY_ACTIVITY_STATUSES,
  HEY_BUILD_MOMENTUM_WITHHELD_REASONS,
  HEY_CHAIN_STANDINGS,
  HEY_CONTRACT_CONTROL_COUNTERPARTY_KINDS,
  HEY_CONTRACT_CONTROL_EVENT_KINDS,
  HEY_CONTRACT_CONTROL_TARGET_KINDS,
  HEY_DISCOVERY_GAP_WITHHELD_REASONS,
  HEY_OFFICIAL_X_LINK_HOLDS,
  HEY_RESEARCH_LEVELS,
  HEY_CODE_WEEK_VERDICTS,
  HEY_SHIP_CONTEXT_REASONS,
  HEY_SHIP_ENTRY_LINK_KINDS,
  HEY_SHIP_VERIFICATIONS,
  HEY_SOURCE_CONTEXT_REASONS,
  HEY_STILL_BUILDING_WITHHELD_REASONS,
  HEY_TOKEN_MARKET_REASONS,
  HEY_TOKEN_MARKET_STATUSES,
  HEY_TOKEN_VERIFICATION_REASONS,
  HEY_TOKEN_VERIFICATION_STATUSES,
  HEY_UNKNOWN_ACTIVITY_REASONS,
  HEY_AGENT_CLAIM_STATUSES,
  HEY_AGENT_FRESHNESS_STATUSES,
  HEY_AGENT_UNKNOWN_CATEGORIES,
  HEY_AGENT_EVIDENCE_KINDS,
  HEY_SOURCE_FRESHNESS_STATES,
  HEY_STILL_BUILDING_STATES,
  HEY_UNDER_THE_RADAR_STATES,
  HEY_UNDER_THE_RADAR_REASONS,
  HEY_VERIFIED_BUILDER_WITHHELD_REASONS,
  HEY_OFFICIAL_X_STATUSES,
  HEY_OFFICIAL_X_STATUS_REASONS,
  HEY_OFFICIAL_X_CORROBORATIONS,
  HEY_LAUNCH_STAGES,
  HEY_PRECISIONS,
  HEY_CODE_SUBSTANCE_BASES,
  HEY_CODE_WEEK_READINGS,
  HEY_CHAIN_ACTIVITY_WITHHELD_REASONS,
  HEY_PARTNER_ACTIVITY_STATUSES,
  HEY_PARTNER_BUILDER_STATUSES,
  HEY_SCAN_CARD_REASONS,
  HEY_SCAN_RESEARCH_STATES,
  HEY_PARTNER_COVERAGE_STATES,
  HEY_TOKEN_LOOKUP_STATUSES,
  HEY_API_ERROR_REASONS,
  HEY_WEBHOOK_DISABLED_CAUSES,
  HEY_SCAN_UNAVAILABLE_REASONS,
  HEY_SOURCE_TERMS_WITHHELD_REASONS,
  HEY_RECORD_AGE_WITHHELD_REASONS,
  HEY_PROOF_OF_SHIP_TIE_KINDS,
  HEY_PROOF_OF_SHIP_TIE_REASONS,
  HEY_PROOF_OF_SHIP_DEPLOYER_TIE_GAPS,
  HEY_PROOF_OF_SHIP_ATTESTATION_STATES,
  HEY_PROOF_OF_SHIP_WINDOW_WITHHELD_REASONS,
  HEY_MARKET_INTEGRITY_COLLAPSE_LEVELS,
  HEY_MARKET_INTEGRITY_LOCK_STATES,
  HEY_MARKET_INTEGRITY_EVENT_KINDS,
} from './vocabulary';
/* Receiving webhooks (2026-09-26): verify, parse, deduplicate. */
export {
  HeyWebhookError,
  isReplay,
  parseSignatureHeader,
  parseWebhookEvent,
  timingSafeEqualHex,
  verifyWebhookSignature,
  WEBHOOK_DEFAULT_TOLERANCE_SECONDS,
  WEBHOOK_DELIVERY_ID_HEADER,
  WEBHOOK_EVENT_ID_HEADER,
  WEBHOOK_EVENT_TYPES,
  WEBHOOK_PUBLISHED_ONLY_TYPES,
  WEBHOOK_PAYLOAD_VERSION,
  WEBHOOK_PAYLOAD_VERSION_HEADER,
  WEBHOOK_SIGNATURE_HEADER,
  type VerifyWebhookSignatureInput,
  type WebhookSeenStore,
  type WebhookVerification,
  type WebhookVerificationFailure,
} from './webhooks';
/*
 * The response and query shapes, one file per family (2026-09-26). `export
 * type *` makes a type added to any of them public without an edit here.
 */
export type * from './types/projects';
export type * from './types/feeds';
export type * from './types/misc';
export type * from './types/changes';
export type * from './types/snapshot';
export type * from './types/contracts';
export type * from './types/webhooks';
export type * from './types/alerts';
export type * from './types/usage';
export type * from './types/graph';
export type * from './types/hey';
export type * from './types/agent';
export type * from './types/v4-hooks';
export type * from './types/terminal';
