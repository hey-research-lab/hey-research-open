import { describe, expect, it } from 'vitest';

import { builderSourcesGoneLine, ownAccountsGoneHolds, type OwnAccountsGone } from './activity-words';

/*
 * 2026-12-14 (founder "okay proceed"): a team's own accounts disappearing shows on its page within a day, as dated facts
 * in the one line (`builderSourcesGoneLine` with `accounts`). What HEY read and when, never why.
 */
const now = new Date('2026-12-14T20:00:00Z');
const repo = { since: '2026-12-03T09:00:00Z', sourceCount: 1, repositoriesOnly: true };

describe('builderSourcesGoneLine with the team’s own accounts', () => {
  it('names a gone X account with its day, and a builder source still answering', () => {
    const accounts: OwnAccountsGone = { x: { state: 'NOT_FOUND', since: '2026-12-14T02:20:00Z' }, buildingAnswering: 'repository' };
    expect(builderSourcesGoneLine({ accounts, now })).toBe('Since 14 Dec: X account not found · repository still answering');
    expect(builderSourcesGoneLine({ accounts: { ...accounts, buildingAnswering: 'builder_source' }, now })).toBe(
      'Since 14 Dec: X account not found · builder source still answering',
    );
    expect(builderSourcesGoneLine({ accounts: { x: { state: 'SUSPENDED', since: '2026-12-14T02:20:00Z' } }, now })).toBe('Since 14 Dec: X account suspended');
    expect(builderSourcesGoneLine({ accounts, form: 'short', now })).toBe('X account not found since 14 Dec');
  });

  it('puts sources gone on one day together, and each day in order, oldest first', () => {
    const sameDay = { since: '2026-12-14T01:00:00Z', sourceCount: 1, repositoriesOnly: true };
    expect(builderSourcesGoneLine({ gone: sameDay, accounts: { x: { state: 'NOT_FOUND', since: '2026-12-14T02:20:00Z' } }, now })).toBe(
      'Since 14 Dec: repository stopped answering · X account not found',
    );
    expect(
      builderSourcesGoneLine({
        gone: repo,
        accounts: { x: { state: 'NOT_FOUND', since: '2026-12-14T02:20:00Z' }, website: { errorKind: 'DNS_UNRESOLVED', since: '2026-12-10T08:00:00Z' } },
        now,
      }),
    ).toBe('Since 3 Dec: repository stopped answering · since 10 Dec: website name no longer resolves · since 14 Dec: X account not found');
    expect(
      builderSourcesGoneLine({ gone: repo, accounts: { website: { errorKind: 'NOT_FOUND', since: '2026-12-13T08:00:00Z' } }, form: 'short', now }),
    ).toBe('Repository not answering since 3 Dec · website not found since 13 Dec');
  });

  it('says no builder source still answers when they are gone too, and keeps the liquidity fact beside the building one', () => {
    const line = builderSourcesGoneLine({
      gone: repo,
      accounts: { x: { state: 'NOT_FOUND', since: '2026-12-14T02:20:00Z' }, buildingAnswering: 'repository' },
      market: { status: 'LIQUIDITY_REMOVED', since: '2026-12-05T12:00:00Z' },
      now,
    });
    expect(line).toBe('Since 3 Dec: repository stopped answering · since 14 Dec: X account not found · liquidity no longer detected since 5 Dec');
    // No building fact, no liquidity clause (Rule B: the market rides only beside the building fact).
    expect(
      builderSourcesGoneLine({ accounts: { x: { state: 'NOT_FOUND', since: '2026-12-14T02:20:00Z' } }, market: { status: 'LIQUIDITY_REMOVED', since: '2026-12-05' }, now }),
    ).toBe('Since 14 Dec: X account not found');
  });

  it('shows the year only when it is not this year’s', () => {
    expect(builderSourcesGoneLine({ accounts: { x: { state: 'NOT_FOUND', since: '2026-11-20T00:00:00Z' } }, now: new Date('2027-01-02T00:00:00Z') })).toBe(
      'Since 20 Nov 2026: X account not found',
    );
  });

  it('keeps the 2026-11-11 building line word for word when no account is gone', () => {
    expect(builderSourcesGoneLine({ gone: repo, accounts: { buildingAnswering: 'repository' } })).toBe(
      'HEY cannot read this project’s building: its repository stopped answering on 3 Dec 2026.',
    );
    expect(builderSourcesGoneLine({ gone: repo, accounts: null, form: 'short', now })).toBe('Repository not answering since 3 Dec');
    expect(builderSourcesGoneLine({ accounts: { buildingAnswering: 'repository' }, now })).toBeNull();
    expect(builderSourcesGoneLine({ now })).toBeNull();
    expect(ownAccountsGoneHolds({ buildingAnswering: 'repository' })).toBe(false);
    expect(ownAccountsGoneHolds({ website: { errorKind: 'NOT_FOUND', since: '2026-12-14' } })).toBe(true);
  });

  it('prints nothing for dates that do not parse', () => {
    expect(builderSourcesGoneLine({ accounts: { x: { state: 'NOT_FOUND', since: 'not a date' } }, now })).toBeNull();
  });

  it('never says why: no rug, scam, exit, abandoned, private or dead in any form', () => {
    const banned = /\b(rug|rugged|rugpull|scam|exit|abandoned|private|dead|deleted|gone)\b/i;
    for (const state of ['NOT_FOUND', 'SUSPENDED'] as const) {
      for (const errorKind of ['NOT_FOUND', 'DNS_UNRESOLVED'] as const) {
        for (const gone of [null, repo]) {
          for (const form of ['full', 'short'] as const) {
            for (const status of ['LIQUIDITY_REMOVED', 'NO_LIQUIDITY', null]) {
              const line = builderSourcesGoneLine({
                gone,
                accounts: { x: { state, since: '2026-12-14' }, website: { errorKind, since: '2026-12-12' }, buildingAnswering: 'repository' },
                market: { status, since: '2026-12-05' },
                form,
                now,
              });
              expect(line).not.toBeNull();
              expect(line ?? '').not.toMatch(banned);
            }
          }
        }
      }
    }
  });
});
