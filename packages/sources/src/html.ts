import { isNotAReleaseFeedUrl } from './feed-kind';
import { ROBINHOOD_EXPLORER_URL } from './http/explorer-api';
import { registrableHost } from './registrable';
import { classifySecurityLink } from './security-links';
import { algorandAppIdStatementsIn, algorandAppLink } from './algorand/app-links';
import { solanaExplorerAccountLink } from './solana/explorer-links';

/**
 * Minimal HTML metadata extraction.
 *
 * HEY reads a small, fixed set of head elements and never renders or stores raw
 * HTML, so a full DOM parser would be a dependency without a payoff. Everything
 * extracted is decoded and tag-stripped before use (PRD V4 section 27).
 *
 * Linear in the page (2026-09-27, audit G S1): the extractor used five
 * regexes that each rescanned to the end of the page from every unclosed
 * `<a`, `<meta`, `<link` or `<title`, so a hostile 2 MB page held the worker's
 * event loop for about three minutes, after the fetch timeout had stopped
 * applying. One scanner now reads the page left to right once, extraction
 * reads at most `MAX_EXTRACT_CHARS`, and every text helper is a single pass.
 */

/**
 * Named entities worth decoding. Numeric entities are handled generically below;
 * this covers the named ones that actually turn up in project titles and prose.
 * Anything unknown is left verbatim rather than mangled.
 */
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  // typography
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  laquo: '«',
  raquo: '»',
  prime: '′',
  // symbols and currency
  times: '×',
  minus: '−',
  plusmn: '±',
  deg: '°',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  rarr: '→',
  larr: '←',
};

/** U+FFFD, what HTML substitutes for a reference to no character. */
export const REPLACEMENT_CHARACTER = '�';

/**
 * A numeric reference's character, clamped (2026-09-27, audit G S3). HTML maps
 * NUL, a surrogate and anything past U+10FFFF to U+FFFD; `String.fromCodePoint`
 * throws on the last, so one `&#99999999;` in a title made the whole page
 * unreadable and the read was filed as a network failure.
 */
const codePointText = (code: number): string =>
  Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : REPLACEMENT_CHARACTER;

/** Bounded alternatives, so a long run of letters or digits cannot make one match expensive. */
const ENTITY_PATTERN = /&(#[xX][0-9a-fA-F]{1,16}|#[0-9]{1,16}|[a-zA-Z]{1,32});/g;

export function decodeEntities(value: string): string {
  return value.replace(ENTITY_PATTERN, (match, entity: string) => {
    const known = ENTITIES[entity.toLowerCase()];
    if (known !== undefined) return known;
    if (entity.startsWith('#x') || entity.startsWith('#X')) return codePointText(Number.parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return codePointText(Number.parseInt(entity.slice(1), 10));
    return match;
  });
}

/**
 * Replace every `<…>` with a space in one pass (2026-09-27, audit G S1).
 * `/<[^>]*>/g` restarted its scan at each `<`, so text with many `<` and no
 * `>` cost the square of its length. The next `>` is found once and reused
 * until the scan passes it; a `<` with no `>` after it stays text, as before.
 */
function stripTags(value: string): string {
  const parts: string[] = [];
  let position = 0;
  let close = -2;
  for (;;) {
    const open = value.indexOf('<', position);
    if (open === -1) break;
    if (close !== -1 && close < open) close = value.indexOf('>', open);
    if (close === -1) break;
    parts.push(value.slice(position, open), ' ');
    position = close + 1;
  }
  parts.push(value.slice(position));
  return parts.join('');
}

/** Strip every tag, decode entities and collapse whitespace. */
export function sanitizeText(value: string): string {
  return decodeEntities(stripTags(value))
    .replace(/\s+/g, ' ')
    .trim();
}

const isSpace = (code: number): boolean => code === 32 || (code >= 9 && code <= 13);

/**
 * A tag's attributes, read left to right once (2026-09-27, audit G S1). The
 * first occurrence of a name wins, as the regex it replaces did; names are
 * lower-cased; values are raw (not yet entity-decoded). `tag` runs from `<`
 * to the first `>`, so it is bounded by the scanner's tag cap.
 */
function parseAttributes(tag: string): Map<string, string> {
  const attributes = new Map<string, string>();
  const end = tag.endsWith('>') ? tag.length - 1 : tag.length;
  let index = 1;
  while (index < end && !isSpace(tag.charCodeAt(index)) && tag[index] !== '/') index += 1;
  while (index < end) {
    while (index < end && (isSpace(tag.charCodeAt(index)) || tag[index] === '/')) index += 1;
    const nameStart = index;
    while (index < end && !isSpace(tag.charCodeAt(index)) && tag[index] !== '=' && tag[index] !== '/') index += 1;
    if (index === nameStart) {
      index += 1; // a stray `=`
      continue;
    }
    const name = tag.slice(nameStart, index).toLowerCase();
    while (index < end && isSpace(tag.charCodeAt(index))) index += 1;
    let value = '';
    if (tag[index] === '=') {
      index += 1;
      while (index < end && isSpace(tag.charCodeAt(index))) index += 1;
      const quote = tag[index];
      if (quote === '"' || quote === "'") {
        const closing = tag.indexOf(quote, index + 1);
        const valueEnd = closing === -1 || closing > end ? end : closing;
        value = tag.slice(index + 1, valueEnd);
        index = valueEnd + 1;
      } else {
        const valueStart = index;
        while (index < end && !isSpace(tag.charCodeAt(index))) index += 1;
        value = tag.slice(valueStart, index);
      }
    }
    if (!attributes.has(name)) attributes.set(name, value);
  }
  return attributes;
}

const attr = (attributes: Map<string, string>, name: string): string | undefined => {
  const raw = attributes.get(name);
  return raw === undefined ? undefined : decodeEntities(raw).trim();
};

/**
 * How much of a page extraction reads (2026-09-27, audit G recommendation 1):
 * the first 512 Ki characters. A page's head, its icons and its navigation
 * links sit at the top; the 2 MB the website adapter accepts still serves
 * change detection and the mention check, which read the whole body.
 */
export const MAX_EXTRACT_CHARS = 512 * 1024;
/** A tag longer than this is not one HEY reads (a real `<meta>` or `<a>` is well under 1 KB). */
export const MAX_TAG_CHARS = 8 * 1024;
/** Anchors examined per page; links are capped per kind as well. */
export const MAX_ANCHORS = 4_000;
/** Raw title text handed to the sanitizer. */
const MAX_TITLE_CHARS = 8 * 1024;

const WANTED_TAGS = new Set(['title', 'meta', 'link', 'a']);

const isTagNameCode = (code: number): boolean =>
  (code >= 97 && code <= 122) || (code >= 65 && code <= 90) || (code >= 48 && code <= 57);

type ScannedTag = { name: 'meta' | 'link' | 'a'; attributes: Map<string, string> };

/**
 * One left-to-right pass yielding the tags extraction reads (2026-09-27,
 * audit G S1). The next `>` is found once and reused until the scan passes
 * it, so an unclosed tag costs one search however many follow it; a tag over
 * `MAX_TAG_CHARS` is skipped; the title's closing tag is looked for once.
 */
function scanTags(html: string, visit: (tag: ScannedTag) => void): { title?: string } {
  const result: { title?: string } = {};
  let close = -2;
  // The closing `</title` is searched for once: with none in the page, every later `<title>` would search again.
  let titleSearched = false;
  let open = html.indexOf('<');
  while (open !== -1) {
    let nameEnd = open + 1;
    while (nameEnd < html.length && nameEnd - open <= 6 && isTagNameCode(html.charCodeAt(nameEnd))) nameEnd += 1;
    const name = html.slice(open + 1, nameEnd).toLowerCase();
    const boundary = html.charCodeAt(nameEnd);
    const wanted =
      WANTED_TAGS.has(name) && (Number.isNaN(boundary) || isSpace(boundary) || boundary === 47 || boundary === 62);
    if (!wanted) {
      open = html.indexOf('<', open + 1);
      continue;
    }
    if (close !== -1 && close < nameEnd) close = html.indexOf('>', nameEnd);
    if (close === -1) break; // no `>` after this point: no complete tag remains
    if (close - open > MAX_TAG_CHARS) {
      open = html.indexOf('<', open + 1);
      continue;
    }
    let next = close + 1;
    if (name === 'title') {
      if (!titleSearched) {
        titleSearched = true;
        const closing = /<\/title/gi;
        closing.lastIndex = next;
        const found = closing.exec(html);
        if (found) {
          result.title = html.slice(next, Math.min(found.index, next + MAX_TITLE_CHARS));
          next = found.index;
        }
      }
    } else {
      visit({ name: name as ScannedTag['name'], attributes: parseAttributes(html.slice(open, close + 1)) });
    }
    open = html.indexOf('<', next);
  }
  return result;
}

/**
 * A public forge repository linked from a page (2026-09-27, brief §18–19):
 * GitLab.com or Codeberg only, never a self-hosted instance. Counted, not
 * ingested — HEY has no forge adapter and measured no real use of one; the
 * harvester records how many pages link one, so building an adapter rests on
 * a number.
 */
export type ForgeRepoLink = {
  forge: 'gitlab' | 'codeberg';
  /** Canonical `https://<forge host>/<path>`. */
  url: string;
  /** `group/…/project` on GitLab, `owner/repo` on Codeberg. */
  path: string;
};

export type HtmlMetadata = {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  /**
   * The site's own name for itself (2026-10-14): `og:site_name`, else the
   * `application-name` meta. Never the `<title>`, which carries taglines and
   * page names ("Home | …"). Read by the display-name rule only to respell a
   * name the page already carries (`packages/domain/src/projects/display-name.ts`).
   */
  siteName?: string;
  ogImage?: string;
  /**
   * The site's own square icon (2026-09-08): an `apple-touch-icon` first,
   * else a PNG or SVG `icon`. Never a `.ico`, which is too small for a card,
   * and never `og:image`, which is usually a wide banner. Resolved to an
   * absolute URL. A logo source for projects that have a site and nothing else.
   */
  iconUrl?: string;
  canonicalUrl?: string;
  /** Discovered RSS/Atom feeds, resolved to absolute URLs. */
  feedUrls: string[];
  /**
   * Repository links the page itself publishes.
   *
   * This is what makes a GitHub mapping authoritative: the project linked to the
   * repository from a site it controls. A name or ticker match never qualifies
   * (PRD V4 section 26, real-data ingestion §7).
   */
  githubUrls: string[];
  /** Documentation links published by the page. */
  docsUrls: string[];
  /** GitLab.com and Codeberg repository links the page publishes (see `ForgeRepoLink`). */
  forgeUrls: ForgeRepoLink[];
  /**
   * Audit-report and bug-bounty links the page publishes (2026-09-28): only
   * the allow-listed shapes of `classifySecurityLink` — an auditor's or bounty
   * platform's own host, or an audit or bounty page on the project's own site
   * or GitHub. Security context, never identity and never a ship.
   */
  securityUrls: string[];
  /**
   * Contract pages the site links on a Robinhood Chain explorer (2026-10-02),
   * as `https://<explorer>/address/0x…` with the address lower-cased: what a
   * project's own site names as its contracts — HoodLock's site links its
   * locker this way. Addresses only; whether each is a contract (and not an
   * account) is checked on chain before anything is registered.
   */
  contractUrls: string[];
  /**
   * Contract pages the site links on a Base explorer (multichain WP2.5, 2026-11-17): `basescan.org` or
   * `base.blockscout.com`, address or token pages, kept as `https://base.blockscout.com/address/0x…` with the address
   * lower-cased. Never mixed with `contractUrls` (Robinhood Chain's): an address names a contract only on its own chain.
   * Read only for a page HEY holds for Base; registering one is the Base contract read's (`chains/base/contract-reads.ts`).
   */
  baseContractUrls: string[];
  /**
   * Contract pages the site links on an Ethereum mainnet explorer (2026-12-01, the Ethereum dark phase): `etherscan.io`
   * or `eth.blockscout.com`, exact hosts (never a testnet's), address or token pages, kept as
   * `https://eth.blockscout.com/address/0x…` with the address lower-cased. Read only for a page HEY holds for Ethereum;
   * an Etherscan link is a host the site linked, never an API HEY reads (D12). Collected beside the other kinds: it takes
   * nothing from them.
   */
  ethereumContractUrls: string[];
  /**
   * Contract pages the site links on an Elysium explorer (2026-12-01, the Elysium groundwork; D5 for Elysium): Kinetiq's
   * explorer path (`elysium.kinetiq.xyz/explorer/address|token/0x…`, never `/testnet-explorer/`, chain 99801) or Elyscan
   * (`elyscan.live`), kept as `https://elysium.kinetiq.xyz/explorer/address/0x…` with the address lower-cased. An
   * identifier only: HEY never fetches either explorer (a bot checkpoint; no terms). Read only for a page HEY holds for
   * Elysium; collected beside the other kinds, taking nothing from them.
   */
  elysiumContractUrls: string[];
  /**
   * Contract pages the site links on BscScan (2026-12-01, the BNB Smart Chain groundwork; D5 for BSC): the mainnet host
   * only (`bscscan.com/address|token/0x…`, `www.` allowed) — never `testnet.bscscan.com` (chain 97) or
   * `opbnb.bscscan.com` (opBNB, 204) — kept as `https://bscscan.com/address/0x…` with the address lower-cased. An
   * identifier only: HEY never fetches BscScan (no API, label or scraped page). Read only for a page HEY holds for BSC;
   * collected beside the other kinds, taking nothing from them.
   */
  bscContractUrls: string[];
  /**
   * Contract pages the site links on an Arbitrum One explorer (2026-12-22, the Arbitrum One ruling; D5 for Arbitrum One):
   * `arbiscan.io` or `arbitrum.blockscout.com`, exact hosts only (never `nova.arbiscan.io`, chain 42170, or
   * `sepolia.arbiscan.io`, chain 421614), address or token pages, kept as `https://arbitrum.blockscout.com/address/0x…`
   * with the address lower-cased. An Arbiscan link is a host the site linked, never an API HEY reads (D12). Read only for
   * a page HEY holds for Arbitrum One; collected beside the other kinds, taking nothing from them.
   */
  arbitrumContractUrls: string[];
  /**
   * Accounts the site links on a Solana explorer (2026-12-02, Solana's read lanes, S1): `solscan.io/account|token/<id>`,
   * `explorer.solana.com/address/<id>` or `solana.fm/address/<id>` on mainnet (never `?cluster=devnet` or `testnet`),
   * kept as the canonical `https://solscan.io/account/<id>` with the base58 id **as written** — case is its meaning, so it
   * is never lower-cased (`solanaExplorerAccountLink`, advisor B4). An identifier only: HEY never fetches an explorer. At
   * most {@link MAX_LINKS_PER_KIND} + 1 are kept, so a page naming more than ten reads as a list of other people's
   * programs (the homepage and docs rule of Base's site read). Read only for a page HEY holds for Solana; collected beside
   * the other kinds, taking nothing from them.
   */
  solanaProgramUrls: string[];
  /**
   * Applications the site links on an Algorand explorer (2026-12-12, the Algorand groundwork; D5 for Algorand): Allo
   * (`allo.info/application/<id>`), Lora on mainnet (`lora.algokit.io/mainnet/application/<id>`) or Pera's explorer
   * (`explorer.perawallet.app/application/<id>`), exact hosts, never a testnet's, kept as the canonical
   * `https://allo.info/application/<id>`. An identifier only: HEY never fetches an explorer. At most
   * {@link MAX_LINKS_PER_KIND} + 1 are kept, so a page naming more than ten reads as a list. Read only for a page HEY holds
   * for Algorand; collected beside the other kinds, taking nothing from them. A reader that does not collect them leaves the
   * field absent.
   */
  algorandAppUrls?: string[];
  /**
   * App ids the page's own text states ("App ID: <n>", "Application ID #<n>"; 2026-12-12), outside its scripts and styles,
   * in page order, at most {@link MAX_LINKS_PER_KIND} + 1. Read only for a page HEY holds for Algorand.
   */
  algorandAppIdStatements?: string[];
  /**
   * X accounts the page links to (2026-10-02, outsider audit OA-A): the
   * lower-cased handles of `x.com/<handle>` / `twitter.com/<handle>` anchors,
   * a post's author included. What the project's own site says its account
   * is, to hold a listing's X link against.
   */
  xHandles: string[];
  /**
   * GitHub accounts the page names as its own (2026-12-03, the chain site read's organisation lane): a bare
   * `github.com/<owner>` anchor, or a `github.com/<owner>` entry in the page's own JSON-LD (`sameAs`), with GitHub's own
   * navigation paths left out ({@link GITHUB_RESERVED_OWNERS}). Lower-cased, at most {@link MAX_LINKS_PER_KIND}. An
   * account is not a repository: nothing here is mapped as one (`githubUrls` stays `owner/repo` only). A reader that does
   * not collect them leaves the field absent.
   */
  githubOrgUrls?: string[];
  /**
   * API descriptions the page links on its own domain (2026-12-20): a `<link rel="service-desc">` (RFC 8631) or an
   * anchor, kept only when the link's last path segment names an OpenAPI description ({@link isOpenApiPathSegment}:
   * `openapi*`, `swagger*`, `api-docs`, `api-docs.json`). At most {@link MAX_LINKS_PER_KIND}, fragments dropped. Read,
   * never called: the site pass counts its operations. A reader that does not collect them leaves the field absent.
   */
  apiDescriptionUrls?: string[];
};

/**
 * Whether a URL path's last segment names an OpenAPI description: `openapi.json`, `openapi.yaml`, `swagger.json`,
 * `api-docs`. The same test as the harvester's `isOpenApiPath` (`@hey/domain` harvest/links.ts); `html.test.ts`
 * holds the shapes.
 */
export function isOpenApiPathSegment(path: string): boolean {
  const last = (path.replace(/\/+$/, '').split('/').pop() ?? '').toLowerCase();
  return last.startsWith('openapi') || last.startsWith('swagger') || last === 'api-docs' || last === 'api-docs.json';
}

/** BscScan's mainnet address or token page (2026-12-01): the exact host only, `www.` allowed; never a testnet or opBNB. */
const BSC_EXPLORER_CONTRACT_LINK = /^https?:\/\/(?:www\.)?bscscan\.com\/(?:address|token)\/(0x[0-9a-fA-F]{40})(?:[/?#]|$)/i;

/** An Elysium explorer's address or token page (2026-12-01): Kinetiq's explorer path or Elyscan, never the testnet. */
const ELYSIUM_EXPLORER_CONTRACT_LINK = /^https?:\/\/(?:(?:www\.)?elysium\.kinetiq\.xyz\/explorer|(?:www\.)?elyscan\.live)\/(?:address|token)\/(0x[0-9a-fA-F]{40})(?:[/?#]|$)/i;

/** An Arbitrum One explorer's address or token page (2026-12-22): exact hosts only, `www.` allowed; never Nova or Sepolia. */
const ARBITRUM_EXPLORER_CONTRACT_LINK = /^https?:\/\/(?:www\.)?(?:arbiscan\.io|arbitrum\.blockscout\.com)\/(?:address|token)\/(0x[0-9a-fA-F]{40})(?:[/?#]|$)/i;

/** An Ethereum mainnet explorer's address or token page (2026-12-01): exact hosts only, `www.` allowed. */
const ETHEREUM_EXPLORER_CONTRACT_LINK = /^https?:\/\/(?:www\.)?(?:etherscan\.io|eth\.blockscout\.com)\/(?:address|token)\/(0x[0-9a-fA-F]{40})(?:[/?#]|$)/i;

/** A Solana explorer's host, before any parse (2026-12-02): the parse itself is `solanaExplorerAccountLink`'s. */
const SOLANA_EXPLORER_LINK = /^https?:\/\/(?:www\.)?(?:solscan\.io|explorer\.solana\.com|solana\.fm)\//i;

/** An Algorand explorer's host, before any parse (2026-12-12): the parse itself is `algorandAppLink`'s. */
const ALGORAND_EXPLORER_LINK = /^https?:\/\/(?:www\.)?(?:allo\.info|lora\.algokit\.io|explorer\.perawallet\.app)\//i;

/** A Base explorer's address or token page (multichain WP2.5): exact hosts only, `www.` allowed. */
const BASE_EXPLORER_CONTRACT_LINK = /^https?:\/\/(?:www\.)?(?:basescan\.org|base\.blockscout\.com)\/(?:address|token)\/(0x[0-9a-fA-F]{40})(?:[/?#]|$)/i;

/**
 * The explorer every HEY page links (`ROBINHOOD_EXPLORER_URL`): the host a
 * harvested contract link is stored on, whichever explorer the site linked.
 */
export const ROBINHOOD_EXPLORER_CANONICAL_HOST = new URL(ROBINHOOD_EXPLORER_URL).hostname;

/**
 * Robinhood Chain's block explorers (2026-10-02): the hosts a link to one of
 * a project's contracts lives on. Blockscout's, and since 2026-11-15
 * Etherscan's Robinhood Chain explorer, `robin.etherscan.io` (chain 4663 in
 * Etherscan's own chain list, `api.etherscan.io/v2/chainlist`), which sites
 * such as quotum.org/docs link their contracts on. Exact hosts only: any other
 * Etherscan host (`etherscan.io`, `basescan.org`) is another chain's.
 */
export const ROBINHOOD_EXPLORER_HOSTS: ReadonlySet<string> = new Set([ROBINHOOD_EXPLORER_CANONICAL_HOST, 'robin.etherscan.io']);

/**
 * The contract an explorer link names, as the canonical address-page URL and
 * its lower-cased address; undefined for any other link. `/address/0x…` and
 * `/token/0x…` both name one address, on either explorer: the URL is always
 * the Blockscout address page, so one address is one source whichever
 * explorer the site linked, and its chain reads as Robinhood Chain
 * (`sourceContractChainRaw`).
 */
export function explorerContractLink(url: string): { url: string; address: string } | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!ROBINHOOD_EXPLORER_HOSTS.has(host)) return undefined;
  const match = /^\/(?:address|token)\/(0x[0-9a-fA-F]{40})(?:\/|$)/.exec(parsed.pathname);
  if (!match) return undefined;
  const address = match[1]!.toLowerCase();
  return { url: `https://${ROBINHOOD_EXPLORER_CANONICAL_HOST}/address/${address}`, address };
}

/** Cap on links harvested from one page, so a link farm cannot flood ingestion. */
const MAX_LINKS_PER_KIND = 10;

/**
 * GitHub's own navigation paths, which are two-segment URLs that are not
 * repositories.
 *
 * A project whose declared website is itself hosted on github.com yields
 * `github.com/enterprise/premium-support`, `github.com/open-source/sponsors`
 * and friends from GitHub's page chrome. Harvesting those would attribute
 * GitHub's marketing pages to the project as if they were its code, which is
 * the same fabricated-attribution failure as importing an aggregator's feed.
 */
const GITHUB_RESERVED_OWNERS = new Set([
  'about',
  'account',
  'apps',
  'blog',
  'business',
  'codespaces',
  'collections',
  'contact',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'git-guides',
  'github',
  'github-copilot',
  'join',
  'login',
  'marketplace',
  'mobile',
  'newsroom',
  'notifications',
  'open-source',
  'orgs',
  'pricing',
  'readme',
  'security',
  'sessions',
  'settings',
  'signup',
  'site',
  'solutions',
  'sponsors',
  'team',
  'topics',
  'trending',
  'users',
]);

/** Repository sub-pages: `owner/repo/issues` is not a distinct repository. */
const GITHUB_REPO_SUBPATHS = new Set([
  'blob',
  'commit',
  'commits',
  'discussions',
  'issues',
  'pull',
  'pulls',
  'releases',
  'tree',
  'wiki',
]);

/** GitLab.com top-level paths that are the site's own pages, not a group. */
const GITLAB_RESERVED = new Set([
  '-', 'abuse_reports', 'admin', 'api', 'assets', 'dashboard', 'explore', 'groups', 'help', 'ide', 'import',
  'invites', 'jwt', 'oauth', 'pages', 'profile', 'projects', 'public', 'search', 'snippets', 'uploads', 'users',
]);

/** Codeberg (Forgejo) top-level paths that are the site's own pages, not an owner. */
const CODEBERG_RESERVED = new Set([
  '-', 'admin', 'api', 'assets', 'attachments', 'avatars', 'explore', 'issues', 'login', 'milestones',
  'notifications', 'org', 'pulls', 'repo', 'swagger', 'user',
]);

const FORGE_SEGMENT = /^[A-Za-z0-9_.-]{1,100}$/;

/**
 * The repository a GitLab.com or Codeberg URL names, or undefined. Like the
 * GitHub rule, only the repository's own root counts: `group/project` (any
 * depth of subgroups, at most eight) on GitLab, `owner/repo` on Codeberg.
 */
export function parseForgeRepoUrl(url: URL): ForgeRepoLink | undefined {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const segments = url.pathname.split('/').filter(Boolean);
  const last = segments.length - 1;
  if (last >= 0) segments[last] = segments[last]!.replace(/\.git$/i, '');
  if (!segments.every((segment) => FORGE_SEGMENT.test(segment))) return undefined;

  if (host === 'gitlab.com') {
    if (segments.length < 2 || segments.length > 8 || GITLAB_RESERVED.has(segments[0]!.toLowerCase())) return undefined;
    if (segments.includes('-')) return undefined;
    const path = segments.join('/');
    return { forge: 'gitlab', url: `https://gitlab.com/${path}`, path };
  }
  if (host === 'codeberg.org') {
    if (segments.length !== 2 || CODEBERG_RESERVED.has(segments[0]!.toLowerCase())) return undefined;
    const path = segments.join('/');
    return { forge: 'codeberg', url: `https://codeberg.org/${path}`, path };
  }
  return undefined;
}

export function extractHtmlMetadata(html: string, baseUrl?: string): HtmlMetadata {
  const meta: HtmlMetadata = { feedUrls: [], githubUrls: [], docsUrls: [], forgeUrls: [], securityUrls: [], contractUrls: [], baseContractUrls: [], ethereumContractUrls: [], elysiumContractUrls: [], bscContractUrls: [], arbitrumContractUrls: [], solanaProgramUrls: [], xHandles: [] };
  const xHandles = new Set<string>();
  let anchorsSeen = 0;
  const page = html.length > MAX_EXTRACT_CHARS ? html.slice(0, MAX_EXTRACT_CHARS) : html;

  const seenFeeds = new Set<string>();
  let touchIcon = false;
  let ogSiteName = false;
  const links = new ProjectLinks(baseUrl);

  const { title } = scanTags(page, ({ name, attributes }) => {
    if (name === 'meta') {
      const key = (attr(attributes, 'property') ?? attr(attributes, 'name'))?.toLowerCase();
      const content = attr(attributes, 'content');
      if (!key || !content) return;

      if (key === 'description') meta.description ??= sanitizeText(content);
      else if (key === 'og:title') meta.ogTitle ??= sanitizeText(content);
      else if (key === 'og:description') meta.ogDescription ??= sanitizeText(content);
      else if (key === 'og:site_name' && !ogSiteName) {
        // og:site_name outranks an application-name read earlier in the page.
        const value = sanitizeText(content);
        if (value) {
          meta.siteName = value;
          ogSiteName = true;
        }
      } else if (key === 'application-name' && !ogSiteName) meta.siteName ??= (sanitizeText(content) || undefined);
      else if (key === 'og:image') meta.ogImage ??= content;
      return;
    }

    if (name === 'a') {
      const href = attr(attributes, 'href');
      links.add(href);
      // A cheap prefix test first: a hostile page of a million anchors must not cost a URL parse each (audit G S1).
      anchorsSeen += 1;
      if (anchorsSeen <= MAX_ANCHORS && xHandles.size < MAX_LINKS_PER_KIND && href && X_LINK.test(href)) {
        const handle = xHandleOf(href);
        if (handle) xHandles.add(handle);
      }
      return;
    }

    const rel = attr(attributes, 'rel')?.toLowerCase();
    const href = attr(attributes, 'href');
    if (!rel || !href) return;

    if (rel === 'canonical') {
      meta.canonicalUrl ??= resolveUrl(href, baseUrl);
      return;
    }

    const rels = rel.split(/\s+/);
    // The page's own API description (RFC 8631): kept only on the site's domain and by an OpenAPI file name.
    if (rels.includes('service-desc')) {
      links.addApiDescription(href);
      return;
    }
    if (rels.includes('apple-touch-icon') || rels.includes('apple-touch-icon-precomposed')) {
      const resolved = resolveUrl(href, baseUrl);
      if (resolved) {
        // An Apple touch icon is always square and large enough; it wins over any plain icon seen so far.
        meta.iconUrl = touchIcon ? meta.iconUrl : resolved;
        touchIcon = true;
      }
      return;
    }
    if (rels.includes('icon') && !touchIcon) {
      const resolved = resolveUrl(href, baseUrl);
      const typeAttr = attr(attributes, 'type')?.toLowerCase() ?? '';
      const path = resolved ? new URL(resolved).pathname.toLowerCase() : '';
      if (resolved && (typeAttr.includes('png') || typeAttr.includes('svg') || /\.(png|svg)$/.test(path))) meta.iconUrl ??= resolved;
      return;
    }

    const type = attr(attributes, 'type')?.toLowerCase() ?? '';
    /*
     * An RSS or Atom document only (2026-10-02): a bare `xml` type matched a
     * docs site's sitemap and WordPress's `text/xml+oembed` card, and both
     * were registered as the project's release feed. A comments feed is RSS
     * but not a release feed either (`isNotAReleaseFeedUrl`).
     */
    const isFeed = rels.includes('alternate') && (type.includes('rss') || type.includes('atom')) && !type.includes('oembed');
    if (!isFeed) return;

    const resolved = resolveUrl(href, baseUrl);
    if (resolved && isNotAReleaseFeedUrl(resolved)) return;
    if (resolved && !seenFeeds.has(resolved)) {
      seenFeeds.add(resolved);
      meta.feedUrls.push(resolved);
    }
  });

  if (title) meta.title = sanitizeText(title);
  // An anchored feed after the advertised ones, deduped against them and held to the same never-a-release-feed rule.
  for (const url of links.feeds) {
    if (seenFeeds.has(url) || isNotAReleaseFeedUrl(url)) continue;
    seenFeeds.add(url);
    meta.feedUrls.push(url);
  }
  meta.githubUrls = [...links.github];
  meta.docsUrls = [...links.docs];
  meta.forgeUrls = [...links.forges.values()];
  meta.securityUrls = [...links.security];
  meta.contractUrls = [...links.contracts];
  meta.baseContractUrls = [...links.baseContracts];
  meta.ethereumContractUrls = [...links.ethereumContracts];
  meta.elysiumContractUrls = [...links.elysiumContracts];
  meta.bscContractUrls = [...links.bscContracts];
  meta.arbitrumContractUrls = [...links.arbitrumContracts];
  meta.solanaProgramUrls = [...links.solanaPrograms];
  // Algorand (2026-12-12): set only when the page names one, so a page naming none reads exactly as before.
  if (links.algorandApps.size > 0) meta.algorandAppUrls = [...links.algorandApps];
  // An app id the page's own words state: its text outside scripts and styles, the tags taken out.
  if (/app(?:lication)?[\s_-]?id/i.test(page)) {
    const stated = algorandAppIdStatementsIn(page.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^>]*>/g, ' '), MAX_LINKS_PER_KIND + 1);
    if (stated.length > 0) meta.algorandAppIdStatements = stated;
  }
  meta.xHandles = [...xHandles];
  const orgs = new Set(links.githubOrgs);
  for (const owner of jsonLdGithubOwners(page)) if (orgs.size < MAX_LINKS_PER_KIND) orgs.add(`https://github.com/${owner}`);
  meta.githubOrgUrls = [...orgs];
  if (links.apiDescriptions.size > 0) meta.apiDescriptionUrls = [...links.apiDescriptions];
  return meta;
}

/** A GitHub login as an account name: GitHub's own rules, and never one of GitHub's navigation paths. */
function githubOwnerName(owner: string): boolean {
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(owner) && !GITHUB_RESERVED_OWNERS.has(owner.toLowerCase());
}

/** JSON-LD blocks read for GitHub accounts, and the characters read of each: a page's own structured data is small. */
const MAX_JSON_LD_BLOCKS = 8;
const MAX_JSON_LD_CHARS = 64 * 1024;
const JSON_LD_BLOCK = /<script\b[^>]*\btype\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
/** `github.com/<owner>` as a whole JSON string value (escaped slashes allowed), nothing after the owner but one slash. */
const JSON_LD_GITHUB_OWNER = /"(?:https?:)?(?:\\?\/){2}(?:www\.)?github\.com(?:\\?\/)([A-Za-z0-9-]{1,39})(?:\\?\/)?"/gi;

/**
 * The GitHub accounts a page's own JSON-LD names (2026-12-03): Aerodrome's site, rendered in the browser, names
 * `github.com/aerodrome-finance` only in its `Organization.sameAs`. A whole string value that is an account page, never
 * a repository or a file; lower-cased, GitHub's navigation paths left out.
 */
export function jsonLdGithubOwners(html: string): string[] {
  const owners = new Set<string>();
  let blocks = 0;
  for (const block of html.matchAll(JSON_LD_BLOCK)) {
    if (++blocks > MAX_JSON_LD_BLOCKS) break;
    const body = (block[1] ?? '').slice(0, MAX_JSON_LD_CHARS);
    for (const match of body.matchAll(JSON_LD_GITHUB_OWNER)) {
      const owner = match[1];
      if (owner && githubOwnerName(owner)) owners.add(owner.toLowerCase());
      if (owners.size >= MAX_LINKS_PER_KIND) return [...owners];
    }
  }
  return [...owners];
}

/** An absolute link to x.com or twitter.com, before any parse. */
const X_LINK = /^\s*(?:https?:)?\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i;

/** Paths on x.com that are not accounts. */
const X_RESERVED = /^(search|intent|i|home|explore|share|hashtag|login|signup|settings|messages|notifications|compose|tos|privacy)$/i;

/** The account an `x.com` / `twitter.com` link names, lower-cased, or undefined. */
export function xHandleOf(href: string | undefined | null): string | undefined {
  if (!href) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(href.trim());
  } catch {
    return undefined;
  }
  const host = parsed.hostname.toLowerCase().replace(/^(www|mobile)\./, '');
  if (host !== 'x.com' && host !== 'twitter.com') return undefined;
  const first = parsed.pathname.split('/').filter(Boolean)[0]?.replace(/^@/, '');
  if (!first || X_RESERVED.test(first) || !/^[A-Za-z0-9_]{1,15}$/.test(first)) return undefined;
  return first.toLowerCase();
}

/**
 * The second level of a repository URL that names the repository as the
 * site's own (2026-10-02): its releases and tags — a site points readers at
 * its own changelog that way. A file, an issue or a pull request is not: docs
 * link other teams' code (`OpenZeppelin/…/blob/…`) and bug reports as often
 * as their own.
 */
const GITHUB_REPO_SECTIONS = new Set(['releases', 'tags']);

/**
 * Repository and documentation links harvested from anchors.
 *
 * Only `owner/repo` GitHub URLs are kept — a link to an issue, a gist or a
 * user's avatar says nothing about which repository is the project's.
 */
class ProjectLinks {
  readonly github = new Set<string>();
  /** Bare `github.com/<owner>` anchors (2026-12-03): an account the page names, never a repository. */
  readonly githubOrgs = new Set<string>();
  readonly docs = new Set<string>();
  readonly forges = new Map<string, ForgeRepoLink>();
  readonly security = new Set<string>();
  readonly contracts = new Set<string>();
  /** Contracts the site links on a Base explorer (WP2.5): never the Robinhood Chain set above. */
  readonly baseContracts = new Set<string>();
  readonly ethereumContracts = new Set<string>();
  readonly elysiumContracts = new Set<string>();
  readonly bscContracts = new Set<string>();
  readonly arbitrumContracts = new Set<string>();
  /** Solana explorer accounts, base58 as written (2026-12-02): one more than the cap, so a list reads as a list. */
  readonly solanaPrograms = new Set<string>();
  /** Algorand explorer applications (2026-12-12): one more than the cap, so a list reads as a list. */
  readonly algorandApps = new Set<string>();
  /** Feeds the site links from an anchor on its own domain (2026-10-18). */
  readonly feeds = new Set<string>();
  /** API descriptions the site links on its own domain, from an anchor or `<link rel="service-desc">` (2026-12-20). */
  readonly apiDescriptions = new Set<string>();
  private anchors = 0;
  private readonly baseHost: string | undefined;

  constructor(private readonly baseUrl: string | undefined) {
    let host: string | undefined;
    if (baseUrl !== undefined) {
      try {
        host = new URL(baseUrl).hostname;
      } catch {
        host = undefined;
      }
    }
    this.baseHost = host;
  }

  add(href: string | undefined): void {
    if (!href) return;
    this.anchors += 1;
    if (this.anchors > MAX_ANCHORS) return;
    const resolved = resolveUrl(href, this.baseUrl);
    if (!resolved) return;

    let parsed: URL;
    try {
      parsed = new URL(resolved);
    } catch {
      return;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;

    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const segments = parsed.pathname.split('/').filter(Boolean);

    // A contract the site names on the chain's explorer (2026-10-02): kept as the address page, one per address.
    const contract = explorerContractLink(resolved);
    if (contract) {
      if (this.contracts.size < MAX_LINKS_PER_KIND) this.contracts.add(contract.url);
      return;
    }
    // An Ethereum mainnet contract (2026-12-01): kept beside whatever else the link is, so no other kind changes.
    const ethereumContract = ETHEREUM_EXPLORER_CONTRACT_LINK.exec(resolved);
    if (ethereumContract?.[1] && this.ethereumContracts.size < MAX_LINKS_PER_KIND) {
      this.ethereumContracts.add(`https://eth.blockscout.com/address/${ethereumContract[1].toLowerCase()}`);
    }
    // An Elysium contract (2026-12-01): kept beside whatever else the link is, so no other kind changes.
    const elysiumContract = ELYSIUM_EXPLORER_CONTRACT_LINK.exec(resolved);
    if (elysiumContract?.[1] && this.elysiumContracts.size < MAX_LINKS_PER_KIND) {
      this.elysiumContracts.add(`https://elysium.kinetiq.xyz/explorer/address/${elysiumContract[1].toLowerCase()}`);
    }
    // A BSC contract (2026-12-01): kept beside whatever else the link is, so no other kind changes.
    const bscContract = BSC_EXPLORER_CONTRACT_LINK.exec(resolved);
    if (bscContract?.[1] && this.bscContracts.size < MAX_LINKS_PER_KIND) {
      this.bscContracts.add(`https://bscscan.com/address/${bscContract[1].toLowerCase()}`);
    }
    // An Arbitrum One contract (2026-12-22): kept beside whatever else the link is, so no other kind changes.
    const arbitrumContract = ARBITRUM_EXPLORER_CONTRACT_LINK.exec(resolved);
    if (arbitrumContract?.[1] && this.arbitrumContracts.size < MAX_LINKS_PER_KIND) {
      this.arbitrumContracts.add(`https://arbitrum.blockscout.com/address/${arbitrumContract[1].toLowerCase()}`);
    }
    // A Solana explorer account (2026-12-02): case kept, beside whatever else the link is, so no other kind changes.
    if (this.solanaPrograms.size <= MAX_LINKS_PER_KIND && SOLANA_EXPLORER_LINK.test(resolved)) {
      const solana = solanaExplorerAccountLink(resolved);
      if (solana) this.solanaPrograms.add(solana.url);
    }
    // An Algorand application (2026-12-12): beside whatever else the link is, so no other kind changes.
    if (this.algorandApps.size <= MAX_LINKS_PER_KIND && ALGORAND_EXPLORER_LINK.test(resolved)) {
      const app = algorandAppLink(resolved);
      if (app) this.algorandApps.add(app.url);
    }
    const baseContract = BASE_EXPLORER_CONTRACT_LINK.exec(resolved);
    if (baseContract?.[1]) {
      if (this.baseContracts.size < MAX_LINKS_PER_KIND) this.baseContracts.add(`https://base.blockscout.com/address/${baseContract[1].toLowerCase()}`);
      return;
    }

    // An audit report or bounty program, by the allow-list's shapes only (2026-09-28). It may also be a repository below.
    if (this.security.size < MAX_LINKS_PER_KIND && classifySecurityLink(resolved, this.baseUrl)) {
      parsed.hash = '';
      this.security.add(parsed.toString());
    }

    // Only `owner/repo` identifies a repository. A bare `github.com/org` link
    // names an organisation, not the project's code, and cannot be ingested.
    if (host === 'github.com') {
      const [owner, repo, section] = segments;
      // A link to a repository's releases or tags names it too (2026-10-02, `GITHUB_REPO_SECTIONS`).
      const deepLink = segments.length > 2 && section !== undefined && GITHUB_REPO_SECTIONS.has(section.toLowerCase());
      if (segments.length === 1 && owner !== undefined && githubOwnerName(owner) && this.githubOrgs.size < MAX_LINKS_PER_KIND) {
        this.githubOrgs.add(`https://github.com/${owner.toLowerCase()}`);
      }
      if (
        (segments.length === 2 || deepLink) &&
        owner !== undefined &&
        repo !== undefined &&
        !GITHUB_RESERVED_OWNERS.has(owner.toLowerCase()) &&
        !GITHUB_REPO_SUBPATHS.has(repo.toLowerCase()) &&
        this.github.size < MAX_LINKS_PER_KIND
      ) {
        // `.git` suffixes come from clone URLs and name the same repository.
        this.github.add(`https://github.com/${owner}/${repo.replace(/\.git$/i, '')}`);
      }
      return;
    }

    if (host === 'gitlab.com' || host === 'codeberg.org') {
      const forge = parseForgeRepoUrl(parsed);
      const key = forge ? `${forge.forge}:${forge.path.toLowerCase()}` : undefined;
      if (forge && key && !this.forges.has(key) && this.forges.size < MAX_LINKS_PER_KIND) this.forges.set(key, forge);
      return;
    }

    // Documentation counts only when the project publishes it on its own
    // domain. A link to someone else's docs describes what the project uses,
    // not what it has built. On a shared host the tenant is the domain
    // (2026-09-27): `docs.other.vercel.app` is not `mine.vercel.app`'s.
    const site = this.baseHost === undefined ? undefined : registrableHost(this.baseHost);
    const sameDomain = site !== undefined && registrableHost(host) === site;
    const isDocs = sameDomain && (host.startsWith('docs.') || /^\/docs(\/|$)/i.test(parsed.pathname));
    // One docs page is one link: a #fragment (a skip link, an in-page anchor) names the same page and
    // must not use up this kind's slots (review repair, 2026-09-27).
    if (isDocs && this.docs.size < MAX_LINKS_PER_KIND) {
      parsed.hash = '';
      this.docs.add(parsed.toString());
    }
    /*
     * A feed the site links from a plain anchor (2026-10-18, persona audit PA-11): pfwa.fun links
     * `/changelog.xml` from its page with no `<link rel=alternate>`, so its changelog feed was never
     * read. Only on the site's own domain and only by a feed's file name (`SITE_FEED_ANCHOR`); what it
     * serves is still the feed reader's call, and a sitemap or comments feed is never one.
     */
    const last = segments[segments.length - 1] ?? '';
    if (sameDomain && SITE_FEED_ANCHOR.test(last) && this.feeds.size < MAX_LINKS_PER_KIND) {
      parsed.hash = '';
      this.feeds.add(parsed.toString());
    }
    // An API description the site links from a plain anchor (2026-12-20): nullpools.com links `/openapi.yaml` this way.
    if (sameDomain) this.keepApiDescription(parsed);
  }

  /** `<link rel="service-desc" href>` (RFC 8631): one more way a site names its API description. */
  addApiDescription(href: string | undefined): void {
    if (!href) return;
    const resolved = resolveUrl(href, this.baseUrl);
    if (!resolved) return;
    let parsed: URL;
    try {
      parsed = new URL(resolved);
    } catch {
      return;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
    const site = this.baseHost === undefined ? undefined : registrableHost(this.baseHost);
    if (site === undefined || registrableHost(parsed.hostname.toLowerCase()) !== site) return;
    this.keepApiDescription(parsed);
  }

  private keepApiDescription(parsed: URL): void {
    if (this.apiDescriptions.size >= MAX_LINKS_PER_KIND || !isOpenApiPathSegment(parsed.pathname)) return;
    const url = new URL(parsed.toString());
    url.hash = '';
    this.apiDescriptions.add(url.toString());
  }
}

/** A feed's file name: `rss.xml`, `feed.atom`, `changelog.xml`, `releases.rss`, `updates.xml`, or any `*.rss` / `*.atom`. */
const SITE_FEED_ANCHOR = /^(?:(?:rss|atom|feed|index|changelog|releases|updates|news)\.(?:xml|rss|atom)|[^/]+\.(?:rss|atom))$/i;

function resolveUrl(href: string, baseUrl?: string): string | undefined {
  try {
    return baseUrl ? new URL(href, baseUrl).toString() : new URL(href).toString();
  } catch {
    return undefined;
  }
}

/** Script files a page names that extraction keeps, before any host rule: a bound on a hostile page. */
export const MAX_SCRIPT_SOURCES = 64;

/**
 * The script files a page loads, in document order (2026-11-09, data-trust audit lane C P1-1): every
 * `<script src>` and every `<link rel="modulepreload" href>`, resolved against `baseUrl`, deduplicated, at
 * most {@link MAX_SCRIPT_SOURCES}. A `<script>` whose `type` is a data block (`application/json`,
 * `application/ld+json`, `text/template` …) is not a script. One left-to-right pass like `scanTags`: the next
 * `>` is found once and reused, and a tag over `MAX_TAG_CHARS` is skipped, so a page of unclosed tags costs
 * one search. Which of these HEY reads — same registrable host only — is the caller's rule
 * (`adapters/site-script.ts`).
 */
export function extractScriptSources(html: string, baseUrl: string): string[] {
  const page = html.length > MAX_HTML_SCAN_CHARS ? html.slice(0, MAX_HTML_SCAN_CHARS) : html;
  const lower = page.toLowerCase();
  const found: string[] = [];
  const seen = new Set<string>();
  let close = -1;
  let open = lower.indexOf('<');
  while (open !== -1 && found.length < MAX_SCRIPT_SOURCES) {
    const name = lower.startsWith('script', open + 1) ? 'script' : lower.startsWith('link', open + 1) ? 'link' : undefined;
    const boundary = name ? lower.charCodeAt(open + 1 + name.length) : NaN;
    if (!name || !(isSpace(boundary) || boundary === 47 || boundary === 62)) {
      open = lower.indexOf('<', open + 1);
      continue;
    }
    if (close < open) close = lower.indexOf('>', open);
    if (close === -1) break;
    if (close - open > MAX_TAG_CHARS) {
      open = lower.indexOf('<', open + 1);
      continue;
    }
    const attributes = parseAttributes(page.slice(open, close + 1));
    let href: string | undefined;
    if (name === 'script') {
      const type = attr(attributes, 'type')?.toLowerCase() ?? '';
      const isScript = type === '' || type === 'module' || /^(?:text|application)\/(?:x-)?(?:java|ecma)script$/.test(type);
      if (isScript) href = attr(attributes, 'src');
    } else if ((attr(attributes, 'rel')?.toLowerCase().split(/\s+/) ?? []).includes('modulepreload')) {
      href = attr(attributes, 'href');
    }
    const resolved = href ? resolveUrl(href, baseUrl) : undefined;
    if (resolved && /^https?:/i.test(resolved)) {
      const key = resolved.replace(/#.*$/, '');
      if (!seen.has(key)) {
        seen.add(key);
        found.push(key);
      }
    }
    open = lower.indexOf('<', close + 1);
  }
  return found;
}

/** The whole 2 MB the website adapter accepts: a script tag at the foot of a long page is still the page's. */
const MAX_HTML_SCAN_CHARS = 2 * 1024 * 1024;

/** Conventional locations to probe for update feeds (PRD V4 section 27). */
export const FEED_DISCOVERY_PATHS = [
  '/rss.xml',
  '/feed.xml',
  '/atom.xml',
  '/feed',
  '/blog/rss.xml',
  '/changelog.xml',
] as const;
