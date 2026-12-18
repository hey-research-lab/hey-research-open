/**
 * The words for an archived copy of a project's repository (2026-12-14, founder "okay proceed": the record survives
 * deletion). When HEY reads a project's own GitHub repository it asks Software Heritage — the public archive of source
 * code — to save it (`repo-archive/`). Where the repository later stops answering, the project page, its source row and
 * the evidence receipt link the archive's copy, so anyone can check what HEY read.
 *
 * One place for every word and link (UI rule 15): the page's line under the dated "stopped answering" sentence, the
 * source row's small link and the receipt's line all read these functions. They state what the archive holds and when
 * it visited, never why the repository went away: never rug, scam, exit, abandoned, deleted, private or dead
 * (`archive-words.test.ts`). Display only: nothing that decides reads this module (`hey/neutrality.test.ts`).
 *
 * Import-free on purpose, like the other word modules.
 */

export const SOFTWARE_HERITAGE_NAME = 'Software Heritage';

/** The archive's public browse page for an origin: linked for a reader, never fetched by HEY. */
export const SOFTWARE_HERITAGE_BROWSE_ORIGIN_URL = 'https://archive.softwareheritage.org/browse/origin/';

/** The archive's browse page of one origin (`https://github.com/<owner>/<repo>`), the origin escaped in the query. */
export function softwareHeritageBrowseUrl(originUrl: string): string {
  return `${SOFTWARE_HERITAGE_BROWSE_ORIGIN_URL}?origin_url=${encodeURIComponent(originUrl)}`;
}

/** The one-sentence definition a reader opens beside the link. */
export const ARCHIVED_COPY_HELP =
  'Software Heritage, a public archive of source code, saved a copy of this repository when HEY asked. It shows what the repository held on that day, and anyone can open it. It says nothing about why the repository stopped answering.';

/**
 * The source row's definition (2026-12-19): the row draws beside a repository that may still answer, so it says what
 * the copy is and that it is not GitHub's archived state, and leaves "stopped answering" to the page's own line.
 */
export const ARCHIVED_SOURCE_HELP =
  'Software Heritage, a public archive of source code, saved a copy of this repository on that day when HEY asked. Anyone can open it. It is a saved copy, not a sign that the repository was archived or stopped answering.';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** A UTC day as "3 Dec 2026"; null for a date that does not parse. */
function utcDay(value: Date | string): string | null {
  const at = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(at.getTime())) return null;
  return `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
}

/**
 * The project page's line under the dated "stopped answering" sentence: "Archived copy:" followed by the link's label,
 * "Software Heritage, 3 Dec 2026". Null when the date does not parse.
 */
export function archivedCopyWords(visitDate: Date | string): { lead: string; label: string } | null {
  const day = utcDay(visitDate);
  return day === null ? null : { lead: 'Archived copy:', label: `${SOFTWARE_HERITAGE_NAME}, ${day}` };
}

/**
 * The source row's small link: "Copy saved 3 Dec 2026". Null when the date does not parse. The row draws whether the
 * repository still answers or not, so it never says "Archived": beside a live repository that read as GitHub's own
 * archived state (2026-12-19, a builder's correction).
 */
export function archivedSourceLinkWords(visitDate: Date | string): string | null {
  const day = utcDay(visitDate);
  return day === null ? null : `Copy saved ${day}`;
}

/**
 * The evidence receipt's sentence for a GitHub ship whose repository stopped answering:
 * "Software Heritage archived this repository on 3 Dec 2026." Null when the date does not parse.
 */
export function archivedReceiptWords(visitDate: Date | string): string | null {
  const day = utcDay(visitDate);
  return day === null ? null : `${SOFTWARE_HERITAGE_NAME} archived this repository on ${day}.`;
}
