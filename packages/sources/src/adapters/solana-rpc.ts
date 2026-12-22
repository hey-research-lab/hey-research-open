import { createHash } from 'node:crypto';

import { z } from 'zod';

import { type SourceAdapter, type SourceContext, type SourceResult } from '../adapter';
import { performSourceFetch } from '../http/perform';
import { decodeSolanaAddress, solanaAddressFromBytes } from '../solana/base58';

/**
 * Solana JSON-RPC reads (2026-12-01, the Solana groundwork; D12 for Solana as the advisor amended it). Built, tested on a
 * recorded fixture, and **off**: no job calls it until a ruling opens Solana's dark phase.
 *
 * One adapter, two nodes: Helius (the primary, `heliusRpcUrl`, only with `HEY_HELIUS_API_KEY`; metered in credits,
 * `solana-helius-credits`) and `solana-rpc.publicnode.com` (keyless, the second reader for any decision the chain must
 * confirm, `solana-rpc-public`). Solana's own public endpoint is a third reader at most: its documentation says it is not
 * for production. Never `getProgramAccounts` (no program census, D6) and no DAS method (no token metadata while the mint
 * term is off, advisor B9).
 *
 *  - `accounts`: `getMultipleAccounts` (base64, the first 82 bytes of each account — enough for an upgradeable program's
 *    program-data pointer, a program-data account's header and an SPL mint), up to 100 ids a call. Each account is read
 *    into what it is: an upgradeable program and its program-data address; a program-data account's last deploy slot and
 *    its upgrade authority (returned in memory only, for the caller to classify as a kind and to compare with a
 *    verified-build signer — never to store, product rule 1); an SPL or Token-2022 mint's decimals and whether it has a
 *    mint authority; another executable program; an account HEY does not classify; or no account at all.
 *  - `blockTime`: `getBlockTime` for a slot (a deploy's date). A node that pruned the slot answers an error, never "no
 *    time" (unknown is never a trip wire).
 *  - `signatures`: `getSignaturesForAddress` on a **program-data address only** (never a program id or a mint: Jupiter's
 *    program id has billions of signatures), one page; the lane caps the walk at five pages (advisor B8).
 */
export const SOLANA_LOADER_UPGRADEABLE = 'BPFLoaderUpgradeab1e11111111111111111111111';
export const SOLANA_LOADER_V2 = 'BPFLoader2111111111111111111111111111111111';
export const SOLANA_NATIVE_LOADER = 'NativeLoader1111111111111111111111111111111';
export const SOLANA_SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const SOLANA_TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

/** The keyless second reader (advisor B9). */
export const SOLANA_PUBLICNODE_RPC_URL = 'https://solana-rpc.publicnode.com';
/** Most ids one `getMultipleAccounts` call takes. */
export const SOLANA_ACCOUNTS_PER_CALL = 100;
/**
 * Most ids one call to the keyless node takes (2026-12-22). From 15 December at the latest it refused every call
 * of more than ten with HTTP 403 ("A maximum of 10 accounts is allowed"); the caller splits its ids.
 */
export const SOLANA_PUBLICNODE_ACCOUNTS_PER_CALL = 10;
/** The bytes each account read asks for: an SPL mint's whole layout, which covers a program's and a program-data header. */
export const SOLANA_ACCOUNT_SLICE_BYTES = 82;

/** Helius's mainnet RPC URL for a key. The key rides in the query string; the adapter never returns or logs it. */
export function heliusRpcUrl(apiKey: string): string {
  return `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(apiKey)}`;
}

export type SolanaRpcInput =
  | { rpcUrl: string; read: 'accounts'; ids: readonly string[] }
  | { rpcUrl: string; read: 'blockTime'; slot: number }
  | { rpcUrl: string; read: 'signatures'; programDataAddress: string; before?: string; limit?: number }
  | { rpcUrl: string; read: 'programData'; programDataAddress: string };

/**
 * The program-data account's header size (`UpgradeableLoaderState::size_of_programdata_metadata()`): a 4-byte tag, the
 * 8-byte slot, a 1-byte option and a 32-byte authority. The program's bytes follow it.
 */
export const SOLANA_PROGRAM_DATA_HEADER_BYTES = 45;
/**
 * The most one whole program-data read may answer (2026-12-02): a program is at most 10 MiB on Solana, its base64 about
 * 13.4 MiB, inside a JSON envelope. Anything larger is refused (`TOO_LARGE`), never read in part.
 */
export const SOLANA_PROGRAM_DATA_MAX_BYTES = 16 * 1024 * 1024;

/**
 * The hash of a program's bytes as OtterSec's registry states it (`on_chain_hash`), computed the way `solana-verify`
 * computes it: SHA-256 of the program-data account after its 45-byte header, with the trailing zero bytes the loader pads
 * the account with taken off, in lower-case hex. Pure.
 */
export function solanaProgramHash(programData: Uint8Array): string {
  let end = programData.length;
  while (end > SOLANA_PROGRAM_DATA_HEADER_BYTES && programData[end - 1] === 0) end -= 1;
  return createHash('sha256').update(programData.subarray(Math.min(SOLANA_PROGRAM_DATA_HEADER_BYTES, programData.length), end)).digest('hex');
}

/** What one account is, as HEY reads its first bytes. Every address is base58 with its case kept. */
export type SolanaAccountReading =
  | { id: string; kind: 'missing' }
  | { id: string; kind: 'upgradeable_program'; executable: true; programDataAddress: string }
  | {
      id: string;
      kind: 'program_data';
      lastDeploySlot: number;
      /** The upgrade authority, in memory only: classify it as a kind and compare it, never store it. Null when none. */
      upgradeAuthority: string | null;
    }
  | { id: string; kind: 'program'; executable: true; loader: string }
  | { id: string; kind: 'mint'; tokenProgram: 'spl_token' | 'token_2022'; decimals: number; hasMintAuthority: boolean }
  | { id: string; kind: 'other'; owner: string; executable: boolean };

export type SolanaSignature = { signature: string; slot: number; blockTime: number | null; failed: boolean };

export type SolanaRpcRead =
  | { read: 'accounts'; slot: number; accounts: SolanaAccountReading[] }
  | { read: 'blockTime'; slot: number; blockTime: number }
  | { read: 'signatures'; programDataAddress: string; signatures: SolanaSignature[] }
  | {
      read: 'programData';
      programDataAddress: string;
      /** The slot the node answered at. */
      slot: number;
      /** The header's last deploy slot and upgrade authority (in memory only, never stored), as `accounts` reads them. */
      lastDeploySlot: number;
      upgradeAuthority: string | null;
      /** {@link solanaProgramHash} of the account: what OtterSec's `on_chain_hash` must equal. The bytes are not kept. */
      programHash: string;
    };

const BASE58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,88}$/);

const accountSchema = z.object({
  data: z.tuple([z.string(), z.literal('base64')]),
  executable: z.boolean(),
  owner: BASE58,
});

const envelope = <T extends z.ZodTypeAny>(result: T) =>
  z
    .object({
      jsonrpc: z.literal('2.0').optional(),
      id: z.union([z.number(), z.string()]).nullish(),
      result: result.optional(),
      error: z.object({ code: z.number().optional(), message: z.string() }).optional(),
    })
    .superRefine((value, context) => {
      if (value.error) context.addIssue({ code: z.ZodIssueCode.custom, message: `rpc error: ${value.error.message}` });
      else if (value.result === undefined) context.addIssue({ code: z.ZodIssueCode.custom, message: 'missing rpc result' });
    });

const accountsEnvelope = envelope(z.object({ context: z.object({ slot: z.number().int().nonnegative() }), value: z.array(accountSchema.nullable()) }));
const blockTimeEnvelope = envelope(z.number().int());
const programDataEnvelope = envelope(z.object({ context: z.object({ slot: z.number().int().nonnegative() }), value: accountSchema.nullable() }));
const signaturesEnvelope = envelope(
  z.array(z.object({ signature: BASE58, slot: z.number().int().nonnegative(), blockTime: z.number().int().nullish(), err: z.unknown().nullish() })),
);

const u32 = (bytes: Uint8Array, at: number): number => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at, true);
const u64 = (bytes: Uint8Array, at: number): number => Number(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getBigUint64(at, true));

/** Reads one account's first bytes into what it is (exported for its own test). */
export function readSolanaAccount(id: string, account: z.infer<typeof accountSchema> | null): SolanaAccountReading {
  if (!account) return { id, kind: 'missing' };
  const bytes = Uint8Array.from(Buffer.from(account.data[0], 'base64'));
  if (account.owner === SOLANA_LOADER_UPGRADEABLE) {
    const tag = bytes.length >= 4 ? u32(bytes, 0) : -1;
    // UpgradeableLoaderState::Program { programdata_address }
    if (tag === 2 && bytes.length >= 36 && account.executable) return { id, kind: 'upgradeable_program', executable: true, programDataAddress: solanaAddressFromBytes(bytes.subarray(4, 36)) };
    // UpgradeableLoaderState::ProgramData { slot, upgrade_authority_address: Option<Pubkey> }
    if (tag === 3 && bytes.length >= 13) {
      const hasAuthority = bytes[12] === 1;
      if (hasAuthority && bytes.length < 45) return { id, kind: 'other', owner: account.owner, executable: account.executable };
      return { id, kind: 'program_data', lastDeploySlot: u64(bytes, 4), upgradeAuthority: hasAuthority ? solanaAddressFromBytes(bytes.subarray(13, 45)) : null };
    }
  }
  if (account.executable) return { id, kind: 'program', executable: true, loader: account.owner };
  if ((account.owner === SOLANA_SPL_TOKEN_PROGRAM || account.owner === SOLANA_TOKEN_2022_PROGRAM) && bytes.length >= 46) {
    // Mint: mint_authority COption<Pubkey> (4 + 32), supply u64, decimals u8, is_initialized bool, freeze_authority.
    const initialized = bytes[45] === 1;
    if (initialized) {
      return { id, kind: 'mint', tokenProgram: account.owner === SOLANA_SPL_TOKEN_PROGRAM ? 'spl_token' : 'token_2022', decimals: bytes[44]!, hasMintAuthority: u32(bytes, 0) === 1 };
    }
  }
  return { id, kind: 'other', owner: account.owner, executable: account.executable };
}

const CACHE_TTL_SECONDS = 300;

/**
 * Helius's credits for one standard call (advisor B9: `getMultipleAccounts`, `getBlockTime` and `getSignaturesForAddress`
 * cost 1 credit each on its billing page), reported as `meteredUnits` so the call is booked on `solana-helius-credits`.
 */
export const HELIUS_CREDITS_PER_STANDARD_CALL = 1;

const isHelius = (rpcUrl: string): boolean => /^https:\/\/[a-z0-9-]+\.helius-rpc\.com\//.test(rpcUrl);

/**
 * The read's result with any API key taken out of its URL and message — the key never leaves the adapter — and, on a
 * Helius call that left, the credits it cost.
 */
function withoutKey<T>(raw: SourceResult<T>, rpcUrl: string): SourceResult<T> {
  const result = isHelius(rpcUrl) && raw.attempts !== undefined && raw.attempts > 0 ? { ...raw, meteredUnits: raw.attempts * HELIUS_CREDITS_PER_STANDARD_CALL } : raw;
  const key = /[?&]api-key=([^&#]+)/.exec(rpcUrl)?.[1];
  if (!key) return result;
  const scrub = (text: string | undefined) => (text === undefined ? undefined : text.split(key).join('REDACTED').split(decodeURIComponent(key)).join('REDACTED'));
  const sourceUrl = scrub(result.sourceUrl);
  const errorMessage = scrub(result.errorMessage);
  return { ...result, ...(sourceUrl === undefined ? {} : { sourceUrl }), ...(errorMessage === undefined ? {} : { errorMessage }) };
}

export function createSolanaRpcAdapter(): SourceAdapter<SolanaRpcInput, SolanaRpcRead> {
  return {
    name: 'solana-rpc',

    canHandle(input) {
      if (!input.rpcUrl.startsWith('https://')) return false;
      if (input.read === 'accounts') return input.ids.length > 0 && input.ids.length <= SOLANA_ACCOUNTS_PER_CALL && input.ids.every((id) => decodeSolanaAddress(id) !== undefined);
      if (input.read === 'blockTime') return Number.isSafeInteger(input.slot) && input.slot >= 0;
      if (input.read === 'programData') return decodeSolanaAddress(input.programDataAddress) !== undefined;
      return decodeSolanaAddress(input.programDataAddress) !== undefined && (input.limit === undefined || (input.limit >= 1 && input.limit <= 1000));
    },

    async fetch(input, ctx: SourceContext): Promise<SourceResult<SolanaRpcRead>> {
      const post = (method: string, params: unknown[]) => ({
        url: input.rpcUrl,
        method: 'POST' as const,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        headers: { 'content-type': 'application/json' },
        conditional: false,
      });
      if (input.read === 'accounts') {
        const ids = [...input.ids];
        const result = await performSourceFetch(ctx, post('getMultipleAccounts', [ids, { encoding: 'base64', dataSlice: { offset: 0, length: SOLANA_ACCOUNT_SLICE_BYTES } }]), {
          schema: accountsEnvelope,
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: CACHE_TTL_SECONDS,
          normalize: (raw): SolanaRpcRead => {
            const value = raw.result!;
            if (value.value.length !== ids.length) throw new Error(`asked for ${ids.length} accounts, read ${value.value.length}`);
            return { read: 'accounts', slot: value.context.slot, accounts: value.value.map((account, index) => readSolanaAccount(ids[index]!, account)) };
          },
        });
        return withoutKey(result, input.rpcUrl);
      }
      if (input.read === 'blockTime') {
        const slot = input.slot;
        const result = await performSourceFetch(ctx, post('getBlockTime', [slot]), {
          schema: blockTimeEnvelope,
          parse: (raw) => JSON.parse(raw) as unknown,
          cacheTtlSeconds: 86_400,
          normalize: (raw): SolanaRpcRead => ({ read: 'blockTime', slot, blockTime: raw.result! }),
        });
        return withoutKey(result, input.rpcUrl);
      }
      if (input.read === 'programData') {
        // The whole program-data account (2026-12-02): its header, and the hash of its program's bytes. One account,
        // one standard call; the bytes are hashed here and dropped, never returned or stored.
        const programDataAddress = input.programDataAddress;
        const result = await performSourceFetch(
          ctx,
          { ...post('getAccountInfo', [programDataAddress, { encoding: 'base64' }]), maxBytes: SOLANA_PROGRAM_DATA_MAX_BYTES },
          {
            schema: programDataEnvelope,
            parse: (raw) => JSON.parse(raw) as unknown,
            cacheTtlSeconds: CACHE_TTL_SECONDS,
            normalize: (raw): SolanaRpcRead => {
              const value = raw.result!;
              const account = value.value;
              if (!account) throw new Error('no program-data account at that address');
              const bytes = Uint8Array.from(Buffer.from(account.data[0], 'base64'));
              const header = readSolanaAccount(programDataAddress, { ...account, data: [Buffer.from(bytes.subarray(0, SOLANA_PROGRAM_DATA_HEADER_BYTES)).toString('base64'), 'base64'] });
              if (header.kind !== 'program_data') throw new Error('not a program-data account');
              return {
                read: 'programData',
                programDataAddress,
                slot: value.context.slot,
                lastDeploySlot: header.lastDeploySlot,
                upgradeAuthority: header.upgradeAuthority,
                programHash: solanaProgramHash(bytes),
              };
            },
          },
        );
        return withoutKey(result, input.rpcUrl);
      }
      const programDataAddress = input.programDataAddress;
      const options = { limit: input.limit ?? 100, ...(input.before === undefined ? {} : { before: input.before }) };
      const result = await performSourceFetch(ctx, post('getSignaturesForAddress', [programDataAddress, options]), {
        schema: signaturesEnvelope,
        parse: (raw) => JSON.parse(raw) as unknown,
        cacheTtlSeconds: CACHE_TTL_SECONDS,
        normalize: (raw): SolanaRpcRead => ({
          read: 'signatures',
          programDataAddress,
          signatures: raw.result!.map((row) => ({ signature: row.signature, slot: row.slot, blockTime: row.blockTime ?? null, failed: row.err !== null && row.err !== undefined })),
        }),
      });
      return withoutKey(result, input.rpcUrl);
    },
  };
}
