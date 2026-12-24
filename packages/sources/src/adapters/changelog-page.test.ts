import { describe, expect, it } from 'vitest';

import { hasData } from '../adapter';
import { readFixture, stubFetch, testContext } from '../testing';
import { changelogLayoutEntryIds, changelogLayoutRanges, dateInText, isHtmlPage, parseChangelogPage } from './changelog-page';
import { createFeedAdapter } from './feed';

/**
 * An HTML changelog page read as dated entries (2026-09-30): only a heading
 * that states a date is an entry, and only a CHANGELOG source reads HTML so.
 */
describe('an HTML changelog page', () => {
  const html = readFixture('changelog-page.html');
  const url = 'https://neon.example/changelog#top';

  it('turns each dated release heading into an entry, and skips the undated ones', () => {
    const entries = parseChangelogPage(html, url);
    expect(entries.map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)])).toEqual([
      ['v1.4.0 — 2026-09-12', '2026-09-12'],
      // The date from the section's <time datetime>.
      ['v1.3.0', '2026-08-30'],
      ['September 2, 2026 — Docs refresh', '2026-09-02'],
      // "Coming soon" has no date and is not an entry; the section's first line dates v1.2.0.
      ['v1.2.0', '2026-07-14'],
      // A future date is kept here; ship ingestion skips it like an undated entry.
      ['v9.0.0 — 2031-01-01', '2031-01-01'],
    ]);
  });

  it('keys an entry on the page and the heading’s anchor, never on the fragment it was read with', () => {
    const [first, second] = parseChangelogPage(html, url);
    expect(first).toMatchObject({ externalId: 'https://neon.example/changelog#v1-4-0', link: 'https://neon.example/changelog#v1-4-0' });
    expect(first?.summary).toContain('Released the vault migration tool.');
    expect(second?.summary).toContain('Launched staking rewards dashboard & new SDK release.');
    const [, , third] = parseChangelogPage(html, url);
    // No id: the anchor is the heading's slug, the link the page itself.
    expect(third).toMatchObject({ externalId: 'https://neon.example/changelog#september-2-2026-docs-refresh', link: 'https://neon.example/changelog' });
  });

  it('reads calendar dates in the forms changelogs use, and refuses impossible ones', () => {
    expect(dateInText('Released 2026-09-12')?.toISOString()).toBe('2026-09-12T00:00:00.000Z');
    expect(dateInText('Sept. 3rd, 2026')?.toISOString()).toBe('2026-09-03T00:00:00.000Z');
    expect(dateInText('3 September 2026')?.toISOString()).toBe('2026-09-03T00:00:00.000Z');
    expect(dateInText('2026/02/30')).toBeUndefined();
    expect(dateInText('v1.2.3')).toBeUndefined();
  });

  it('knows an HTML page from a feed', () => {
    expect(isHtmlPage(html)).toBe(true);
    expect(isHtmlPage(readFixture('feed-rss.xml'))).toBe(false);
  });

  it('never makes a date group’s container an entry, and dates each entry by the day stamp above it (2026-11-03, full audit P2-2)', () => {
    // A page that stamps each day once above that day's entries, all under one undated <h1>.
    const entries = parseChangelogPage(readFixture('changelog-page-date-groups.html'), 'https://orbit.example/updates');
    expect(entries.map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)])).toEqual([
      // "What shipped" is the page's container: before, it was an entry dated by the first day's stamp.
      ["Today's featured story follows the new crew", '2026-11-02'],
      ['Open a proof in a popup instead of a new tab', '2026-11-02'],
      // Before, the last entry of a day took the next (older) day's stamp below it.
      ['Mint a collectible from the dashboard', '2026-11-01'],
      ['Orbit is live on mainnet', '2026-10-28'],
    ]);
  });

  it('reads a time that follows its own heading as before, and keeps a one-day page’s container out', () => {
    // The classic layout: the <time> sits right under the heading it dates.
    const classic =
      '<html><body><h1>Releases</h1><h2>v2.0.0</h2><p><time datetime="2026-10-01">1 Oct</time> The vault ships.</p><h3>Added</h3><p>A vault.</p><h3>Fixed</h3><p>Rounding.</p><h2>v1.9.0</h2><p><time datetime="2026-09-20">20 Sep</time> Swaps.</p></body></html>';
    expect(parseChangelogPage(classic, 'https://neon.example/releases').map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)])).toEqual([
      ['v2.0.0', '2026-10-01'],
      ['v1.9.0', '2026-09-20'],
    ]);
    const oneDay =
      '<html><body><h1>What shipped</h1><p>Every release, the app and the SDK, with links to the source for each one.</p><div><time datetime="2026-11-02">2026-11-02</time></div><article><span>app</span><h3>Agent exploration page</h3><p>Browse every agent.</p></article><article><span>app</span><h3>A new homepage</h3><p>Metrics up front.</p></article></body></html>';
    expect(parseChangelogPage(oneDay, 'https://orbit.example/updates').map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)])).toEqual([
      ['Agent exploration page', '2026-11-02'],
      ['A new homepage', '2026-11-02'],
    ]);
  });

  it('stays linear on hostile markup: unclosed headings and a flood of tags', () => {
    const hostile = `<html><body>${'<h2 '.repeat(20_000)}${'<h2>2026-09-01</h2><p>x</p>'.repeat(200)}</body></html>`;
    const started = Date.now();
    const entries = parseChangelogPage(hostile, 'https://neon.example/changelog');
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(entries.length).toBeLessThanOrEqual(50);
  });
});

describe('the feed reader on a changelog source', () => {
  it('reads an HTML changelog page only when told the source is a CHANGELOG page', async () => {
    const html = readFixture('changelog-page.html');
    const stub = stubFetch({ status: 200, body: html, headers: { 'content-type': 'text/html; charset=utf-8' } });
    const asChangelog = await createFeedAdapter().fetch({ url: 'https://neon.example/changelog', changelogPage: true }, testContext({ fetchImpl: stub.fetchImpl, lookupImpl: async () => ['93.184.216.34'] }));
    expect(hasData(asChangelog)).toBe(true);
    expect(asChangelog.data?.entries.length).toBe(5);

    const asFeed = await createFeedAdapter().fetch({ url: 'https://neon.example/changelog' }, testContext({ fetchImpl: stub.fetchImpl, lookupImpl: async () => ['93.184.216.34'] }));
    // Any other caller never mistakes a page for a feed.
    expect(asFeed.data?.entries ?? []).toEqual([]);
  });

  it('asks a changelog page for HTML as well as XML, and a feed for XML alone (2026-12-25)', async () => {
    // regents.sh answered 406 to XML alone: "This document is available as text/html or text/markdown."
    const html = readFixture('changelog-page.html');
    const accepts: string[] = [];
    const fetchImpl = (async (_url: unknown, init?: { headers?: ConstructorParameters<typeof Headers>[0] }) => {
      const accept = new Headers(init?.headers).get('accept') ?? '';
      accepts.push(accept);
      return accept.includes('text/html') ? new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }) : new Response('text/html only', { status: 406, headers: { 'content-type': 'text/plain' } });
    }) as unknown as typeof fetch;
    const context = () => testContext({ fetchImpl, lookupImpl: async () => ['93.184.216.34'] });
    const page = await createFeedAdapter().fetch({ url: 'https://neon.example/changelog', changelogPage: true }, context());
    expect(page.data?.entries.length).toBe(5);
    // XML first: a site that serves its feed and its page from one address keeps answering with the feed.
    expect(accepts[0]).toBe('application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8');
    const feed = await createFeedAdapter().fetch({ url: 'https://neon.example/feed' }, context());
    expect(accepts.at(-1)).toBe('application/rss+xml, application/atom+xml, application/xml');
    expect(feed.errorCode).toBe('INVALID_RESPONSE');
  });

  it('still reads a real feed at a changelog source as a feed', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('feed-rss.xml'), headers: { 'content-type': 'application/rss+xml' } });
    const result = await createFeedAdapter().fetch({ url: 'https://neon.example/changelog.xml', changelogPage: true }, testContext({ fetchImpl: stub.fetchImpl, lookupImpl: async () => ['93.184.216.34'] }));
    expect(hasData(result)).toBe(true);
    expect(result.data?.entries.length).toBeGreaterThan(0);
  });
});

describe('a changelog page’s day heading carries its first bold phrase (2026-11-17)', () => {
  it('keeps the section’s first <b> or <strong> as the entry’s lead, and none when the section has none', () => {
    const html = `<div class="cl">
      <h2 class="cl-date"><time datetime="2026-11-16">2026-11-16</time></h2>
      <ul>
        <li><span class="cl-tag">Trading</span><p><b>Your fly can hold BNB.</b> Send BNB on BNB Smart Chain straight to your fly's wallet.</p></li>
        <li><span class="cl-tag">Site</span><p><strong>Deposit from BNB Chain.</strong> Fund your fly with BNB.</p></li>
      </ul>
      <h2 class="cl-date"><time datetime="2026-11-12">2026-11-12</time></h2>
      <ul><li><p>Hyperliquid bets for your fly, with the same rule as the sports bets.</p></li></ul>
    </div>`;
    const entries = parseChangelogPage(html, 'https://fly.example/changelog');
    expect(entries.map((entry) => [entry.title, entry.lead])).toEqual([
      ['2026-11-16', 'Your fly can hold BNB.'],
      ['2026-11-12', undefined],
    ]);
  });
});

describe('a dialog is layout too (2026-12-23, "Mula betulkan")', () => {
  const crux = readFixture('changelog-page-crux-dialogs.html');
  const page = 'https://cruxprotocol.xyz/changelog';

  it('reads Crux’s releases and none of the three windows the page opens over itself', () => {
    expect(changelogLayoutRanges(crux)).toHaveLength(3);
    const entries = parseChangelogPage(crux, page);
    expect(entries.map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)])).toEqual([
      ['New Crux launchpad on Base', '2026-11-25'],
      ['Live on Base', '2026-11-19'],
    ]);
    expect(entries.at(-1)?.summary).not.toMatch(/Launch a token|Preview mode/);
    // The headings no entry came from before are not entries now: the page's three were dated by nothing of their own.
    expect(entries.map((entry) => entry.title)).not.toEqual(expect.arrayContaining(['Launch a token', 'Connect a wallet', 'Connect Solana']));
  });

  it('skips an element whose role is a dialog’s, to its own closing tag, and reads the release after it', () => {
    const html = `<main><h2 id="a">v1.1.0 — 2026-12-10</h2><p>One.</p>
      <div class="x" role="dialog" aria-modal="true"><div><h3>Subscribe — 2026-12-10</h3></div></div>
      <section role='alertdialog'><h3>Delete — 2026-12-09</h3></section>
      <h2 id="b">v1.0.0 — 2026-12-01</h2><p>Two.</p></main>`;
    expect(parseChangelogPage(html, 'https://acme.example/changelog').map((entry) => entry.title)).toEqual(['v1.1.0 — 2026-12-10', 'v1.0.0 — 2026-12-01']);
    expect(changelogLayoutEntryIds(html, 'https://acme.example/changelog')).toEqual([
      'https://acme.example/changelog#subscribe-2026-12-10',
      'https://acme.example/changelog#delete-2026-12-09',
    ]);
  });

  it('reads no dialog from one left unclosed, or from another role', () => {
    const html = `<main><div role="dialog"><h2 id="a">v1.1.0 — 2026-12-10</h2><section role="dialogue"><h2 id="b">v1.0.0 — 2026-12-01</h2></section></main>`;
    expect(changelogLayoutRanges(html)).toEqual([]);
    expect(parseChangelogPage(html, 'https://acme.example/changelog')).toHaveLength(2);
  });
});

describe('a day’s entries end where its element closes (2026-12-25, "Ya, betulkan")', () => {
  const worvane = readFixture('changelog-page-worvane-closing.html');
  const page = 'https://worvane.xyz/changelog';
  const acme = 'https://acme.example/changelog';
  const read = (html: string) => parseChangelogPage(html, acme).map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)]);

  it('reads Worvane’s day and never the section that closes its page', () => {
    expect(parseChangelogPage(worvane, page).map((entry) => [entry.title, entry.publishedAt?.toISOString().slice(0, 10)])).toEqual([
      ['New', '2026-12-24'],
      ['Better', '2026-12-24'],
      ['Changed', '2026-12-24'],
    ]);
  });

  it('names the closing heading the parser read before the rule, so the ship stored from it can be held', () => {
    expect(changelogLayoutEntryIds(worvane, page)).toEqual([`${page}#see-it-for-yourself`]);
  });

  it('reads the same in a list of days, where the closing heading stands beside the list', () => {
    const html = `<h1>Share a chart as an image</h1><section><h2>More updates</h2><ul>
      <li><h2><time datetime="2026-12-05">Dec 5, 2026</time></h2><ul><li><h3>Open any token on your phone</h3><p>A QR code.</p></li></ul></li>
      <li><h2><time datetime="2026-12-02">Dec 2, 2026</time></h2><ul><li><h3>Look up a term</h3><p>A glossary.</p></li></ul></li>
      </ul></section><section id="follow"><h2>Get new updates as they ship</h2><a href="/feed.xml">RSS</a></section>`;
    expect(read(html).map(([title]) => title)).not.toContain('Get new updates as they ship');
    expect(read(html)).toEqual(expect.arrayContaining([['Open any token on your phone', '2026-12-05'], ['Look up a term', '2026-12-02']]));
  });

  it('keeps a heading after the day that states its own date', () => {
    const html = `<h1>Updates</h1><p>What is new, by day.</p><article><time datetime="2026-12-10">10 Dec</time><h3>First</h3><p>One.</p></article>
      <h3>v2.0.0 — 2026-12-08</h3><p>Two.</p>`;
    expect(read(html)).toEqual([['First', '2026-12-10'], ['v2.0.0 — 2026-12-08', '2026-12-08']]);
  });

  it('reads as before when the element holds only the date, or is never closed: unknown is never a trip wire', () => {
    const stampOnly = `<h1>Updates</h1><p>What is new, by day.</p><section><time datetime="2026-12-10">10 Dec</time></section><h3>First</h3><p>One.</p><h3>Second</h3><p>Two.</p>`;
    expect(read(stampOnly)).toEqual([['First', '2026-12-10'], ['Second', '2026-12-10']]);
    const open = `<h1>Updates</h1><p>What is new, by day.</p><article><time datetime="2026-12-10">10 Dec</time><h3>First</h3><p>One.</p><h3>Second</h3><p>Two.</p>`;
    expect(read(open)).toEqual([['First', '2026-12-10'], ['Second', '2026-12-10']]);
    expect(changelogLayoutEntryIds(stampOnly, acme)).toEqual([]);
    expect(changelogLayoutEntryIds(open, acme)).toEqual([]);
  });
});

describe('a changelog page’s layout is never an entry (2026-12-19, "Start fix footer")', () => {
  const yselo = readFixture('changelog-page-yselo-footer.html');
  const page = 'https://yselo.com/changelog';
  const footerIds = ['product', 'developers', 'network', 'yselo'].map((slug) => `${page}#${slug}`);

  it('reads Yselo’s fifteen releases and none of its four footer columns', () => {
    const entries = parseChangelogPage(yselo, page);
    expect(entries).toHaveLength(15);
    expect(entries.map((entry) => entry.title)).not.toEqual(expect.arrayContaining(['Product', 'Developers', 'Network', 'Yselo']));
    expect(entries.at(-1)).toMatchObject({ title: 'Index v1', externalId: `${page}#index-v1` });
    expect(entries.at(-1)?.publishedAt?.toISOString().slice(0, 10)).toBe('2026-12-12');
  });

  it('ends the last release’s section where the footer starts', () => {
    const last = parseChangelogPage(yselo, page).at(-1);
    expect(last?.summary).toContain('First snapshot of the npm Readiness Index');
    expect(last?.summary).not.toMatch(/Methodology|Explorer|Post-quantum readiness for open source/);
  });

  it('names the footer entries the parser read before the rule, so the ships stored from them can be held', () => {
    expect(changelogLayoutEntryIds(yselo, page)).toEqual(footerIds);
  });

  it('skips headings in a nav or an aside, nested elements counted, and keeps the entry before them', () => {
    const html = `<main>
      <h2 id="v2">v2.0.0 — 2026-12-10</h2><p>Own release.</p>
      <aside><h3>Related</h3><aside><h3>Inner</h3></aside><h3>Still aside — 2026-12-09</h3></aside>
      <h2 id="v1">v1.0.0 — 2026-12-01</h2><p>Earlier release.</p>
      <nav aria-label="Menu"><h4>Docs — 2026-12-08</h4></nav>
    </main>`;
    const entries = parseChangelogPage(html, 'https://acme.example/changelog');
    expect(entries.map((entry) => entry.title)).toEqual(['v2.0.0 — 2026-12-10', 'v1.0.0 — 2026-12-01']);
    expect(entries[0]?.summary).toBe('Own release.');
    expect(changelogLayoutEntryIds(html, 'https://acme.example/changelog')).toEqual([
      'https://acme.example/changelog#still-aside-2026-12-09',
      'https://acme.example/changelog#docs-2026-12-08',
    ]);
  });

  it('never reads an unclosed footer as one: unknown is never a trip wire', () => {
    const html = `<main><h2 id="a">v1.1.0 — 2026-12-10</h2><p>One.</p><footer class="note"><h2 id="b">v1.0.0 — 2026-12-01</h2><p>Two.</p></main>`;
    expect(changelogLayoutRanges(html)).toEqual([]);
    expect(parseChangelogPage(html, 'https://acme.example/changelog').map((entry) => entry.externalId)).toEqual([
      'https://acme.example/changelog#a',
      'https://acme.example/changelog#b',
    ]);
    expect(changelogLayoutEntryIds(html, 'https://acme.example/changelog')).toEqual([]);
  });

  it('never names a menu link that repeats a release’s title as layout', () => {
    const html = `<nav><h3>v1.0.0 — 2026-12-01</h3></nav><main><h2 id="v1">v1.0.0 — 2026-12-01</h2><p>The release.</p></main>`;
    expect(parseChangelogPage(html, 'https://acme.example/changelog').map((entry) => entry.externalId)).toEqual(['https://acme.example/changelog#v1']);
    expect(changelogLayoutEntryIds(html, 'https://acme.example/changelog')).toEqual([]);
  });

  it('does not read a tag that only starts with the element’s name (<navigation>, <footer-note>)', () => {
    const html = `<navigation><h2 id="a">v1.1.0 — 2026-12-10</h2></navigation><footer-note><h2 id="b">v1.0.0 — 2026-12-01</h2></footer-note>`;
    expect(changelogLayoutRanges(html)).toEqual([]);
    expect(parseChangelogPage(html, 'https://acme.example/changelog')).toHaveLength(2);
  });
});
