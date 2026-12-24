import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { isCommentEntry } from '../feed-kind';
import { entryEvidenceLinks, type EntryEvidenceLink } from '../entry-links';
import { decodeEntities, sanitizeText } from '../html';
import { performSourceFetch } from '../http/perform';
import { parseBoundedXml } from '../xml';
import { changelogLayoutEntryIds, isHtmlPage, parseChangelogPage } from './changelog-page';
import { hashContent } from './website';

/**
 * RSS / Atom / changelog ingestion (PRD V4 section 27).
 *
 * Entries become candidate ShipEvents in M4; this adapter only normalizes them.
 * Conditional requests plus a content hash mean an unchanged feed does no work.
 */
export type FeedInput = {
  url: string;
  /**
   * The source is a CHANGELOG page (2026-09-30): an HTML answer is read for
   * its dated release headings (`changelog-page.ts`) instead of as XML. Off
   * for every other caller, so a site's HTML page is never mistaken for a feed.
   */
  changelogPage?: boolean;
};

export type FeedEntry = {
  /** Stable id for dedupe: the feed's own guid/id, else the entry link. */
  externalId: string;
  title: string;
  link?: string;
  summary?: string;
  publishedAt?: Date;
  /**
   * A changelog page's first bold or strong phrase under the heading (2026-11-17): the page's own name for its first
   * change ("Your fly can hold BNB."). Read only as the title of an entry whose heading is a bare date.
   */
  lead?: string;
  /**
   * What the entry's own body links to that someone else can check (2026-11-29, `entry-links.ts`): a commit, a pull
   * request, a release, a transaction, an address page or a package version. An empty array is a reading — the body
   * links none, the project's own word; absent when HEY could not read the body for links (an XHTML tree). Display only.
   */
  evidenceLinks?: EntryEvidenceLink[];
};

export type FeedResult = {
  feedTitle?: string;
  entries: FeedEntry[];
  contentHash: string;
  /**
   * An HTML changelog page only (2026-12-19): the ids of the entries the parser read from the page's footer, menu or
   * sidebar headings before it skipped them (`changelogLayoutEntryIds`), so the ingest can hold the ships stored from
   * them. Absent on a feed.
   */
  layoutEntryIds?: string[];
};

const CACHE_TTL_SECONDS = 7200;
const MAX_FEED_BYTES = 2 * 1024 * 1024;
const MAX_ENTRIES = 50;

/*
 * What a read asks for. A feed is asked for as XML. A changelog page may be HTML (`changelogPage`), and it was asked for
 * as XML alone until 2026-12-25: a server that honours `Accept` answered 406 to a live page (`regents.sh/changelog`:
 * "available as text/html or text/markdown"), and HEY set the page aside as gone. XML is still preferred, so a site that
 * serves both from one address keeps answering with its feed.
 */
const FEED_ACCEPT = 'application/rss+xml, application/atom+xml, application/xml';
const CHANGELOG_PAGE_ACCEPT = `${FEED_ACCEPT};q=0.9, text/html;q=0.8`;

const FEED_CONTENT_TYPES = [
  'application/rss+xml',
  'application/atom+xml',
  'application/xml',
  'text/xml',
  'application/rdf+xml',
  'text/html',
] as const;

const asArray = <T>(value: T | T[] | undefined | null): T[] => {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
};

/**
 * Element text as HEY keeps it. The parser expands no entities (`xml.ts`), so
 * the XML escape layer is decoded here first — `&lt;p&gt;` becomes markup the
 * sanitizer then strips, as when the parser decoded it — by the bounded,
 * non-recursive decoder.
 */
const feedText = (raw: string): string => sanitizeText(decodeEntities(raw));

const text = (value: unknown): string | undefined => {
  if (typeof value === 'string') return feedText(value);
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && '#text' in value) {
    const inner = (value as { '#text': unknown })['#text'];
    return typeof inner === 'string' ? feedText(inner) : undefined;
  }
  return undefined;
};

/**
 * `YYYY-MM-DD HH:MM:SS` or ISO-8601 without a zone or offset. `new Date()`
 * reads the first as local time and the second as local time too (the spec
 * says UTC only for date-only forms), so the worker's zone would have
 * shifted a feed's dates. A feed that gives no zone is read as UTC.
 */
const ZONELESS_DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

const toDate = (value: unknown): Date | undefined => {
  const raw = text(value);
  if (!raw) return undefined;
  const normalized = ZONELESS_DATETIME.test(raw) ? `${raw.replace(' ', 'T')}Z` : raw;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

/**
 * Atom links are attribute-based; RSS links are element text. Either kind is
 * resolved against the feed's own URL (round-8 audit, 2026-09-18): a
 * relative `/blog/v2-release` used to be stored as the entry's provenance
 * and external id, so it dereferenced to nothing and deduped against nothing.
 * A link that is still not absolute http(s) after resolution is no link.
 */
const linkOf = (entry: Record<string, unknown>, feedUrl: string): string | undefined => {
  const direct = text(entry.link);
  if (direct) return absoluteHttpUrl(direct, feedUrl);

  for (const candidate of asArray(entry.link as unknown)) {
    if (candidate && typeof candidate === 'object') {
      const record = candidate as Record<string, unknown>;
      const rel = typeof record['@_rel'] === 'string' ? decodeEntities(record['@_rel']) : record['@_rel'];
      const href = record['@_href'];
      // Attribute values arrive undecoded too: `?a=1&amp;b=2` is `?a=1&b=2`.
      if (typeof href === 'string' && (rel === undefined || rel === 'alternate')) {
        return absoluteHttpUrl(decodeEntities(href), feedUrl);
      }
    }
  }
  return undefined;
};

const absoluteHttpUrl = (href: string, base: string): string | undefined => {
  const trimmed = href.trim();
  // A fragment-only href resolves to the feed itself, which is not the entry's page.
  if (trimmed === '' || trimmed.startsWith('#')) return undefined;
  try {
    const resolved = new URL(trimmed, base);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.toString() : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The raw (unsanitized) bodies of an entry, for its links (2026-11-29): its description, summary, content and
 * `content:encoded`, entity-decoded as `feedText` decodes them, before the tags are stripped. `unreadable` when a body
 * is present but not text (an Atom XHTML tree the parser keeps as elements): its links are then not known.
 */
const rawBodiesOf = (entry: Record<string, unknown>): { bodies: string[]; unreadable: boolean } => {
  const bodies: string[] = [];
  let unreadable = false;
  for (const value of [entry.description, entry.summary, entry.content, entry['content:encoded']]) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string') bodies.push(decodeEntities(value));
    else if (typeof value === 'object' && '#text' in value && typeof (value as { '#text': unknown })['#text'] === 'string') bodies.push(decodeEntities((value as { '#text': string })['#text']));
    else unreadable = true;
  }
  return { bodies, unreadable };
};

/** The entry's checkable links: its own link (a feed of GitHub releases links each release) and its bodies'. */
const feedEntryEvidenceLinks = (entry: Record<string, unknown>, link: string | undefined, feedUrl: string): EntryEvidenceLink[] | undefined => {
  const { bodies, unreadable } = rawBodiesOf(entry);
  const links = entryEvidenceLinks([...(link === undefined ? [] : [link]), ...bodies], feedUrl);
  // A body HEY could not read may hold links: unknown, never the project's own word — unless another body links one.
  return unreadable && links.length === 0 ? undefined : links;
};

function normalizeEntries(document: Record<string, unknown>, feedUrl: string): {
  feedTitle?: string;
  entries: FeedEntry[];
} {
  const rss = document.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const atom = document.feed as Record<string, unknown> | undefined;

  const rawEntries = channel
    ? asArray(channel.item as Record<string, unknown>[])
    : asArray(atom?.entry as Record<string, unknown>[]);

  const feedTitle = text(channel?.title ?? atom?.title);

  const entries = rawEntries
    .map((entry): FeedEntry | undefined => {
      const title = text(entry.title);
      const link = linkOf(entry, feedUrl);
      // An entry whose only id would have been an unusable link is dropped:
      // `#` or `javascript:` is not something HEY can cite.
      const externalId = text(entry.guid) ?? text(entry.id) ?? link;
      if (!externalId || !title) return undefined;
      // A reader's comment is not a post (2026-10-02): "Comment on … by Andrew", evidence `#comment-4`.
      if (isCommentEntry({ link, externalId, title })) return undefined;

      const summary = text(entry.description ?? entry.summary ?? entry.content);
      const publishedAt = toDate(entry.pubDate ?? entry.published ?? entry.updated);
      const evidenceLinks = feedEntryEvidenceLinks(entry, link, feedUrl);

      return {
        externalId,
        title,
        ...(link === undefined ? {} : { link }),
        ...(summary === undefined ? {} : { summary: summary.slice(0, 600) }),
        ...(publishedAt === undefined ? {} : { publishedAt }),
        ...(evidenceLinks === undefined ? {} : { evidenceLinks }),
      };
    })
    .filter((entry): entry is FeedEntry => entry !== undefined)
    .slice(0, MAX_ENTRIES);

  return { ...(feedTitle === undefined ? {} : { feedTitle }), entries };
}

export function createFeedAdapter(): SourceAdapter<FeedInput, FeedResult> {
  return {
    name: 'feed',

    canHandle(input) {
      return /^https?:\/\//i.test(input.url);
    },

    fetch(input, ctx: SourceContext): Promise<SourceResult<FeedResult>> {
      return performSourceFetch(
        ctx,
        {
          url: input.url,
          headers: { accept: input.changelogPage === true ? CHANGELOG_PAGE_ACCEPT : FEED_ACCEPT },
          allowedContentTypes: FEED_CONTENT_TYPES,
          enforceUrlSafety: true,
          maxBytes: MAX_FEED_BYTES,
        },
        {
          /*
           * A document with neither an RSS nor an Atom root is not a feed
           * (2026-10-02): a sitemap parsed to no entries and no error, so the
           * source was stamped "read, nothing shipped" and a project with no
           * other builder source read DORMANT. It is now an invalid response.
           */
          schema: z
            .object({ body: z.string(), document: z.record(z.string(), z.unknown()), page: z.boolean() })
            .refine((value) => value.page || value.document.rss !== undefined || value.document.feed !== undefined, { message: 'not an RSS or Atom document' }),
          parse: (body) =>
            input.changelogPage === true && isHtmlPage(body)
              ? { body, document: {}, page: true }
              : { body, document: parseBoundedXml(body, MAX_FEED_BYTES), page: false },
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: ({ body, document, page }, response): FeedResult =>
            page
              ? {
                  entries: parseChangelogPage(body, response.url ?? input.url),
                  contentHash: hashContent(body),
                  layoutEntryIds: changelogLayoutEntryIds(body, response.url ?? input.url),
                }
              : { ...normalizeEntries(document, response.url ?? input.url), contentHash: hashContent(body) },
        },
      );
    },
  };
}
