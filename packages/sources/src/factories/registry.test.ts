import { describe, expect, it } from 'vitest';

import {
  enabledFactories,
  factoryByAddress,
  factoryById,
  LAUNCH_FACTORIES,
  LAUNCH_FACTORY_LABELS,
  launchFactoryLabelById,
  launchpadFactoryByAddress,
} from './registry';

/**
 * The registry is data, and data drifts: a duplicated id would make two
 * factories share one sync-state row, a malformed topic would scan for
 * nothing forever, and a string index outside any plausible layout would
 * be a typo nobody notices until every launch arrives unnamed.
 */
describe('launch factory registry', () => {
  it('locks every factory to Robinhood Chain with a unique id and address', () => {
    const ids = LAUNCH_FACTORIES.map((factory) => factory.id);
    expect(new Set(ids).size).toBe(ids.length);

    // A factory that emits two creation events is two entries on one address;
    // the same event on the same address twice would double-count launches.
    const scans = LAUNCH_FACTORIES.map(
      (factory) => `${factory.factoryAddress.toLowerCase()}:${factory.eventTopic0}`,
    );
    expect(new Set(scans).size).toBe(scans.length);

    for (const factory of LAUNCH_FACTORIES) {
      expect(factory.chainId).toBe(4663);
      expect(factory.id).toMatch(/^[A-Z][A-Z0-9_]+$/);
      expect(factory.factoryAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
      expect(factory.eventTopic0).toMatch(/^0x[0-9a-f]{64}$/);
      expect([1, 2, 3, 'data']).toContain(factory.tokenTopicIndex);
      if (factory.tokenTopicIndex === 'data') {
        expect(Number.isInteger(factory.tokenDataWord)).toBe(true);
      } else {
        expect(factory.tokenDataWord).toBeUndefined();
      }
      expect(factory.startBlock).toBeGreaterThanOrEqual(0);
      expect(factory.verification.length).toBeGreaterThan(40);
      expect(factory.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('uses a lowercase launchpad key the card can name', () => {
    for (const factory of LAUNCH_FACTORIES) {
      expect(factory.launchpad).toMatch(/^[a-z][a-z0-9-]*$/);
    }
    // One key per launchpad, however many deployments it has.
    expect(LAUNCH_FACTORIES.filter((f) => f.launchpad === 'pons')).toHaveLength(6);
    expect(LAUNCH_FACTORIES.filter((f) => f.launchpad === 'robinlaunch').length).toBeGreaterThan(10);
    // hood.fun's main and community launchpads emit the same event and share one card name.
    expect(LAUNCH_FACTORIES.filter((f) => f.launchpad === 'hoodfun').map((f) => f.id)).toEqual(['HOODFUN', 'HOODFUN_COMMUNITY', 'HOODFUN_LEGACY']);
    expect(factoryById('HOODFUN_COMMUNITY')?.eventTopic0).toBe(factoryById('HOODFUN')?.eventTopic0);
    expect(factoryById('HOODFUN_LEGACY')?.eventTopic0).toBe(factoryById('HOODFUN')?.eventTopic0);
  });

  it('starts Flap at its first launch, not at the block the census happened to begin from', () => {
    // The first Flap launch is at block 4,227,932; 71,914 launches sit below the old 15M start.
    expect(factoryById('FLAP')?.startBlock).toBeLessThanOrEqual(4_227_932);
    expect(factoryById('FLAP')?.startBlock).toBeGreaterThan(4_000_000);
  });

  it('keeps event string indexes inside a plausible data layout', () => {
    for (const factory of LAUNCH_FACTORIES) {
      for (const word of Object.values(factory.eventStrings ?? {})) {
        expect(Number.isInteger(word)).toBe(true);
        expect(word).toBeGreaterThanOrEqual(0);
        expect(word).toBeLessThan(16);
      }
    }
  });

  it('still carries the five Pons deployments and the launchpads added on 2026-09-04', () => {
    for (const id of [
      'PONS_V2',
      'PONS_V2_EARLY',
      'PONS_V1',
      'PONS_V1_PUBLISHED',
      'PONS_V1_LEGACY',
      'POOLS_TRADE',
      'HOODFUN',
      'HOODFUN_COMMUNITY',
      'ROBINLAUNCH_V12',
      'PAIR_FUND',
      'CLANKER_V4',
      'BANKR',
      'EASYA_KICKSTART',
      'HOODIT',
      'ROBINPAD_FACTORY',
      'ROBINPAD_INSTANT',
      'FLAP',
    ]) {
      expect(factoryById(id)?.enabled, id).toBe(true);
    }
    expect(enabledFactories(4663).length).toBe(LAUNCH_FACTORIES.filter((f) => f.enabled).length);
    expect(enabledFactories(1)).toEqual([]);
  });

  it('carries the launchpads added on 2026-09-30 (D8), each with its first launch and a named source', () => {
    const added: Record<string, { launchpad: string; firstLaunch: number }> = {
      LETSCASH: { launchpad: 'letscash', firstLaunch: 6_160_467 },
      TRENCH: { launchpad: 'trench', firstLaunch: 5_801_338 },
      KLIK: { launchpad: 'klik', firstLaunch: 4_096_718 },
      BAGS: { launchpad: 'bags', firstLaunch: 8_240_408 },
      FLAUNCH: { launchpad: 'flaunch', firstLaunch: 14_472_014 },
      LAUNCHHOOD_V3: { launchpad: 'launchhood', firstLaunch: 8_482_947 },
      APESTORE: { launchpad: 'apestore', firstLaunch: 4_772_664 },
    };
    for (const [id, expected] of Object.entries(added)) {
      const factory = factoryById(id);
      expect(factory?.enabled, id).toBe(true);
      expect(factory?.launchpad, id).toBe(expected.launchpad);
      // Scanning starts at or just below the first launch: nothing before it is skipped, little after it is wasted.
      expect(factory!.startBlock, id).toBeLessThanOrEqual(expected.firstLaunch);
      expect(expected.firstLaunch - factory!.startBlock, id).toBeLessThan(20_000);
      expect(factory!.verification, id).toMatch(/census 2026-09-30/);
    }
    // Torch (2026-11-11): its own team named the factory; Sourcify exact match.
    const torch = factoryById('TORCH');
    expect(torch?.enabled).toBe(true);
    expect(torch?.launchpad).toBe('torch');
    expect(torch?.tokenTopicIndex).toBe(1);
    expect(torch!.startBlock).toBeLessThanOrEqual(85_204_501);
    expect(torch!.verification).toMatch(/census 2026-11-11/);
    // FOBO (2026-11-11), beside Torch on the same terms: read from the chain and its public repository.
    const fobo = factoryById('FOBO');
    expect(fobo?.enabled).toBe(true);
    expect(fobo?.launchpad).toBe('fobo');
    expect(fobo?.eventStrings).toEqual({ name: 3, symbol: 4, metadataUri: 5 });
    expect(fobo!.startBlock).toBeLessThanOrEqual(98_573_047);
    expect(fobo!.verification).toMatch(/census 2026-11-11/);
    // Lunch, o1, Livo and Realm (2026-11-13): read from HEY's own v4 hook index, each factory confirmed on chain.
    for (const [id, launchpad] of [['LUNCH_PAIR', 'lunch'], ['LUNCH_V4', 'lunch'], ['O1_V4', 'o1'], ['O1_V4_RWA', 'o1'], ['O1_V3', 'o1'], ['O1_V2', 'o1'], ['O1_TAX', 'o1'], ['O1_TAX_2', 'o1'], ['LIFT', 'lift'], ['PANGEA_V1', 'pangea'], ['PANGEA_V1B', 'pangea'], ['PANGEA_V2', 'pangea'], ['PANGEA_V2B', 'pangea'], ['PANGEA_V3', 'pangea'], ['PANGEA_V4', 'pangea'], ['COOK', 'cook'], ['NOXA_V2', 'hoodit'], ['STANDARD_RESERVE', 'standard-reserve'], ['LIVO', 'livo'], ['REALM', 'realm']] as const) {
      const factory = factoryById(id);
      expect(factory?.enabled, id).toBe(true);
      expect(factory?.launchpad, id).toBe(launchpad);
      expect(factory?.verification, id).toMatch(/census 2026-11-13/);
    }
    // o1's sixth factory, held out at first over clanker.world's clanker_tax label, is o1's (founder, 2026-11-13).
    expect(factoryById('O1_TAX_2')?.factoryAddress).toBe('0xca111dcdd2ce924c3378d6514fdcbc46217bca16');
    // NOXA Fun: its first factory keeps the HOODIT id and key, shown under NOXA's name (founder, 2026-11-13).
    expect(factoryById('HOODIT')?.name).toBe('NOXA Fun');
    // Standard Reserve's LaunchFactory is tied by its fee multisig's owners; StandardLaunchFactory (another owner) stays out.
    expect(factoryById('STANDARD_RESERVE')?.factoryAddress).toBe('0x3d6ea4e97b8ab9e1a1b4943febffe22d8c920091');
    expect(LAUNCH_FACTORIES.some((factory) => ['0xf05a26e92e27b8f0385f6895f5507db26a2f4b8d', '0xbbdaa46ae5c5a1dca9a58e55f4d0210cc84e58de'].includes(factory.factoryAddress.toLowerCase()))).toBe(false);
    // Doppler's Airlock is a protocol, not a launchpad: it is an unlabelled intake (dex-pools.ts), never a label.
    expect(LAUNCH_FACTORIES.some((factory) => factory.factoryAddress.toLowerCase() === '0xeb7c034704ef8dcd2d32324c1545f62fb4ad0862')).toBe(false);
  });

  it('labels only what a verified source names (coordinator rulings, 2026-09-30)', () => {
    // Both LaunchCreated emitters are Long.xyz's contracts by their Sourcify-verified source: the legacy BANKR id stays
    // Long.xyz's. Bankr's own factory (2026-12-01) is BNKR_V4 under the key bankr-launch, never the bare key bankr.
    expect(factoryById('BANKR')).toMatchObject({ launchpad: 'long', name: 'Long.xyz', factoryAddress: '0x22e99278308b393ea1260859b181ad7e78f5eeed' });
    expect(factoryById('LONG_FACTORY')).toMatchObject({ launchpad: 'long', eventTopic0: factoryById('BANKR')!.eventTopic0 });
    expect(LAUNCH_FACTORIES.some((factory) => factory.launchpad === 'bankr')).toBe(false);
    expect(LAUNCH_FACTORIES.filter((factory) => factory.id !== 'BNKR_V4').some((factory) => factory.launchpad === 'bankr-launch')).toBe(false);
    // Uniswap's v3.0.0 launcher has its own label, never Pools.
    expect(factoryById('UNISWAP_LAUNCHER_V3_0')).toMatchObject({ launchpad: 'uniswap-launcher', name: 'Uniswap Liquidity Launcher', factoryAddress: '0x00004c4ccc709Ef590F7C81102C0689F0263D4e9' });
    expect(factoryById('UNISWAP_LAUNCHER_V3_0')!.eventTopic0).toBe(factoryById('POOLS_TRADE')!.eventTopic0);
    expect(factoryById('POOLS_TRADE')!.launchpad).toBe('poolstrade');
  });

  it('reads the Pons V2 topic from the chain, not from the published declaration', () => {
    expect(factoryById('PONS_V2')?.eventTopic0).toBe(
      '0x8d4aad4953d0ca700d468f3753aa14432d1b35b43ec6409f051fb6aa43a89607',
    );
  });

  it('reads the early Pons V2 factory for its launches, not its buyback setting (2026-10-15)', () => {
    // 0xbd886f85… is keccak256("BuybackEnabledUpdated(address,bool,address)"): the 1,044 launches were never read.
    expect(factoryById('PONS_V2_EARLY')?.eventTopic0).toBe(factoryById('PONS_V2')?.eventTopic0);
    expect(LAUNCH_FACTORIES.some((factory) => factory.eventTopic0 === '0xbd886f85b7731f66269f57707414d435bf8df930d3357a10becc48a69377f6d5')).toBe(false);
  });

  it('reads clank.trade from its own three factories, Pons V2’s event signature on other addresses, never as Clanker or Pons (2026-11-26)', () => {
    const clank = LAUNCH_FACTORIES.filter((factory) => factory.launchpad === 'clanktrade');
    expect(clank.map((factory) => [factory.id, factory.factoryAddress, factory.startBlock])).toEqual([
      ['CLANK_TRADE_V1', '0xb45beb38f21be1d29e6b9c6e9dc4222d1c12f1f1', 63_910_000],
      ['CLANK_TRADE_V2', '0x798daaa0707c1e538bb5acf0867ac0e1a84cccf2', 69_060_000],
      ['CLANK_TRADE_V3', '0xbd07ff9b0dd6f8b4026d2024dec126223fb99cad', 101_990_000],
    ]);
    for (const factory of clank) {
      expect(factory).toMatchObject({ name: 'clank.trade', enabled: true, tokenTopicIndex: 1, sourceUrl: 'https://clank.trade/' });
      // The same TokenLaunched signature as Pons V2: only the address tells them apart.
      expect(factory.eventTopic0).toBe(factoryById('PONS_V2')!.eventTopic0);
      expect(factory.eventStrings).toBeUndefined();
      expect(factory.lifecycleTopics).toBeUndefined();
      expect(factory.verification).toMatch(/census 2026-11-26/);
      expect(factoryByAddress(4663, factory.factoryAddress)?.launchpad).toBe('clanktrade');
    }
    // Each factory's first block sits before its creation block and its first launch.
    expect(factoryById('CLANK_TRADE_V1')!.startBlock).toBeLessThanOrEqual(63_917_462);
    expect(factoryById('CLANK_TRADE_V2')!.startBlock).toBeLessThanOrEqual(69_067_760);
    expect(factoryById('CLANK_TRADE_V3')!.startBlock).toBeLessThanOrEqual(101_995_680);
    // Clanker (clanker.world) is another launchpad and keeps its own key; the test deployment clank.trade does not list stays out.
    expect(factoryById('CLANKER_V4')?.launchpad).toBe('clanker');
    expect(LAUNCH_FACTORIES.some((factory) => factory.factoryAddress.toLowerCase() === '0xa0e75f9f1cb5aec7307da01c8171070a2a83f5c5')).toBe(false);
  });

  it('reads Bankr from its Launch SDK factory on Robinhood Chain, never as the legacy BANKR id (2026-12-01)', () => {
    const bankr = factoryById('BNKR_V4')!;
    expect(bankr).toMatchObject({
      name: 'Bankr',
      launchpad: 'bankr-launch',
      version: 'v4',
      chainId: 4663,
      factoryAddress: '0x2F2FDedE5b61D9B624462FB9e138913fD2620427',
      tokenTopicIndex: 1,
      eventStrings: { metadataUri: 2 },
      enabled: true,
    });
    // keccak256("TokenLaunched(address,address,address,bytes32,int24,string,uint64)"), the SDK ABI's event, read on its logs.
    expect(bankr.eventTopic0).toBe('0xdeee67612e926c9a195e5a3c0bbf361b37c223e998db4bed9ac5e7a0ed7f0d0c');
    // Scanning starts at the SDK record's deployment block, before the first launch at 119,282,272.
    expect(bankr.startBlock).toBe(118_608_550);
    expect(bankr.verification).toMatch(/census 2026-12-01/);
    // Every launch names Bankr's one hook, as the launch protocol's; the protocol resolves back to this factory.
    expect(bankr.launchHook).toEqual({ protocol: 'bnkr_v4', hook: '0xf8Df392d399aF9c1235B02e5df8c56fEdb7978Cc' });
    expect(factoryById(bankr.launchHook!.protocol.toUpperCase())).toBe(bankr);
    expect(LAUNCH_FACTORIES.filter((factory) => factory.launchHook).map((factory) => factory.id)).toEqual(['PONS_V3', 'BNKR_V4']);
    expect(factoryByAddress(4663, '0x2f2fdede5b61d9b624462fb9e138913fd2620427')?.id).toBe('BNKR_V4');
    // Never an id Long.xyz's BANKR prefix takes.
    expect(bankr.id.startsWith('BANKR')).toBe(false);
  });

  it('reads Pons v3 from its own factory, its instant-launch event, never V2’s lifecycle (2026-12-10)', () => {
    const v3 = factoryById('PONS_V3')!;
    expect(v3).toMatchObject({
      name: 'Pons',
      launchpad: 'pons',
      version: 'V3',
      chainId: 4663,
      factoryAddress: '0x134216dE473810945cD63d6c874e7a5c42E64ced',
      tokenTopicIndex: 1,
      enabled: true,
      sourceUrl: 'https://ponsfamily.com/',
    });
    // keccak256("TokenLaunchedInstant(address,address,address,uint256,uint256,int24)"), the verified ABI's event, read on its logs.
    expect(v3.eventTopic0).toBe('0x842c5bda411a0e2bd89d5c6ff6127908991b5ace838b8ffea29341800846f331');
    // Not V2's TokenLaunched, and not the LaunchHook log the factory emits beside each launch.
    expect(v3.eventTopic0).not.toBe(factoryById('PONS_V2')!.eventTopic0);
    expect(v3.eventTopic0).not.toBe('0x85233385d7c2d337976a76494ae7c60c53442ad0843d53bbbcbe028bdc35c851');
    // Scanning starts at the proxy's deployment block, before the first launch at 127,500,126.
    expect(v3.startBlock).toBe(126_736_309);
    expect(v3.startBlock).toBeLessThanOrEqual(127_500_126);
    expect(v3.verification).toMatch(/census 2026-12-10/);
    expect(v3.eventStrings).toBeUndefined();
    // keccak256("CreatorFeeRecipientUpdated(address,address,address)"), v3's alone: the launch census reads it (2026-12-24).
    expect(LAUNCH_FACTORIES.filter((factory) => factory.feeRecipientChangeTopic0).map((factory) => factory.id)).toEqual(['PONS_V3']);
    expect(v3.feeRecipientChangeTopic0).toBe('0x308c390ed1ab5873392818e036cabdf408bc8ad042fbaead3108954ff75ba980');
    // No V2 lifecycle topics: v3's ABI has none of them.
    expect(v3.lifecycleTopics).toBeUndefined();
    expect(v3.lifecycleStartBlock).toBeUndefined();
    // Every launch names the meme hook as the launch protocol's; the protocol resolves back to this factory.
    expect(v3.launchHook).toEqual({ protocol: 'pons_v3', hook: '0xB496109611aAFb4F4B3792fff19F7bc80e5D65Cc' });
    expect(factoryById(v3.launchHook!.protocol.toUpperCase())).toBe(v3);
    expect(factoryByAddress(4663, '0x134216de473810945cd63d6c874e7a5c42e64ced')?.id).toBe('PONS_V3');
    // The factory, not its implementation, is what a launch names (`launchFactory()` on the tokens).
    expect(factoryByAddress(4663, '0xeac1ebbac47a044efcfd82bd337c0e23ad59d7a0')).toBeUndefined();
  });

  it('reads a launch lifecycle only on the Pons V2 factory, beside its launch topic (2026-10-15)', () => {
    const withLifecycle = LAUNCH_FACTORIES.filter((factory) => factory.lifecycleTopics && factory.lifecycleTopics.length > 0).map((factory) => factory.id);
    expect(withLifecycle).toEqual(['PONS_V2']);
    const topics = factoryById('PONS_V2')!.lifecycleTopics!;
    expect(new Set(topics).size).toBe(3);
    for (const topic of topics) {
      expect(topic).toMatch(/^0x[0-9a-f]{64}$/);
      expect(topic).not.toBe(factoryById('PONS_V2')!.eventTopic0);
    }
  });
});

/**
 * Base launch factories are labels only (multichain WP2.2, 2026-11-12; D6 and D8 ruled 2026-11-11): HEY names them on
 * Base and never scans them, so no Robinhood Chain reader and no launch scan sees them.
 */
describe('label-only launch factories (Base, WP2.2)', () => {
  it('are on Base, label-only, unique, sourced, and never in the scanned registry', () => {
    const ids = LAUNCH_FACTORY_LABELS.map((factory) => factory.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const factory of LAUNCH_FACTORY_LABELS) {
      expect(factory.chainId).toBe(8453);
      expect(factory.labelOnly).toBe(true);
      expect(factory.enabled).toBe(false);
      expect(factory.id).toMatch(/^BASE_[A-Z0-9_]+$/);
      expect(factory.factoryAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
      expect(factory.launchpad).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(factory.verification).toMatch(/8453/);
      expect(factory.sourceUrl).toMatch(/^https:\/\//);
      expect(factoryById(factory.id)).toBeUndefined();
      expect(LAUNCH_FACTORIES.some((scanned) => scanned.id === factory.id)).toBe(false);
      expect(factoryByAddress(8453, factory.factoryAddress)).toBeUndefined();
      expect(launchFactoryLabelById(factory.id)).toBe(factory);
      expect(launchpadFactoryByAddress(8453, factory.factoryAddress.toUpperCase().replace('0X', '0x'))).toBe(factory);
      // An address names a factory only on the chain HEY read it on.
      expect(launchpadFactoryByAddress(4663, factory.factoryAddress)).toBeUndefined();
    }
  });

  it('carries Clanker v5 (deployed 2026-10-31) and the six Clanker factories before it, the ZoraFactory and the Virtuals bonding curve', () => {
    expect(LAUNCH_FACTORY_LABELS.filter((factory) => factory.launchpad === 'clanker').map((factory) => factory.version)).toEqual([
      'v5', 'v4.0.0', 'v3.1.0', 'v3.0.0', 'v2.0.0', 'v1.0.0', 'v0',
    ]);
    expect(launchFactoryLabelById('BASE_CLANKER_V5')).toMatchObject({ factoryAddress: '0x572e88D3cD7f23E4241EB6ceDD96667271bF09A0', deployedOn: '2026-10-31' });
    expect(launchFactoryLabelById('BASE_ZORA_FACTORY')?.factoryAddress).toBe('0x777777751622c0d3258f214F9DF38E35BF45baF3');
    expect(launchFactoryLabelById('BASE_VIRTUALS_BONDING')?.factoryAddress).toBe('0x1A540088125d00dD3990f9dA45CA0859af4d3B01');
    // Bankr's Launch SDK factory on Base (2026-12-01): a label, never scanned (D6), its own address, not Robinhood Chain's.
    expect(launchFactoryLabelById('BASE_BANKR_V4')).toMatchObject({ launchpad: 'bankr-launch', name: 'Bankr', factoryAddress: '0x8cdE4Edb9A51909eef93F102f5Ce1b950769792E' });
    expect(launchpadFactoryByAddress(8453, '0x2F2FDedE5b61D9B624462FB9e138913fD2620427')).toBeUndefined();
    // Not confirmed from their own docs on 2026-11-12, so not here.
    expect(LAUNCH_FACTORY_LABELS.some((factory) => /flaunch|doppler/.test(factory.launchpad))).toBe(false);
  });

  it('never reach enabledFactories, on Base or at home', () => {
    expect(enabledFactories(8453)).toEqual([]);
    expect(enabledFactories(4663).some((factory) => factory.labelOnly === true)).toBe(false);
    expect(LAUNCH_FACTORIES.some((factory) => factory.labelOnly === true)).toBe(false);
    expect(enabledFactories(4663).map((factory) => factory.id)).toEqual(LAUNCH_FACTORIES.filter((factory) => factory.enabled).map((factory) => factory.id));
    // A Robinhood Chain scanned factory still answers by address, as before.
    expect(launchpadFactoryByAddress(4663, '0xD3f2cC1731b7Fd17f28798835C2E02f0a1839A94')?.id).toBe('CLANKER_V4');
  });
});
