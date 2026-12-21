import { describe, expect, it } from 'vitest';

import { parseServerEnv } from './env';

/** Research lineage (Phase 2 E, 2026-12-21): four switches, each off unless its variable is exactly "true". */
describe('research lineage switches', () => {
  const base = { DATABASE_URL: 'postgresql://hey:hey@localhost:5432/hey_research' };

  it('are all off by default', () => {
    expect(parseServerEnv(base).researchLineage).toEqual({ releaseDeploymentLinks: false, releaseUsageCompare: false, asKnownOn: false, developmentHistory: false });
  });

  it('turn on one at a time, only on exactly "true"', () => {
    expect(parseServerEnv({ ...base, HEY_RELEASE_DEPLOYMENT_LINKS_ENABLED: 'true' }).researchLineage).toEqual({
      releaseDeploymentLinks: true,
      releaseUsageCompare: false,
      asKnownOn: false,
      developmentHistory: false,
    });
    expect(parseServerEnv({ ...base, HEY_AS_KNOWN_ON_ENABLED: 'TRUE', HEY_DEVELOPMENT_HISTORY_ENABLED: '1', HEY_RELEASE_USAGE_COMPARE_ENABLED: 'yes' }).researchLineage).toEqual({
      releaseDeploymentLinks: false,
      releaseUsageCompare: false,
      asKnownOn: false,
      developmentHistory: false,
    });
  });
});
