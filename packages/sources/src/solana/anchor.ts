import { decodeSolanaAddress } from './base58';

/**
 * A repository's own declared Solana program ids (2026-12-01, the Solana groundwork; D5 and D6 for Solana as the advisor
 * amended them).
 *
 * An Anchor program names its id twice: `declare_id!("<id>")` in its source and `[programs.mainnet]` in `Anchor.toml`.
 * Forks and tutorials copy both unchanged, so Raydium's or Jupiter's id sits in thousands of repositories that did not
 * build it: a declared id is a **lead, never evidence** on its own. It counts only as D5's second tie, beside a program
 * the page's own site links (advisor B2) — the id in a repository the page holds as its own.
 *
 * These parsers read text a code-search hit or a contents read returned; they keep case and return only ids that
 * decode to 32 bytes. Pure: no network.
 */

/** A declared program: the name the file gives it and its id, case kept. */
export type DeclaredProgram = { name: string; id: string };

/**
 * The GitHub code-search queries of the `Anchor.toml` lane (D6 for Solana; built 2026-12-14): mainnet ids only, never
 * devnet. GitHub's code search ignores the brackets, and `"programs.mainnet"` matched 1,282 files on 2026-12-14 against
 * 1,266 for `"[programs.mainnet]"`. The daily query is the same files at a repository's root (`path:/`): 712 files, 98 of
 * the first 100 the root `Anchor.toml` the Solana program lane reads.
 */
export const SOLANA_ANCHOR_CODE_SEARCH_QUERIES = ['"programs.mainnet" filename:Anchor.toml'] as const;
export const SOLANA_ANCHOR_CODE_SEARCH_DAILY_QUERIES = ['"programs.mainnet" filename:Anchor.toml path:/'] as const;

/**
 * The programs an `Anchor.toml` declares for mainnet: the `[programs.mainnet]` table's `name = "<id>"` lines, until the
 * next table. `[programs.devnet]`, `[programs.localnet]` and `[programs.testnet]` are never read.
 */
export function anchorTomlMainnetPrograms(text: string): DeclaredProgram[] {
  const programs: DeclaredProgram[] = [];
  let inMainnet = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (line === '') continue;
    const table = /^\[([^\]]+)\]$/.exec(line);
    if (table) {
      inMainnet = table[1]!.trim() === 'programs.mainnet';
      continue;
    }
    if (!inMainnet) continue;
    const entry = /^([A-Za-z0-9_-]+)\s*=\s*"([1-9A-HJ-NP-Za-km-z]{32,44})"$/.exec(line);
    if (entry && decodeSolanaAddress(entry[2]!) && !programs.some((program) => program.id === entry[2])) programs.push({ name: entry[1]!, id: entry[2]! });
  }
  return programs;
}

/** A declared program with the network table that names it (`mainnet`, `devnet`, `localnet`, `testnet`, …). */
export type DeclaredNetworkProgram = DeclaredProgram & { network: string };

/**
 * Every program an `Anchor.toml` declares, on any network (2026-12-14, the topic seed pass for Solana): the
 * `[programs.<network>]` tables' `name = "<id>"` lines, each with its network, case kept, ids decoding to 32 bytes,
 * deduplicated by network and id. Read only to tell a repository that holds an Anchor program from one that does not; a
 * devnet or localnet id is never a mainnet program (D5 reads {@link anchorTomlMainnetPrograms} alone).
 */
export function anchorTomlDeclaredPrograms(text: string): DeclaredNetworkProgram[] {
  const programs: DeclaredNetworkProgram[] = [];
  let network: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (line === '') continue;
    const table = /^\[([^\]]+)\]$/.exec(line);
    if (table) {
      const name = table[1]!.trim();
      network = /^programs\.[A-Za-z0-9_-]+$/.test(name) ? name.slice('programs.'.length) : null;
      continue;
    }
    if (network === null) continue;
    const entry = /^([A-Za-z0-9_-]+)\s*=\s*"([1-9A-HJ-NP-Za-km-z]{32,44})"$/.exec(line);
    if (entry && decodeSolanaAddress(entry[2]!) && !programs.some((program) => program.network === network && program.id === entry[2])) {
      programs.push({ network, name: entry[1]!, id: entry[2]! });
    }
  }
  return programs;
}

const DECLARE_ID = /declare_id!\s*\(\s*"([1-9A-HJ-NP-Za-km-z]{32,44})"\s*\)/g;

/** The ids a Rust source declares with `declare_id!("<id>")`, in order, deduplicated. */
export function declaredProgramIds(source: string): string[] {
  const ids: string[] = [];
  for (const match of source.matchAll(DECLARE_ID)) {
    const id = match[1]!;
    if (decodeSolanaAddress(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * The mainnet programs named in the text GitHub's code search returned around its matches in one `Anchor.toml` (the
 * text-match fragments, 2026-12-14): each fragment read as a piece of the file by {@link anchorTomlMainnetPrograms}, so
 * only the lines under a `[programs.mainnet]` header the fragment itself shows count. A fragment cut before the first
 * entry names nothing (never a guess). Ids deduplicated, case kept, each decoding to 32 bytes.
 */
export function anchorTomlFragmentsMainnetPrograms(fragments: readonly string[]): DeclaredProgram[] {
  const programs: DeclaredProgram[] = [];
  for (const fragment of fragments) {
    for (const program of anchorTomlMainnetPrograms(fragment)) if (!programs.some((known) => known.id === program.id)) programs.push(program);
  }
  return programs;
}
