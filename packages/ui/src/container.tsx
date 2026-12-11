import type { ReactNode } from 'react';

import { cn } from './cn';

/**
 * Page shell (UI/UX V2 section 6).
 *
 * `--spacing-shell` (1280px), because the previous 768px left most of a
 * desktop viewport empty and made every page read like a wireframe. Side
 * padding scales with the viewport so mobile stays comfortable and desktop
 * stays intentional.
 *
 * The width is its own prop rather than a baked class (layout audit,
 * 2026-09-22). `cn` is a plain joiner, not tailwind-merge, so
 * `cn('… max-w-shell', className)` emitted both the shell width and whatever
 * the caller asked for, and the winner was whichever Tailwind happened to
 * write later into the stylesheet. Measured in the shipped sheet:
 * `max-w-2xl`, `max-w-3xl` and `max-w-4xl` all lost to `max-w-shell` — so
 * twenty-two pages that asked for a reading column rendered at 1280px — while
 * `max-w-xl` won, because `xl` sorts after `shell`. Two callers writing the
 * same override got opposite results, and neither could tell.
 */
export type ContainerProps = {
  children: ReactNode;
  className?: string;
  /** The width utility. Pass one instead of putting it in `className`. */
  width?: string;
};

const SHELL = 'mx-auto w-full max-w-shell px-5 sm:px-8 lg:px-12 xl:px-16';

/*
 * A narrower reading column keeps the shell's left edge (design audit 2026-12-11, F3). `mx-auto` on the narrow width
 * centred fifteen pages' columns, so their h1 sat at x = 345–480 where every other page's sits at the sidebar's edge,
 * and the eye jumped from page to page. The shell stays 1280 and centred; the width is an inner column, left-aligned.
 */
export function Container({ children, className, width = 'max-w-shell' }: ContainerProps) {
  if (width === 'max-w-shell') {
    return <div className={cn(SHELL, className)}>{children}</div>;
  }
  return (
    <div className={SHELL}>
      <div className={cn('mr-auto w-full', width, className)}>{children}</div>
    </div>
  );
}
