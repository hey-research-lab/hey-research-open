import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';

/**
 * How many private security reports HEY has filed, from HEY's own public repository (2026-12-26, founder "Ya, bina"):
 * `data/advisories.json` in github.com/hey-research-lab/security, on `main`.
 *
 * The file holds totals: how many advisories were filed, on how many projects, how many are in each state, and how many
 * more reports went outside GitHub. It is written once a day by HEY from its own GitHub account, the only one that can
 * read a private advisory. What leaves the parser is those totals and the day they were read. The per-team list of
 * published advisories in the same file is not read here: `/security` prints its teams from the hall of fame, by hand.
 *
 * The totals must add up (the published ones HEY filed, plus accepted, in triage, closed and unreachable, is every
 * advisory filed); a file that does not is refused, never half read. One request, no token: the file is public.
 */
export const SECURITY_COUNTS_REPOSITORY = 'hey-research-lab/security';
export const SECURITY_COUNTS_PATH = 'data/advisories.json';
export const SECURITY_COUNTS_RAW_BASE_URL = 'https://raw.githubusercontent.com';
/** About 4 KB on 2026-12-26. */
const MAX_BYTES = 256 * 1024;
const CACHE_TTL_SECONDS = 3600;

const count = z.number().int().nonnegative().max(1_000_000);

export const githubSecurityCountsSchema = z
  .object({
    asOf: z.iso.date(),
    filed: z.object({ advisories: count, projects: count }),
    elsewhere: z.object({ moreThan: count }),
    states: z.object({
      published: count,
      publishedOpenedByTeams: count,
      acceptedNotPublished: count,
      triage: count,
      closed: count,
      notReachable: count,
    }),
  })
  .refine(
    ({ filed, states: s }) => s.published - s.publishedOpenedByTeams + s.acceptedNotPublished + s.triage + s.closed + s.notReachable === filed.advisories,
    'the states of the advisories HEY filed must add up to the filed count',
  )
  .refine(({ filed, states: s }) => s.publishedOpenedByTeams <= s.published && filed.projects <= filed.advisories, 'a part is larger than its whole');

export type SecurityCounts = {
  /** The day HEY read the states on GitHub, `YYYY-MM-DD`. */
  asOf: string;
  advisoriesFiled: number;
  projects: number;
  /** Reports sent outside GitHub, rounded down. */
  elsewhereMoreThan: number;
  published: number;
  /** Of `published`, advisories the teams opened themselves, crediting HEY (not among `advisoriesFiled`). */
  publishedOpenedByTeams: number;
  acceptedNotPublished: number;
  triage: number;
  closed: number;
  notReachable: number;
};

export function createGithubSecurityCountsAdapter(): SourceAdapter<{ baseUrl?: string }, SecurityCounts> {
  return {
    name: 'github-security-counts',
    canHandle: () => true,
    fetch(input, ctx: SourceContext): Promise<SourceResult<SecurityCounts>> {
      const base = (input.baseUrl ?? SECURITY_COUNTS_RAW_BASE_URL).replace(/\/$/, '');
      return performSourceFetch(
        ctx,
        {
          url: `${base}/${SECURITY_COUNTS_REPOSITORY}/main/${SECURITY_COUNTS_PATH}`,
          headers: { accept: 'application/json, text/plain' },
          allowedContentTypes: ['application/json', 'text/plain'],
          maxBytes: MAX_BYTES,
        },
        {
          schema: githubSecurityCountsSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): SecurityCounts => ({
            asOf: raw.asOf,
            advisoriesFiled: raw.filed.advisories,
            projects: raw.filed.projects,
            elsewhereMoreThan: raw.elsewhere.moreThan,
            published: raw.states.published,
            publishedOpenedByTeams: raw.states.publishedOpenedByTeams,
            acceptedNotPublished: raw.states.acceptedNotPublished,
            triage: raw.states.triage,
            closed: raw.states.closed,
            notReachable: raw.states.notReachable,
          }),
        },
      );
    },
  };
}
