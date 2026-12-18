import { describe, expect, it } from 'vitest';

import { ARCHIVED_COPY_HELP, ARCHIVED_SOURCE_HELP, archivedCopyWords, archivedReceiptWords, archivedSourceLinkWords, softwareHeritageBrowseUrl } from './archive-words';

describe('archive words (2026-12-14)', () => {
  it('say what the archive holds and when, in one spelling', () => {
    expect(archivedCopyWords('2026-12-03T10:00:00Z')).toEqual({ lead: 'Archived copy:', label: 'Software Heritage, 3 Dec 2026' });
    expect(archivedSourceLinkWords(new Date('2026-11-01T20:51:21Z'))).toBe('Copy saved 1 Nov 2026');
    expect(archivedReceiptWords('2026-11-01T23:59:59Z')).toBe('Software Heritage archived this repository on 1 Nov 2026.');
  });

  it('say nothing for a date that does not parse', () => {
    expect(archivedCopyWords('not a date')).toBeNull();
    expect(archivedSourceLinkWords('x')).toBeNull();
    expect(archivedReceiptWords('x')).toBeNull();
  });

  it('link the archive’s public browse page, the origin escaped', () => {
    expect(softwareHeritageBrowseUrl('https://github.com/torvalds/linux')).toBe(
      'https://archive.softwareheritage.org/browse/origin/?origin_url=https%3A%2F%2Fgithub.com%2Ftorvalds%2Flinux',
    );
  });

  it('never call the source row "Archived", which reads as GitHub archiving a live repository', () => {
    expect(archivedSourceLinkWords('2026-12-15')).not.toMatch(/archived/i);
  });

  it('never say why a repository went away', () => {
    const words = [ARCHIVED_COPY_HELP, ARCHIVED_SOURCE_HELP, archivedCopyWords('2026-12-03')?.label, archivedSourceLinkWords('2026-12-03'), archivedReceiptWords('2026-12-03')].join(' ');
    expect(words).not.toMatch(/\b(rug\w*|scam\w*|exit\w*|abandon\w*|deleted|private|dead|fraud\w*|proof)\b/i);
  });
});
