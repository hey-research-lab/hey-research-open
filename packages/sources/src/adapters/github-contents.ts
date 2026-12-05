import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { opt } from '../optional';
import { GITHUB_DEFAULT_BASE_URL, githubNameRefused, githubRepoPath, githubRepoSchema, githubUserPath, isGithubName, type GithubSearchHit } from './github';

/**
 * Repository files and owner listings — the reads behind the weak-candidate
 * re-judge and the builder-account sweeps (2026-09-05).
 *
 * A repository whose description merely says "Robinhood Chain" is a weak
 * candidate; its README or its `foundry.toml` naming the chain id or the RPC
 * host is a deployment marker. Reading the file is one request, and the
 * answer settles a candidate that would otherwise sit PENDING forever (154
 * of them did, on 2026-09-04).
 */

/** Files are read raw; anything past this is not a README anyone reads. */
export const GITHUB_FILE_MAX_BYTES = 256 * 1024;

const CACHE_TTL_SECONDS = 24 * 3_600;

const rawHeaders = (token?: string): Record<string, string> => ({
  accept: 'application/vnd.github.raw+json',
  'x-github-api-version': '2022-11-28',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

export type GithubFileInput = {
  owner: string;
  repo: string;
  /** Path inside the repository; omitted means the README GitHub itself resolves. */
  path?: string;
  baseUrl?: string;
  token?: string;
  /**
   * A larger cap for a file HEY parses rather than reads as prose (a Foundry
   * broadcast carries every receipt), never above `GITHUB_RECORD_MAX_BYTES`.
   */
  maxBytes?: number;
  /**
   * The commit to read the file at (2026-11-27, a Base page's deployment records): a full 40-hex commit id, so the
   * record HEY read and the commit its evidence names are one. Anything else is refused (`canHandle`); omitted, GitHub's
   * default branch.
   */
  ref?: string;
};

/** A full commit id, lower-case: the only `ref` a file or tree read takes. */
export const GITHUB_COMMIT_SHA = /^[0-9a-f]{40}$/;

/** The ceiling a caller may raise one file's cap to. */
export const GITHUB_RECORD_MAX_BYTES = 2 * 1024 * 1024;

export type GithubFileContent = {
  path: string;
  text: string;
};

/** Repository file text: the README (`/readme`) or one path (`/contents/{path}`). */
export function createGithubFileAdapter(): SourceAdapter<GithubFileInput, GithubFileContent> {
  return {
    name: 'github-contents',

    canHandle(input) {
      return (
        isGithubName(input.owner) &&
        isGithubName(input.repo) &&
        (input.path === undefined || (!input.path.includes('..') && !input.path.startsWith('/'))) &&
        (input.ref === undefined || GITHUB_COMMIT_SHA.test(input.ref))
      );
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<GithubFileContent>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const path = input.path ?? 'README';
      const repoPath = githubRepoPath(input.owner, input.repo);
      // A file path is read segment by segment; a `.` or `..` step is never one.
      const fileSegments = input.path ? input.path.split('/') : undefined;
      if (!repoPath || fileSegments?.some((segment) => segment === '.' || segment === '..')) return githubNameRefused(ctx);
      if (input.ref !== undefined && !GITHUB_COMMIT_SHA.test(input.ref)) return githubNameRefused(ctx);
      const at = input.ref ? `?ref=${input.ref}` : '';
      const url = fileSegments
        ? `${base}${repoPath}/contents/${fileSegments.map(encodeURIComponent).join('/')}${at}`
        : `${base}${repoPath}/readme${at}`;

      return performSourceFetch(
        ctx,
        {
          url,
          headers: rawHeaders(input.token),
          maxBytes: Math.min(Math.max(input.maxBytes ?? GITHUB_FILE_MAX_BYTES, 1), GITHUB_RECORD_MAX_BYTES),
        },
        {
          // Raw media type: the body is the file, not a JSON envelope.
          schema: z.string(),
          parse: (body) => body,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (text): GithubFileContent => ({ path, text }),
        },
      );
    },
  };
}

/**
 * Repositories of one account, most recently pushed first.
 *
 * `/users/{login}/repos` answers for organisations as well as users, which
 * matters because the accounts worth sweeping are a mix of both. Forks are
 * dropped here for the same reason as in search: a fork is someone else's code.
 */
const ownerReposSchema = z.array(
  githubRepoSchema.extend({
    name: z.string(),
    owner: z.object({ login: z.string() }).nullish(),
    topics: z.array(z.string()).nullish(),
  }),
);

export type GithubOwnerReposInput = {
  owner: string;
  baseUrl?: string;
  token?: string;
  page?: number;
  perPage?: number;
};

/**
 * One page of an account's repositories (round-8 audit, 2026-09-18). Forks
 * are dropped from `repositories`, so the caller pages on `pageSize` — the
 * raw row count — not on what survived: a page of 100 with 24 forks used to
 * read as a short last page and end the sweep early.
 */
export type GithubOwnerReposPage = {
  repositories: GithubSearchHit[];
  /** Rows on the page before forks were dropped. */
  pageSize: number;
};

const toDate = (value: string | null | undefined): Date | undefined => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

export function createGithubOwnerReposAdapter(): SourceAdapter<GithubOwnerReposInput, GithubOwnerReposPage> {
  return {
    name: 'github-owner-repos',

    canHandle(input) {
      return isGithubName(input.owner);
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<GithubOwnerReposPage>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const perPage = Math.min(input.perPage ?? 100, 100);
      const page = Math.max(1, Math.floor(input.page ?? 1));
      const userPath = githubUserPath(input.owner);
      if (!userPath) return githubNameRefused(ctx);
      const url = `${base}${userPath}/repos?type=owner&sort=pushed&direction=desc&per_page=${perPage}&page=${page}`;

      return performSourceFetch(
        ctx,
        {
          url,
          headers: {
            accept: 'application/vnd.github+json',
            'x-github-api-version': '2022-11-28',
            ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
          },
        },
        {
          schema: ownerReposSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): GithubOwnerReposPage => ({
            pageSize: raw.length,
            repositories: raw
              .filter((item) => item.fork !== true)
              .map((item) => ({
                fullName: item.full_name,
                owner: item.owner?.login ?? item.full_name.split('/')[0] ?? input.owner,
                name: item.name,
                url: item.html_url ?? `https://github.com/${item.full_name}`,
                topics: item.topics ?? [],
                isArchived: item.archived ?? false,
                isFork: item.fork ?? false,
                isTemplate: item.is_template ?? false,
                ...opt('description', item.description ?? undefined),
                ...opt('homepage', item.homepage ?? undefined),
                ...opt('defaultBranch', item.default_branch),
                ...opt('latestPushAt', toDate(item.pushed_at)),
                ...opt('createdAt', toDate(item.created_at)),
                ...opt('stars', item.stargazers_count),
                ...opt('sizeKb', item.size),
              })),
          }),
        },
      );
    },
  };
}

/**
 * Every path in a repository, in one read (founder decision D1, 2026-09-30).
 *
 * Deploy records sit in known places — `broadcast/<Script>/<chainId>/`,
 * `deployments/<network>/`, `ignition/deployments/chain-<id>/`, a
 * `deployments*.json` — often below a `contracts/` or `packages/…` folder, so
 * listing directories one at a time would cost a request per level. The
 * recursive tree of the default branch answers every path at once; GitHub
 * truncates very large trees and says so, and HEY keeps that flag rather than
 * reading a partial tree as the whole repository.
 */
export const GITHUB_TREE_MAX_BYTES = 4 * 1024 * 1024;
/**
 * The most a caller may ask a tree read to take (`GithubTreeInput.maxBytes`, 2026-12-03, Base growth pass): GitHub
 * truncates a recursive tree at about 7 MB and says so, so 8 MB reads every tree GitHub answers whole or truncated.
 * Only another chain's deployment-record lane asks for it: 16 Base repositories failed `TOO_LARGE` at 4 MB on every
 * daily retry. Every other caller keeps {@link GITHUB_TREE_MAX_BYTES}.
 */
export const GITHUB_TREE_LARGE_MAX_BYTES = 8 * 1024 * 1024;

const treeSchema = z.object({
  sha: z.string(),
  truncated: z.boolean().optional(),
  tree: z
    .array(
      z.object({
        path: z.string(),
        type: z.string(),
        size: z.number().int().nonnegative().optional(),
      }),
    )
    .max(200_000),
});

export type GithubTree = {
  /** Blob paths only: a submodule (`commit`) is someone else's repository, a `tree` is only a folder. */
  files: { path: string; size?: number }[];
  truncated: boolean;
};

export type GithubTreeInput = {
  owner: string;
  repo: string;
  baseUrl?: string;
  token?: string;
  /** A full 40-hex commit id to read the tree at (2026-11-27); omitted, the default branch's `HEAD`. */
  ref?: string;
  /** The answer's size cap: {@link GITHUB_TREE_MAX_BYTES} when omitted, never above {@link GITHUB_TREE_LARGE_MAX_BYTES}. */
  maxBytes?: number;
};

export function createGithubTreeAdapter(): SourceAdapter<GithubTreeInput, GithubTree> {
  return {
    name: 'github-tree',

    canHandle(input) {
      return isGithubName(input.owner) && isGithubName(input.repo) && (input.ref === undefined || GITHUB_COMMIT_SHA.test(input.ref));
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<GithubTree>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const repoPath = githubRepoPath(input.owner, input.repo);
      if (!repoPath || (input.ref !== undefined && !GITHUB_COMMIT_SHA.test(input.ref))) return githubNameRefused(ctx);
      return performSourceFetch(
        ctx,
        {
          url: `${base}${repoPath}/git/trees/${input.ref ?? 'HEAD'}?recursive=1`,
          headers: {
            accept: 'application/vnd.github+json',
            'x-github-api-version': '2022-11-28',
            ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
          },
          maxBytes: Math.min(Math.max(input.maxBytes ?? GITHUB_TREE_MAX_BYTES, 1), GITHUB_TREE_LARGE_MAX_BYTES),
        },
        {
          schema: treeSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): GithubTree => ({
            files: raw.tree
              .filter((entry) => entry.type === 'blob')
              .map((entry) => ({ path: entry.path, ...opt('size', entry.size) })),
            truncated: raw.truncated === true,
          }),
        },
      );
    },
  };
}

/**
 * The commit the default branch points at, in one request (2026-11-27, founder "ok buat 1, 2 dan 4": a Base page's own
 * repository's deployment records). `GET /repos/{owner}/{repo}/commits/HEAD` with GitHub's `sha` media type answers the
 * bare 40-hex commit id, so the tree and every file of one read are taken at that commit (`ref`) and the evidence names
 * the commit the record was read at, never a branch that moves.
 */
export type GithubHeadCommitInput = { owner: string; repo: string; baseUrl?: string; token?: string };
export type GithubHeadCommit = { sha: string };

export function createGithubHeadCommitAdapter(): SourceAdapter<GithubHeadCommitInput, GithubHeadCommit> {
  return {
    name: 'github-head-commit',

    canHandle(input) {
      return isGithubName(input.owner) && isGithubName(input.repo);
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<GithubHeadCommit>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const repoPath = githubRepoPath(input.owner, input.repo);
      if (!repoPath) return githubNameRefused(ctx);
      return performSourceFetch(
        ctx,
        {
          url: `${base}${repoPath}/commits/HEAD`,
          headers: {
            accept: 'application/vnd.github.sha',
            'x-github-api-version': '2022-11-28',
            ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
          },
          maxBytes: 1_024,
        },
        {
          schema: z.string().regex(GITHUB_COMMIT_SHA),
          parse: (body) => body.trim().toLowerCase(),
          cacheTtlSeconds: 3_600,
          normalize: (sha): GithubHeadCommit => ({ sha }),
        },
      );
    },
  };
}

/**
 * An account's own public profile (2026-10-18, X-posted repositories): only the two links it declares —
 * the X handle (`twitter_username`) and its website (`blog`) — and whether it is a user or an organisation.
 * Read only for the owner of a repository a project's official X account posted, to ask whether the
 * repository's side names that account or the project's site back. No name, e-mail, location or follower
 * count leaves the adapter.
 *
 * And how many public repositories the account holds (`public_repos`, 2026-10-19, the site-link pointback
 * ruling): a name shared by a small account's repository is a tie, the same name inside an organisation of
 * hundreds is not (`builders/site-link-pointback.ts`). A count of the account's code, never of people.
 */
export type GithubOwnerProfileInput = { owner: string; baseUrl?: string; token?: string };
export type GithubOwnerProfile = {
  login: string;
  kind: 'User' | 'Organization' | 'Other';
  twitterUsername?: string;
  blog?: string;
  publicRepos?: number;
  /**
   * When GitHub created the account (`created_at`, 2026-12-05, A-8's owner rule on Base): with `publicRepos`, how fast a
   * personal account publishes repositories. A date about the account's code, never about a person.
   */
  createdAt?: Date;
};

const ownerProfileSchema = z
  .object({
    login: z.string().max(100),
    type: z.string().max(40).nullish(),
    twitter_username: z.string().max(64).nullish(),
    blog: z.string().max(2_048).nullish(),
    public_repos: z.number().int().nonnegative().nullish(),
    created_at: z.string().max(40).nullish(),
  })
  .passthrough();

const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;

/** GitHub's `created_at` as a date; undefined when absent or unreadable (unknown is not a date). */
function ownerCreatedAt(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const at = new Date(value);
  return Number.isFinite(at.getTime()) ? at : undefined;
}

export function createGithubOwnerProfileAdapter(): SourceAdapter<GithubOwnerProfileInput, GithubOwnerProfile> {
  return {
    name: 'github-owner-profile',
    canHandle: (input) => isGithubName(input.owner) && input.owner.length <= 100,
    fetch(input, ctx: SourceContext): Promise<SourceResult<GithubOwnerProfile>> {
      const base = (input.baseUrl ?? GITHUB_DEFAULT_BASE_URL).replace(/\/$/, '');
      const userPath = githubUserPath(input.owner);
      if (!userPath) return githubNameRefused(ctx);
      return performSourceFetch(
        ctx,
        {
          url: `${base}${userPath}`,
          headers: {
            accept: 'application/vnd.github+json',
            'x-github-api-version': '2022-11-28',
            ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
          },
        },
        {
          schema: ownerProfileSchema,
          parse: (body) => JSON.parse(body) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): GithubOwnerProfile => {
            const handle = raw.twitter_username?.trim().replace(/^@/, '');
            const blog = raw.blog?.trim();
            return {
              login: raw.login,
              kind: raw.type === 'User' || raw.type === 'Organization' ? raw.type : 'Other',
              ...opt('twitterUsername', handle && X_HANDLE.test(handle) ? handle : undefined),
              ...opt('blog', blog && blog.length > 0 ? blog : undefined),
              ...opt('publicRepos', typeof raw.public_repos === 'number' ? raw.public_repos : undefined),
              ...opt('createdAt', ownerCreatedAt(raw.created_at)),
            };
          },
        },
      );
    },
  };
}
