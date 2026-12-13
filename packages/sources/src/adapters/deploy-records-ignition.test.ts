import { describe, expect, it } from 'vitest';

import { readFixture } from '../testing';
import {
  ignitionAddressesPathOf,
  ignitionJournalPathOf,
  parseIgnitionAddresses,
  parseIgnitionDeployment,
  parseIgnitionJournal,
  planDeployRecordReads,
} from './deploy-records';

/**
 * Hardhat Ignition deployments read as a deployment record on another chain (2026-12-14, founder "ni build sekali dan
 * pastikan builders kita makin banyak"). The fixtures are recorded from public repositories on 2026-12-14:
 *
 *  - `ignition-base-*`: `unlock-protocol/unlock-prime-hook`, `ignition/deployments/chain-8453/` — four deployments, a proxy,
 *    and three `contractAt`s (two of them at the proxy it deployed, one at the ProxyAdmin the proxy's constructor made).
 *    The journal's bytecode (`networkInteraction.data`), constructor arguments and receipt logs are cut to keep the file
 *    small; nothing the reader reads was changed.
 *  - `ignition-base-create2-journal.jsonl`: the lines of one `create2` future of `iden3/contracts`' chain-8453 journal (sent
 *    to CreateX), cut the same way.
 *  - `ignition-bsc-*`: `MugglePay/mugglepayment-contract`, `ignition/deployments/chain-56/`, whole.
 */
const BASE = 8453;
const BSC = 56;

describe('an Ignition deployment, planned', () => {
  it('is its chain-<id> folder for the chain asked about, exactly, never a test or example path', () => {
    const plan = planDeployRecordReads(
      [
        'ignition/deployments/chain-8453/deployed_addresses.json',
        'ignition/deployments/chain-84532/deployed_addresses.json',
        'contracts/ignition/deployments/chain-8453/deployed_addresses.json',
        'examples/hardhat-ignition/ignition/deployments/chain-8453/deployed_addresses.json',
        'ignition/deployments/chain-8453-v1_0_0/deployed_addresses.json',
        'ignition/deployments/chain-8453/journal.jsonl',
      ],
      { chainId: BASE },
    );
    expect(plan.files).toEqual([
      {
        path: 'contracts/ignition/deployments/chain-8453/deployed_addresses.json',
        kind: 'IGNITION',
      },
      { path: 'ignition/deployments/chain-8453/deployed_addresses.json', kind: 'IGNITION' },
    ]);
  });

  it('names the journal beside the addresses file, and the addresses file beside a journal', () => {
    expect(
      ignitionJournalPathOf('contracts/ignition/deployments/chain-1/deployed_addresses.json'),
    ).toBe('contracts/ignition/deployments/chain-1/journal.jsonl');
    expect(ignitionAddressesPathOf('ignition/deployments/chain-56/journal.jsonl')).toBe(
      'ignition/deployments/chain-56/deployed_addresses.json',
    );
    expect(ignitionAddressesPathOf('broadcast/D.s.sol/56/run-latest.json')).toBe(
      'broadcast/D.s.sol/56/run-latest.json',
    );
  });
});

describe('the journal', () => {
  it('reads each future: a deployment or a contractAt, its artifact, sender, transactions and completed address', () => {
    const journal = parseIgnitionJournal(readFixture('ignition-base-journal.jsonl'));
    expect(journal?.chainId).toBe(BASE);
    expect(journal?.futures.get('ProxyModule#TransparentUpgradeableProxy')).toEqual({
      deployment: true,
      contractName: 'TransparentUpgradeableProxy',
      from: '0x81dd955d02d337db81ba6c9c5f6213e647672052',
      address: '0x3ad44f5a1f61d88775d4e4660b821dfc05887a1f',
      confirmedHashes: ['0x8158b60ed025bee85f07e7df4d853100f5b7656500c59a52380bfdb894a6e739'],
      sentHashes: ['0x8158b60ed025bee85f07e7df4d853100f5b7656500c59a52380bfdb894a6e739'],
    });
    expect(journal?.futures.get('ProxyModule#ProxyAdmin')).toMatchObject({
      deployment: false,
      address: '0x16c034060ed720d92608905e149b9aa5f71feb75',
      confirmedHashes: [],
    });
  });

  it('passes over a line that does not parse, and is no journal when no line is one HEY reads', () => {
    expect(parseIgnitionJournal('not json\n{"type":"SOMETHING_ELSE"}\n')).toBeNull();
    const one = parseIgnitionJournal('{"chainId":1,"type":"DEPLOYMENT_INITIALIZE"}\n\n{oops\n');
    expect(one?.chainId).toBe(1);
    expect(one?.futures.size).toBe(0);
  });

  it('keeps a failed confirmation out, and a reverted deployment completes with no address', () => {
    const journal = parseIgnitionJournal(
      [
        '{"type":"DEPLOYMENT_EXECUTION_STATE_INITIALIZE","futureId":"M#Vault","futureType":"NAMED_ARTIFACT_CONTRACT_DEPLOYMENT","contractName":"Vault","from":"0x5151515151515151515151515151515151515151"}',
        `{"type":"TRANSACTION_SEND","futureId":"M#Vault","transaction":{"hash":"0x${'ab'.repeat(32)}"}}`,
        `{"type":"TRANSACTION_CONFIRM","futureId":"M#Vault","hash":"0x${'ab'.repeat(32)}","receipt":{"status":"FAILURE"}}`,
        '{"type":"DEPLOYMENT_EXECUTION_STATE_COMPLETE","futureId":"M#Vault","result":{"type":"REVERTED_TRANSACTION"}}',
      ].join('\n'),
    );
    expect(journal?.futures.get('M#Vault')).toEqual({
      deployment: true,
      contractName: 'Vault',
      from: '0x5151515151515151515151515151515151515151',
      confirmedHashes: [],
      sentHashes: [`0x${'ab'.repeat(32)}`],
    });
  });
});

describe('an Ignition deployment, read with its journal', () => {
  it('Base: each address a deployment made, with its transaction, sender and every name the record gives it; a contractAt is a mention', () => {
    const contracts = parseIgnitionDeployment(
      readFixture('ignition-base-deployed-addresses.json'),
      readFixture('ignition-base-journal.jsonl'),
      BASE,
    );
    expect(contracts?.map((contract) => contract.address)).toEqual([
      '0x9e0686e70be17f882be25785bf1a8651908bb981',
      '0x3ad44f5a1f61d88775d4e4660b821dfc05887a1f',
      '0x58cfcddc4b9254633b864e9d71e3217e464beecb',
      '0x3ab34e2885c29b6d91c881e3107641849e7e627e',
      '0xb77fb0a2543f889e55fb794cf649c7d12856af17',
    ]);
    // The ProxyAdmin the proxy's constructor made is only a contractAt in the module: never a record of this deployment.
    expect(
      contracts?.some(
        (contract) => contract.address === '0x16c034060ed720d92608905e149b9aa5f71feb75',
      ),
    ).toBe(false);
    // The proxy: its artifact first, then every key at that address — the contractAts of the same address included.
    expect(contracts?.[1]).toEqual({
      address: '0x3ad44f5a1f61d88775d4e4660b821dfc05887a1f',
      created: true,
      contractName: 'TransparentUpgradeableProxy',
      names: [
        'TransparentUpgradeableProxy',
        'ProxyModule',
        'UnlockPrimeHook',
        'UnlockPrimeHookModule',
        'UnlockPrimeHookWithRecipient',
        'UnlockPrimeHookWithRecipientModule',
      ],
      deployers: ['0x81dd955d02d337db81ba6c9c5f6213e647672052'],
      txHash: '0x8158b60ed025bee85f07e7df4d853100f5b7656500c59a52380bfdb894a6e739',
    });
  });

  it('BSC: the one deployment with its confirmed transaction; the journal of another chain is not trusted', () => {
    const addresses = readFixture('ignition-bsc-deployed-addresses.json');
    const journal = readFixture('ignition-bsc-journal.jsonl');
    expect(parseIgnitionDeployment(addresses, journal, BSC)).toEqual([
      {
        address: '0x4fa49144bb120f5665bc5210c28013bf3421c04d',
        created: true,
        contractName: 'MPForwarder',
        names: ['MPForwarder', 'MPForwarderModule'],
        deployers: ['0xa695263123afd6516746fbb1e97df77b4c57dd44'],
        txHash: '0x4575b01bf30158fbd7a9f7773777c19fc4527644a1af4f8ecfbd0c7ef8a0ee4a',
      },
    ]);
    // The same files read as chain 1's: the journal's own chain says 56, so nothing.
    expect(parseIgnitionDeployment(addresses, journal, 1)).toBeNull();
    // A journal that is no journal: the record is not read, never parsed as if it had none.
    expect(parseIgnitionDeployment(addresses, 'garbage', BSC)).toBeNull();
  });

  it('a create2 deployment through CreateX names its sender; a key the journal never names still names an address a deployment made', () => {
    const addresses = JSON.stringify({
      'Create2AddressAnchorModule#Create2AddressAnchor':
        '0x56fF81aBB5cdaC478bF236db717e4976b2ff841e',
      'Create2AddressAnchorAtModule#Create2AddressAnchor':
        '0x56fF81aBB5cdaC478bF236db717e4976b2ff841e',
    });
    expect(
      parseIgnitionDeployment(addresses, readFixture('ignition-base-create2-journal.jsonl'), BASE),
    ).toEqual([
      {
        address: '0x56ff81abb5cdac478bf236db717e4976b2ff841e',
        created: true,
        contractName: 'Create2AddressAnchor',
        names: [
          'Create2AddressAnchor',
          'Create2AddressAnchorModule',
          'Create2AddressAnchorAtModule',
        ],
        deployers: ['0xae15d2023a76174a940cbb2b7f44012c728b9d74'],
        txHash: '0x33a50c2ba7eeca815062e99caaaef2a1e8d5684c5ebc12a6804e45101eb4a0f2',
      },
    ]);
  });

  it('a key the journal never names, or whose deployment completed elsewhere, is no record; a reference word the journal proves is kept; a mock is not', () => {
    const journal = [
      '{"chainId":8453,"type":"DEPLOYMENT_INITIALIZE"}',
      '{"type":"DEPLOYMENT_EXECUTION_STATE_INITIALIZE","futureId":"Dex#Router","futureType":"CONTRACT_DEPLOYMENT","contractName":"Router","from":"0x5151515151515151515151515151515151515151"}',
      `{"type":"TRANSACTION_CONFIRM","futureId":"Dex#Router","hash":"0x${'cd'.repeat(32)}","receipt":{"status":"SUCCESS"}}`,
      '{"type":"DEPLOYMENT_EXECUTION_STATE_COMPLETE","futureId":"Dex#Router","result":{"type":"SUCCESS","address":"0x1111111111111111111111111111111111111111"}}',
      '{"type":"DEPLOYMENT_EXECUTION_STATE_INITIALIZE","futureId":"Dex#MockToken","futureType":"CONTRACT_DEPLOYMENT","contractName":"MockToken"}',
      '{"type":"DEPLOYMENT_EXECUTION_STATE_COMPLETE","futureId":"Dex#MockToken","result":{"type":"SUCCESS","address":"0x2222222222222222222222222222222222222222"}}',
      '{"type":"DEPLOYMENT_EXECUTION_STATE_INITIALIZE","futureId":"Dex#Pool","futureType":"CONTRACT_DEPLOYMENT","contractName":"Pool"}',
      '{"type":"DEPLOYMENT_EXECUTION_STATE_COMPLETE","futureId":"Dex#Pool","result":{"type":"SUCCESS","address":"0x4444444444444444444444444444444444444444"}}',
    ].join('\n');
    const addresses = JSON.stringify({
      'Dex#Router': '0x1111111111111111111111111111111111111111',
      'Dex#MockToken': '0x2222222222222222222222222222222222222222',
      'Dex#Unknown': '0x3333333333333333333333333333333333333333',
      // The addresses file says another address than the journal's deployment completed with: not a record.
      'Dex#Pool': '0x5555555555555555555555555555555555555555',
    });
    expect(parseIgnitionDeployment(addresses, journal, BASE)).toEqual([
      {
        address: '0x1111111111111111111111111111111111111111',
        created: true,
        contractName: 'Router',
        names: ['Router', 'Dex'],
        deployers: ['0x5151515151515151515151515151515151515151'],
        txHash: `0x${'cd'.repeat(32)}`,
      },
    ]);
  });
});

describe('an Ignition deployment, read with no journal', () => {
  it('every entry names no transaction, named by its key; a reference word or a mock is dropped', () => {
    const contracts = parseIgnitionDeployment(
      JSON.stringify({
        'TokenModule#Rig': '0x5E8c1A3b7D9f2C4e6A8b0D2F4a6C8e0B2d4F6a81',
        'TokenModule#WETH': '0x0bd7473cbbf81d9dd936c61117ed230d95006ca2',
        'M#MockUSD': '0x6666666666666666666666666666666666666666',
      }),
      null,
      BASE,
    );
    expect(contracts).toEqual([
      {
        address: '0x5e8c1a3b7d9f2c4e6a8b0d2f4a6c8e0b2d4f6a81',
        created: false,
        contractName: 'Rig',
        names: ['Rig', 'TokenModule'],
      },
    ]);
    expect(parseIgnitionDeployment('[]', null, BASE)).toBeNull();
  });

  it('leaves the home reader’s answer as it was', () => {
    expect(
      parseIgnitionAddresses(
        JSON.stringify({ 'TokenModule#Rig': '0x5E8c1A3b7D9f2C4e6A8b0D2F4a6C8e0B2d4F6a81' }),
      ),
    ).toEqual([
      { address: '0x5e8c1a3b7d9f2c4e6a8b0d2f4a6c8e0b2d4f6a81', created: true, contractName: 'Rig' },
    ]);
  });
});
