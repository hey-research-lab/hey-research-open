import { describe, expect, it } from 'vitest';

import { linkedContractMentions } from './website';

/**
 * How a page names the Base contracts it links (2026-12-06, Base's site-token writer): the home screening's listed and
 * disclaimed rules (`contractMentionsIn`) over the address each explorer link carries, on the same body.
 */
const OWN = '0x15d36b6a28d8327abc7afabf0f106ae2c9af5c4d';
const OTHERS = ['0x1111111111111111111111111111111111111111', '0x2222222222222222222222222222222222222222', '0x3333333333333333333333333333333333333333'];
const FAKE = '0x70af000000000000000000000000000000004dd2';
const link = (address: string) => `https://basescan.org/token/${address}`;

describe('linkedContractMentions', () => {
  it('reads a token the page links on its own as named as itself (in neither list), whatever case the link carries', () => {
    const page = `<h1>Acme</h1><p>Our token: <a href="${link(OWN.toUpperCase().replace('0X', '0x'))}">$ACME</a></p>`;
    expect(linkedContractMentions(page, [link(OWN.toUpperCase().replace('0X', '0x'))])).toEqual({ listed: [], disclaimed: [] });
  });

  it('reads a link inside a table of contracts as listed', () => {
    const rows = [OWN, ...OTHERS].map((address) => `<tr><td><a href="${link(address)}">${address}</a></td></tr>`).join('');
    const page = `<table>${rows}</table>`;
    expect(linkedContractMentions(page, [OWN, ...OTHERS].map(link)).listed.sort()).toEqual([OWN, ...OTHERS].sort());
  });

  it('reads a disowned link as disclaimed, and the page’s own beside it as named', () => {
    const page = `<p>beware: <a href="${link(FAKE)}">this one</a> is not our token. ours: <a href="${link(OWN)}">ACME</a></p>`;
    expect(linkedContractMentions(page, [link(FAKE), link(OWN)])).toEqual({ listed: [], disclaimed: [FAKE] });
  });

  it('reads nothing from links that carry no address', () => {
    expect(linkedContractMentions('<p>hi</p>', ['https://basescan.org/'])).toEqual({ listed: [], disclaimed: [] });
  });
});
