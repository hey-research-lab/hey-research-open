import { z } from 'zod';
import { ROBINHOOD_CHAIN_ID } from '@hey/config/constants';

/**
 * Deploy records in a repository (founder decision D1, 2026-09-30).
 *
 * A deploy tool writes down what it deployed, where: Foundry's
 * `broadcast/<Script>/<chainId>/run-latest.json`, hardhat-deploy's
 * `deployments/<network>/<Contract>.json` beside a `.chainId` file, Hardhat
 * Ignition's `ignition/deployments/chain-<id>/deployed_addresses.json`, and
 * the hand-kept `deployments*.json` many teams commit. When such a record sits
 * in a repository that is already a project's own and names a token contract
 * on Robinhood Chain, the project deployed that token — the founder's D1.
 *
 * This module only chooses which paths to read and parses what they say, with
 * Zod; which repository counts and what the tie changes is the domain's
 * (`packages/domain/src/token-repos/deploy-records.ts`). Rules kept here:
 *
 * - A path under a vendored or dependency tree (`node_modules`, `lib/`,
 *   `vendor`, `third_party`), a test, test-data, fixture, sample or example
 *   folder, or a Foundry `dry-run` never counts: it is not this repository's
 *   deployment. Nor does a hand-kept file more than two folders deep, or one
 *   that names another repository as its source (2026-10-02).
 * - The chain is read from the record — the broadcast's directory and its
 *   `chain` field, the network's `.chainId`, Ignition's `chain-<id>` folder,
 *   the JSON's own chain key — never guessed from a network's name.
 * - A Foundry transaction counts only when it created the contract (`CREATE`,
 *   `CREATE2`, or a contract a creation made); a call to an existing token is
 *   not deploying it. A hardhat-deploy record counts only with the
 *   transaction that deployed it: `deployments.save` of someone else's
 *   address has none.
 * - A contract named as a mock or test deployment, and a hand-kept entry
 *   whose key refers to a contract rather than deploying it (WETH, USDG, a
 *   router, `currency0`, `quote`, `settlement`), is dropped.
 */
export { ROBINHOOD_CHAIN_ID };

export const DEPLOY_RECORD_KINDS = ['FOUNDRY_BROADCAST', 'HARDHAT_DEPLOY', 'IGNITION', 'DEPLOYMENTS_JSON'] as const;
export type DeployRecordKind = (typeof DEPLOY_RECORD_KINDS)[number];

/** One file to read, and what kind of record it is. */
export type DeployRecordFile = { path: string; kind: DeployRecordKind };

/** A hardhat-deploy network folder: its `.chainId` decides whether its records are read. */
export type HardhatNetwork = { dir: string; chainIdPath: string; files: string[] };

export type DeployRecordPlan = {
  /** Records whose chain the path or the file itself names: Foundry, Ignition, a deployments JSON. */
  files: DeployRecordFile[];
  /** hardhat-deploy networks, most likely Robinhood Chain first. */
  hardhatNetworks: HardhatNetwork[];
};

/** A contract the record says was deployed on the chain asked about. */
export type DeployedContract = {
  /** Lowercase `0x…`. */
  address: string;
  contractName?: string;
  txHash?: string;
  /** The record carries the creating transaction (Foundry CREATE, hardhat-deploy, Ignition). */
  created: boolean;
  /**
   * Every name the record gives the contract (2026-11-27, a Base page's deployment records): Foundry's `contractName`,
   * hardhat-deploy's file name and its own `contractName`, a hand-kept entry's key. Absent when the record names none.
   */
  names?: string[];
  /**
   * Who the record says made the creation, lower-cased (2026-11-27): a Foundry transaction's sender, and for a contract a
   * creation made (`additionalContracts`) the contract it was sent to; hardhat-deploy's receipt sender. A launch factory
   * among them never ties a contract to a page (the 2026-10-22 rule). Absent when the record names none.
   */
  deployers?: string[];
};

const MAX_PATH_CHARS = 300;
/**
 * A folder of test data, fixtures, samples or specs (2026-10-02, outsider
 * re-check): KyberNetwork's `kyberswap-dex-lib` keeps another team's hook
 * deployment as `…/hooks/inverse/testdata/deployment.json` for an
 * integration test, and Go's `testdata/` was not on the list, so the
 * library's page adopted that team's $INVERSE as its own token. One spelling,
 * shared with the domain's SQL check of records already stored
 * (`deployRecordIsProofSql`), POSIX-compatible on purpose.
 */
export const TEST_DATA_PATH_PATTERN = '(^|/)(test|tests|__tests__|testdata|test[-_]data|fixtures?|__fixtures__|mocks?|examples?|samples?|demos?|specs?|e2e)/';
/**
 * A hand-kept JSON file named as a list of other people's contracts (2026-10-12, builder audit BL-7): a
 * token registry, a discovery or watchlist file, a compatibility list, an allowlist, a template, a stock
 * asset list. Chit's `deployments/token-registry-4663.json` and HOODX's
 * `deployments/696x-compatibility-discovery.json` sit in `deployments/` but record what the app reads,
 * not what it deployed, and made HEY propose merging the listed projects' pages into the lister's. Read
 * on the file name only; one spelling, shared with the domain's SQL check of records already stored
 * (`deployRecordIsProofSql`), POSIX-compatible on purpose.
 */
export const ASSET_LIST_PATH_PATTERN = '(^|/)[^/]*(registry|discovery|watchlist|compatibility|whitelist|allowlist|template|stock[-_]?assets|token[-_]?list)[^/]*$';
const ASSET_LIST_PATH = new RegExp(ASSET_LIST_PATH_PATTERN, 'i');
const EXCLUDED_SEGMENT = new RegExp(
  `(^|/)(node_modules|vendor|vendored|third[_-]?party|lib|libs|external|\\.git|dry-run|cache|artifacts|out|typechain(-types)?|solcInputs)/|${TEST_DATA_PATH_PATTERN}`,
  'i',
);
/**
 * A hand-kept deployments file is the repository's own record near its root
 * (2026-10-02): every one HEY verified a token from sits one or two folders
 * deep; the fixture above sat seven deep. Deeper, it is a file about
 * something else, unless it is the one file per chain inside a `deployments/`
 * folder at that depth.
 */
const HAND_KEPT_MAX_DEPTH = 2;
const folderDepth = (path: string): number => path.split('/').length - 1;
const FOUNDRY = (chainId: number) => new RegExp(`(^|/)broadcast/[^/]+/${chainId}/run-latest\\.json$`, 'i');
const IGNITION = (chainId: number) => new RegExp(`(^|/)ignition/deployments/chain-${chainId}/deployed_addresses\\.json$`, 'i');
const HARDHAT_FILE = /(^|\/)deployments\/([^/]+)\/([^/]+)\.json$/i;
const HARDHAT_CHAIN_ID = /(^|\/)deployments\/([^/]+)\/\.chainId$/i;
const DEPLOYMENTS_JSON = /(^|\/)deployments?[^/]*\.json$/i;
/** `deployments/4663.json`, `deployments/robinhood.json`: one hand-kept file per chain, directly in the folder. */
const DEPLOYMENTS_FOLDER_FILE = /(^|\/)deployments?\/[^/.][^/]*\.json$/i;
/** Network folder names that name this chain; read first. */
const LIKELY_NETWORK = /robin|rh|hood|4663|mainnet/i;
const LOCAL_NETWORK = /^(localhost|hardhat|local|anvil|ganache|dev)$/i;

/** A hand-kept addresses file (2026-11-27, Base only): `addresses.json`, `contract-addresses.json`, near the root. */
const ADDRESSES_JSON = /(^|\/)(contracts?[-_]?)?addresses[^/]*\.json$/i;

export type DeployRecordPlanOptions = {
  chainId?: number;
  maxNetworks?: number;
  /**
   * The hardhat-deploy network folders read for this chain by name (2026-11-27, founder "ok buat 1, 2 dan 4": Base's
   * `base`, `base-mainnet`, `base_mainnet`). Given, only those folders are kept, with or without a `.chainId` file (one
   * that is there must still name the chain, the reader's test). Omitted, every folder with a `.chainId` (the home rule).
   */
  networkNames?: readonly string[];
  /** Also read a hand-kept `addresses*.json` near the root (2026-11-27, Base only); its chain is still read from the file. */
  addressFiles?: boolean;
};

/** The paths worth reading in a repository's tree, capped. `chainId` is the chain asked about. */
export function planDeployRecordReads(paths: readonly string[], options: DeployRecordPlanOptions = {}): DeployRecordPlan {
  const chainId = options.chainId ?? ROBINHOOD_CHAIN_ID;
  const networkNames = options.networkNames ? new Set(options.networkNames.map((name) => name.toLowerCase())) : undefined;
  const foundry = FOUNDRY(chainId);
  const ignition = IGNITION(chainId);
  const files: DeployRecordFile[] = [];
  const networks = new Map<string, HardhatNetwork>();

  for (const raw of paths) {
    const path = raw.replace(/\\/g, '/');
    // A path longer than any deploy tool writes is not one HEY reads (and never one it stores).
    if (path.length > MAX_PATH_CHARS || EXCLUDED_SEGMENT.test(`/${path}`)) continue;
    if (foundry.test(path)) {
      files.push({ path, kind: 'FOUNDRY_BROADCAST' });
      continue;
    }
    if (ignition.test(path)) {
      files.push({ path, kind: 'IGNITION' });
      continue;
    }
    const chainIdFile = HARDHAT_CHAIN_ID.exec(path);
    if (chainIdFile) {
      const dir = path.slice(0, path.length - '/.chainId'.length);
      const held = networks.get(dir) ?? { dir, chainIdPath: path, files: [] };
      held.chainIdPath = path;
      networks.set(dir, held);
      continue;
    }
    const hardhat = HARDHAT_FILE.exec(path);
    if (hardhat) {
      const name = hardhat[3] ?? '';
      if (name.startsWith('.') || /^(solcInputs|\.migrations)$/i.test(name)) continue;
      const dir = path.slice(0, path.lastIndexOf('/'));
      const held = networks.get(dir) ?? { dir, chainIdPath: '', files: [] };
      held.files.push(path);
      networks.set(dir, held);
      continue;
    }
    // A hand-kept deployments file: `deployments.json`, `deployment-rh.json`, or one file per chain in `deployments/`.
    const depth = folderDepth(path);
    if (ASSET_LIST_PATH.test(path)) continue;
    if (DEPLOYMENTS_FOLDER_FILE.test(path) ? depth <= HAND_KEPT_MAX_DEPTH + 1 : DEPLOYMENTS_JSON.test(path) && depth <= HAND_KEPT_MAX_DEPTH) {
      files.push({ path, kind: 'DEPLOYMENTS_JSON' });
    } else if (options.addressFiles && ADDRESSES_JSON.test(path) && depth <= HAND_KEPT_MAX_DEPTH) {
      files.push({ path, kind: 'DEPLOYMENTS_JSON' });
    }
  }

  const networkName = (network: HardhatNetwork): string => (network.dir.split('/').pop() ?? '').toLowerCase();
  const hardhatNetworks = [...networks.values()]
    .filter((network) => network.files.length > 0)
    .filter((network) => (networkNames ? networkNames.has(networkName(network)) : network.chainIdPath !== ''))
    .filter((network) => !LOCAL_NETWORK.test(network.dir.split('/').pop() ?? ''))
    .sort((a, b) => Number(LIKELY_NETWORK.test(b.dir.split('/').pop() ?? '')) - Number(LIKELY_NETWORK.test(a.dir.split('/').pop() ?? '')) || a.dir.localeCompare(b.dir))
    .slice(0, options.maxNetworks ?? 6);

  const order: Record<DeployRecordKind, number> = { FOUNDRY_BROADCAST: 0, IGNITION: 1, HARDHAT_DEPLOY: 2, DEPLOYMENTS_JSON: 3 };
  files.sort((a, b) => order[a.kind] - order[b.kind] || a.path.localeCompare(b.path));
  return { files, hardhatNetworks };
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const ZERO = /^0x0{40}$/i;
const MOCK_NAME = /mock|fake|dummy|(^|[^a-z])test/i;
/**
 * Keys of a hand-kept file that *refer to* a contract rather than record
 * deploying it: an asset or venue someone else deployed (WETH, USDG, a
 * router, an oracle) or a role another contract plays in a pool or market
 * (`currency0`, `quote`, `numeraire`, `settlement`, `collateral`).
 * Measured on production repositories, 2026-09-30: every such key named a
 * quote asset or another project's token, never the builder's own. Compared
 * with case and punctuation removed. `npm` is the nonfungible position
 * manager's usual short name (2026-10-02: a deployments file named Uniswap's
 * V3 Positions NFT under it).
 */
const REFERENCE_KEY =
  /^(w?eth\d*|weth9|w?btc|usd\w*|dai|link|uni|native|wrapped\w*|globaldollar|currency\d?|token[01]|npm|(quote|base|settlement|collateral|underlying|payment|fee|reward|stake|staking|deposit|borrow|lend|margin)(token|asset|currency|coin)?s?|numeraire|assets?|\w*stable(coin|token)?s?|\w*(router|factory|oracle|pricefeed|feed|quoter|positionmanager|poolmanager|entrypoint|multicall|permit2)\d*|pool|pair|lp(token)?|uniswap\w*|univ\d\w*|v\d(router|factory|positionmanager)|pyth|chainlink\w*)$/;

export const isReferenceKey = (key: string): boolean => REFERENCE_KEY.test(key.toLowerCase().replace(/[^a-z0-9]/g, ''));

const normalAddress = (value: unknown): string | undefined =>
  typeof value === 'string' && ADDRESS.test(value) && !ZERO.test(value) ? value.toLowerCase() : undefined;

const txHash = (value: unknown): string | undefined => (typeof value === 'string' && /^0x[0-9a-fA-F]{64}$/.test(value) ? value.toLowerCase() : undefined);

const bounded = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, 120) : undefined);

const chainIs = (value: unknown, chainId: number): boolean =>
  (typeof value === 'number' && value === chainId) || (typeof value === 'string' && value.trim() === String(chainId));

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
};

/**
 * What a parse answers beyond the home reader's fields (2026-11-27, Base): every name and maker the record gives. Asked
 * for by the Base reader alone (`provenance: true`); the home reader's answers are unchanged.
 */
export type DeployRecordParseOptions = { networkNames?: readonly string[]; provenance?: boolean };

const withoutProvenance = (contract: DeployedContract): DeployedContract => {
  const { names: _names, deployers: _deployers, ...rest } = contract;
  return rest;
};
const shaped = (contracts: DeployedContract[], options: DeployRecordParseOptions): DeployedContract[] =>
  options.provenance ? contracts : contracts.map(withoutProvenance);

const dedupe = (contracts: DeployedContract[]): DeployedContract[] => {
  const byAddress = new Map<string, DeployedContract>();
  for (const contract of contracts) {
    if (contract.contractName && MOCK_NAME.test(contract.contractName)) continue;
    const held = byAddress.get(contract.address);
    if (!held || (!held.created && contract.created)) byAddress.set(contract.address, contract);
  }
  return [...byAddress.values()];
};

/* ------------------------------------------------------------ Foundry */

const foundrySchema = z.object({
  chain: z.union([z.number(), z.string()]).nullish(),
  transactions: z
    .array(
      z.object({
        hash: z.string().nullish(),
        transactionType: z.string().nullish(),
        contractName: z.string().nullish(),
        contractAddress: z.string().nullish(),
        transaction: z.object({ from: z.string().nullish(), to: z.string().nullish() }).passthrough().nullish(),
        additionalContracts: z
          .array(z.object({ address: z.string().nullish(), transactionType: z.string().nullish(), contractName: z.string().nullish() }).passthrough())
          .nullish(),
      }).passthrough(),
    )
    .max(5_000),
  receipts: z.array(z.object({ transactionHash: z.string().nullish(), status: z.union([z.string(), z.number()]).nullish() }).passthrough()).nullish(),
}).passthrough();

/** Contracts a Foundry broadcast created on `chainId`; null when the file is not a broadcast for that chain. */
export function parseFoundryBroadcast(text: string, chainId: number = ROBINHOOD_CHAIN_ID, options: DeployRecordParseOptions = {}): DeployedContract[] | null {
  const parsed = foundrySchema.safeParse(parseJson(text));
  if (!parsed.success) return null;
  const record = parsed.data;
  // The folder named the chain; a broadcast that says otherwise is not trusted.
  if (record.chain !== undefined && record.chain !== null && !chainIs(record.chain, chainId)) return null;
  const failed = new Set(
    (record.receipts ?? [])
      .filter((receipt) => receipt.status === '0x0' || receipt.status === 0 || receipt.status === '0')
      .map((receipt) => txHash(receipt.transactionHash))
      .filter((hash): hash is string => hash !== undefined),
  );
  const out: DeployedContract[] = [];
  for (const tx of record.transactions) {
    const hash = txHash(tx.hash);
    if (hash && failed.has(hash)) continue;
    const type = (tx.transactionType ?? '').toUpperCase();
    const creates = type === 'CREATE' || type === 'CREATE2';
    const address = normalAddress(tx.contractAddress);
    const sender = normalAddress(tx.transaction?.from);
    const sentTo = normalAddress(tx.transaction?.to);
    if (creates && address) {
      const name = bounded(tx.contractName);
      out.push({
        address,
        created: true,
        ...(name ? { contractName: name, names: [name] } : {}),
        ...(hash ? { txHash: hash } : {}),
        ...(sender ? { deployers: [sender] } : {}),
      });
    }
    for (const extra of tx.additionalContracts ?? []) {
      const extraAddress = normalAddress(extra.address);
      if (!extraAddress) continue;
      const name = bounded(extra.contractName);
      // A contract a creation made: the contract the transaction was sent to made it, on the sender's behalf.
      const makers = [...new Set([sentTo, sender].filter((maker): maker is string => maker !== undefined))];
      out.push({
        address: extraAddress,
        created: true,
        ...(name ? { contractName: name, names: [name] } : {}),
        ...(hash ? { txHash: hash } : {}),
        ...(makers.length > 0 ? { deployers: makers } : {}),
      });
    }
  }
  return shaped(dedupe(out), options);
}

/* ------------------------------------------------------- hardhat-deploy */

/** The chain a hardhat-deploy network folder was deployed to, from its `.chainId` file. */
export function parseHardhatChainId(text: string): number | null {
  const value = text.trim();
  return /^\d{1,12}$/.test(value) ? Number(value) : null;
}

const hardhatSchema = z.object({
  address: z.string(),
  transactionHash: z.string().nullish(),
  contractName: z.string().nullish(),
  // A proxied deployment's main record carries its implementation's address (2026-12-11): read for the record's names only.
  implementation: z.string().nullish(),
  receipt: z
    .object({ transactionHash: z.string().nullish(), contractAddress: z.string().nullish(), from: z.string().nullish(), status: z.union([z.number(), z.string()]).nullish() })
    .passthrough()
    .nullish(),
}).passthrough();

/**
 * The proxy contracts hardhat-deploy deploys for a proxied deployment (2026-12-11, founder delegation "kau siapkan semua"),
 * read from its own source (`hardhat-deploy` 0.12.4: `_getProxyInfo` in `src/helpers.ts`, `extendedArtifacts/`): the
 * default `EIP173Proxy`, `EIP173ProxyWithReceive`, `TransparentUpgradeableProxy` (its `OpenZeppelinTransparentProxy`),
 * `OptimizedTransparentUpgradeableProxy` (`OptimizedTransparentProxy`) and `ERC1967Proxy` (`UUPS`). The `UUPSProxy` it once
 * had is commented out there, so it is not one.
 */
export const HARDHAT_DEPLOY_PROXY_CONTRACT_NAMES = [
  'EIP173Proxy',
  'EIP173ProxyWithReceive',
  'TransparentUpgradeableProxy',
  'OptimizedTransparentUpgradeableProxy',
  'ERC1967Proxy',
] as const;

/** hardhat-deploy's own proxy admin: saved as `DefaultProxyAdmin`, deployed from its `ProxyAdmin` artifact. */
const HARDHAT_DEPLOY_DEFAULT_PROXY_ADMIN = { record: 'DefaultProxyAdmin', contract: 'ProxyAdmin' } as const;
const IMPLEMENTATION_SUFFIX = '_Implementation';
/** `<Name>_Proxy` (hardhat-deploy's own proxy record) or `<Name>Proxy`; the name starts with a letter or digit. */
const PROXY_RECORD_NAME = /^[A-Za-z0-9][A-Za-z0-9_]*?_?Proxy$/;

/**
 * Pure: every name a hardhat-deploy record gives the contract at its address (2026-11-27; widened 2026-12-11 by
 * hardhat-deploy's own naming of a proxied deployment, `deployments.deploy(name, { proxy })`):
 *
 *  - the file's name and the record's own `contractName`, as before;
 *  - `<Name>_Implementation.json` is the implementation hardhat-deploy compiled from `<Name>`: it also names `<Name>`;
 *  - `<Name>_Proxy.json` (hardhat-deploy's proxy record) or `<Name>Proxy.json`, and the main `<Name>.json` of a proxied
 *    deployment (hardhat-deploy writes its `implementation` field there alone, at the proxy's address), also name
 *    {@link HARDHAT_DEPLOY_PROXY_CONTRACT_NAMES};
 *  - `DefaultProxyAdmin.json` also names `ProxyAdmin`, the artifact hardhat-deploy deploys under that name.
 *
 * Exact names only — never a substring or fuzzy match — and only for hardhat-deploy records: a Foundry broadcast names the
 * compiled contract itself, and a hand-kept file's key is the team's own word.
 */
export function hardhatDeployRecordNames(fileName: string | undefined, record: { contractName?: string | undefined; implementation?: string | null | undefined }): string[] {
  const names: string[] = [];
  const add = (value: string | undefined) => {
    if (value && !names.includes(value)) names.push(value);
  };
  add(fileName);
  add(record.contractName);
  if (fileName?.endsWith(IMPLEMENTATION_SUFFIX) && fileName.length > IMPLEMENTATION_SUFFIX.length) add(fileName.slice(0, -IMPLEMENTATION_SUFFIX.length));
  const proxyRecord = fileName !== undefined && PROXY_RECORD_NAME.test(fileName);
  const proxiedMain = normalAddress(record.implementation) !== undefined;
  if (proxyRecord || proxiedMain) for (const proxy of HARDHAT_DEPLOY_PROXY_CONTRACT_NAMES) add(proxy);
  if (fileName === HARDHAT_DEPLOY_DEFAULT_PROXY_ADMIN.record) add(HARDHAT_DEPLOY_DEFAULT_PROXY_ADMIN.contract);
  return names;
}

/** A hardhat-deploy deployment record; null when it is not one, or records no deploying transaction. */
export function parseHardhatDeployment(text: string, path: string, options: DeployRecordParseOptions = {}): DeployedContract | null {
  const parsed = hardhatSchema.safeParse(parseJson(text));
  if (!parsed.success) return null;
  const address = normalAddress(parsed.data.address);
  if (!address) return null;
  const hash = txHash(parsed.data.transactionHash) ?? txHash(parsed.data.receipt?.transactionHash);
  // `deployments.save` of an address someone else deployed carries no transaction.
  if (!hash) return null;
  const status = parsed.data.receipt?.status;
  if (status === 0 || status === '0' || status === '0x0') return null;
  const name = bounded(path.split('/').pop()?.replace(/\.json$/i, ''));
  if (name && MOCK_NAME.test(name)) return null;
  // The file's name, the record's own `contractName` (2026-11-27), and hardhat-deploy's own proxy naming (2026-12-11).
  const names = hardhatDeployRecordNames(name, { contractName: bounded(parsed.data.contractName), implementation: parsed.data.implementation });
  const sender = normalAddress(parsed.data.receipt?.from);
  const contract: DeployedContract = {
    address,
    created: true,
    txHash: hash,
    ...(name ? { contractName: name } : {}),
    ...(names.length > 0 ? { names } : {}),
    ...(sender ? { deployers: [sender] } : {}),
  };
  return options.provenance ? contract : withoutProvenance(contract);
}

/* ------------------------------------------------------------ Ignition */

const ignitionSchema = z.record(z.string(), z.unknown());

/** Hardhat Ignition's `deployed_addresses.json`: `{ "Module#Contract": "0x…" }`. The chain is its folder. */
export function parseIgnitionAddresses(text: string): DeployedContract[] | null {
  const parsed = ignitionSchema.safeParse(parseJson(text));
  if (!parsed.success) return null;
  const out: DeployedContract[] = [];
  for (const [key, value] of Object.entries(parsed.data).slice(0, 500)) {
    const address = normalAddress(value);
    if (!address) continue;
    const name = bounded(key.includes('#') ? key.split('#').pop() : key);
    if (name && isReferenceKey(name)) continue;
    out.push({ address, created: true, ...(name ? { contractName: name } : {}) });
  }
  return dedupe(out);
}

/**
 * Hardhat Ignition's journal beside a `deployed_addresses.json` (2026-12-14, founder "ni build sekali dan pastikan builders
 * kita makin banyak"): `ignition/deployments/chain-<id>/journal.jsonl`, one JSON object a line (blank lines between them in
 * the files Ignition writes). Read, per future: its kind (a contract or library deployment, or a `contractAt` — an address
 * the module only refers to), the artifact's contract name, who sent it (`from`), the transactions it sent and confirmed,
 * and the address its deployment completed with. Every line is validated on its own; a line that does not parse, or of a
 * type HEY does not read, is passed over.
 */
export const IGNITION_JOURNAL_FILE = 'journal.jsonl';
export const IGNITION_ADDRESSES_FILE = 'deployed_addresses.json';
const IGNITION_JOURNAL_MAX_LINES = 50_000;
const IGNITION_DEPLOYMENT_FUTURES: ReadonlySet<string> = new Set([
  'NAMED_ARTIFACT_CONTRACT_DEPLOYMENT',
  'CONTRACT_DEPLOYMENT',
  'NAMED_ARTIFACT_LIBRARY_DEPLOYMENT',
  'LIBRARY_DEPLOYMENT',
]);

const futureIdSchema = z.string().min(1).max(300);
const ignitionLineSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('DEPLOYMENT_INITIALIZE'), chainId: z.union([z.number(), z.string()]).nullish() }).passthrough(),
  z
    .object({
      type: z.literal('DEPLOYMENT_EXECUTION_STATE_INITIALIZE'),
      futureId: futureIdSchema,
      futureType: z.string().nullish(),
      contractName: z.string().nullish(),
      from: z.string().nullish(),
    })
    .passthrough(),
  z.object({ type: z.literal('CONTRACT_AT_EXECUTION_STATE_INITIALIZE'), futureId: futureIdSchema, contractName: z.string().nullish(), contractAddress: z.string().nullish() }).passthrough(),
  z.object({ type: z.literal('TRANSACTION_SEND'), futureId: futureIdSchema, transaction: z.object({ hash: z.string().nullish() }).passthrough().nullish(), hash: z.string().nullish() }).passthrough(),
  z
    .object({
      type: z.literal('TRANSACTION_CONFIRM'),
      futureId: futureIdSchema,
      hash: z.string().nullish(),
      receipt: z.object({ status: z.string().nullish(), contractAddress: z.string().nullish() }).passthrough().nullish(),
    })
    .passthrough(),
  z.object({ type: z.literal('DEPLOYMENT_EXECUTION_STATE_COMPLETE'), futureId: futureIdSchema, result: z.object({ type: z.string().nullish(), address: z.string().nullish() }).passthrough().nullish() }).passthrough(),
]);

/** One future of an Ignition journal, as HEY reads it. */
export type IgnitionFuture = {
  /** A contract or library deployment; false for a `contractAt` (an address the module refers to, never one it deployed). */
  deployment: boolean;
  contractName?: string;
  /** The account that sent its transactions, lower-cased. */
  from?: string;
  /** The address its deployment completed with (lower-cased); for a `contractAt`, the address it refers to. */
  address?: string;
  /** Its confirmed transactions that did not fail, then (when none was confirmed) the ones it sent; lower-cased. */
  confirmedHashes: string[];
  sentHashes: string[];
};

export type IgnitionJournal = { chainId?: number; futures: Map<string, IgnitionFuture> };

/** Pure: an Ignition journal, read line by line; null when no line is one HEY reads (not a journal). */
export function parseIgnitionJournal(text: string): IgnitionJournal | null {
  const futures = new Map<string, IgnitionFuture>();
  let chainId: number | undefined;
  let known = 0;
  const future = (id: string): IgnitionFuture => {
    const held = futures.get(id);
    if (held) return held;
    const fresh: IgnitionFuture = { deployment: false, confirmedHashes: [], sentHashes: [] };
    futures.set(id, fresh);
    return fresh;
  };
  const lines = text.split(/\r?\n/);
  for (const line of lines.slice(0, IGNITION_JOURNAL_MAX_LINES)) {
    if (line.trim() === '') continue;
    const parsed = ignitionLineSchema.safeParse(parseJson(line));
    if (!parsed.success) continue;
    known += 1;
    const entry = parsed.data;
    switch (entry.type) {
      case 'DEPLOYMENT_INITIALIZE': {
        const value = typeof entry.chainId === 'string' ? Number(entry.chainId.trim()) : entry.chainId;
        if (typeof value === 'number' && Number.isInteger(value) && value > 0) chainId = value;
        break;
      }
      case 'DEPLOYMENT_EXECUTION_STATE_INITIALIZE': {
        const held = future(entry.futureId);
        held.deployment = IGNITION_DEPLOYMENT_FUTURES.has(entry.futureType ?? '');
        const name = bounded(entry.contractName);
        if (name) held.contractName = name;
        const from = normalAddress(entry.from);
        if (from) held.from = from;
        break;
      }
      case 'CONTRACT_AT_EXECUTION_STATE_INITIALIZE': {
        const held = future(entry.futureId);
        held.deployment = false;
        const name = bounded(entry.contractName);
        if (name) held.contractName = name;
        const address = normalAddress(entry.contractAddress);
        if (address) held.address = address;
        break;
      }
      case 'TRANSACTION_SEND': {
        const hash = txHash(entry.transaction?.hash) ?? txHash(entry.hash);
        const held = future(entry.futureId);
        if (hash && !held.sentHashes.includes(hash)) held.sentHashes.push(hash);
        break;
      }
      case 'TRANSACTION_CONFIRM': {
        const hash = txHash(entry.hash);
        const status = (entry.receipt?.status ?? '').toUpperCase();
        const held = future(entry.futureId);
        if (hash && status !== 'FAILURE' && !held.confirmedHashes.includes(hash)) held.confirmedHashes.push(hash);
        break;
      }
      case 'DEPLOYMENT_EXECUTION_STATE_COMPLETE': {
        const held = future(entry.futureId);
        const address = entry.result?.type === 'SUCCESS' ? normalAddress(entry.result.address) : undefined;
        if (address) held.address = address;
        else if (held.deployment) delete held.address;
        break;
      }
    }
  }
  if (known === 0) return null;
  return { ...(chainId !== undefined ? { chainId } : {}), futures };
}

/** Pure: the journal beside an Ignition `deployed_addresses.json` (same folder). */
export const ignitionJournalPathOf = (addressesPath: string): string =>
  `${addressesPath.slice(0, addressesPath.length - IGNITION_ADDRESSES_FILE.length)}${IGNITION_JOURNAL_FILE}`;

/** Pure: the `deployed_addresses.json` a path stands for: itself, or the one beside a journal. */
export function ignitionAddressesPathOf(path: string): string {
  if (path === IGNITION_JOURNAL_FILE || path.endsWith(`/${IGNITION_JOURNAL_FILE}`)) return `${path.slice(0, path.length - IGNITION_JOURNAL_FILE.length)}${IGNITION_ADDRESSES_FILE}`;
  return path;
}

/** `Module#Contract`: the contract's future id after `#`, and the module's id before it (exact words, never reworded). */
const ignitionKeyNames = (key: string): { name?: string; module?: string } => {
  const hash = key.indexOf('#');
  if (hash < 0) {
    const whole = bounded(key);
    return whole ? { name: whole } : {};
  }
  const name = bounded(key.slice(hash + 1));
  const module = bounded(key.slice(0, hash));
  return { ...(name ? { name } : {}), ...(module ? { module } : {}) };
};

/**
 * One Hardhat Ignition deployment for `chainId` (2026-12-14): its `deployed_addresses.json` (`{ "Module#Contract": "0x…" }`,
 * the chain its `chain-<id>` folder) and, when the repository keeps it, the `journal.jsonl` beside it. Null when the
 * addresses file is not one, or the journal names another chain (a record that contradicts its folder is not trusted).
 *
 * **With the journal**, only an address a deployment future of the journal completed with — and that its own key in
 * `deployed_addresses.json` maps to — is a contract the record made: it carries the future's confirmed transaction (else
 * the ones it sent; one entry a hash, so every hash the journal names reaches the receipt check) and the account that sent
 * it. Its names are every key's contract and module ids that map to it (a `contractAt` of the same address included: the
 * record's own words for a contract it made) and the journal's artifact names. A `contractAt` of an address no deployment
 * made, or a key the journal never names, is a mention, never a record. A contract named as a mock or test is dropped; a
 * reference word ("Router", "Pool") is not, since the journal proves the module deployed it.
 *
 * **With no journal**, every entry is a record that names no transaction (`created: false`), named by its key alone, a
 * mock, test or reference word dropped (the home reader's rule).
 */
export function parseIgnitionDeployment(addressesText: string, journalText: string | null, chainId: number): DeployedContract[] | null {
  const parsed = ignitionSchema.safeParse(parseJson(addressesText));
  if (!parsed.success) return null;
  const entries = Object.entries(parsed.data)
    .slice(0, 500)
    .flatMap(([key, value]) => {
      const address = normalAddress(value);
      return address && key.length <= 300 ? [{ key, address }] : [];
    });
  if (journalText === null) {
    const out: DeployedContract[] = [];
    for (const { key, address } of entries) {
      const { name, module } = ignitionKeyNames(key);
      if (!name || isReferenceKey(name) || MOCK_NAME.test(name)) continue;
      const names = [...new Set([name, ...(module ? [module] : [])])];
      out.push({ address, created: false, contractName: name, names });
    }
    const byAddress = new Map<string, DeployedContract>();
    for (const contract of out) {
      const held = byAddress.get(contract.address);
      byAddress.set(contract.address, held ? { ...held, names: [...new Set([...(held.names ?? []), ...(contract.names ?? [])])] } : contract);
    }
    return [...byAddress.values()];
  }
  const journal = parseIgnitionJournal(journalText);
  if (!journal) return null;
  if (journal.chainId !== undefined && journal.chainId !== chainId) return null;

  // The addresses a deployment future made, by its own key in the addresses file.
  const made = new Map<string, { futures: IgnitionFuture[] }>();
  for (const { key, address } of entries) {
    const future = journal.futures.get(key);
    if (!future?.deployment || future.address !== address) continue;
    const held = made.get(address) ?? { futures: [] };
    held.futures.push(future);
    made.set(address, held);
  }
  const out: DeployedContract[] = [];
  for (const [address, { futures }] of made) {
    const names: string[] = [];
    const add = (value: string | undefined) => {
      if (value && !names.includes(value)) names.push(value);
    };
    for (const future of futures) add(future.contractName);
    for (const { key, address: mapped } of entries) {
      if (mapped !== address) continue;
      const { name, module } = ignitionKeyNames(key);
      add(name);
      add(module);
      add(journal.futures.get(key)?.contractName);
    }
    const primary = futures[0]?.contractName ?? names[0];
    if (!primary || MOCK_NAME.test(primary)) continue;
    const deployers = [...new Set(futures.map((future) => future.from).filter((from): from is string => from !== undefined))];
    const hashes = [...new Set(futures.flatMap((future) => (future.confirmedHashes.length > 0 ? future.confirmedHashes : future.sentHashes)))];
    const base: DeployedContract = { address, created: true, contractName: primary, names, ...(deployers.length > 0 ? { deployers } : {}) };
    if (hashes.length === 0) out.push(base);
    for (const hash of hashes) out.push({ ...base, txHash: hash });
  }
  return out;
}

/* --------------------------------------------------- deployments*.json */

const CHAIN_KEYS = ['chainId', 'chain_id', 'chainID', 'chain', 'networkId', 'network_id'] as const;
const MAX_WALK_DEPTH = 5;
const MAX_ADDRESSES = 300;

type Named = { address: string; key?: string; txHash?: string };

/** Every address in a JSON subtree with the key that holds it, bounded in depth and count. */
function addressesIn(node: unknown, key: string | undefined, depth: number, out: Named[]): void {
  if (out.length >= MAX_ADDRESSES || depth > MAX_WALK_DEPTH) return;
  const direct = normalAddress(node);
  if (direct) {
    out.push({ address: direct, ...(key ? { key } : {}) });
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node.slice(0, 500)) addressesIn(item, key, depth + 1, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  // `{ "Token": { "address": "0x…", "txHash": "0x…" } }`: the entry's key names the contract.
  const own = normalAddress(record.address) ?? normalAddress(record.contractAddress);
  if (own) {
    const hash = txHash(record.transactionHash) ?? txHash(record.txHash) ?? txHash(record.deploymentTx) ?? txHash(record.deployTx);
    const name = bounded(record.contractName) ?? bounded(record.name) ?? key;
    out.push({ address: own, ...(name ? { key: name } : {}), ...(hash ? { txHash: hash } : {}) });
    return;
  }
  for (const [childKey, value] of Object.entries(record).slice(0, 500)) {
    if ((CHAIN_KEYS as readonly string[]).includes(childKey)) continue;
    addressesIn(value, childKey, depth + 1, out);
  }
}

const deploymentsJsonSchema = z.union([z.record(z.string(), z.unknown()), z.array(z.unknown()).max(5_000)]);

/**
 * A hand-kept `deployments*.json` for `chainId`: the file's own chain key is
 * that chain, a key named for the chain holds the entries, or each entry of a
 * list says its chain. A file that names no chain is not a record for this
 * one, whatever addresses it holds.
 */
export function parseDeploymentsJson(
  text: string,
  chainId: number = ROBINHOOD_CHAIN_ID,
  path?: string,
  repo?: RecordRepository,
  options: DeployRecordParseOptions = {},
): DeployedContract[] | null {
  const parsed = deploymentsJsonSchema.safeParse(parseJson(text));
  if (!parsed.success) return null;
  const found: Named[] = [];
  const data = parsed.data;
  // A file that says it records another repository's deployment is that repository's record, not this one's.
  if (repo && !Array.isArray(data) && namesAnotherRepository(data, repo)) return null;
  /*
   * The network names that stand for the chain (2026-11-27, Base only: `base`, `base-mainnet`, `base_mainnet`): a key
   * named so whose value is an object of entries, or a file named so, records the chain unambiguously. A key whose value
   * is an address (`"base": "0x…"`, a base asset) is never one.
   */
  const networkNames = new Set((options.networkNames ?? []).map((name) => name.toLowerCase()));
  const isNetworkKey = (key: string): boolean => networkNames.has(key.toLowerCase());
  const fileName = (path?.split('/').pop() ?? '').replace(/\.json$/i, '');
  // The file's own name may be the chain: `deployments/4663.json`, `deployments.4663.json`, or (Base) `deployments/base.json`.
  const named = path ? new RegExp(`(^|[^0-9])${chainId}([^0-9]|$)`).test(path.split('/').pop() ?? '') || isNetworkKey(fileName) : false;

  const chainOf = (record: Record<string, unknown>): unknown => {
    for (const key of CHAIN_KEYS) if (key in record) return record[key];
    const network = record.network;
    if (network && typeof network === 'object' && !Array.isArray(network)) return (network as Record<string, unknown>).chainId;
    return undefined;
  };

  if (named) {
    addressesIn(data, undefined, 0, found);
  } else if (Array.isArray(data)) {
    for (const entry of data) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      if (!chainIs(chainOf(entry as Record<string, unknown>), chainId)) continue;
      addressesIn(entry, undefined, 0, found);
    }
  } else if (chainIs(chainOf(data), chainId)) {
    addressesIn(data, undefined, 0, found);
  } else {
    // `{ "4663": { … } }`, one level down at most: `{ "deployments": { "4663": … } }`.
    const chainKey = String(chainId);
    const isEntries = (value: unknown): boolean => value !== null && typeof value === 'object' && !Array.isArray(value);
    const holders: unknown[] = [];
    if (chainKey in data) holders.push(data[chainKey]);
    for (const [key, value] of Object.entries(data).slice(0, 100)) {
      if (isNetworkKey(key) && isEntries(value)) holders.push(value);
    }
    for (const value of Object.values(data).slice(0, 100)) {
      if (value && typeof value === 'object' && !Array.isArray(value) && chainKey in (value as Record<string, unknown>)) {
        holders.push((value as Record<string, unknown>)[chainKey]);
      }
      if (networkNames.size > 0 && isEntries(value)) {
        for (const [key, inner] of Object.entries(value as Record<string, unknown>).slice(0, 100)) if (isNetworkKey(key) && isEntries(inner)) holders.push(inner);
      }
    }
    for (const holder of holders) addressesIn(holder, undefined, 0, found);
  }

  const out: DeployedContract[] = [];
  for (const named of found) {
    if (named.key && isReferenceKey(named.key)) continue;
    out.push({
      address: named.address,
      created: named.txHash !== undefined,
      ...(named.key ? { contractName: named.key, names: [named.key] } : {}),
      ...(named.txHash ? { txHash: named.txHash } : {}),
    });
  }
  return shaped(dedupe(out), options);
}

/** The repository a record was read from. */
export type RecordRepository = { owner: string; name: string };

const REPOSITORY_KEYS = ['sourceRepository', 'repository', 'sourceRepo', 'repo'] as const;

/**
 * The file's own top-level `sourceRepository` (or `repository`) names a
 * different GitHub repository (2026-10-02): Kyber's fixture said
 * `"sourceRepository": "https://github.com/calmdentist/inversecoin"`, the
 * repository that deployed the token. A value that names no GitHub
 * repository says nothing either way.
 */
export function namesAnotherRepository(data: Record<string, unknown>, repo: RecordRepository): boolean {
  for (const key of REPOSITORY_KEYS) {
    const raw = data[key];
    const value = typeof raw === 'string' ? raw : raw && typeof raw === 'object' && typeof (raw as { url?: unknown }).url === 'string' ? (raw as { url: string }).url : undefined;
    if (!value) continue;
    const named = /^(?:(?:git\+)?https?:\/\/(?:www\.)?github\.com\/|git@github\.com:|github:)?([A-Za-z0-9-]{1,39})\/([A-Za-z0-9_.-]{1,100}?)(?:\.git)?\/?$/.exec(value.trim());
    if (!named) continue;
    if (named[1]!.toLowerCase() !== repo.owner.toLowerCase() || named[2]!.toLowerCase() !== repo.name.toLowerCase()) return true;
  }
  return false;
}

/**
 * A library or SDK repository, by its name (2026-10-02): code others build
 * with, across chains. A token contract its tree names — in a fixture, an
 * address book, an integration — is one it works with, never one it issued:
 * `kyberswap-dex-lib` named $INVERSE. One spelling, shared with the domain's
 * SQL check of records already stored.
 */
export const LIBRARY_REPOSITORY_PATTERN = '([-_.](lib|libs|sdk|sdks)$|^(lib|sdk)$)';
export const isLibraryRepository = (name: string): boolean => new RegExp(LIBRARY_REPOSITORY_PATTERN, 'i').test(name.replace(/\.git$/i, ''));

/** One parsed file, by kind; null when the file is not a record for `chainId`. */
export function parseDeployRecord(
  kind: DeployRecordKind,
  path: string,
  text: string,
  chainId: number = ROBINHOOD_CHAIN_ID,
  repo?: RecordRepository,
  options: DeployRecordParseOptions = {},
): DeployedContract[] | null {
  switch (kind) {
    case 'FOUNDRY_BROADCAST':
      return parseFoundryBroadcast(text, chainId, options);
    case 'IGNITION':
      return parseIgnitionAddresses(text);
    case 'HARDHAT_DEPLOY': {
      const one = parseHardhatDeployment(text, path, options);
      return one ? [one] : null;
    }
    case 'DEPLOYMENTS_JSON':
      return parseDeploymentsJson(text, chainId, path, repo, options);
  }
}

/**
 * A repository that is a token list or an asset registry by its name: its
 * records name other people's tokens (`uniswap/default-token-list`,
 * `trustwallet/assets`). Never a project's own deploy record.
 */
export const isTokenListRepository = (name: string): boolean => /(^|[-_.])(token[-_.]?lists?|tokenlists?|assets|coin[-_.]?list|registry|chain[-_.]?registry)($|[-_.])/i.test(name);
