import { describe, expect, it } from 'vitest';

import { readFixture } from '../testing';
import { anchorTomlDeclaredPrograms, anchorTomlMainnetPrograms, declaredProgramIds } from './anchor';
import { decodeBase58, decodeSolanaAddress, encodeBase58, isSolanaAddress, solanaAddressFromBytes } from './base58';
import { solanaAddressesNamedIn, solanaExplorerAccountLink, solanaExplorerLinksIn } from './explorer-links';

/** Solana's base58, explorer links and declared ids (2026-12-01, the Solana groundwork, S0 and S2). */
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const JUPITER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';

describe('base58', () => {
  it('decodes a Solana address to 32 bytes and back, case kept', () => {
    const bytes = decodeSolanaAddress(USDC);
    expect(bytes?.length).toBe(32);
    expect(solanaAddressFromBytes(bytes!)).toBe(USDC);
    expect(encodeBase58(decodeBase58('11111111111111111111111111111111')!)).toBe('11111111111111111111111111111111');
    expect(decodeSolanaAddress('11111111111111111111111111111111')).toEqual(new Uint8Array(32));
  });

  it('reads case as meaning: a lower-cased address is another string, and never this account', () => {
    const lower = USDC.toLowerCase();
    expect(lower).not.toBe(USDC);
    const folded = decodeSolanaAddress(lower);
    // Either it is no address at all, or a different one: never the same bytes.
    if (folded) expect(Buffer.from(folded).equals(Buffer.from(decodeSolanaAddress(USDC)!))).toBe(false);
  });

  it('refuses an EVM address, a character outside the alphabet and the wrong length', () => {
    expect(isSolanaAddress('0x833589fcd6edb6e08f4c7c32d4f71b54bda02913')).toBe(false);
    expect(isSolanaAddress(`${USDC.slice(0, -1)}0`)).toBe(false);
    expect(isSolanaAddress(`${USDC.slice(0, -1)}l`)).toBe(false);
    expect(isSolanaAddress('So1111111111111111111111111111111111111111112')).toBe(false); // 45 characters
    expect(isSolanaAddress('1111111111111111111111111111111')).toBe(false); // 31
    expect(() => solanaAddressFromBytes(new Uint8Array(31))).toThrow(/32 bytes/);
  });
});

describe('Solana explorer links (S2)', () => {
  it('reads Solscan, Solana Explorer and SolanaFM links to one canonical Solscan account page, case kept', () => {
    for (const url of [
      `https://solscan.io/account/${JUPITER}`,
      `https://www.solscan.io/token/${JUPITER}?cluster=mainnet-beta`,
      `https://explorer.solana.com/address/${JUPITER}`,
      `https://solana.fm/address/${JUPITER}/transactions`,
    ]) {
      expect(solanaExplorerAccountLink(url), url).toEqual({ url: `https://solscan.io/account/${JUPITER}`, id: JUPITER });
    }
  });

  it('refuses another cluster, another host, a path with no id and an EVM explorer', () => {
    expect(solanaExplorerAccountLink(`https://explorer.solana.com/address/${JUPITER}?cluster=devnet`)).toBeUndefined();
    expect(solanaExplorerAccountLink(`https://solscan.io/tx/${JUPITER}`)).toBeUndefined();
    expect(solanaExplorerAccountLink(`https://solscan.example/account/${JUPITER}`)).toBeUndefined();
    expect(solanaExplorerAccountLink('https://basescan.org/address/0x833589fcd6edb6e08f4c7c32d4f71b54bda02913')).toBeUndefined();
    expect(solanaExplorerAccountLink('not a url')).toBeUndefined();
  });

  it('deduplicates by id in order and caps the list', () => {
    const links = solanaExplorerLinksIn([`https://solscan.io/account/${JUPITER}`, `https://solana.fm/address/${JUPITER}`, `https://solscan.io/token/${USDC}`], 10);
    expect(links.map((link) => link.id)).toEqual([JUPITER, USDC]);
    expect(solanaExplorerLinksIn([`https://solscan.io/account/${JUPITER}`, `https://solscan.io/token/${USDC}`], 1)).toHaveLength(1);
  });

  it('names the base58 addresses of a text case-sensitively, never an EVM address or a hex hash', () => {
    const text = `Our program: ${JUPITER}. Token ${USDC}, also ${USDC}. Not ${USDC.toLowerCase().slice(0, 20)}, not 0x833589fcd6edb6e08f4c7c32d4f71b54bda02913, not 6877a5b732b3494b828a324ec846d526d962223959534dbaf4209e0da3b2d6a9.`;
    expect(solanaAddressesNamedIn(text)).toEqual([JUPITER, USDC]);
  });
});

describe('declared program ids (a lead, never evidence)', () => {
  const fixture = JSON.parse(readFixture('solana-anchor-code-search.json')) as { anchorToml: { text: string }; declareId: { text: string } };

  it('reads only [programs.mainnet] from a recorded Anchor.toml, never devnet, testnet or localnet', () => {
    expect(anchorTomlMainnetPrograms(fixture.anchorToml.text)).toEqual([{ name: 'stable_swap', id: 'SSwpkEEcbUqx4vtoEByFjSkhKdCT862DNVb52nZg1UZ' }]);
    expect(anchorTomlMainnetPrograms('[programs.devnet]\nfoo = "SSwpkEEcbUqx4vtoEByFjSkhKdCT862DNVb52nZg1UZ"\n')).toEqual([]);
    expect(anchorTomlMainnetPrograms(`[programs.mainnet]\nbad = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"\nok = "${JUPITER}" # comment\n[provider]\nx = "${USDC}"`)).toEqual([{ name: 'ok', id: JUPITER }]);
  });

  it('reads every network table for the topic seed pass (2026-12-14), each id with its network, never a non-program table', () => {
    // A recorded root Anchor.toml (notchx-protocol/notchx, read 2026-12-14): a devnet program only.
    const devnetOnly = '[toolchain]\nanchor_version = "0.31.1"\n\n[programs.devnet]\nnotchx_receipts = "Dind1YHHyvyzU2diGYZnses2QsPffnGihi6zY5Ph9Hvx"\n\n[provider]\ncluster = "devnet"\n';
    expect(anchorTomlDeclaredPrograms(devnetOnly)).toEqual([{ network: 'devnet', name: 'notchx_receipts', id: 'Dind1YHHyvyzU2diGYZnses2QsPffnGihi6zY5Ph9Hvx' }]);
    expect(anchorTomlMainnetPrograms(devnetOnly)).toEqual([]);
    expect(anchorTomlDeclaredPrograms(fixture.anchorToml.text).map((program) => program.network)).toContain('mainnet');
    // The same id on two networks is two entries; the same line twice is one; a [provider] or [workspace] value is none.
    expect(anchorTomlDeclaredPrograms(`[programs.localnet]\na = "${JUPITER}"\na = "${JUPITER}"\n[programs.devnet]\na = "${JUPITER}"\n[workspace]\nb = "${USDC}"`)).toEqual([
      { network: 'localnet', name: 'a', id: JUPITER },
      { network: 'devnet', name: 'a', id: JUPITER },
    ]);
    expect(anchorTomlDeclaredPrograms('[programs]\nx = "0x0"\n')).toEqual([]);
  });

  it('reads declare_id! ids, case kept, deduplicated', () => {
    expect(declaredProgramIds(fixture.declareId.text)).toEqual(['SSwpkEEcbUqx4vtoEByFjSkhKdCT862DNVb52nZg1UZ']);
    expect(declaredProgramIds(`declare_id!("${JUPITER}");\ndeclare_id! ( "${JUPITER}" )`)).toEqual([JUPITER]);
  });
});
