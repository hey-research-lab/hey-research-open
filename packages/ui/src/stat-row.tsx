import type { ReactNode } from 'react';

import { cn } from './cn';

export type StatItem = {
  /** What the figure counts, in a few words. */
  label: ReactNode;
  /** The figure itself, already formatted (a count, "—" or "not read"). */
  value: ReactNode;
  /** An optional second line under the label, quieter still. */
  note?: ReactNode;
  testId?: string;
  /** A test id on the figure itself, for a check that reads the number alone. */
  valueTestId?: string;
};

/**
 * One row of figures (design audit 2026-12-11, F8): seven pages drew the "big number, small label" block at sizes of
 * their own (26 to 44 px), a card per figure. A figure here is the title step (20/28, tabular), its label the meta line,
 * the figures divided by hairlines and held in one bordered row that wraps without a hole — the homepage's calm
 * answer strip, not a dashboard.
 *
 * A `dl`: each figure's label is its `dt`, the figure and its note its `dd`s, so a screen reader reads "Waiting, 4".
 */
export function StatRow({
  items,
  className,
  testId,
  label,
  size = 'default',
}: {
  items: readonly StatItem[];
  className?: string;
  testId?: string;
  label?: string;
  /** `large` draws the figures at the display step (26/32): a page whose figures are its proof (`/security`). */
  size?: 'default' | 'large';
}) {
  return (
    <dl
      aria-label={label}
      data-testid={testId}
      className={cn(
        'flex flex-wrap gap-px overflow-hidden rounded-[var(--hey-radius-card)] border border-hey-border bg-hey-border',
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={index}
          className={cn('flex min-w-[9rem] flex-1 basis-36 flex-col gap-0.5 bg-hey-surface', size === 'large' ? 'px-4 py-4 sm:px-5' : 'px-4 py-3')}
          data-testid={item.testId}
        >
          <dt className="order-2 text-t-meta text-hey-secondary">{item.label}</dt>
          <dd
            className={cn('order-1 font-semibold tabular-nums text-hey-ink', size === 'large' ? 'text-t-display tracking-[-0.02em]' : 'text-t-title')}
            data-testid={item.valueTestId}
          >
            {item.value}
          </dd>
          {item.note ? <dd className="order-3 text-t-meta text-hey-muted">{item.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
