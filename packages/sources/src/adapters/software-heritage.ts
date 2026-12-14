import { z } from 'zod';

import { errorResult, type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';

/**
 * Software Heritage's "Save code now" (2026-12-14, founder "okay proceed": the record survives deletion). When HEY reads
 * a project's own GitHub repository it asks Software Heritage — the public archive of source code run by Inria and
 * UNESCO — to archive it, so the code a ship came from stays readable by anyone after the repository is deleted or made
 * private. Two calls, both anonymous, from the worker only:
 *
 *   POST /api/1/origin/save/git/url/<origin url>/   ask for a save; answers the save request (one object)
 *   GET  /api/1/origin/save/<request id>/            the request's state later: accepted, run, visited, snapshot
 *
 * Rate limits, measured 2026-12-14 on archive.softwareheritage.org (the `X-RateLimit-*` headers) and read in swh-web's
 * own throttling settings (`swh_save_origin`: `{"default": "120/h", "POST": "10/h"}`): an anonymous caller, keyed by its
 * IP, may POST ten save requests an hour and make 120 other save-scope calls an hour (a GET by id answered
 * `X-RateLimit-Limit: 120`). HEY's budgets sit well under both (`software-heritage`, `software-heritage-status`).
 *
 * The answer is Zod-validated; what HEY keeps is the request's id, its own words for the request, the task and the visit
 * as Software Heritage wrote them, the visit's date and the snapshot's SWHID. Nothing about the project is sent but the
 * repository's public URL. HEY never fetches an archive page at render: the browse link is built from the origin URL (`@hey/scoring/archive-words`).
 */
export const SOFTWARE_HERITAGE_API_BASE_URL = 'https://archive.softwareheritage.org/api/1';

/**
 * The only origins HEY asks Software Heritage to save: a GitHub repository's canonical URL, `https://github.com/<owner>/<repo>`,
 * with the characters GitHub allows in a name and nothing after it. The path form of the save URL needs no escaping for
 * these (the docs ask for the query form only for a space or a question mark).
 */
export const SOFTWARE_HERITAGE_GITHUB_ORIGIN = /^https:\/\/github\.com\/[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

/** A snapshot's SWHID: the intrinsic, checkable id of what the archive holds for the visit. */
const SNAPSHOT_SWHID = /^swh:1:snp:[0-9a-f]{40}$/;
const NOTE_MAX = 280;
const CACHE_TTL_SECONDS = 0;
/** One save request is a small object; anything near this is not the answer HEY knows. */
const MAX_BYTES = 64 * 1024;

const dateText = z
  .string()
  .max(64)
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: 'not a date' });

/** The provider's own words for each state, kept as read (open: Software Heritage may add one). */
const providerWord = z.string().trim().min(1).max(40);

const saveRequestSchema = z.object({
  id: z.number().int().positive(),
  origin_url: z.string().url().max(2048),
  visit_type: z.literal('git'),
  save_request_date: dateText,
  /** `accepted`, `rejected` or `pending` (the docs, 2026-12-14). */
  save_request_status: providerWord,
  /** `not created`, `pending`, `scheduled`, `running`, `succeeded` or `failed`. */
  save_task_status: providerWord,
  /** `full`, `partial`, `not_found` or `failed` once visited; null before. */
  visit_status: providerWord.nullable().optional(),
  visit_date: dateText.nullable().optional(),
  snapshot_swhid: z.string().max(80).nullable().optional(),
  note: z.string().max(4096).nullable().optional(),
});

export type SoftwareHeritageSaveRequest = {
  /** Software Heritage's id for the save request. */
  requestId: number;
  /** The origin as Software Heritage stores it (trailing slash dropped). */
  originUrl: string;
  requestedAt: Date;
  requestStatus: string;
  taskStatus: string;
  visitStatus: string | null;
  visitDate: Date | null;
  /** `swh:1:snp:<40 hex>`, null when absent or not in that form. */
  snapshotSwhid: string | null;
  /** Software Heritage's note on the request (why it was rejected), cut to 280 characters; null when empty. */
  note: string | null;
};

function normalize(raw: z.infer<typeof saveRequestSchema>): SoftwareHeritageSaveRequest {
  const note = raw.note?.trim() ?? '';
  const snapshot = raw.snapshot_swhid?.trim().toLowerCase() ?? '';
  return {
    requestId: raw.id,
    originUrl: raw.origin_url,
    requestedAt: new Date(raw.save_request_date),
    requestStatus: raw.save_request_status.toLowerCase(),
    taskStatus: raw.save_task_status.toLowerCase(),
    visitStatus: raw.visit_status ? raw.visit_status.toLowerCase() : null,
    visitDate: raw.visit_date ? new Date(raw.visit_date) : null,
    snapshotSwhid: SNAPSHOT_SWHID.test(snapshot) ? snapshot : null,
    note: note ? note.slice(0, NOTE_MAX) : null,
  };
}

export type SoftwareHeritageSaveInput = { originUrl: string; baseUrl?: string };
export type SoftwareHeritageStatusInput = { requestId: number; baseUrl?: string };

const HEADERS = { accept: 'application/json' } as const;

/** POST a save request for one GitHub repository. Refuses (BLOCKED_URL, no request) any origin that is not one. */
export function createSoftwareHeritageSaveAdapter(): SourceAdapter<SoftwareHeritageSaveInput, SoftwareHeritageSaveRequest> {
  return {
    name: 'software-heritage-save',
    canHandle(input) {
      return SOFTWARE_HERITAGE_GITHUB_ORIGIN.test(input.originUrl);
    },
    fetch(input, ctx: SourceContext): Promise<SourceResult<SoftwareHeritageSaveRequest>> {
      if (!SOFTWARE_HERITAGE_GITHUB_ORIGIN.test(input.originUrl)) {
        return Promise.resolve(errorResult(ctx, 'BLOCKED_URL', 'not a GitHub repository URL', { cacheTtlSeconds: 0 }));
      }
      const base = (input.baseUrl ?? SOFTWARE_HERITAGE_API_BASE_URL).replace(/\/$/, '');
      return performSourceFetch(
        ctx,
        { url: `${base}/origin/save/git/url/${input.originUrl}/`, method: 'POST', headers: HEADERS, maxBytes: MAX_BYTES },
        { schema: saveRequestSchema, parse: (body) => JSON.parse(body), cacheTtlSeconds: CACHE_TTL_SECONDS, normalize },
      );
    },
  };
}

/** GET one save request by its id: where the archive's visit stands. */
export function createSoftwareHeritageSaveStatusAdapter(): SourceAdapter<SoftwareHeritageStatusInput, SoftwareHeritageSaveRequest> {
  return {
    name: 'software-heritage-status',
    canHandle(input) {
      return Number.isSafeInteger(input.requestId) && input.requestId > 0;
    },
    fetch(input, ctx: SourceContext): Promise<SourceResult<SoftwareHeritageSaveRequest>> {
      if (!Number.isSafeInteger(input.requestId) || input.requestId <= 0) {
        return Promise.resolve(errorResult(ctx, 'INVALID_RESPONSE', 'not a save request id', { cacheTtlSeconds: 0 }));
      }
      const base = (input.baseUrl ?? SOFTWARE_HERITAGE_API_BASE_URL).replace(/\/$/, '');
      return performSourceFetch(
        ctx,
        { url: `${base}/origin/save/${input.requestId}/`, headers: HEADERS, maxBytes: MAX_BYTES },
        { schema: saveRequestSchema, parse: (body) => JSON.parse(body), cacheTtlSeconds: CACHE_TTL_SECONDS, normalize },
      );
    },
  };
}
