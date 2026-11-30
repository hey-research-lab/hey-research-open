/**
 * Bankr's launch contracts (founder, 2026-12-01, "ok tambah bankr dalam list launchpad base").
 *
 * Bankr published its Launch SDK (MIT, github.com/BankrBot/launch-sdk, `src/addresses.ts`): anyone can run a launchpad
 * on Bankr's Uniswap v4 hook suite. HEY reads and credits Bankr as a launchpad; it never runs one and never earns from
 * one. Bankr is live on Robinhood Chain (4663) and Base (8453), with its own factory, ledger, locker and settings on
 * each chain and the same hook address on both.
 *
 * **Not the `BANKR` factory id.** HEY's registry id `BANKR` is Long.xyz's LongLauncher (relabelled 2026-09-30; it keys
 * that factory's scan position and every record it wrote) and keeps that meaning. The real Bankr is the launchpad key
 * `bankr-launch`, shown as "Bankr", and its factory id is `BNKR_V4` — never an id starting with `BANKR`, which Long.xyz's
 * discovery prefix would take.
 *
 * Every address below is the SDK's record for the chain, read on chain on 2026-12-01 with `eth_getCode` (each holds
 * code; Robinhood Chain through rpc.mainnet.chain.robinhood.com at block 126,727,973, Base through
 * base-rpc.publicnode.com at block 64,364,841), the factory and the hook Sourcify exact matches for
 * `src/BankrLaunchFactory.sol:BankrLaunchFactory` and `src/BankrLaunchHook.sol:BankrLaunchHook`. Left out: the deployer
 * and owner (one account, no code: never stored as a node, machine rule 12) and the chain's wrapped ether (a quote asset
 * HEY already names). Contracts only, lower-cased by the readers.
 */
export type BankrLaunchContracts = {
  readonly chainId: number;
  readonly factory: `0x${string}`;
  readonly hook: `0x${string}`;
  /** Every other Bankr launch contract on the chain: never a page's own contract, never a builder's ship. */
  readonly infrastructure: readonly `0x${string}`[];
  /** The block the SDK's record says the contracts were deployed at. */
  readonly deployedAtBlock: number;
  /** The contracts' commit, as the SDK's record names it. */
  readonly contractsCommit: string;
};

/** The hook every Bankr launch pool uses on both chains (the SDK's current hook generation). */
export const BANKR_LAUNCH_HOOK = '0xf8Df392d399aF9c1235B02e5df8c56fEdb7978Cc' as const;

/** The SDK's record and the commit of `src/addresses.ts` HEY read. */
export const BANKR_LAUNCH_SDK_SOURCE = 'https://github.com/BankrBot/launch-sdk/blob/edd0f73/src/addresses.ts';

export const BANKR_LAUNCH_CONTRACTS: Readonly<Record<4663 | 8453, BankrLaunchContracts>> = {
  4663: {
    chainId: 4663,
    factory: '0x2F2FDedE5b61D9B624462FB9e138913fD2620427',
    hook: BANKR_LAUNCH_HOOK,
    infrastructure: [
      '0x15e5F60817ee337f58A0B6c34b905C7C2dBC2F64', // ledger
      '0x6436f3A1755a11553af9E0399dFf3d5c1ddbA5f6', // locker
      '0xbd0C5159C97d12916957E33E509aF7d652Ec6b77', // holder rewards deployer
      '0x77900f98aBd1a84e0F96088A81233423061E4698', // token deployer
      '0xFcd738eC0ed08b8d151aef5d41DF448E12ca11da', // vesting escrow implementation
      '0x893Bfef8dD523e9cf28f91498eE305Cbeb37ac80', // launchpad registry
      '0x7428a12d9A3543b6EF4A2aD3275e45bb87e2440C', // preset deployer
      '0x5AF6F17dB59f7E7d7279184900446AbCf127B546', // claims redeemer
      '0x93d8Ec767b641d7Ca6fef1544a1911FA24F4FB86', // launch registry library
      '0x39a0d989dC68967c0b1084eAc7d0AD0608CC4F10', // launch economics library
      '0x3FaBf898070fCed54321218Af13590AdfDD3d240', // launch pool library
      '0x41B2c9dea6FC0E588620bE61fb513Ef300B45bef', // ledger CTO library
      '0x13f79Efa7272BfC6EBB823fDf6419446A8dAbFa7', // hook cold library
      '0xD1CBbA51EC36D05EaE7CaF748aF29B56f0c8cabA', // CREATE3 factory
      '0x5f8DA8F88eC81e27f2E22fCB9CA5D926c595E508', // treasury (a 171-byte contract)
      '0xB25d2E3e72a00bDd97d47cF8e22B3BE6C74A38A8', // holder leg
      '0x89d03Da2ecDa2dC7D8C08900174CD3710A53ebe2', // reference oracle
      '0xce14daAF9f405BF18382022C3cA335C9Faf92D55', // buyback
      '0x7fD2Bd17387e3dA342db0952Ba0b2f250114Fda2', // launch settings
      '0xeDd74F56afDc34d9Bf6a083C580588514dd4aA62', // terms lens
      '0x2761Ff8aFe0d37e26b1f614DCad081c3799D65B1', // Raffle Run creation code
      '0xBcFA0Ca101b719EBde9b00e63a18981Be403f4F3', // launch resolver library
      '0x0f8947CF24cfb872cc455a4232f6cDaEff723B77', // launch pricing library
      '0x5015D7e1c307e2A7B85a302EC9a3901E9BCc3Ff6', // settings cold library
      '0x928B8D8F728144Cf43b5BBf251b575CE6013d667', // ledger cold library
    ],
    deployedAtBlock: 118_608_550,
    contractsCommit: 'a24a73f4fcf908ab92467672afbc909850eb23d8',
  },
  8453: {
    chainId: 8453,
    factory: '0x8cdE4Edb9A51909eef93F102f5Ce1b950769792E',
    hook: BANKR_LAUNCH_HOOK,
    infrastructure: [
      '0x7C836e937831Cd5931A1ACbB9117dF9714D7d1F7', // ledger
      '0x9525077330d2f7954CC85820227921acD7BD45ff', // locker
      '0x91DD41b8DFfAC2ca59FAD5Cd2bB8fa032189F245', // holder rewards deployer
      '0x9176b7E0dd4A8d1d42aFA4a13FB254d74F2E095f', // token deployer
      '0xa93b63846dcDf351B489d9b528aFe9a670FC7592', // vesting escrow implementation
      '0x893Bfef8dD523e9cf28f91498eE305Cbeb37ac80', // launchpad registry
      '0x26cD5E95d577492F72E24529e7A64B6cFdD6896e', // preset deployer
      '0x5AF6F17dB59f7E7d7279184900446AbCf127B546', // claims redeemer
      '0x93d8Ec767b641d7Ca6fef1544a1911FA24F4FB86', // launch registry library
      '0x39a0d989dC68967c0b1084eAc7d0AD0608CC4F10', // launch economics library
      '0x3FaBf898070fCed54321218Af13590AdfDD3d240', // launch pool library
      '0x41B2c9dea6FC0E588620bE61fb513Ef300B45bef', // ledger CTO library
      '0x13f79Efa7272BfC6EBB823fDf6419446A8dAbFa7', // hook cold library
      '0xD1CBbA51EC36D05EaE7CaF748aF29B56f0c8cabA', // CREATE3 factory
      '0x5f8DA8F88eC81e27f2E22fCB9CA5D926c595E508', // treasury (a 171-byte contract)
      '0x022624267f01a1F034809943bDB5d92F256d5991', // holder leg
      '0x0e30e91f298aB6FF8f200c04c17F34C73b6Cc1ee', // reference oracle
      '0x54EC7852807D3F002EB64b360fC06C938c8b71f7', // buyback
      '0xdaaee43D50D7b081C6b990eD362E2d4cFc56e1aa', // launch settings
      '0x0Ec2F172D558FA1289B695C06B8d265C8795F43F', // terms lens
      '0x60B5A40e87938eD02287F17ad96e6e37aDD5b984', // Raffle Run creation code
      '0xBcFA0Ca101b719EBde9b00e63a18981Be403f4F3', // launch resolver library
      '0x0f8947CF24cfb872cc455a4232f6cDaEff723B77', // launch pricing library
      '0x5015D7e1c307e2A7B85a302EC9a3901E9BCc3Ff6', // settings cold library
      '0x928B8D8F728144Cf43b5BBf251b575CE6013d667', // ledger cold library
    ],
    deployedAtBlock: 57_978_620,
    contractsCommit: '5bffed4ea0936473fb09c6fd027312762f5bf692',
  },
};

/** Every Bankr launch contract on a chain — the factory, the hook and the rest — or none on a chain Bankr HEY has not read. */
export function bankrLaunchContractsOn(chainId: number): readonly `0x${string}`[] {
  const record = (BANKR_LAUNCH_CONTRACTS as Readonly<Record<number, BankrLaunchContracts | undefined>>)[chainId];
  return record ? [record.factory, record.hook, ...record.infrastructure] : [];
}
