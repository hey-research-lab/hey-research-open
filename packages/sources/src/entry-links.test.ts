import { describe, expect, it } from 'vitest';

import { parseChangelogPage } from './adapters/changelog-page';
import { createFeedAdapter } from './adapters/feed';
import { classifyEntryEvidenceLink, entryEvidenceLinks, MAX_ENTRY_EVIDENCE_LINKS } from './entry-links';
import { readFixture, stubFetch, testContext } from './testing';

/**
 * A changelog or feed entry's checkable links (2026-11-29, the founder: "ketatkan changelog, pilihan B"): what the
 * entry's own body links to that someone else can check. Display only; HEY never fetches one.
 */
describe('classifyEntryEvidenceLink', () => {
  it.each([
    ['https://github.com/orbit-labs/orbit/commit/9f2c1e7', 'commit'],
    ['https://github.com/orbit-labs/orbit/commit/0123456789abcdef0123456789abcdef01234567#diff-1', 'commit'],
    ['https://github.com/orbit-labs/orbit/pull/412', 'pull_request'],
    ['https://github.com/orbit-labs/orbit/pull/412/files', 'pull_request'],
    ['https://github.com/orbit-labs/orbit/releases/tag/v2.1.0', 'release'],
    ['https://gitlab.com/orbit/sub/app/-/commit/9f2c1e7a4b', 'commit'],
    ['https://gitlab.com/orbit/app/-/merge_requests/7', 'pull_request'],
    ['https://gitlab.com/orbit/app/-/releases/v1.0.0', 'release'],
    ['https://gitlab.com/orbit/app/-/tags/v1.0.0', 'release'],
    [`https://robinhoodchain.blockscout.com/tx/0x${'a'.repeat(64)}`, 'transaction'],
    [`https://robin.etherscan.io/tx/0x${'b'.repeat(64)}`, 'transaction'],
    [`https://basescan.org/tx/0x${'c'.repeat(64)}`, 'transaction'],
    [`https://base.blockscout.com/address/0x${'1'.repeat(40)}`, 'address'],
    [`https://etherscan.io/token/0x${'2'.repeat(40)}`, 'address'],
    [`https://sepolia.etherscan.io/address/0x${'3'.repeat(40)}`, 'address'],
    ['https://www.npmjs.com/package/@orbit/sdk/v/0.9.0', 'package'],
    ['https://www.npmjs.com/package/orbit/v/1.2.3-beta.1', 'package'],
    ['https://pypi.org/project/orbit-client/1.2.0/', 'package'],
    ['https://crates.io/crates/orbit/0.3.1', 'package'],
  ])('%s is a %s', (url, kind) => {
    expect(classifyEntryEvidenceLink(url)?.kind).toBe(kind);
  });

  it.each([
    'https://github.com/orbit-labs/orbit',
    'https://github.com/orbit-labs/orbit/releases',
    'https://github.com/orbit-labs/orbit/commit/not-a-sha',
    'https://github.com/orbit-labs/orbit/pull/abc',
    'https://gitlab.com/orbit/app',
    'https://robinhoodchain.blockscout.com/',
    'https://robinhoodchain.blockscout.com/tx/0x1234',
    'https://etherscan.io/address/0x1234',
    'https://blockscout.com.evil.example/tx/0x' + 'a'.repeat(64),
    'https://evil-etherscan.io/tx/0x' + 'a'.repeat(64),
    'https://www.npmjs.com/package/@orbit/sdk',
    'https://pypi.org/project/orbit-client/',
    'https://crates.io/crates/orbit',
    'https://orbit.example/changelog',
    'ftp://github.com/orbit-labs/orbit/commit/9f2c1e7',
    'https://user:pass@github.com/orbit-labs/orbit/commit/9f2c1e7',
    'javascript:alert(1)',
    'not a url',
  ])('%s is no checkable evidence', (url) => {
    expect(classifyEntryEvidenceLink(url)).toBeUndefined();
  });

  it('drops the fragment and keeps the rest of the URL', () => {
    expect(classifyEntryEvidenceLink(`https://robinhoodchain.blockscout.com/address/0x${'2'.repeat(40)}#code`)).toEqual({
      kind: 'address',
      url: `https://robinhoodchain.blockscout.com/address/0x${'2'.repeat(40)}`,
    });
  });
});

describe('entryEvidenceLinks', () => {
  it('reads href values and bare URLs in order, deduplicated, with a relative link resolved', () => {
    const links = entryEvidenceLinks(
      [
        '<p>See <a href="https://github.com/o/r/pull/1">#1</a>, then https://github.com/o/r/pull/1 again, and [the tag](https://github.com/o/r/releases/tag/v1).</p>',
        '<a href="/o/r/commit/abcdef1">relative</a>',
      ],
      'https://github.com/',
    );
    expect(links).toEqual([
      { kind: 'pull_request', url: 'https://github.com/o/r/pull/1' },
      { kind: 'release', url: 'https://github.com/o/r/releases/tag/v1' },
      { kind: 'commit', url: 'https://github.com/o/r/commit/abcdef1' },
    ]);
  });

  it('is an empty reading, never an unknown, when the body links nothing checkable', () => {
    expect(entryEvidenceLinks(['<p>Charts are faster. <a href="https://orbit.example/app">Try it</a>.</p>'])).toEqual([]);
    expect(entryEvidenceLinks([])).toEqual([]);
  });

  it('keeps at most ten links, and stays fast on a flood', () => {
    const flood = Array.from({ length: 5_000 }, (_, index) => `https://github.com/o/r/pull/${index + 1}`).join(' ');
    const started = Date.now();
    expect(entryEvidenceLinks([flood])).toHaveLength(MAX_ENTRY_EVIDENCE_LINKS);
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});

describe('a changelog page’s entries carry their own links (fixture)', () => {
  const entries = parseChangelogPage(readFixture('changelog-page-entry-links.html'), 'https://orbit.example/changelog');
  const byTitle = (title: string) => entries.find((entry) => entry.title.startsWith(title));

  it('reads each section’s links and never the page’s navigation or footer', () => {
    expect(byTitle('v2.1.0')?.evidenceLinks?.map((link) => link.kind)).toEqual(['pull_request', 'release']);
    expect(byTitle('Router upgrade')?.evidenceLinks?.map((link) => link.kind)).toEqual(['transaction', 'address']);
    expect(byTitle('SDK 0.9')?.evidenceLinks).toEqual([{ kind: 'package', url: 'https://www.npmjs.com/package/@orbit/sdk/v/0.9.0' }]);
    // The last entry: a link to the app and the repository's front page are no evidence, and the footer's token is not its own.
    expect(byTitle('Faster charts')?.evidenceLinks).toEqual([]);
  });
});

describe('a feed’s entries carry their own links (fixture)', () => {
  it('reads the description and content:encoded, entity-decoded, and an empty reading for an entry that links none', async () => {
    const stub = stubFetch({ status: 200, body: readFixture('feed-rss-entry-links.xml'), headers: { 'content-type': 'application/rss+xml' } });
    const result = await createFeedAdapter().fetch({ url: 'https://orbit.example/changelog.xml' }, testContext({ fetchImpl: stub.fetchImpl, lookupImpl: async () => ['93.184.216.34'] }));
    expect(result.data?.entries.map((entry) => [entry.title, entry.evidenceLinks?.map((link) => link.kind)])).toEqual([
      ['Limit orders are live', ['commit']],
      ['Python client 1.2.0', ['package']],
      ['A calmer homepage', []],
    ]);
  });

  it('counts the entry’s own link when it is itself a release, and leaves an XHTML body it cannot read unknown', async () => {
    const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Orbit</title>
      <entry><id>tag:orbit,1</id><title>v1.0.0</title><link href="https://github.com/o/r/releases/tag/v1.0.0"/><updated>2026-11-20T00:00:00Z</updated></entry>
      <entry><id>tag:orbit,2</id><title>XHTML</title><link href="https://orbit.example/x"/><updated>2026-11-19T00:00:00Z</updated><content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><a href="https://github.com/o/r/pull/3">#3</a></div></content></entry>
    </feed>`;
    const stub = stubFetch({ status: 200, body: atom, headers: { 'content-type': 'application/atom+xml' } });
    const result = await createFeedAdapter().fetch({ url: 'https://orbit.example/atom.xml' }, testContext({ fetchImpl: stub.fetchImpl, lookupImpl: async () => ['93.184.216.34'] }));
    const [release, xhtml] = result.data?.entries ?? [];
    expect(release?.evidenceLinks).toEqual([{ kind: 'release', url: 'https://github.com/o/r/releases/tag/v1.0.0' }]);
    expect(xhtml?.evidenceLinks).toBeUndefined();
  });
});
