/**
 * Namespace `ui` (multi-language phase 1): the `packages/ui` card and list the homepage draws (`ProjectCard`,
 * `ProjectList`). See ../README.md for the conventions.
 *
 * `@hey/ui` reads next-intl, so this catalogue cannot import its constants without a cycle: `SHIP_WEEKS_KEY` is written
 * here once and held to its module by `components/home-intl-parity.test.ts`.
 */
export const ui = {
  card: {
    via: 'via',
    launchNotObservedTitle: 'HEY did not observe where this token launched.',
    launchedOn: 'Launched on {name}',
    tradesOnTitle: 'HEY did not observe the launch; the token trades on {venue}.',
    dexVenue: 'DEX ({venue})',
    onX: '{name} on X',
    shipped: 'Shipped <time></time>',
    stillBuilding: 'Kept shipping through a market drawdown.',
    ship: 'Ship',
    sourceLabel: 'Source: {title} (opens in a new tab)',
    source: 'Source',
    valuation: 'Valuation',
    launchPool: '· launch pool',
    launchPoolAge: '· launch pool · {age} old',
    valuationAge: '· {age} old',
    viaSource: 'via {source}',
    noToken: 'No token tracked',
    noTokenTitle: 'HEY tracks no token for this project.',
  },
  list: {
    columns: {
      project: 'Project',
      status: 'Status',
      latestShip: 'Latest ship',
      weeks: '8 weeks',
      tokenCheck: 'Token check',
      valuation: 'Valuation',
      preview: 'Preview',
    },
    weeksTitle: 'Counted ships per week, the last 8 weeks',
    weeksKey:
      '8 weeks: counted ships per UTC week, oldest first. Bars compare weeks within one project only; the last bar is this week so far, drawn lighter. A dotted week is one HEY did not read building for, never a zero; a flat tick is a week read with no counted ship.',
    noShip: 'No counted ship on record',
    /** Before a relative age read from the scorer's date alone: "Shipped 2d ago". */
    shippedPrefix: 'Shipped ',
    noToken: 'No token tracked',
    notChecked: 'Not checked',
  },
} as const;
