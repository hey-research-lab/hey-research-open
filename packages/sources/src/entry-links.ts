import { decodeEntities } from './html';

/**
 * What a project's own changelog or feed entry links to that someone else can check (2026-11-29, the founder:
 * "ketatkan changelog, pilihan B"; CLAUDE.md product rule 9).
 *
 * A changelog line is the project's own word: HEY cannot prove it is true. It can say whether the entry links out to
 * evidence a reader can open and check — a commit, a pull request or a release on GitHub or GitLab, a transaction or
 * an address page on a block explorer, a published package version. This module reads the entry's own body (never
 * the page's navigation), keeps the links it can place, and classifies each by host and path. Pure: it never fetches
 * a URL an entry names (HEY reads no URL an entry names, the SSRF rule), and it decides nothing — the words are
 * display only (`entryEvidenceWords`, `@hey/scoring`).
 */
export const ENTRY_EVIDENCE_KINDS = ['commit', 'pull_request', 'release', 'transaction', 'address', 'package'] as const;
export type EntryEvidenceKind = (typeof ENTRY_EVIDENCE_KINDS)[number];

export type EntryEvidenceLink = { kind: EntryEvidenceKind; url: string };

/** The rule's version, stored beside the links so a later reading can tell which rule read them. */
export const ENTRY_LINKS_RULE = 'entry-links-v1';

/** At most this many links kept from one entry: a link farm never floods the evidence. */
export const MAX_ENTRY_EVIDENCE_LINKS = 10;
/** The longest entry body read for links, and the longest URL kept. */
const MAX_ENTRY_BODY = 20_000;
const MAX_URL = 2_048;

const HEX40 = /^0x[0-9a-f]{40}$/i;
const HEX64 = /^0x[0-9a-f]{64}$/i;
const SHA = /^[0-9a-f]{7,40}$/i;
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const VERSION = /^v?\d+(?:\.\d+){0,3}(?:[-+][0-9A-Za-z.-]{1,60})?$/;

/**
 * Block explorers: Robinhood Chain's (`robinhoodchain.blockscout.com`, `robin.etherscan.io`, the hosts
 * `ROBINHOOD_EXPLORER_HOSTS` names), any Blockscout instance (`*.blockscout.com`), Etherscan and its Etherscan-style
 * siblings. Exact hosts or a named suffix only: a lookalike host is no explorer.
 */
const EXPLORER_HOSTS: ReadonlySet<string> = new Set([
  'etherscan.io',
  'basescan.org',
  'arbiscan.io',
  'polygonscan.com',
  'bscscan.com',
  'lineascan.build',
  'scrollscan.com',
  'blastscan.io',
  'snowtrace.io',
  'ftmscan.com',
  'gnosisscan.io',
  'celoscan.io',
  'era.zksync.network',
]);
const EXPLORER_SUFFIXES = ['.blockscout.com', '.etherscan.io'] as const;

const isExplorerHost = (host: string): boolean => EXPLORER_HOSTS.has(host) || EXPLORER_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);

const segmentsOf = (pathname: string): string[] =>
  pathname
    .split('/')
    .filter((part) => part !== '')
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });

/**
 * The kind of checkable evidence one URL is, or undefined when it is none — a homepage, a repository's front page, a
 * docs page, a blog post, an explorer's home. Only http(s), no credentials, a URL of bounded length.
 */
export function classifyEntryEvidenceLink(url: string): EntryEvidenceLink | undefined {
  if (url.length > MAX_URL) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
  if (parsed.username !== '' || parsed.password !== '') return undefined;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const parts = segmentsOf(parsed.pathname);
  parsed.hash = '';
  const clean = parsed.toString();
  const link = (kind: EntryEvidenceKind): EntryEvidenceLink => ({ kind, url: clean });

  if (host === 'github.com') {
    const [owner, repo, section, ...rest] = parts;
    if (!owner || !repo || !NAME.test(owner) || !NAME.test(repo)) return undefined;
    if (section === 'commit' && rest[0] && SHA.test(rest[0])) return link('commit');
    if (section === 'pull' && rest[0] && /^\d{1,9}$/.test(rest[0])) return link('pull_request');
    if (section === 'releases' && rest[0] === 'tag' && rest[1]) return link('release');
    return undefined;
  }

  if (host === 'gitlab.com') {
    // `group/subgroup/project/-/commit/<sha>`: everything before `-` is the project path.
    const dash = parts.indexOf('-');
    if (dash < 2) return undefined;
    const [section, id] = parts.slice(dash + 1);
    if (section === 'commit' && id && SHA.test(id)) return link('commit');
    if (section === 'merge_requests' && id && /^\d{1,9}$/.test(id)) return link('pull_request');
    if ((section === 'releases' || section === 'tags') && id) return link('release');
    return undefined;
  }

  if (isExplorerHost(host)) {
    const [section, id] = parts;
    if (section === 'tx' && id && HEX64.test(id)) return link('transaction');
    if ((section === 'address' || section === 'token') && id && HEX40.test(id)) return link('address');
    return undefined;
  }

  // A published package version: never a package's front page, which names no version.
  if (host === 'npmjs.com') {
    // `/package/<name>/v/<version>` or `/package/@scope/<name>/v/<version>`.
    const at = parts[0] === 'package' ? (parts[1]?.startsWith('@') ? 3 : 2) : -1;
    if (at > 0 && parts[at] === 'v' && parts[at + 1] && VERSION.test(parts[at + 1]!)) return link('package');
    return undefined;
  }
  if (host === 'pypi.org') {
    const [section, name, version] = parts;
    if (section === 'project' && name && NAME.test(name) && version && VERSION.test(version)) return link('package');
    return undefined;
  }
  if (host === 'crates.io') {
    const [section, name, version] = parts;
    if (section === 'crates' && name && NAME.test(name) && version && VERSION.test(version)) return link('package');
    return undefined;
  }
  return undefined;
}

/** Every `href` value and bare http(s) URL in a bounded body, in order. Linear: bounded quantifiers, one pass each. */
function urlsInBody(body: string, base: string | undefined): string[] {
  const text = body.slice(0, MAX_ENTRY_BODY);
  const found: { at: number; url: string }[] = [];
  const href = /\bhref\s*=\s*["']([^"'<>\s]{1,2048})["']/gi;
  let match: RegExpExecArray | null;
  while ((match = href.exec(text)) !== null) found.push({ at: match.index, url: decodeEntities(match[1]!) });
  // A bare URL in text or Markdown (`[a commit](https://github.com/…)`), stopping at a quote, bracket or space.
  const bare = /https?:\/\/[^\s<>"'()[\]{}]{1,2048}/gi;
  while ((match = bare.exec(text)) !== null) found.push({ at: match.index, url: decodeEntities(match[0]).replace(/[.,;:!?]+$/, '') });
  found.sort((a, b) => a.at - b.at);
  const urls: string[] = [];
  for (const { url } of found) {
    try {
      urls.push(base === undefined ? new URL(url).toString() : new URL(url, base).toString());
    } catch {
      // Not a URL: skipped.
    }
  }
  return urls;
}

/**
 * The checkable evidence an entry's own body links to, deduplicated, in the order the body gives it, at most
 * {@link MAX_ENTRY_EVIDENCE_LINKS}. An empty array is a reading — the body links none — never an unknown.
 */
export function entryEvidenceLinks(bodies: readonly string[], base?: string): EntryEvidenceLink[] {
  const seen = new Set<string>();
  const links: EntryEvidenceLink[] = [];
  for (const body of bodies) {
    for (const url of urlsInBody(body, base)) {
      const link = classifyEntryEvidenceLink(url);
      if (!link || seen.has(link.url)) continue;
      seen.add(link.url);
      links.push(link);
      if (links.length >= MAX_ENTRY_EVIDENCE_LINKS) return links;
    }
  }
  return links;
}
