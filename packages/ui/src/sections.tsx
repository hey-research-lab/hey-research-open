import type { ReactNode } from 'react';

import { cn } from './cn';

/**
 * Editorial section header (UI/UX V2 section 9).
 *
 * Each homepage section shows a limited set and offers one clear way to see the
 * rest, so the page feels complete without becoming a dashboard.
 */
export function SectionHeader({
  title,
  subtitle,
  href,
  linkLabel = 'View all',
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        {/* The public site's one section heading (design audit 2026-12-11, F2): 18/24, never larger than the page's h1. */}
        <h2 className="text-t-heading font-semibold tracking-[-0.01em] text-hey-ink text-balance">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-[68ch] text-t-body text-hey-secondary">{subtitle}</p> : null}
      </div>
      {href ? (
        <a
          href={href}
          className="hey-hit-lg shrink-0 text-t-ui text-hey-secondary underline decoration-hey-border-strong underline-offset-4 transition-colors hover:text-hey-ink hover:decoration-hey-ink"
        >
          {linkLabel} →
        </a>
      ) : null}
    </div>
  );
}

export function Section({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('mt-16 sm:mt-20', className)}>{children}</section>;
}

/*
 * `FeaturedCard` was removed on 2026-09-28 (data-correctness pass). Nothing
 * rendered it, and it printed every valuation under "Market cap" — an FDV
 * included — and "Not available" for a figure withheld from a dead market.
 * The home and Radar feature rows render `ProjectCard`, which reads
 * `valuationDisplay`.
 */
