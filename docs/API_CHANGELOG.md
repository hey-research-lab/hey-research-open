# Public API changelog

Every change to HEY's public API that a partner or an agent can see, dated, newest first: what was
added, what changed meaning, what is deprecated. The site renders this file at
[/developers/changelog](/developers/changelog), with an RSS feed at
[/developers/changelog/feed.xml](/developers/changelog/feed.xml), and the OpenAPI document links it.

`/api/*` changes additively: a field is added, never renamed, removed or given a new meaning, and a
change of meaning needs `/api/v2` with at least 90 days of overlap. When HEY narrows what a value
returns because the old answer was not true — a truth repair — the change is dated here and in the
[public API reference](PUBLIC_API.md) the day it ships, and the old population keeps a name of its
own. Changes before 2026-10-16 are dated where they happened, in the reference.

The TypeScript SDK keeps its own changelog in its package; its entries are summarised here.

## 2026-12-24 — A chain a route does not read is said, never dropped

### Added

- `GET /api/chain`, `GET /api/ships` and `GET /api/signals` name a parameter they do not read in `ignoredParameters`, as
  `GET /api/projects` and `GET /api/changes` do. `/api/ships` and `/api/signals` read no `chain`, and `/api/chain` answers
  Robinhood Chain's days for a chain HEY does not index now: both did so with nothing said. The rows, the counts and every
  other field are unchanged, and the field is absent when every parameter was read.
- `build.change`: `releaseDeployment.basis` can be `release_names_transaction`, when the release text names the transaction
  that created or upgraded a contract the project holds, an upgrade HEY holds only as the chain's log included. That release
  read `not_established` before. The explanation is on `/api/projects/{slug}/explain?fact=build.change`, in the snapshot
  (the `latestChange` line's `change`) and, compactly, in `/api/v1/builder` (`latest_change.explanation.release_deployment`).
- `GET /api/status`: `integrity.warning` names the checks the newest audit warned on, as `integrity.failing` names the
  failing ones, and `jobs.unresolvedDistinct24h` counts the jobs behind `jobs.unresolved24h`, which keeps counting
  failures. `jobs.failedDistinct24h` counts the jobs behind `jobs.failed24h`, `jobs.repeatedTypes24h` the job types with
  three or more unresolved failures, and `jobs.typesWithNoLaterSuccess24h` those that have completed nothing since their
  last failure; each is null when the summary predates it. No verdict moves. `integrity.warning` is absent, never empty, when the audit read does not list its warnings.
- `GET /api/status`: `integrity.notRun` names the checks of `integrity.failing` that could not run, whose answer is unknown,
  and `integrity.unknownReason` says why the audit's verdict is `unknown`: `never_ran` or `not_read`. The headline said
  a check that could not run had found its problem; it now says a data check could not run.
- `GET /api/projects/{slug}/known-on`: `page` (whether the page was in the catalogue at the end of that day), `complete`
  (`false` while the day runs) and `absent.unknown` (events whose revision for the day the ledger no longer holds). The
  route is now in the [public API reference](PUBLIC_API.md), with what its replay guarantees and what it does not.

### Fixed

- `build.change`: five wrong values are corrected on those three surfaces, listed here and below. What each field means is
  unchanged. `stage.notObserved` keeps `deployment`, and `unknowns` keeps `deployment_not_observed`, when a release names a contract
  that was not deployed with it (an old token, a proxy, a contract HEY holds no transaction for). They were dropped,
  which said HEY had observed a deployment it had not. `/api/v1/builder` carries the code in `latest_change.explanation.unknowns`.
- `releaseDeployment.state` is `not_established` when the only deployment behind a named contract was withdrawn. It read
  `established` while HEY still watched the contract.
- `releaseDeployment.state` is `established` when the release names the project's own address as the last word of the first
  600 characters HEY keeps. It read `not_established` there, while the deployment's own explanation named the release.
- `releaseDeployment.state` is `not_established` when the release names the address only inside another chain's explorer link
  (Basescan, Etherscan). It read `established` when the project holds a contract at the same address on Robinhood Chain.
- `GET /api/projects/{slug}/known-on`: a day between two public revisions of an event, on which HEY held it back or had
  moved it to another project's page, listed the older text as if it still stood. The event is now absent on those days
  (`absent.retractedByThen`). An event only the Terminal had read by a day is `notYetKnown`, never withdrawn.
- `build.change`: a deployment that is waiting for review is not a withdrawn one. It neither ties a release nor disproves one,
  and a change whose own record is waiting reads `standing.state: "not_checked"`, never `withdrawn`. No deployment was in
  that state when this shipped.
- An implementation installed twice keeps two transactions, so a release is tied to the upgrade it names, not the newest one.

## 2026-12-22 — HEY Pay: a keyless API pass carries the buyer's own secret; one transfer settles one payment

### Changed

- `POST /api/pay/api-pass` with no key now needs `passSecret` in the body: 32 random bytes you make and keep, in
  base64url (43 to 128 characters; a shorter, repeated or made-up string is refused). Without it, or with a weak one, the
  answer is `400` before any price, and `passSecret` with a key is `400` too.
  The pass key in the answer is read with that secret: the same order with the same secret reads it again, and a
  payment's `X-PAYMENT` alone, which is public on chain once settled, reads nothing (`409` with another secret). Checkout
  has not opened, so no pass was sold under the old form.
- A settled payment's days are applied by HEY's worker after settlement whether or not the request is sent again, and a
  request for a settled payment sent after its authorization's window answers it as paid instead of asking again.
- `POST /api/pay/api-pass`: an order for a pass HEY revoked (by its secret, its account or its pass key) is `403` with
  `reason: pass_revoked` before any price, so it is never charged.
- `GET /api/pay/agent-check`: a request sent again with a settled payment's `X-PAYMENT` answers the facts that payment
  was first delivered, not a fresh reading. Pay again for a fresh reading.
- A paid request whose transfer HEY already sent keeps answering `409` (still settling) until the payment settles or its
  authorization has expired. It is never answered `402 settlement_failed` while that authorization could still be used, so
  a client told to sign again cannot pay twice. A payment refused before anything was sent still answers `402` at once.
- An `X-PAYMENT` whose `validBefore` is more than an hour ahead is refused (`402`, `invalid_exact_evm_payload_authorization_valid_before`);
  it was seven days. HEY asks for five minutes (`maxTimeoutSeconds: 300`), so a client that follows it changes nothing.
- The OpenAPI document, `/llms.txt` and `/.well-known/x402` say never to submit the authorization yourself: HEY submits it.
- A payment settles only on the transfer its own authorization made in the transaction that used its nonce, and one
  transaction settles one payment. Checkout has not opened, so no payment was settled under the old reading.

## 2026-12-21 — Retired research services answer 410; the OpenAPI document and the discovery files say what the routes answer

### Removed

- Request Research, the public research queue, Scout, research bounties, bonds, research funding votes and Proof of
  Ship were retired on 21 December 2026. Their endpoints keep their paths and answer every method with HTTP `410` and
  `{"error":{"code":"FEATURE_RETIRED","message":"This HEY service has been retired."}}`, creating nothing:
  - `GET /api/bounties`, `GET /api/bounties/{id}` and `POST /api/bounties/{id}/fund`;
  - `/api/projects/{slug}/research-request`, `/api/hey/requests`, `/api/hey/intents` and `/api/hey/bonds`;
  - `GET /api/v1/proof-of-ship/attestation`: HEY signs no ship-count attestation any more.
- They leave the OpenAPI document, `/llms.txt`, the agent guide and `/developers`. A payout already owed for a research
  bounty is still paid and recorded in the treasury ledger; it has no public route.

### Deprecated

- SDK: `client.bounties.list()` and `client.bounties.get(id)` reject at once with a `HeyApiError` (`status` 410, `code`
  `http`, `apiCode` `FEATURE_RETIRED`) and send no request; the bounty types are kept and marked `@deprecated` (SDK
  changelog, Unreleased). `HEY_PROOF_OF_SHIP_ATTESTATION_STATES` is deprecated.

### Changed

- `GET /api/v1/proof-of-ship/tie` answers `attestation: "retired"` (an added code; the earlier codes are not sent again)
  and no longer sends `attestationsPaused`. The tie itself, its kinds, reasons and gaps are unchanged.
  `GET /api/v1/proof-of-ship/ships` is unchanged: it stays the permanent `responseURI` of HEY's ERC-8004 validation
  responses.
- `GET /api/hey/profile` keeps every utility id. The retired uses (`request_research`, `holder_price_discount`,
  `research_bounties`, `claim_bonds`, `funding_vote`, `evidence_challenges`) read `status: "RETIRED"` with
  `statusReason: "feature_retired"` and `effectiveDate: "2026-12-21"`.

### Fixed

- Documentation only; these routes answer as before. `/api/token/{chainId}/{address}`, `/api/token/{chainId}` and
  `/api/contracts/{chainId}/{address}` declared `chainId` as `4663` alone and said another chain is a 400, while since
  2026-12-02 they answer every chain the machine surfaces read where HEY indexes it now (Base 8453, Ethereum 1, BNB Smart
  Chain 56, Elysium 99901, as the 2026-12-11 entry says). The path parameter now lists those chains, read from the one
  machine-surface list. `GET /api/chain` documents its `chain` parameter (added 2026-11-30). `TokenLookup.scanUrl` is
  `string | null`: another chain has always answered `null`, as the SDK typed it.
- `POST /api/pay/raeto/agent-check` (2026-12-17) is described in the OpenAPI document (`payForAgentCheckWithRaeto`: `402`
  with Raeto's price block until a receipt is checked) and named in `/.well-known/x402`'s `instructions`, never in its
  `resources`, since it is Raeto's 402 and not x402.
- A closed checkout's `503` (`reason: not_ready`) and `/.well-known/x402` say when checkout opens in the words
  `/security` uses: on 1 January 2027 (Malaysia time) until that day, then once the checks for the release are recorded.
- A path chain the API does not read is refused with words naming every chain the API reads, not "HEY indexes Robinhood
  Chain (4663)"; Algorand and Solana are named as on the website only, in beta. The error code is unchanged.

## 2026-12-18 — A free key reads at 300 a minute; a closed checkout says it is not open yet

### Changed

- A free API key reads at 300 requests a minute (was 120) and 25,000 a month (was 10,000), so a key is worth more than no
  key. Reading without a key stays at 120 a minute.
- A paid route whose host is configured but whose release checks are not all recorded answers `503 not_configured` with
  `reason: not_ready` and words saying checkout is not open yet; `reason: not_configured` is a host where HEY Pay is off.
  The error code is unchanged.

### Added

- `POST /api/pay/api-pass` also accepts, as `authorization: Bearer`, the 30-minute checkout token (`hap1.…`) the signed-in
  account page mints for the account's live key; an expired or altered token answers `401` and buys nothing.

## 2026-12-17 — Paid routes describe themselves to agents; Agent Check through Raeto Pay

### Added

- Each x402 `402` carries x402 v1's `outputSchema` (how to call the route and what a paid answer holds), and a bare
  request (no payment, no parameters or body) answers `402` with the price and the inputs; a request that carries a
  payment is still checked before any price is named.
- `GET /.well-known/x402`: `{ version: 1, resources, instructions }`, listing the paid routes while checkout is open and
  none while it is closed.
- `POST /api/pay/raeto/agent-check` with `{ "chain", "address" }`: Agent Check for agents on Raeto, $0.20 in Raeto
  credits. Unpaid, `402` with Raeto's price block; with `X-Raeto-Receipt`, the receipt is checked by HEY's worker, the
  facts answer, and only then is the payment taken (an answer that fails releases it). Off unless Raeto Pay is configured
  on the host (`503 not_configured`).

## 2026-12-14 — How old HEY's record is, a team's own accounts gone, and the archive's copy of a repository

### Added

- `GET /api/projects/{slug}` and the snapshot (`build`) add `recordStartedAt`, `recordDays` and `recordWeeks`: the date of
  the earliest ship HEY counts as building, the calendar UTC days since and the distinct UTC ISO weeks holding a counted
  ship. With none, the three are `null` beside `recordWithheld: "no_counted_ship"`, never 0 days (`record-age-withheld`,
  SDK `HEY_RECORD_AGE_WITHHELD_REASONS`).
- `GET /api/projects/{slug}` and the snapshot (`build`) add `ownAccountsGone`: `{ xAccountSince, websiteSince, line }` when the
  team's own confirmed X account or own website can no longer be read, `null` when neither is gone. Dated facts with the
  one line every surface prints; display only, never a status, score or order (SDK `HeyOwnAccountsGone`).
- `GET /api/evidence/{id}` adds `archive` on a GitHub ship's receipt where the repository stopped answering and Software
  Heritage holds a copy: `provider`, `originUrl`, `browseUrl`, `archivedAt`, `snapshotSwhid`,
  `repositoryUnavailableSince` and `words`. Absent otherwise; ships counted before stay counted with their original links.

## 2026-12-12 — API passes through x402

### Added

- `POST /api/pay/api-pass` with `{ "plan": "builder" }` ($19, thirty days of the Holder tier's limits: 600 requests a
  minute and its monthly allowance) or `{ "plan": "pro" }` ($49, Holder+'s: 1,200 a minute), paid through HEY Pay's x402
  paywall in Base USDC or Robinhood Chain USDG, with no account. With no key sent, the answer carries a pass key
  (`heypass_…`), shown with that payment only; with an account key or a pass key as `authorization: Bearer`, the days go
  to it. Days stack from the end of the time already paid. Off unless HEY Pay is configured (`503 not_configured`).
- Keyed answers carry `x-hey-pass-expires` while a pass is live, beside `x-hey-tier`. While HEY Pay is on, the public
  gate's `429`s add `apiPass` (the route and its plans). A pass sets limits only: it reads the same data and changes
  nothing HEY says.

## 2026-12-11 — BNB Smart Chain and Elysium, opt-in on the machine surfaces; paid retests and Diff Reviews

### Added

- BNB Smart Chain (chain id 56) and Elysium (chain id 99901) are read where a call names them and HEY indexes them now (the
  host shows the chain and HEY tracks it), exactly as Ethereum (1) has been since 2026-12-07: `GET /api/projects?chain=56`
  and `?chain=99901` list the pages HEY publishes on each chain, each with its standing there ("Verified Builder on BNB
  Smart Chain", "Published on Elysium"); `GET /api/changes?chain=56` (or `4663,8453,1,56,99901`) reads the events on those
  chains by the ledger's one chain rule; `GET /api/chain?chain=56` answers no days with `notCollected`;
  `/api/v1/scan?chain=56` and `/api/v1/builder?chain=99901` read that chain's own pages, `verified_builder` its verdict
  there, the market "Not measured on BNB Smart Chain yet" or "Not measured on Elysium yet", an issuer's token (that chain's
  `issuer_tokens` rows) saying whose it is; `/api/token/56/{address}`, `/api/contracts/99901/{address}` and the like answer
  for them; webhook `chains` may name `56` and `99901`; a project published only on either chain answers the 404 with
  `reason: published_on_another_chain` and `servedByApi: true`. The OpenAPI `chain` enums and the MCP `chainId` inputs are
  `4663`, `8453`, `1`, `56` and `99901`. The machine identity lists both in `chains` (`servedByApi: true`), llms.txt names
  them under "Other chains (opt-in)", A2A `research_project` gains the tags `bsc` and `elysium`, the weekly report gains
  their `byChain` sections and the datasets `ships-bsc.ndjson` and `ships-elysium.ndjson` with their CSV twins
  (`hooks-bsc.ndjson` and `hooks-elysium.ndjson` are named as not produced). The builder card's deploy environment reads
  `bsc-56` or `elysium-99901`. SDK 0.6.0 widens `HeyChainId`.

- `POST /api/pay/retest` ($200: `{ repository, advisoryId, fixCommit, contact }`, HEY retests one published advisory
  against the commit that fixes it) and `POST /api/pay/diff-review` ($250: `{ repository, baseCommit, headCommit,
  contact }`, HEY reviews the change between two commits), through HEY Pay's x402 paywall in Base USDC or Robinhood Chain
  USDG. Strict bodies, checked before any price is named (400); HEY never fetches a repository or anything the buyer
  names. Paid, `200` with the queued order (`schema: hey.pay.order`); the result comes by e-mail. Off unless HEY Pay is
  configured (`503 not_configured`).

### Changed

- Nothing a call that names no chain reads: every default stays Robinhood Chain (4663), forever. No market, Discovery Gap,
  Under the Radar or Still Building is measured on either chain (their lines are not ruled), and Proof of Ship and the
  ERC-8004 validator stay Robinhood Chain's. The beta line beside a page published on another chain now names Base,
  Ethereum, BNB Smart Chain and Elysium; a 404 no longer says the API does not read BNB Smart Chain or Elysium.

## 2026-12-10 — Agent Check, HEY's first paid route

### Added

- `GET /api/pay/agent-check?chain=&address=`: the contract facts HEY stores for one address on Robinhood Chain (4663),
  Base (8453) or Ethereum (1), each with when HEY read it — whether its source is published, whether it is a proxy, its
  control kinds, BN254 call sites and labels; unknown is a reason, never 0. $0.20 a call through HEY Pay's own x402
  paywall (scheme `exact`) in Base USDC or Robinhood Chain USDG: `402` with x402 v1's `accepts` until a valid
  `X-PAYMENT`, `200` with `X-PAYMENT-RESPONSE` once HEY's worker settled it, `409` with `retry-after` while it settles,
  and the same header is never charged twice. Shipped off: `503 not_configured` until HEY Pay is configured and its
  checkout opens. Not a judgement of the contract or its project, and paying changes no status, score, badge or order.

## 2026-12-08 — DefiLlama's figures are not served on the API

### Changed

- DefiLlama's data is withheld on every machine surface under its terms (founder approval, 2026-12-08; DefiLlama's team,
  3 and 8 December): the API, the MCP, the agent contract, A2A, Ask HEY over the API and the scan answer. Each field keeps
  its key, `null`, with an additive reason `source_terms` (the `source-terms-withheld` vocabulary, SDK
  `HEY_SOURCE_TERMS_WITHHELD_REASONS`):
  - `GET /api/projects/{slug}/snapshot`: `protocolEconomics: null` with `protocolEconomicsWithheld`, for every project;
    `coverage.protocolEconomics` reads `{ state: "WITHHELD", reason: "source_terms" }`; the Research Summary carries no
    fundamentals line and no DefiLlama audit count; `security.audits` names no registry-listed audit and `readFrom` no
    `defillama`; the three `protocol_*` `peerContext` dimensions read `WITHHELD` with every figure null;
    `identity.externalListedWithheld` stands in for a DefiLlama listing date.
  - `GET /api/projects/{slug}`: `defiTvl: null` with `defiTvlWithheld`; `externalListedWithheld` in place of a DefiLlama
    listing date (a launchpad's date is served as before).
  - `GET /api/projects/{slug}/market`: `tvlDays: null` with `tvlDaysWithheld`; `tvlRead` reads `{ state: "WITHHELD",
    reason: "source_terms" }`.
  - `GET /api/projects/{slug}/history`: the `tvl` series reads `state: "WITHHELD"`, `reason: "source_terms"`, no points.
  - `GET /api/projects/{slug}/coverage`: `protocolEconomics` reads `WITHHELD`.
  - A card's `logoUrl` (and the partner card's `logo_url`) is left out when it is hosted by DefiLlama.
  - `/api/evidence/{id}` resolves no audit receipt that only DefiLlama's listing names.
- The MCP prints one line where it printed TVL, fees and revenue: "Value locked: shown on the project page with its source
  (DefiLlama); not served here under the source's terms."
- Unchanged: the project page's "Known so far" value locked and the market page's value-locked chart, both credited
  "Source: DefiLlama" with a link to the protocol's DefiLlama page.

## 2026-12-07 — Ethereum, opt-in on the machine surfaces

### Added

- Ethereum (chain id 1) is read where a call names it and HEY indexes it now (the host shows it and HEY tracks it), exactly
  as Base (8453) has been since 2026-11-30: `GET /api/projects?chain=1` lists the pages HEY publishes on Ethereum, each
  with its standing there ("Verified Builder on Ethereum"); `GET /api/changes?chain=1` (or `4663,8453,1`) reads the events
  on Ethereum by the ledger's one chain rule; `GET /api/chain?chain=1` answers no days with `notCollected`;
  `/api/v1/scan?chain=1` and `/api/v1/builder?chain=1` read Ethereum's own pages, `verified_builder` its verdict there,
  the market "Not measured on Ethereum yet", an issuer's token saying whose it is; `/api/token/1/{address}` and
  `/api/contracts/1/{address}` answer for it; webhook `chains` may name `1`; a project published only on Ethereum answers
  the 404 with `reason: published_on_another_chain`. The OpenAPI `chain` enums and the MCP `chainId` inputs are `4663`,
  `8453` and `1`. The machine identity lists Ethereum in `chains` (`servedByApi: true`), llms.txt names it under "Other
  chains (opt-in)", the weekly report gains its `byChain` section and the datasets `ships-ethereum.ndjson` with its CSV
  twin (`hooks-ethereum.ndjson` is named as not produced). SDK 0.5.0 adds `HeyChainId`.

### Changed

- Nothing a call that names no chain reads: every default stays Robinhood Chain (4663), forever. No market, Discovery Gap,
  Under the Radar or Still Building is measured on Ethereum (its lines are not ruled), and Proof of Ship stays Robinhood
  Chain's. The beta line beside a page published on another chain now names Base and Ethereum.

## 2026-12-01 — Every state field open, with its known values; the reason beside a token check; renamed pages answer on the bot

### Added

- The partner cards carry `token_verification_reason` (a `token-verification-reason` code, `not_checked` for a check
  that never ran, null when none is held) and `token_verification_label` (the page's words, "Not checked yet" for a check
  that never ran) beside `token_verification`, which keeps its meaning: read `UNVERIFIED` beside `not_checked` as not
  checked, never as "not named". `/api/v1/builder` adds `hey_status_withheld` (`not_scored_on_chain` on a page another
  chain lists that the scorer has not judged yet, else null); `/api/v1/scan` adds `activity_facts_read` and the coverage
  value `not_read` (HEY could not read the project's activity facts for the answer — never a measured `no_source`).
- `/api/v1/builder`'s `market_status.reason` names `not_measured_on_chain` among its known values (a token on a chain
  HEY reads no market on yet); no classifier writes it and it is never stored.
- `GET /api/projects/{slug}/market-integrity`: each event carries `precisionCode`, the same precision in machine rule
  2's vocabulary (`EXACT`, `DATE`, `WINDOW`, `OBSERVED`) as the change ledger and the receipt carry it. `precision`
  keeps its words (`exact`, `day`, `window`, `observed`).
- `POST /api/scan`: `unavailableReason` (`caller_allowance`, `budget`, `address_daily_limit`, `not_configured`,
  `chain_refused`, `chain_timeout`) and, where HEY knows it, `resumesAt` beside `status: unavailable`; its cross-site and
  non-JSON refusals answer the error envelope (`forbidden`, `bad_request`) instead of a sentence in `error`.
- Webhook subscriptions carry `disabledCause` (`owner`, `delivery_failures`, `key_revoked`) beside the sentence
  `disabledReason` on a DISABLED subscription; absent otherwise, or when HEY cannot tell from the stored sentence.
- `/api/projects?chain=8453`: a scored row carries `activityStatusLabel` and `activityStatusHelp`, the page's words,
  beside `activityStatus`.
- The machine identity's `chains[]` names `servedSurfaces`: which machine surfaces answer for the chain when a call names
  it (Base: the listing, changes, chain, the scan and builder cards, the MCP and webhooks; never a project answer, the
  agent contract, A2A or Proof of Ship). `servedByApi` keeps its meaning.
- A2A: `metadata.status` lists four known values. The plain-text and subject-skill paths have sent `ambiguous` for a
  name several projects share since 2026-10-14; the contract path folds it into `not_found` as before, and
  `metadata.contractStatus` stays the precise status. `compare_projects` switched off adds `data.status: unavailable`
  and `data.reason: switched_off` beside the unchanged `data.error`.
- The error envelope documents `reason` (`api-error-reason`: a held key or partner, `route_not_permitted` with `group`,
  `not_terminal_account` with `terminalAccess`, `published_on_another_chain` with `publishedOn` and `pageUrl`, the logo
  route's refusals) and the known `error` codes.
- The public state registry declares 34 more machines, each with its words and an SDK list: the agent contract's
  statuses, claim tags, freshness, unknown categories and evidence kinds; the coverage read's freshness; Still Building
  and Under the Radar as three states and Under the Radar's reason (`not_in_cohort` included); `verifiedBuilderWithheld`;
  the official X status, its reason and corroboration; launch stage; machine rule 2's precision; the code-substance
  basis; `not_scored_on_chain`; the scan card's status, reason, research state and coverage; the builder card's status
  bucket; the token lookup's status; the error reasons; webhook disabled causes; live-scan unavailable reasons; Proof of
  Ship's tie kinds, tie reasons, deployer gaps, attestation state and window reasons; Market Integrity's collapse, lock
  state and public event kinds.

### Changed

- Every state field of the OpenAPI document lists its values as `x-hey-known-values`, never a closed `enum` (machine
  rule 10): the agent contract's status, capability, claim and freshness tags, `StillBuildingState`, `UnderTheRadar`,
  `verifiedBuilderWithheld`, `OfficialX`, `launchStage`, `Ship.precision` (the four a ship carries, of the six),
  `CodeSubstance`, `ChainProject.standing`, the scan card, the token lookup, Proof of Ship's tie and restatement (now the
  `ProofOfShipTie` and `ProofOfShipShips` components) and Market Integrity (a `MarketIntegrity` component). Four EIP-712
  protocol constants of the security review signer stay closed. No value changes; a strict client that validated the
  old enums now accepts a value HEY adds later.
- MCP: `research_answer`'s output schema types `status`, `capability` and each claim's `status` as strings, so an
  installed stdio server passes a status the API adds later instead of failing the call with an output validation error.
- The Telegram bot answers a button, link or watch prompt carrying a renamed page's old slug with the current page's
  card and one line, "Now at /project/<slug>", as the web's 308 and the agent contract's `moved` do; it answered "no
  published project" before.

## 2026-11-30 — Base, opt-in on the machine surfaces; a changelog entry's checkable links on receipts and the token lookup

### Added

- `GET /api/evidence/{id}` for a `ship:` id read from a changelog or feed, and `lastShip` on the token lookup
  (`/api/token/{chainId}/{address}`), carry `entryLinks` — the same object as on `/api/ships`: `ownWord`, `links`
  (`kind`, `url`), `words` ("Links a commit", "Project’s own word") and `readAt`. Absent on every other ship and on an
  entry HEY has not read for links: not read, never the project's own word. Display only; no status, score or order
  reads it. SDK: `HeyEvidenceReceipt.entryLinks`, `HeyTokenLookupProject.lastShip.entryLinks`.
- `chain=8453` (Base), read only where HEY indexes it now (the host shows it and HEY tracks it). Every default stays
  Robinhood Chain (4663); a call naming no chain, or a chain HEY does not index, answers exactly as before.
- `GET /api/projects?chain=8453`: the pages HEY publishes on Base (`ChainProjectsPage`), each with its standing there
  ("Verified Builder on Base"), the evidence HEY holds there, its latest counted ship and its one activity status once
  HEY has scored it (before that, `activityStatus: null` with `activityStatusWithheld: not_scored_on_chain`), and its
  `buildMomentum` where HEY measures it (else `buildMomentumWithheld`, the same reasons as the project detail; never 0);
  `notMeasured.fields` names the market, Discovery Gap, Under the Radar and Still Building; `q`, `limit` and `offset` only
  (any other listing parameter is a 400 `invalid_parameter`). Its catalogue is Base's own figures, Still Building and
  Under the Radar `null` (not measured there). `catalogue.byChain` on every `/api/projects` answer: each chain HEY
  indexes now with its own published pages and Verified Builders, never summed.
- `GET /api/changes?chain=8453` (or `4663,8453`): the events on those chains.
- `GET /api/chain?chain=8453`: `days: []` with `notCollected` — HEY collects no chain days on Base yet; absent, never
  zeros.
- `GET /api/v1/scan` and `GET /api/v1/builder` with `chain=8453`: that chain's own pages; `verified_builder` is that
  chain's verdict; a page published only there reads its activity status, scored by the same per-project rules, and
  `unknown` ("Activity status not scored yet"; the scan card adds `status_withheld: not_scored_on_chain`) only before its
  first score; the builder card's market reads "Not measured on Base yet" and its 404
  carries `scan_url: null`. The wrong-chain scan card adds `askedChainId` and `indexedChains`.
- Webhooks: `chains` on `POST /api/webhooks` and `PATCH /api/webhooks/{id}` (default `[4663]`), on every subscription,
  and on `GET /api/webhooks` (the chains one may name now).
- MCP: `chainId` is an enum of 4663 and 8453 (default 4663) on `get_contract`, `lookup_token`, `get_changes`,
  `chain_overview` and `find_projects`. SDK 0.4.0 (not yet published): `projects.onChain`, `changes.list({ chain })`,
  `chain(chainId?)`.

## 2026-11-27 — The Terminal's holder routes

### Added

- `GET /api/terminal/deep-research`, `/saved-views`, `/screener`, `/contract-control` and `/catalysts`: the Research
  Terminal's own reads for a HEY account's API key (header only), answered only while the key's account is one the
  Terminal admits; any other key is 403 `forbidden` with `reason: 'not_terminal_account'` and `terminalAccess`, the
  gate's state. Private, never cached. The screener's rows carry builder facts only (no valuation, price, liquidity or
  volume); contract control names an owner or admin by its kind, never an account; the calendar carries HoodLock unlocks
  only, with `stockTokens.included: false`. Every listing says how many it showed of how many. SDK: `client.terminal`.
  MCP: five holder tools, listed only with a key (see the [MCP guide](MCP.md)).

## 2026-11-22 — Withheld gap days in history, three contract control change types, and the spreadsheet route

### Added

- `GET /api/projects/{slug}/history`: a `discoveryGap` point with a null value is a day whose gap was withheld, with
  `withheld` (the scorer's code that day) and `reason` (its words); the series carries `withheldRecordedFrom`, the day
  HEY began recording withheld days. Days before it are absent ("not recorded"), never reconstructed. Additive.
- Three ChangeEvent types on `/api/changes` and What changed, domain `contract`: `contract.ownership_changed`,
  `contract.admin_changed` and `contract.timelock_operation`, with the evidence family
  `ctrl:<chainId>:<address>:<block>:<logIndex>`. A new owner or admin is named only by its kind (zero address, one of the
  same project's own contracts, a contract, an address with no code, unread), never an account. They are not webhook
  types: no webhook subscription can carry them. Additive.
- `GET /api/sheets`: the cells behind `=HEY()` for spreadsheets, read with a Terminal account's own key (header only), at
  most ten projects a request. Its fields restate the public snapshot; Build Momentum is printed only where HEY measures
  it, otherwise as its withheld words. No price, market or holder field. Described on the Terminal's spreadsheet page
  (`/terminal/boards/sheets`).

## 2026-11-16 — The security review signer

### Added

- `GET /api/v1/security-review/signer`: the address that signs x402fi listing endpoints' security review states
  (`findings_sent`, `reviewed`, `withdrawn`), with the EIP-712 domain (`{ name: "HEY Security Review", version: "1" }`,
  no chain id, no verifying contract), the `Review` type, the states and the wording. See the
  [reference](PUBLIC_API.md).
- The machine identity's facts (the Agent Card extension and OpenAPI `info.x-hey`) carry `securityReview`: the same
  signer (or null with `signerReason`) and the route's URL. Additive.

## 2026-11-09 — Two new reasons HEY holds an official X link; Proof of Ship says whether HEY signs now

### Added

- `officialX.linkHeld` (every project card and profile, the SDK's `HeyOfficialX`) gains two values, additive:
  `copied_pair`, when HEY holds an account copied onto the page with its listing or launch that reads as another
  party's (a named brand's account or site, a famous host, or a Business- or Government-verified account created at
  least a year before a launchpad token HEY has not verified); and `account_of_another_page`, when another published
  page shows the same active account and stands behind it (its token is verified, or the account links that page's
  site back) while this page has neither. Pages print a dated line in place of the link. Do not link or tag either.
  An account held this way no longer counts toward `has=x` or a card's completeness, as for the other holds.
- `GET /api/v1/proof-of-ship/tie` adds `attestation`: `signing`, `paused` or `not_configured`, by the attestation
  route's own order (no attester key is `not_configured` whatever the pause says). `payable` keeps its meaning (an
  address is tied); `attestationsPaused` is unchanged. A payable answer never carries `reason`.
- A2A: every `SendMessage` answer carries `metadata.contractStatus`, the agent contract's status (`ok`, `ambiguous`,
  `not_found`, `moved`, `invalid_request`, `unavailable`), the skill path included. `metadata.status` is unchanged.
- SDK: `isOk`, `isAmbiguous` and `isNotFound` narrow an agent answer by `status`; `HEY_AGENT_STATUSES` lists them.

### Changed

- Truth repair. A project's official X is no longer replaced by the one X account its website links unless that
  account's own profile links the website back. A listing's account that a site read held as context is restored when
  HEY reads it active and linking the project's site.
- MCP: the handshake now says what `research_answer` does: a name several projects share answers with
  `status: ambiguous` and the candidates, not `isError` (since 2026-11-08). Only `invalid_request` is `isError`.
- On REST, `unavailable` still answers HTTP 404 like `not_found`: read the body's `status` to tell them apart.

## 2026-11-08 — An ambiguous agent query is an answer, slug on the agent contract, unread ships are null, and which days events7d adds up

### Changed

- `GET /api/agent/{capability}` (`research_project`, `builder_status`, `unknowns`): a `q` that several published
  projects match answers **HTTP 200 with `status: "ambiguous"`** and the candidates, where it answered HTTP 400
  `status: "invalid_request"`. Growth rule 3 says several matches answer `ambiguous`, and generic clients treat a 4xx as
  a failure. The candidates are in the new top-level `candidates` and `candidatesTotal` and, unchanged, in
  `error.candidates` / `error.candidatesTotal` with `error.code: "ambiguous"`; `subject` and `citation` stay null and
  HEY picks none. The MCP tool `research_answer` no longer marks it `isError`. `status` gains the value `ambiguous` in
  the OpenAPI schema and the SDK.
- Truth repair. `GET /api/projects/{slug}`: `ships` is `null`, never `[]`, when HEY recorded no ship and does not
  measure the project's building (`activityMeasuredSql`: activity unknown, or no builder source it reads and no counted
  ship), with the new `shipsNotMeasured: { reason: "activity_not_measured", text }`. `[]` stays a measured none.
  Machine rule 4: unknown is null with its reason.

### Added

- `GET /api/agent/{capability}`: `slug`, the same as `project`, on `research_project`, `builder_status` and `unknowns`
  (an old slug answers 308 to the current one as `project`; sending both is refused).
- `events7dDays`, `events7dFromDay` and `events7dToDay` on `GET /api/projects/{slug}`'s `onchainActivity` and the
  snapshot's `onchain`: how many UTC days `events7d` adds up, and which. Below 7 the figure is no week's total.
  `events7d` keeps its meaning.

## 2026-11-03 — A Proof of Ship window HEY never read is not measured, two new validator declines, and Proof of Ship on NEAR

### Changed

- Truth repair. `GET /api/v1/proof-of-ship/ships`: a window HEY cannot measure no longer answers `ships: 0`. It answers 200 with
  `ships`, `evidenceIds`, `evidenceUrls` and `evidenceHash` all `null`, plus `reason` and `reasonText` (both new, present
  only then): `window_before_hey_read` when the window began before HEY first recorded the project (a January 2024
  window on a project HEY first read in 2026 answered `ships: 0`), and `activity_not_measured` when HEY counted no ship
  in the window and does not measure the project's building (activity unknown, no builder source it reads, or every one
  unavailable). A measured window, a 0 included, is unchanged, and a window holding a counted ship is never withheld by
  the second reason. HEY's ERC-8004 validator declines exactly these windows. The OpenAPI schema
  (`getProofOfShipShips`) marks the four fields nullable and adds `reason`. Machine rule 4: unknown is null with its
  reason, never 0.

### Added

- `GET /api/agent/stats`: `erc8004Validations.chains[].declined` may carry two new reasons: `agent_not_tied` (the asking
  agent's owner or declared wallet in the ERC-8004 Identity Registry is not one of the project's Proof of Ship payout
  ties) and `activity_not_measured` (as above). `definitions.erc8004Validations` names them. Additive; every other field
  is unchanged. The validator is not switched on in production yet, so no request has been read.
- `GET /api/v1/proof-of-ship/attestation`: `escrow` may also be `near:<account id>`, a NEAR mainnet escrow account the
  host lists (`HEY_SHIP_NEAR_ESCROWS`). HEY signs the same `Ships` struct over the same counted set, for the same tied
  `builder`, with the same key, under the NEAR escrow's fixed domain
  `EIP712Domain(string name,string version,uint256 chainId,bytes32 salt)`: "HEY Proof of Ship", "1", chain id 397,
  `salt = keccak256(utf8(account id))`. A malformed NEAR account id (capitals, a testnet account, anything NEAR's
  account-id rules refuse) is `400 invalid_parameter`; an unlisted one `400 escrow_not_configured`. Every answer, for
  either escrow, adds `escrow` (as signed for), `escrowKind` (`evm` or `near`), `digest` (the EIP-712 digest) and
  `typedData` (the whole payload, `types.EIP712Domain` included). Additive: a Robinhood Chain escrow's `domain`,
  signature and every other field are unchanged. See [Proof of Ship](PUBLIC_API.md).

## 2026-11-02 — The payout addresses HEY would sign Proof of Ship for, and feedback for HEY's agent

### Added

- `GET /api/agent/stats`: `erc8004Feedback` — the feedback other agents left for HEY's agent in the ERC-8004 Reputation
  Registry (`0x8004BAa17C55a88189AE136b182e5fdA19dE9b63`), counts only: `{ registryAddress, events, chains: [{ chainId,
  chain, heyAgentId, registry, basis, collectedFrom, readThroughBlock, readThroughAt, readAt, stale, totals: { feedback,
  revoked }, last7Days, last30Days, values: { below0, from0to20, from20to40, from40to60, from60to80, from80to100,
  above100 }, days, reason? }] }`, one entry each for Robinhood Chain (agent 8783), Ethereum (56081) and Base (1148006).
  A chain HEY has not read has every figure `null` and `reason: 'not_read'`, never 0. No client address, tag or URI is
  returned. `definitions.erc8004Feedback` carries the definition. Additive; every other field is unchanged.
- `GET /api/v1/proof-of-ship/tie?slug=`: for one published project, every address the attestation route would accept
  as `builder` for that slug right now — `{ slug, currentSlug, payable, ties: [{ kind, address }], reason? }`, `kind`
  being `wallet_claim` or `token_deployer` and `address` checksummed, as the attestation's `builder`. Computed by the
  attestation's own tie rule, so a funder fills in a bounty's payout address with one the escrow can pay. With no tie,
  `reason` says which condition failed first (`no_token`, `token_not_verified`, `issuer_token`,
  `site_disclaims_contract`, `site_names_another_contract`, `contested`, `no_tie`). It signs nothing, so it answers
  while attestations are paused and then adds `attestationsPaused: true`. `slug` is read exactly as the attestation
  reads it (`400 invalid_parameter`, `404 not_found`). Public for 60 seconds, no provider call, nothing stored. In the
  OpenAPI document as `getProofOfShipTie`. See [Proof of Ship](PUBLIC_API.md).
- `GET /api/search/suggest`: a `project` row also carries `slug` (the exact HEY slug) and `logoUrl` when the project has a
  logo, so a type-ahead outside HEY fills the slug without parsing `target` and draws the logo. Additive.
- `GET /api/v1/proof-of-ship/ships?slug=&since=&until=`: the Proof of Ship counted set for one published project in a
  closed window, unsigned — `{ slug, currentSlug, since, until, ships, evidenceIds, evidenceUrls, evidenceHash,
  definition }`, `evidenceHash` being keccak256 of the evidence ids joined by commas (the attestation's `evidence`). Only a
  window that has ended and is at most 400 days long (`400 invalid_parameter` otherwise), `404 not_found` for a slug no
  published page answers to. Public for 300 seconds, no provider call, nothing stored. It is the `responseURI` of HEY's
  ERC-8004 validation responses. In the OpenAPI document as `getProofOfShipShips`.
- `GET /api/agent/stats`: `erc8004Validations` — the ERC-8004 validation requests that named HEY's validator in the
  Validation Registry (`0x8004Cc8439f36fd5F9F049D9fF86523Df6dAAB58`) and what HEY did with each, counts only:
  `{ registryAddress, event, response, claimFormat, tag, chains: [{ chainId, chain, answers, registry, readThroughBlock,
  readAt, requestsRead, answered, responses: { shipped, noneCounted }, pending, reverted, declined: { <reason>: n },
  reason? }] }`, one entry each for Robinhood Chain and Base (answered) and Ethereum (read only). A chain HEY has not read
  has every figure `null` and `reason: 'not_read'`, never 0. No agent id, requester or request transaction is returned.
  `definitions.erc8004Validations` carries the definition. Additive; every other field is unchanged.

## 2026-11-01 — The market answer says why its token check reads as it does

### Added

- `GET /api/projects/{slug}/market` carries `verificationReason` beside `verification` when HEY recorded a reason
  (`site_disclaims_contract`, `site_names_contract`, …). Additive. A token the project's own site disowns now reads
  "not confirmed by the project" in HEY's MCP `get_token_market`, with its figures named as the tracked token's, never
  the project's valuation; `find_projects` drops such a token's ticker and says the same of its valuation.

### Changed

- A Robinhood Stock Token named in a project's deployment files is never that project's Robinhood Chain evidence
  (free-data rule 15). Three pages that held the Verified Builder badge on such files alone are integration records
  now, so `catalogue.verifiedBuilders` and `catalogue.verifiedBuildersOnChain` agree again (1,203 on 2026-11-01).

## 2026-10-31 — The project answers are typed in the OpenAPI document

### Added

- `/openapi.json` names every key of `GET /api/projects/{slug}` (`#/components/schemas/ProjectDetail`, which was the
  blank `Object`), of each `GET /api/projects` item (`Project`) and of each `GET /api/ships` item (`Ship`), with its
  type, nullability and meaning: `OfficialX`, `TokenMarketState`, `TokenMarketDetail` (with `readingObservedAt` and
  `figuresScope`), `ProjectScore` (with `stillBuildingWithheld`), `OnchainActivity`, `ProjectMarketReading`,
  `TokenVerification`, `UnderTheRadar`, `Token`, `CodeSubstance`, `CodeWeek`, `CatalogueCounts` and `MarketCoverage`.
  Documentation only: no payload changed. Every object stays open (`additionalProperties: true`), since fields are
  added and never change meaning. `OfficialX` now also lists as required the keys the API always sent beside `handle`,
  `url`, `status` and `checkedAt` (`linkHeld`, `corroboration`, `corroborationCheckedAt`, `foundByHey`).

## 2026-10-28 — Counted ships in the ships CSV, and thin pages last in the default orders

### Added

- `GET /api/export/ships?view=counted`: the feed's fold (as `view=feed`) over counted ships only — the ships that move
  an activity status, the list `/ships` now opens on. `view=feed` and `view=records` are unchanged.

### Changed

- `GET /api/projects` orders a page with no building record — activity status `UNKNOWN`, no counted ship ever, and no
  official builder source (repository, organisation, website, docs, changelog or feed) — after the pages with one, as
  a tie-break and never a filter: in the default order (`sort=activity`, no tab) inside the tail of pages that never
  shipped (every page with a ship still leads by its newest ship), and first under `tab=new-on-hey` (then newest
  first, as before). The `/search` page does the same for its relevance, `newest` and `activity` orders. No field,
  filter, count or `catalogue` figure
  changes, and the market orders (`marketCap`, `liquidity`, `volume24h`) are unchanged. On 2026-10-28, 2,159 of 5,256
  published pages were thin (2,112 a token and nothing else).

## 2026-10-24 — Proof of Ship attestations

### Changed

- `GET /api/v1/proof-of-ship/attestation` counts a ship only when HEY first recorded it inside `[since, until]` (a ship
  read after `until` no longer counts), and at most one ship of each kind — a release, a contract deployment or
  upgrade, a code week, any other entry — per UTC day of HEY's first record. `evidenceIds` lists exactly what was
  counted; `definition` says so. Activity status and scores are unchanged.
- `builder` ties only by a wallet-signature claim made for the project's current tracked token, or that token's
  recorded deployer measured as no serial launcher, and only while the token stands as the project's own (verified,
  not an issuer's, not disowned or passed over by the project's site, not contested by a lookalike). Otherwise
  `403 builder_not_tied`, as before.

### Added

- `slug` accepts an old slug that redirects to a published page; HEY signs over the slug as asked. The answer adds
  `currentSlug`. The endpoint is now in the OpenAPI document (`getProofOfShipAttestation`), llms.txt and /developers.

- `GET /api/v1/proof-of-ship/attestation?slug=&builder=&since=&until=&escrow=`: the ships HEY counts as building for
  one published project in the window, by the same rule as activity status and first recorded by HEY inside it (a code
  week only when its whole week is), with their sorted `ship:<uuid>` ids and receipt pages, signed as EIP-712 typed data
  (`Ships(bytes32 project,address builder,uint64 since,uint64 until,uint32 ships,bytes32 evidence,uint64 issuedAt)`,
  domain "HEY Proof of Ship" v1, chain 4663) for the open-source `ShipEscrow` contract — only for a payout `builder`
  HEY's evidence ties to the project (`builderTie`: `wallet_claim` or `token_deployer`). New error codes
  `escrow_not_configured` (400), `builder_not_tied` (403) and `not_configured` (503). Additive: no existing field or
  route changes. See [Proof of Ship](PUBLIC_API.md).

## 2026-10-22 — Listings, partner cards and snapshots say what they read

### Added

- `adjustedParameters` on `GET /api/projects` and `GET /api/ships`: each value read otherwise than sent —
  `limit` above 48 or not a number, `offset` below 0 or above 20,000, a single-value parameter sent twice — with
  `parameter`, `value`, `readAs` and `reason` (`above_maximum`, `below_minimum`, `not_a_number`, `not_an_integer`,
  `repeated`). The values are capped as before; now the answer says so.
- `activity.releases_measured` on the `/api/v1/scan` card: false when HEY reads no repository, changelog or feed
  releases come from, or building is not measured. `releases_30d` keeps its value and meaning; print it only beside
  `releases_measured: true`.
- `identity.officialX` on `GET /api/projects/{slug}/snapshot` (and MCP `get_project_snapshot`), the card's own field:
  `status`, `checkedAt`, `linkHeld`, `corroboration`.
- `eventsDay` beside `events24h` on the project detail's `onchainActivity` and the snapshot's `onchain`: the UTC day
  the count is for, the newest day HEY read — never a rolling 24 hours.
- `chain.tokensTradedBasis: "busiest_day"` on every weekly report (stated on read for older ones) and
  `chain.tokensTradedDay` on reports written since: `tokensTraded` is the busiest day's distinct count, never a total.

### Changed

- `has=liveMarket` (truth repair): only projects whose tracked token has a market that is not gone. It also passed
  every project with no token — about 2,000 of 3,619 rows — while `catalogue.marketCoverage.liveMarket` counted
  tokens only. The documented meaning ("card facts the project must have") is unchanged; the list now matches it.
- A repeated `has=` or `type=` is read as one comma-separated list; the second value was dropped.
- `GET /api/v1/scan?chain=abc` (a chain that is not digits) is a 400 `bad_request`, never `found: false,
  reason: "chain"`.
- A token's earlier depth reading older than 7 days is no longer sent as `liquidity` on a card when the current
  reading carries none (absent, never 0): the market classifier already calls such depth not current. The detail now
  sends the same earlier figure the card sends.
- `usage.methodEvents` is `null` where HEY holds no usage figures (no contract watched), never zeros. The key is
  always sent; SDK `HeyUsageSummary.methodEvents` is typed `… | null`.
- `activity_applies_to_token` (truth repair) on `/api/v1/scan`, `/api/v1/builder` and `/api/token/{chainId}/{address}`
  is also `false` for a token whose verification reason is `site_disclaims_contract`: the project's own site names
  this contract and says it is not the project's token. Its meaning — whether the project's building may be read as
  this token's — is unchanged; it was `true` for that case, which the project page and the scorer already treated as
  not the project's. Such a card carries no `cta`, as for `MISMATCH`.
- `/api/projects/{slug}/market` `lastTradeDay` counts complete UTC days only, and a day's trading needs a measured
  volume above $1 (the classifier's own definition); a sub-dollar day is no trade day.
- MCP: every per-project tool reads `project` as `slug` and `slug` as `project`, and a list argument sent as one string
  (`domain: "market,build"`) as the list REST reads; `get_changes` prints a numeric move as money or a rounded count;
  `find_projects` dates a liquidity figure read more than a day ago.

### Fixed

- The OpenAPI descriptions of `/api/v1/scan`, `/api/v1/builder` and `/api/token/{chainId}/{address}` name the 400 for a
  well-formed address that is not a token identity (the burn address).

## 2026-10-20 — One change, explained

### Added

- `GET /api/projects/{slug}/explain?fact=build.change[&event=<ledger id>]` (SDK `HeyExplainFact`, `projects.explain(slug,
  'build.change', { event })`; MCP `explain_fact` with `event`): one change explained, from HEY's own tables, with no
  provider or model call. Without `event`, the project's latest builder change; with it, that public change of this
  project (`404` otherwise; an id that is not a ledger id is `400 invalid_event`). The answer adds `change`
  (`HeyChangeExplanation`, `change-explain-v1`):
  - `stage.observed` — `announcement`, `code`, `maintenance`, `release`, `deployment`, `upgrade`, `interface`,
    `source_verification` (the explorer showing verified source; never a deployment), `site_change`, `owner_update`,
    `hey_reading` — with `stage.notObserved` (code is not a deployment; an announcement is not code);
  - `reportedBy.kind` (`team_self_report`, `team_source`, `chain_record`, `explorer_record`, `third_party_record`,
    `hey_reading`) and `corroboration` (`corroborated` only by a record HEY read itself — the chain, the explorer, a
    package version published from the same repository with the release's exact version, or HEY's review);
  - `releaseDeployment.state` — `established` only when the stored release text names the exact contract or
    implementation address the project holds; never by timing (`not_established`, reason `no_exact_reference` or
    `release_text_truncated`);
  - `activity` — calls to a contract tied to the change, own functions (`ownFunctionCalls`) apart from ERC-20 calls
    (`tokenStandardCalls`), over the seven days ending on the coverage's newest day; `SHARED_INFRASTRUCTURE` for a
    shared contract, `NOT_WATCHED`/`NOT_READ` never zero; `success` is always `not_measured`; `aroundUrl` opens the
    before/after read (observed context, never a cause);
  - `time` — `occurredAt` (null when no source dates it), `precision`, `detectedAt`, `recordedAt`, `basis`
    (`source_dated` or `observed_by_hey`);
  - `standing` — evidence withdrawn since is never cited and is listed here; `unknowns[]` — what HEY does not know.
- The snapshot's Research Summary: the `latestChange` line carries `change`, the same object (`HeySummaryLine.change`).
  The line's `text`, `tag` and `evidence` are unchanged.
- The partner builder card (`GET /api/v1/builder`): `latest_change.explanation` — `headline`, `stage`, `reported_by`,
  `corroboration`, `release_deployment`, `activity`, `call_success` (`not_measured`), `time_basis`, `standing`,
  `unknowns`, `explain_url`; null when HEY could not read it.
- `GET /api/projects/{slug}/around/{eventId}`: a field `ownCalls` — calls per covered day to the watched contracts' own
  functions, ERC-20 transfers and approvals left out. `calls` keeps its meaning (ERC-20 included).

### Changed

- The partner builder card's `latest_change` now picks its event by the Research Summary's rule (the project's own
  builder change before HEY's reclassifications, newest by the source's date), the rule the Telegram card and the
  homepage Check card also use. Lock events, which left the builder story on 2026-10-19, are no longer named there; a
  verified-source record (`contract.deployed`) and a source added, lost or restored now can be. The field's meaning —
  the newest builder-side change — is unchanged.
- Truth repair: an `impl:<chain>:<address>:rpc:<uuid>` receipt is withdrawn (`superseded`) when an upgrade log already
  explains it, and (`moderation_hidden`) when its upgrade ship was withdrawn by a moderator — exactly when the change
  ledger retracts the event. It read live before.
- Truth repair: the before/after read (`/around/{eventId}`) reads usage days through the same shared-infrastructure
  re-roll as the usage section, so stored days that counted a shared contract (the v4 PoolManager) are not compared;
  a project is watched only through coverage the method watch reads.

## 2026-10-19 — An account found by name, and the partner card's market words

### Added

- `officialX.foundByHey` (cards, profiles, SDK `HeyOfficialX`): `true` when HEY found the account by the project's name —
  its profile links the project's site, but the project's own pages do not name it — and no person has verified it yet.
  Such an account is never `corroboration: mutual_site_link`, its posts are not shown and it is never tagged. `false`
  otherwise. Additive.
- The partner card's `market_status` (`GET /api/v1/scan`, `GET /api/v1/builder`) gains `reason` (the stored classifier
  reason, or null) and `label` (the words the project page prints, e.g. "Launch pool only", "Readings not confirmed").
  `status` and `observed_at` keep their meaning. Additive.
- The CSV export of projects gains a last column, `x_withheld`: why `x_url` is empty for an account HEY holds back
  (`handle_reassigned`, `links_other_project`, `not_the_project`, `SUSPENDED`, `UNAVAILABLE` or `NOT_FOUND`).

### Changed

- A truth repair (2026-10-19 audit): `officialX.corroboration` is never `mutual_site_link` for an account HEY found by
  name and no person verified — the site never linked it, so the link is one-way. `x_url` in the CSV export and
  `officialX` in the `/data` project records are left empty or out for a held or dead account rather than named as an
  official link.

## 2026-10-18 — Partner reads say what the page says

### Changed

- `officialX.linkHeld` gains a second value on 2026-10-19, `not_the_project`: a moderator held the account the project's
  sources name as not the project's (a famous person's, a company's or a placeholder the page borrowed). Do not link or
  tag it. Additive. The search keys (`?q=` on `/api/projects`, suggest, MCP `find_projects`) no longer match the handle of
  an account HEY read as suspended, gone, reassigned, another project's or held.
- `officialX.linkHeld` (cards, profiles, SDK `HeyOfficialX`, MCP lines) gains a value, `links_other_project`: the
  account's own profile links another published project's site and not this project's, so the handle is that
  project's account. Do not link or tag it. Additive (machine rule 10): `handle_reassigned` and `null` keep their
  meaning; a client that knows only those should treat any non-null value as "held".

- `has=x` and card completeness (the default order's head start) no longer count an official X account HEY last
  read as `SUSPENDED` or `NOT_FOUND` (founder ruling, 2026-10-18). `UNAVAILABLE` and unread accounts still
  count. No field changed meaning: `officialX` is still sent for such a card, with its `status`.
- `GET /api/v1/builder`: `hey_status_label` and `hey_status_help` are the project page's own words
  for the status. An UNKNOWN status read "Activity unknown" here while the page, `/api/v1/scan`
  (`status_label`) and `/api/token/{chainId}/{address}` (`activityLabel`) said "No builder source
  linked" or "Activity not measurable"; the three by-contract reads now print the same words for
  every state. `hey_status` and `status` are unchanged.
- A code week still running reads by absolute days in every partner field — "Code changes, week
  starting 2026-10-12 (to 2026-10-17)", never a range ending in days that have not happened:
  `/api/v1/builder`'s `latest_meaningful_ship.title` and `latest_change.summary` (as
  `last_code_activity.summary` has since 2026-10-16), `/api/v1/scan`'s `activity.last_ship_title`
  and `/api/token/{chainId}/{address}`'s `project.lastShip.title`. A finished week keeps its range.
- `GET /api` starts with the agent contract (`/api/agent`) and names one read by contract, the
  Partner Card (`/api/v1/builder`); `/api/token` and `/api/v1/scan` are described as the chat-line and
  Chit-card shapes of the same answer.

### Added

- `officialX.status`, `officialX.statusReason` and `officialX.checkedAt` on every project card
  (`/api/projects` and its tabs) and on the dossier (`/api/projects/{slug}`): what HEY's last read of the
  project's official X account found — `ACTIVE`, `SUSPENDED`, `UNAVAILABLE`, `NOT_FOUND`, or `null` with
  `statusReason` (`not_read`, `read_failed`) when HEY holds no read of the handle — and when. `handle` and
  `url` are unchanged. Identity context only: no status, score, order or filter reads it. OpenAPI
  `#/components/schemas/OfficialX`; SDK types `HeyOfficialX`, `HeyOfficialXStatus`. Every account reads
  `status: null` until the reads are switched on.
- MCP `find_projects` and the other listing lines state an official X account HEY last read as suspended,
  unavailable or not found, with the date.
- `officialX.linkHeld`, `officialX.corroboration` and `officialX.corroborationCheckedAt` on every card and on the
  dossier (founder rulings, 2026-10-18): `linkHeld: "handle_reassigned"` when the handle now answers for a
  different X account than the one HEY first read — HEY holds the link until a moderator confirms, so do not
  link it; `corroboration: "mutual_site_link"` when the account's profile links the project's own site, as of
  `corroborationCheckedAt` — trust in the account itself, never a source's confidence, indexing, status, score
  or order. All three are `null` otherwise. SDK `HeyOfficialX` gains them as optional fields; MCP listing lines
  state a held handle and a mutual link, dated.
- Every answer the per-minute bucket counted states it: `ratelimit-limit` and `ratelimit-policy`
  (`120;w=60`), and on a private (keyed) answer `ratelimit-remaining`. An anonymous answer is cached
  at the edge and served to other callers, so it never carries one caller's remainder. All three are
  readable from a browser.
- A write method sent to `/api/v1/builder`, `/api/v1/scan`, `/api/token/...` or `/api/projects`
  answers `405 method_not_allowed` in the error envelope, with its CORS headers and `allow` (it was
  an empty body with no content type).
- The error table names `invalid_evidence_id`, `invalid_cursor`, `invalid_json`, `source_required`
  and `method_not_allowed`, which the API already answered.
- OpenAPI: `401`, `403` and `503` on every operation; the Partner Card's `404` typed
  (`PartnerNotFound`, with `scan_url`) and its `text/plain` and `text/markdown` forms; the token
  lookup typed (`TokenLookup`); `components.headers` for the request id, the API version, the budget
  and the monthly allowance; `/api/reports/monthly[/{month}]`, `/api/agent/stats`,
  `/api/export/projects`, `/api/export/ships` and `/api/share/chain-day`; a definition for every
  `tab` value; and links to this changelog.
- `/.well-known/security.txt`: where to report a vulnerability in HEY itself.
- This changelog and its feed.
- SDK 0.3.3 — **prepared in the repository; npm still serves 0.3.2** until it is published, so
  `npm i @hey-research-lab/sdk` installs 0.3.2. In 0.3.3 the walks (`pages()`, `items()`, `sync()`)
  pace their pages by the stated budget and wait out a temporary `429` by its `retry-after`, at most
  three times and never longer than 60 seconds (`rateLimit: { wait: 'walks' | 'always' | 'never' }`);
  a single call still throws unless `wait` is `'always'`, and a monthly `quota` is never waited for.
  `HeyApiError` carries the server's code (`apiCode`) and `requestId`. The types added on
  2026-10-17 (below) are in the package. In 0.3.2 nothing waits: every `429` throws a `HeyApiError`
  (`code: 'rate_limited'`, with `retryAfterSeconds`) for the caller to wait out.

- `GET /api/v1/builder`'s `404` for a contract HEY has not published carries `publishedNamesakes`
  (and the `text` and `md` forms its line) where a published project's token shares this token's
  name or ticker — the same shape and sentence as `/api/v1/scan`'s not-found card, so a partner bot
  asked about a copy can say which published project it imitates. Absent when none does.
- MCP (hosted and stdio): a slug HEY retired when its page was renamed or merged answers for the
  page it moved to, says so first in the text ("Resolved from the slug …"), and carries
  `resolvedFrom: { slug, to }` in `structuredContent` (`research_answer`: `subject.resolvedFrom.slug`).
  The hosted endpoint failed every such slug with an error naming its internal address.
- `GET /api/evidence/{id}` for a ship (additive): `countedAs` — `counted` (it counts itself),
  `counted_once_with` (one of a deploy run, a repository's release day, a code week or a prerelease
  week, which the score counts once; `countedWith: { id, group }` names the ship that stands for it)
  or `context` (it does not count; `countedAsReason` says why) — and `countedAsSentence`, the
  receipt's one sentence for it. About 3,000 receipts said a folded ship "does not count, it is
  context" when it had counted once with its group. `countsAsBuilding` keeps its meaning. MCP
  `get_evidence` prints the sentence.
- `GET /api/projects/{slug}/built-on`: the `definition` and side `sentence` say a code link is a
  reference — the project's own code names the other project's token — never "builds on"; a hook
  link keeps "builds on". Keys, counts and the edges the rules accept are unchanged.

### Fixed

- A bad key sent as `x-api-key` is told to remove that header; the `401` named the
  `authorization` header whichever one was sent.
- `GET /api/v1/builder`'s `last_code_activity.commits` and `active_days` are the newest code week's
  own counts — what its receipt (`/api/evidence/ship:<uuid>`, `codeWeek.commits`) says — not the
  whole read window behind the week's summary (up to ninety days), which printed "8 commits" for a
  week whose receipt counted 3. `commits_partial` says the week's count is a floor; a week HEY holds
  no count for is `null`, never the window's figure. The fields keep their meaning: the week's count.
- MCP `get_changes` and `get_project_timeline`, and the `hey://changes/latest` and project timeline
  resources: a page over the 24 KB answer is asked for again with a smaller `limit` until it fits, so
  the cursor the text prints reads on from the last row shown. It printed the full page's cursor
  under a page cut on its rows, and an agent following it skipped the cut events — retractions
  included (16 of 100 on one live call). A page that still cannot fit prints no cursor.

## 2026-10-17 — New builders means builders

### Changed

- `GET /api/projects?tab=new-builders` lists projects published on HEY in the last 7 days **with a
  builder source HEY reads and at least one counted ship**, the most recent first ship first. Before,
  it listed every page published in the window: of 192 rows, 171 read "Activity unknown" with no
  builder source, under a name that promised builders. On 2026-10-18 the tab held 47 projects where
  the old population held 379. This is a truth repair, kept under its name by the founder's ruling;
  the old population is `tab=new-on-hey`. A partner polling `new-builders` for every new page should
  switch to `new-on-hey`.

### Added

- `tab=new-on-hey`: every project published on HEY in the last 7 days, builder or not, newest first —
  what `new-builders` listed before.
- `GET /api/projects/{slug}/built-on`: which builders a project builds on and which build on it,
  named in code or running on a hook, each link with its evidence. Never a partnership, never an
  on-chain interaction.
- `/api/changes`: `cursor=` continues any page in the mode that issued it; `ignoredParameters` names
  a parameter the ledger does not read. `/api/projects` reads `query` as `q` and names ignored
  parameters the same way.
- The agent contract sets cache-busters and campaign tags aside (`query.ignoredParameters`) instead
  of answering 400; `what_changed` carries `data.resume`; an ambiguous name lists up to eight
  candidates with ticker, activity and catalog status, and `error.candidatesTotal`.
- `/api/chain/accelerating`: `judged`, `notMeasured` and, for an empty list, `reason`.
- `underTheRadar` (`HELD`, `NOT_HELD` or `NOT_MEASURED` with its reason) on the dossier's `score` and
  the snapshot's `build`.

## 2026-10-16 — Today's words beside the stored ones

### Added

- Ships and timeline entries: `displayTitle` (a running code week in today's words; `title` is
  unchanged) and `codeWeek.complete`. Change upserts and evidence receipts: `summaryCurrent`.
- Market detail: `distribution.figuresWithheld`, `pools`; `marketStatusLabel`, `distribution.stale`
  and `tvlRead` on the token market; `tokenMarket.label` on project cards.
- Scores: `cohortEvaluatedAt`; the Still Building withheld reason `no_tracked_high`.

### Changed

- `/api/changes` without a cursor (or with `before`) is newest first by each event's first arrival,
  so a revised old event never leads; `after` and `detectedSince` keep ledger order.
