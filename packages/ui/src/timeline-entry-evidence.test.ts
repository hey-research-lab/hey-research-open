import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { describe, expect, it } from 'vitest';

import { BuildTimeline } from './timeline';

/**
 * A changelog or feed entry's checkable links on the timeline (2026-11-29): beside the ship's verification words, what
 * the entry links to, "Project’s own word" for none, and nothing when HEY holds no reading.
 */
const NOW = new Date('2026-11-29T10:00:00Z');
const item = (id: string, entryLinks?: { links: { kind: string; url: string }[] }) => ({
  id,
  title: `Entry ${id}`,
  eventType: 'FEATURE_RELEASE',
  sourceKind: 'RSS',
  publishedAt: new Date('2026-11-28T10:00:00Z'),
  verificationStatus: 'SOURCE_LINKED',
  ...(entryLinks ? { entryLinks } : {}),
});

describe('the build timeline says what a changelog entry links to', () => {
  const markup = renderToStaticMarkup(
    createElement(BuildTimeline, {
      now: NOW,
      items: [
        item('linked', { links: [{ kind: 'commit', url: 'https://github.com/o/r/commit/abcdef1' }, { kind: 'transaction', url: `https://robin.etherscan.io/tx/0x${'a'.repeat(64)}` }] }),
        item('own', { links: [] }),
        item('unread'),
      ],
    }),
  );
  const row = (id: string) => markup.slice(markup.indexOf(`id="ship-${id}"`), markup.indexOf('</li>', markup.indexOf(`id="ship-${id}"`)));

  it('names the linked evidence beside the verification words', () => {
    expect(row('linked')).toContain('Source-backed');
    expect(row('linked')).toContain('Links a commit and a transaction');
  });

  it('says "Project’s own word" for an entry that links none', () => {
    expect(row('own')).toContain('Project’s own word');
  });

  it('prints nothing for an entry HEY recorded before it read entry links', () => {
    expect(row('unread')).not.toContain('data-testid="ship-entry-evidence"');
    expect(row('unread')).not.toContain('own word');
  });
});
