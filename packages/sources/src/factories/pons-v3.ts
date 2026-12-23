/**
 * Pons v3 launch contracts on Robinhood Chain (4663) (founder, 2026-12-10, "buat pons v3 dulu").
 *
 * Found on 2026-12-09 in the ponsfamily.com front-end bundle, which names the factory, its meme hook, launch locker,
 * fee escrow, buyback vault and distributor factory; none was in HEY's registry. Pons calls it v3; its own verified
 * source calls the factory `contracts/src/gen3/PonsV2LaunchFactory.sol:PonsV2LaunchFactory` (the third generation of
 * the V2 contract family) and the hook `contracts/src/gen3/hooks/PonsV2MemeHook.sol:PonsV2MemeHook`.
 *
 * Read on 2026-12-10 through rpc.mainnet.chain.robinhood.com at block 134,299,587 (`eth_getCode`, `eth_getStorageAt`,
 * `eth_call`; read only):
 *  - the factory 0x1342…4ced is a 130-byte ERC-1967 proxy, its implementation slot 0xeac1…d7a0 (Sourcify match for
 *    PonsV2LaunchFactory, solc 0.8.26), deployed at block 126,736,309 (tx 0x848d3fa9…, its `Upgraded` and
 *    `OwnershipTransferred` logs); `owner()` is Pons' Safe 0x263e…19dd, the same owner as V1 and V2;
 *  - the factory's own `memeHook()`, `defaultHook()`, `locker()`, `feeEscrow()` and `buybackVault()` answer exactly the
 *    bundle's hook, locker, escrow and vault, so the bundle and the chain agree; `launchDeployer()` and
 *    `graduationExecutor()` (Sourcify exact match for PonsV2GraduationExecutor) are the rest of the suite;
 *  - the hook 0xB496…65Cc is a Sourcify exact match for PonsV2MemeHook (26,019 bytes); every launch's `hookOf(token)` and
 *    its `LaunchHook(token, hook)` log name it;
 *  - the launch locker 0xa147…4631 holds each launch's Uniswap v4 position NFT (`ownerOf` on the PositionManager for
 *    SONP's position 4,405,445): a launchpad's locker, as V2's is;
 *  - the distributor factory 0xd4C7…D679 is the same 130-byte ERC-1967 proxy, its implementation 0x2769…5cad.
 *
 * Every address is a contract; no account is kept (machine rule 12). The owner Safe is Pons' and is not listed here.
 */
export type PonsV3LaunchContracts = {
  readonly chainId: 4663;
  /** The ERC-1967 proxy every v3 launch goes through. */
  readonly factory: `0x${string}`;
  /** The implementation behind it when HEY read it (2026-12-10). */
  readonly factoryImplementation: `0x${string}`;
  /** The one Uniswap v4 hook every v3 launch pool uses. */
  readonly memeHook: `0x${string}`;
  /** Holds each launch's v4 position NFT. */
  readonly launchLocker: `0x${string}`;
  /** Every other v3 contract: never a page's own contract, never a builder's ship. */
  readonly infrastructure: readonly `0x${string}`[];
  /** The proxy's deployment block (its constructor's `Upgraded` log). */
  readonly deployedAtBlock: number;
};

/** Where HEY found the addresses: Pons' own front end. */
export const PONS_V3_SOURCE = 'https://ponsfamily.com/';

export const PONS_V3_LAUNCH_CONTRACTS: PonsV3LaunchContracts = {
  chainId: 4663,
  factory: '0x134216dE473810945cD63d6c874e7a5c42E64ced',
  factoryImplementation: '0xeaC1EBBAc47A044EfcfD82bD337C0e23ad59d7a0',
  memeHook: '0xB496109611aAFb4F4B3792fff19F7bc80e5D65Cc',
  launchLocker: '0xa147624fD91Da5586ED01506ddF598888e7a4631',
  infrastructure: [
    '0xBb7CfC31ce0f041D8C63C6A21d8C1076e29EE95C', // fee escrow (feeEscrow())
    '0x18CDfF81E5Ae2a3ea6833F4B67450C6fDCe6E980', // buyback vault (buybackVault())
    '0xd4C760E573053c96ff7d59f1811D57656E53D679', // distributor factory (ERC-1967 proxy)
    '0x2769620d025101F2618FcbEc2b08D14Db0be5cad', // its implementation
    '0x28d15A7238B814f5b04E7a5F87aC498ba511f199', // launch deployer (launchDeployer())
    '0xF4448C66031F84937C3393a046e003fC96fAC03e', // graduation executor (graduationExecutor(), PonsV2GraduationExecutor)
  ],
  deployedAtBlock: 126_736_309,
};

/**
 * `CreatorFeeRecipientUpdated(address indexed token, address indexed previousRecipient, address indexed newRecipient)`,
 * the one event the v3 factory emits when a launch's creator-fee recipient changes (founder, 2026-12-24, "Ya, bina").
 * In the verified source the creator's own transfer and the Pons owner's override both go through the private
 * `_setCreatorFeeRecipient`, which always emits it, so a launch without one still names the recipient it launched with.
 * Read on chain 4663 on 2026-12-24: 440 logs on 438 of 7,916 launches (`fixtures/pons-v3-launch-records.json`).
 */
export const PONS_V3_FEE_RECIPIENT_CHANGE_TOPIC0: `0x${string}` = '0x308c390ed1ab5873392818e036cabdf408bc8ad042fbaead3108954ff75ba980';

/** Every Pons v3 contract: the factory and its implementation, the hook, the locker and the rest of the suite. */
export function ponsV3LaunchContracts(): readonly `0x${string}`[] {
  const record = PONS_V3_LAUNCH_CONTRACTS;
  return [record.factory, record.factoryImplementation, record.memeHook, record.launchLocker, ...record.infrastructure];
}
