import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { GITHUB_DEFAULT_BASE_URL, githubNameRefused, githubRepoPath, isGithubName, type GithubRepoInput } from './github';

/**
 * When a repository first added a file (2026-12-01, the BNB Smart Chain groundwork; D5 for BSC as advisor A4 amended it).
 *
 * A copied repository that includes the original team's deployment record passes D5's receipt check: the receipts are
 * real and the names match. What a copy cannot change cheaply is when the record file entered *its* history. So a BSC
 * record counts only when the commit that first added the file is dated no more than 14 days after the block time of
 * the transaction it names (`chains/bsc/record-date.ts` decides; this adapter only reads).
 *
 * `GET /repos/{owner}/{repo}/commits?path=<path>&sha=<commit>&per_page=100`, newest first. A page shorter than a full
 * one holds the file's whole history, and its last commit is the oldest — the one that added the file at that path; a
 * full page means more, and the caller reads the page GitHub's `Link` header names `last` (whose last commit is the
 * oldest). So at most two requests. GitHub's `next` link on a path listing can name a page that answers empty (read
 * 2026-12-01), so `last` is the one the caller follows, and an empty answer there is "not read", never a date.
 * A commit's date is the later of its author and committer dates (both can be set by hand; the later one withholds more).
 * Nothing about who wrote the commit is kept: the schema does not parse a name, e-mail or login.
 */
export type GithubFileHistoryInput = GithubRepoInput & {
  /** The file's path in the repository, as the tree names it. */
  path: string;
  /** The commit the record was read at: history is listed from there back. */
  ref: string;
  /** 1-based page of {@link GITHUB_FILE_HISTORY_PER_PAGE} commits; 1 when absent. */
  page?: number;
};

/** Commits a page: a record file's history is short, so one page almost always holds all of it. */
export const GITHUB_FILE_HISTORY_PER_PAGE = 100;

export type GithubFileHistoryPage = {
  /** The oldest commit on this page (its last row), or null when GitHub lists none for the path on this page. */
  oldest: { sha: string; datedAt: Date } | null;
  /** Rows on the page: fewer than {@link GITHUB_FILE_HISTORY_PER_PAGE} means the page ends the history. */
  rows: number;
  /** The last page GitHub's `Link` header names: the page holding the oldest commit. Absent when it names none. */
  lastPage?: number;
};

const SHA_PATTERN = /^[0-9a-f]{7,64}$/i;

const historySchema = z.array(
  z.object({
    sha: z.string(),
    commit: z.object({
      author: z.object({ date: z.string().nullish() }).nullish(),
      committer: z.object({ date: z.string().nullish() }).nullish(),
    }),
  }),
);

const toDate = (value: string | null | undefined): Date | undefined => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

/** The page number a `Link` header names as `rel="last"`; undefined when it names none. */
export function linkLastPage(link: string | undefined): number | undefined {
  if (!link) return undefined;
  for (const part of link.split(',')) {
    if (!/;\s*rel="?last"?/i.test(part)) continue;
    const url = /<([^>]+)>/.exec(part)?.[1];
    if (!url) continue;
    try {
      const page = Number(new URL(url).searchParams.get('page'));
      if (Number.isInteger(page) && page > 0) return page;
    } catch {
      continue;
    }
  }
  return undefined;
}

const CACHE_TTL_SECONDS = 86_400;

export function createGithubFileHistoryAdapter(): SourceAdapter<GithubFileHistoryInput, GithubFileHistoryPage> {
  return {
    name: 'github-file-history',

    canHandle(input) {
      return isGithubName(input.owner) && isGithubName(input.repo) && SHA_PATTERN.test(input.ref) && input.path.length > 0 && !input.path.startsWith('/');
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<GithubFileHistoryPage>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const repoPath = githubRepoPath(input.owner, input.repo);
      if (!repoPath || !SHA_PATTERN.test(input.ref)) return githubNameRefused(ctx);
      // Encoded rather than concatenated, so parameter values cannot alter the URL.
      const query = new URLSearchParams({
        path: input.path,
        sha: input.ref,
        per_page: String(GITHUB_FILE_HISTORY_PER_PAGE),
        ...(input.page !== undefined && input.page > 1 ? { page: String(Math.floor(input.page)) } : {}),
      });
      return performSourceFetch(
        ctx,
        {
          url: `${base}${repoPath}/commits?${query.toString()}`,
          headers: {
            accept: 'application/vnd.github+json',
            'x-github-api-version': '2022-11-28',
            ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
          },
        },
        {
          schema: historySchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw, response): GithubFileHistoryPage => {
            const entry = raw[raw.length - 1];
            const lastPage = linkLastPage(response.link);
            const dates = entry ? [toDate(entry.commit.author?.date), toDate(entry.commit.committer?.date)].filter((date): date is Date => date !== undefined) : [];
            const datedAt = dates.length > 0 ? new Date(Math.max(...dates.map((date) => date.getTime()))) : undefined;
            return {
              oldest: entry && datedAt ? { sha: entry.sha, datedAt } : null,
              rows: raw.length,
              ...(lastPage !== undefined ? { lastPage } : {}),
            };
          },
        },
      );
    },
  };
}
