import { describe, expect, it } from 'vitest';

import { readFixture, stubFetch, testContext } from '../testing';
import {
  decodeEventString,
  MAX_RATE_LIMIT_HITS,
  MAX_TRANSIENT_ERRORS,
  RATE_LIMIT_BACKOFF_MAX_MS,
  RATE_LIMIT_BACKOFF_MS,
  scanFactory,
  TRANSIENT_ERROR_BACKOFF_MS,
} from './indexer';
import { factoryById } from './registry';

/**
 * The factory scanner against a stubbed RPC: log decoding, adaptive chunking,
 * rate-limit back-off and the request budget. No sleeping, no network.
 */
/*
 * The Pons V2 launch event alone: the chunking below is the single-topic
 * scanner's. The lifecycle topics the registry adds to this factory
 * (2026-10-15) and their 100,000-block ceiling are `pons-lifecycle.test.ts`'s.
 */
const { lifecycleTopics: _lifecycleTopics, ...factory } = factoryById('PONS_V2')!;
const token = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
const topicFor = (address: string) => `0x${'0'.repeat(24)}${address.slice(2)}`;

const logs = (entries: { address: string; block: number; tx: string }[]) => ({
  status: 200,
  body: JSON.stringify({
    jsonrpc: '2.0',
    id: 1,
    result: entries.map((entry) => ({
      address: factory.factoryAddress,
      topics: [factory.eventTopic0, topicFor(entry.address), topicFor('0x' + '9'.repeat(40))],
      blockNumber: `0x${entry.block.toString(16)}`,
      transactionHash: entry.tx,
    })),
  }),
});

const rpcError = (message: string) => ({
  status: 200,
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32000, message } }),
});

const noSleep = async () => {};

describe('scanFactory', () => {
  it('asks the chain-checked fallback node once when the primary refuses a log read (2026-10-09)', async () => {
    const fallbackUrl = 'https://fallback-indexer-test.example';
    const stub = stubFetch([
      { status: 403, body: '<html>challenge</html>' },
      { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x1237' }) },
      logs([{ address: token, block: 120, tx: '0xt1' }]),
    ]);
    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 100, toBlock: 200, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl, rpcFallback: { primaryUrl: 'https://rpc.example', url: fallbackUrl, chainId: 4663 } }),
    );
    expect(result.launches.map((launch) => launch.contractAddress)).toEqual([token]);
    expect(result.lastIndexedBlock).toBe(200);
    expect(stub.requests.map((request) => request.url)).toEqual(['https://rpc.example', fallbackUrl, fallbackUrl]);
  });

  it('decodes the token from the indexed topic and records where it stopped', async () => {
    const stub = stubFetch(logs([{ address: token, block: 120, tx: '0xt1' }]));

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 100, toBlock: 200, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.launches).toEqual([
      {
        sourceId: 'PONS_V2',
        chainId: 4663,
        contractAddress: token,
        blockNumber: 120,
        txHash: '0xt1',
        factoryAddress: factory.factoryAddress.toLowerCase(),
        version: 'V2',
      },
    ]);
    expect(result.lastIndexedBlock).toBe(200);
    expect(result.truncated).toBe(false);
    expect(result.unresolvedWindows).toEqual([]);

    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as {
      params: { address: string; topics: string[]; fromBlock: string; toBlock: string }[];
    };
    expect(body.params[0]?.address).toBe(factory.factoryAddress);
    expect(body.params[0]?.topics).toEqual([factory.eventTopic0]);
    expect(body.params[0]?.fromBlock).toBe('0x64');
  });

  it('halves the window on a dense-range error and grows it back after success', async () => {
    const stub = stubFetch([
      rpcError('query timeout exceeded'),
      logs([]),
      logs([{ address: token, block: 3_000_000, tx: '0xt2' }]),
    ]);

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 0, toBlock: 3_000_000, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    // Request 1: 0..2M fails. Request 2: 0..1M succeeds. Request 3: 1M+1..3M succeeds.
    const windows = stub.requests.map((request) => {
      const body = JSON.parse(String(request.init?.body)) as { params: { fromBlock: string; toBlock: string }[] };
      return [Number.parseInt(body.params[0]!.fromBlock, 16), Number.parseInt(body.params[0]!.toBlock, 16)];
    });
    expect(windows).toEqual([
      [0, 2_000_000],
      [0, 1_000_000],
      [1_000_001, 3_000_000],
    ]);
    expect(result.launches).toHaveLength(1);
    expect(result.lastIndexedBlock).toBe(3_000_000);
  });

  it('says the window it would ask next, starts from one it is given, and halves below the default floor when asked (2026-10-31, audit L6-2)', async () => {
    const windowsOf = (stub: ReturnType<typeof stubFetch>) =>
      stub.requests.map((request) => {
        const body = JSON.parse(String(request.init?.body)) as { params: { fromBlock: string; toBlock: string }[] };
        return [Number.parseInt(body.params[0]!.fromBlock, 16), Number.parseInt(body.params[0]!.toBlock, 16)];
      });
    // Two requests, both too dense: nothing read, and the window it got down to comes back.
    const dense = stubFetch([rpcError('query returned more than 10000 results'), rpcError('query returned more than 10000 results')]);
    const first = await scanFactory(factory, { rpcUrl: 'https://rpc.example', fromBlock: 47_000_024, toBlock: 101_000_000, maxRequests: 2, sleep: noSleep }, testContext({ fetchImpl: dense.fetchImpl }));
    expect(windowsOf(dense)).toEqual([
      [47_000_024, 49_000_024],
      [47_000_024, 48_000_024],
    ]);
    expect(first).toMatchObject({ lastIndexedBlock: 47_000_023, stopReason: 'request_cap', nextChunk: 500_000, unresolvedWindows: [] });

    // Handed that window, the next call asks it first, and reads on.
    const resumed = stubFetch([logs([]), rpcError('query returned more than 10000 results')]);
    const second = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 47_000_024, toBlock: 101_000_000, maxRequests: 2, initialChunk: first.nextChunk!, sleep: noSleep },
      testContext({ fetchImpl: resumed.fetchImpl }),
    );
    expect(windowsOf(resumed)).toEqual([
      [47_000_024, 47_500_024],
      [47_500_025, 48_500_025],
    ]);
    expect(second).toMatchObject({ lastIndexedBlock: 47_500_024, nextChunk: 500_000 });

    // With a floor of one block, a dense window halves past the default 25,000-block floor instead of becoming a gap.
    const narrow = stubFetch([rpcError('query returned more than 10000 results'), logs([])]);
    const third = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 100, toBlock: 1_000_000, maxRequests: 2, initialChunk: 20_000, minChunk: 1, sleep: noSleep },
      testContext({ fetchImpl: narrow.fetchImpl }),
    );
    expect(windowsOf(narrow)).toEqual([
      [100, 20_100],
      [100, 10_100],
    ]);
    expect(third).toMatchObject({ lastIndexedBlock: 10_100, unresolvedWindows: [] });
  });

  it('backs off exponentially on a rate limit without shrinking the window or losing coverage', async () => {
    const slept: number[] = [];
    const stub = stubFetch([{ status: 429 }, { status: 429 }, rpcError('429 Too Many Requests'), logs([])]);

    const result = await scanFactory(
      factory,
      {
        rpcUrl: 'https://rpc.example',
        fromBlock: 10,
        toBlock: 20,
        sleep: async (ms) => {
          slept.push(ms);
        },
      },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.rateLimitHits).toBe(3);
    // 3 s, 6 s, 12 s — then the window that succeeded, followed by the pacing sleep.
    expect(slept.slice(0, 3)).toEqual([RATE_LIMIT_BACKOFF_MS, RATE_LIMIT_BACKOFF_MS * 2, RATE_LIMIT_BACKOFF_MS * 4]);
    expect(result.lastIndexedBlock).toBe(20);
    expect(result.unresolvedWindows).toEqual([]);
    expect(result.truncated).toBe(false);
  });

  it('caps the back-off, resets it after a success, and stops after too many refusals', async () => {
    const slept: number[] = [];
    const refusals = Array.from({ length: MAX_RATE_LIMIT_HITS + 1 }, () => ({ status: 429 }));
    const stub = stubFetch([{ status: 429 }, logs([]), ...refusals]);

    const result = await scanFactory(
      factory,
      {
        rpcUrl: 'https://rpc.example',
        fromBlock: 0,
        toBlock: 3_000_000,
        sleep: async (ms) => {
          slept.push(ms);
        },
      },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    // First refusal, then a success resets the curve: the next refusal waits 3 s again.
    expect(slept[0]).toBe(RATE_LIMIT_BACKOFF_MS);
    expect(slept[2]).toBe(RATE_LIMIT_BACKOFF_MS);
    expect(Math.max(...slept)).toBe(RATE_LIMIT_BACKOFF_MAX_MS);
    // The run gave up on the second window, and says so: resumable, not lost.
    expect(result.rateLimitHits).toBe(MAX_RATE_LIMIT_HITS + 1);
    expect(result.lastIndexedBlock).toBe(2_000_000);
    expect(result.truncated).toBe(true);
    expect(result.unresolvedWindows).toEqual([]);
  });

  it("decodes hood.fun's community launchpad log the way the registry says", async () => {
    const community = factoryById('HOODFUN_COMMUNITY')!;
    const stub = stubFetch({ status: 200, body: readFixture('hoodfun-community-launch.json') });

    const result = await scanFactory(
      community,
      { rpcUrl: 'https://rpc.example', fromBlock: 7_523_400, toBlock: 7_523_410, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.launches).toHaveLength(1);
    expect(result.launches[0]).toMatchObject({
      sourceId: 'HOODFUN_COMMUNITY',
      contractAddress: '0x72081adc58bdb794b989d424a65948c16848600d',
      blockNumber: 7_523_403,
      txHash: '0xd015d2ef63d49fc11aaa1071e3f191af2f2cebf68b63606c14bf157ef478d672',
      factoryAddress: community.factoryAddress.toLowerCase(),
      version: 'community',
      name: 'FEATHER',
      symbol: 'FEATHER',
    });
    expect(result.launches[0]?.metadataUri).toMatch(/^\{/);
  });

  it('stops at the request budget and reports the scan as truncated', async () => {
    const stub = stubFetch(logs([]));

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 0, toBlock: 10_000_000, maxRequests: 2, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.requests).toBe(2);
    expect(result.truncated).toBe(true);
    // The resume point is the last block actually covered, never the target.
    expect(result.lastIndexedBlock).toBe(4_000_001);
  });

  /*
   * The 2026-09-25 17:05–18:07 UTC loss, reproduced (2026-09-27). The public
   * RPC failed briefly while the hourly run was scanning: every failure was
   * read as "the window is too dense", the window was halved to the floor in
   * a dozen back-to-back requests, stepped over, and the resume block moved
   * past it. Twenty-four factories reported "2 windows could not be scanned"
   * and the next healthy run erased the message. A gateway error is not
   * evidence of density: the scan backs off and stops where it last read.
   */
  it('stops at the last block it read when the provider fails, instead of stepping over the window', async () => {
    const slept: number[] = [];
    const stub = stubFetch({ status: 502, body: '<html><body>502 Bad Gateway</body></html>' });

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 1_000, toBlock: 37_000, sleep: async (ms) => { slept.push(ms); } },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.unresolvedWindows).toEqual([]);
    expect(result.lastIndexedBlock).toBe(999);
    expect(result.truncated).toBe(true);
    expect(result.stopReason).toBe('provider_error');
    expect(result.lastError).toMatch(/502/);
    // It paused between attempts rather than burning the window in milliseconds.
    expect(slept.every((ms) => ms >= TRANSIENT_ERROR_BACKOFF_MS)).toBe(true);
    expect(stub.callCount()).toBe(MAX_TRANSIENT_ERRORS);
  });

  it('reads an answer with neither a result nor an error as a failure, not as an empty window', async () => {
    const stub = stubFetch({ status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1 }) });

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 500, toBlock: 600, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.lastIndexedBlock).toBe(499);
    expect(result.truncated).toBe(true);
    expect(result.stopReason).toBe('provider_error');
  });

  it('rides out a short outage and loses nothing', async () => {
    const stub = stubFetch([{ status: 502, body: 'bad gateway' }, { throws: new TypeError('fetch failed') }, logs([{ address: token, block: 550, tx: '0xt3' }])]);

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 500, toBlock: 600, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.launches.map((launch) => launch.contractAddress)).toEqual([token]);
    expect(result.lastIndexedBlock).toBe(600);
    expect(result.truncated).toBe(false);
    expect(result.errors).toBe(2);
  });

  it('says why it stopped when the request budget runs out', async () => {
    const stub = stubFetch(logs([]));
    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 0, toBlock: 10_000_000, maxRequests: 2, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(result.stopReason).toBe('request_cap');
  });

  it('records a window it could not resolve rather than silently skipping it', async () => {
    const stub = stubFetch(rpcError('query timeout exceeded'));

    const result = await scanFactory(
      factory,
      { rpcUrl: 'https://rpc.example', fromBlock: 0, toBlock: 30_000, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.unresolvedWindows.length).toBeGreaterThan(0);
    expect(result.lastError).toMatch(/timeout/);
  });
});

/* ------------------------------------------------- event data strings */

/**
 * ABI-encode a launch event's data: fixed words first, then each dynamic
 * string's bytes, with the pointer words filled in as the encoder lays them
 * out — the same layout the chain produces for `string` event arguments.
 */
const encodeData = (words: (bigint | { string: string })[]): string => {
  const head: string[] = [];
  let tail = '';
  let offset = words.length * 32;
  for (const word of words) {
    if (typeof word === 'bigint') {
      head.push(word.toString(16).padStart(64, '0'));
      continue;
    }
    const bytes = Buffer.from(word.string, 'utf8');
    head.push(offset.toString(16).padStart(64, '0'));
    const padded = Math.ceil(bytes.length / 32) * 32;
    tail +=
      bytes.length.toString(16).padStart(64, '0') + bytes.toString('hex').padEnd(padded * 2, '0');
    offset += 32 + padded;
  }
  return `0x${head.join('')}${tail}`;
};

describe('decodeEventString', () => {
  const data = encodeData([
    { string: 'Climb Net' },
    { string: 'CLIMB' },
    { string: '{"description":"up"}' },
    2810n,
  ]);

  it('reads each string by the word that holds its offset', () => {
    expect(decodeEventString(data, 0)).toBe('Climb Net');
    expect(decodeEventString(data, 1)).toBe('CLIMB');
    expect(decodeEventString(data, 2)).toBe('{"description":"up"}');
  });

  it('refuses a word that is not a string pointer, and anything past the data', () => {
    expect(decodeEventString(data, 3)).toBeUndefined();
    expect(decodeEventString(data, 9)).toBeUndefined();
    expect(decodeEventString('0x', 0)).toBeUndefined();
    expect(decodeEventString(`0x${'ff'.repeat(32)}`, 0)).toBeUndefined();
  });

  it('caps the length and rejects bytes that are not text', () => {
    expect(decodeEventString(encodeData([{ string: 'x'.repeat(600) }]), 0)).toBeUndefined();
    expect(decodeEventString(encodeData([{ string: 'x'.repeat(600) }]), 0, 1_000)).toHaveLength(600);
    expect(decodeEventString(encodeData([{ string: 'bad byte' }]), 0)).toBeUndefined();
  });
});

describe('scanFactory with event strings', () => {
  const stringFactory = {
    ...factory,
    id: 'HOODFUN',
    launchpad: 'hoodfun',
    eventStrings: { name: 0, symbol: 1, metadataUri: 2 },
  };

  it('carries the creator-supplied name, ticker and metadata off the launch log', async () => {
    const stub = stubFetch({
      status: 200,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: [
          {
            address: factory.factoryAddress,
            topics: [factory.eventTopic0, topicFor(token), topicFor(`0x${'9'.repeat(40)}`)],
            data: encodeData([
              { string: 'Climb Net' },
              { string: 'CLIMB' },
              { string: '{"description":"up"}' },
              2810n,
            ]),
            blockNumber: '0x10',
            transactionHash: '0xt9',
          },
        ],
      }),
    });

    const result = await scanFactory(
      stringFactory,
      { rpcUrl: 'https://rpc.example', fromBlock: 0, toBlock: 100, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.launches[0]).toMatchObject({
      contractAddress: token,
      name: 'Climb Net',
      symbol: 'CLIMB',
      metadataUri: '{"description":"up"}',
    });
  });
});

describe('scanFactory with the token in a data word', () => {
  const dataFactory = {
    ...factory,
    id: 'FLAP',
    launchpad: 'flap',
    tokenTopicIndex: 'data' as const,
    tokenDataWord: 1,
    eventStrings: { name: 2, symbol: 3 },
  };

  it('reads the token address off the declared word and ignores a word that is not an address', async () => {
    const stub = stubFetch({
      status: 200,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: [
          {
            address: factory.factoryAddress,
            topics: [factory.eventTopic0],
            data: encodeData([1787487665n, BigInt(token), { string: 'Ducky' }, { string: 'DUCKYY' }]),
            blockNumber: '0x11',
            transactionHash: '0xt10',
          },
          {
            address: factory.factoryAddress,
            topics: [factory.eventTopic0],
            // Word 1 is a full 256-bit value, not a left-padded address.
            data: encodeData([1n, (1n << 255n) + 7n, { string: 'x' }, { string: 'X' }]),
            blockNumber: '0x12',
            transactionHash: '0xt11',
          },
        ],
      }),
    });

    const result = await scanFactory(
      dataFactory,
      { rpcUrl: 'https://rpc.example', fromBlock: 0, toBlock: 100, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );

    expect(result.launches).toHaveLength(1);
    expect(result.launches[0]).toMatchObject({ contractAddress: token, name: 'Ducky', symbol: 'DUCKYY', txHash: '0xt10' });
  });
});

describe('hood.fun legacy launchpad (coverage audit, 2026-09-30)', () => {
  it('decodes a saved live log from the first hood.fun launchpad', async () => {
    const legacy = factoryById('HOODFUN_LEGACY')!;
    const stub = stubFetch({ status: 200, body: readFixture('hoodfun-legacy-launch.json') });
    const result = await scanFactory(
      legacy,
      { rpcUrl: 'https://rpc.example', fromBlock: 2_790_789, toBlock: 2_790_789, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    expect(result.launches).toHaveLength(1);
    expect(result.launches[0]).toMatchObject({
      sourceId: 'HOODFUN_LEGACY',
      contractAddress: '0xce215543d0c755d442e3fcdceb0177f175c2600d',
      name: 'HOOD lrfnypvk',
      symbol: 'HOOD',
      blockNumber: 2_790_789,
      version: 'legacy',
    });
  });
});

describe('clank.trade (2026-11-26)', () => {
  it('decodes a saved live log from a clank.trade factory: the token, never the curve or the creator', async () => {
    const clank = factoryById('CLANK_TRADE_V2')!;
    const stub = stubFetch({ status: 200, body: readFixture('clank-trade-launch.json') });
    const result = await scanFactory(
      clank,
      { rpcUrl: 'https://rpc.example', fromBlock: 93_063_060, toBlock: 93_063_060, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    // Nomi Labs ($NOMI), launched in tx 0x2020f755…; topics[2] is its bonding curve, topics[3] its creator.
    expect(result.launches).toEqual([
      {
        sourceId: 'CLANK_TRADE_V2',
        chainId: 4663,
        contractAddress: '0x9775c880c2640b288b1fabfd64340fcf2ace153c',
        blockNumber: 93_063_060,
        txHash: '0x2020f75505b2f281d38d56057b3772d11ef47f7a8ae61298cc113f5f6a70cbe1',
        factoryAddress: '0x798daaa0707c1e538bb5acf0867ac0e1a84cccf2',
        version: 'v2',
      },
    ]);
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { params: { address: string; topics: string[] }[] };
    expect(body.params[0]?.address).toBe('0x798daaa0707c1e538bb5acf0867ac0e1a84cccf2');
    expect(body.params[0]?.topics).toEqual([clank.eventTopic0]);
  });
});

describe('Bankr (2026-12-01)', () => {
  it('decodes saved live logs from Bankr’s Launch SDK factory: the token, its metadata URI, and Bankr’s hook as the launch protocol’s', async () => {
    const bankr = factoryById('BNKR_V4')!;
    const stub = stubFetch({ status: 200, body: readFixture('bankr-launch.json') });
    const result = await scanFactory(
      bankr,
      { rpcUrl: 'https://rpc.example', fromBlock: 124_500_000, toBlock: 126_183_362, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    // topics[2] is the launcher, topics[3] the quote (USDG on the first canary, wrapped ether after): never a launch.
    expect(result.launches.map((launch) => [launch.contractAddress, launch.blockNumber, launch.metadataUri])).toEqual([
      ['0x065ea930a784592eb27fe133d0fdb690be185ba3', 119_282_272, 'ipfs://canary'],
      ['0xbcb3cd89456165f3057b50998ac96e8053e6dba3', 119_282_583, 'ipfs://canary'],
      ['0x9037d6c7dd4f3dcc27d583805be8c991b36c1cff', 125_975_898, 'https://weallmfers.com/token-metadata/green.json'],
      ['0xda1c54a94d7a2ab80a58233206d0c9f89c0eee36', 126_183_362, 'https://weallmfers.com/api/token-metadata/d093310f9865d5f5770508c9a6b65dac.json'],
    ]);
    for (const launch of result.launches) {
      expect(launch).toMatchObject({ sourceId: 'BNKR_V4', chainId: 4663, factoryAddress: '0x2f2fdede5b61d9b624462fb9e138913fd2620427', version: 'v4' });
    }
    expect(result.launches[2]?.txHash).toBe('0xd1c345397122ed1c4a1e9a7703ee28f87d0cef351298be01616d74f348fc0a6d');
    // One claim per launch, each on Bankr's one hook, its asset the launch's token.
    expect(result.launchHookClaims).toHaveLength(4);
    for (const [index, claim] of result.launchHookClaims.entries()) {
      expect(claim).toMatchObject({ protocol: 'bnkr_v4', hook: '0xf8df392d399af9c1235b02e5df8c56fedb7978cc', asset: result.launches[index]!.contractAddress });
    }
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { params: { address: string; topics: string[] }[] };
    expect(body.params[0]?.address).toBe('0x2F2FDedE5b61D9B624462FB9e138913fD2620427');
    expect(body.params[0]?.topics).toEqual([bankr.eventTopic0]);
  });
});

describe('Pons v3 (2026-12-10)', () => {
  it('decodes saved live logs from the Pons v3 factory: the token from topics[1], the meme hook as the launch protocol’s', async () => {
    const v3 = factoryById('PONS_V3')!;
    // The range spans four 2M-block windows: the saved logs answer the first, the rest are empty.
    const empty = { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: [] }) };
    const stub = stubFetch([{ status: 200, body: readFixture('pons-v3-launch.json') }, empty, empty, empty]);
    const result = await scanFactory(
      v3,
      { rpcUrl: 'https://rpc.example', fromBlock: 127_500_000, toBlock: 134_289_778, sleep: noSleep },
      testContext({ fetchImpl: stub.fetchImpl }),
    );
    // topics[2] is the launcher, topics[3] the pair token (zero for ETH; the token AMD on MEME): never a launch.
    expect(result.launches.map((launch) => [launch.contractAddress, launch.blockNumber])).toEqual([
      ['0x00e8ed7fe3d428e659036f76bc2b8b6a4c395cf7', 127_500_126],
      ['0x0a513152e3408443195871226e33af83007fa7e8', 127_515_711],
      ['0x49329d229909386caac09a529a76071dd0a12628', 133_268_337],
      ['0x8eeab6c3edca183fc30c9ed1abcd0c0e3b29189b', 134_289_778],
    ]);
    for (const launch of result.launches) {
      expect(launch).toMatchObject({ sourceId: 'PONS_V3', chainId: 4663, factoryAddress: '0x134216de473810945cd63d6c874e7a5c42e64ced', version: 'V3' });
      // The event carries no strings: the scan reads the name and ticker from the token.
      expect(launch.name).toBeUndefined();
      expect(launch.symbol).toBeUndefined();
    }
    expect(result.launches[2]?.txHash).toBe('0x99e7343f2280de4adba0a2ae84285de6cbd6b5be2f0b5e4820674b7fd8c875b4');
    // One claim per launch, each on the meme hook, its asset the launch's token.
    expect(result.launchHookClaims).toHaveLength(4);
    for (const [index, claim] of result.launchHookClaims.entries()) {
      expect(claim).toMatchObject({ protocol: 'pons_v3', hook: '0xb496109611aafb4f4b3792fff19f7bc80e5d65cc', asset: result.launches[index]!.contractAddress });
    }
    expect(result.lifecycle).toEqual([]);
    const body = JSON.parse(String(stub.requests[0]?.init?.body)) as { params: { address: string; topics: string[] }[] };
    expect(body.params[0]?.address).toBe('0x134216dE473810945cD63d6c874e7a5c42E64ced');
    expect(body.params[0]?.topics).toEqual([v3.eventTopic0]);
    expect(stub.requests).toHaveLength(4);
  });
});
