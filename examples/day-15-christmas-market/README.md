# Christmas Market — Day 15

A Christmas marketplace with 100 fictional Santa Bucks per browser, shared daily inventory, persistent gift sacks, full refunds, and six bounded transaction challenges. “Nice try. Mrs. Claus keeps the receipt.” No Stripe, cards, or real funds.

All routes and assets live under `/day/15/`. Three private tables share `advent_day15`. Wallets contain integer-cent balances, receipts, orders and append-only balanced journal entries. The cookie is random, HttpOnly, SameSite=Strict and Secure on HTTPS; only its hash is stored. Mutation requests require a matching Origin. Clearing cookies loses access to the wallet and permits a new identity; this is anonymous play, not one-person-one-grant enforcement.

## Transaction discipline

Harper `Table.lock()` uses the default cluster scope on replicated tables. No node-local fallback or forwarding is used. Every writer participates: enrollment locks the registry then wallet; a purchase or refund locks the wallet then its single stock row. Checks use the locked records. The wallet, receipt, ledger and stock save in one same-database `transaction()`. A failed save rolls back the entire operation. No network requests or reply delays run while locks are held. Raw tables are not REST-exported.

A request key is scoped to one wallet and bound to its action and target. Reusing it with different input returns 409. Successful and business-declined purchase outcomes are retained. Replays return the saved result. Refunds inspect the owned order under the wallet lock, so fresh keys cannot refund it twice. Each ledger journal balances, wallet entries sum to the stored balance, and unrefunded purchases explain all spent starter funds.

The stock date is UTC. On the first mutation after midnight, the locked product starts its new daily allotment; reads project that allotment before it is materialized. Returns join today's stock, including returns of older gifts. That can put available stock above the daily allotment. Balances do not reset. There are at most 1,000 wallets, 40 lifetime purchases per wallet, and 120 checkout commands plus at most one refund per purchase. Financial history and wallet grants are retained; nothing expires automatically. Global enrollment capacity limits cookie-reset churn but is not anti-abuse identity.

The lost-reply challenge delays the HTTP response after committing, aborts the browser's first response, and retries the same key. The UI labels that first outcome unknown, not failed. Unconfirmed commands are retained in browser storage for explicit recovery; a storage-disabled browser cannot retain this recovery list across reloads. Other challenges send at most eight concurrent real requests. Admission controls can reject bursts separately from business rules. UI inventory refreshes every four seconds and may lag another node; authoritative checks always happen under locks.

## Verification and deployment scope

Run `INCLUDE_DRAFTS=1 npm run dev` and visit http://localhost:10426/day/15/. Use repository-local `.harper/`, management port 10425 and app port 10426 only. Run `npm test`, `npm run test:integration`, and `node scripts/day15-integration.mjs`. The targeted integration suite uses real Harper HTTP calls and concurrent requests; domain/store tests cover rollback, replays, refunds, day rollover and contention. Package only with `npm run package`; unpublished builds are excluded from release archives.

This is a bounded teaching application. Cluster operation depends on the deployed Harper version, RocksDB, active cluster record locks and matching home maps. Coordination errors must stop changes; no claim of availability during partitions or distributed failover is made. Local multi-worker correctness is not proof of two-region failover. A live release needs direct-node concurrency verification before describing cross-node results.

References: [record lock API](https://docs.harper.fast/reference/v5/resources/resource-api), [cluster record locks](https://docs.harper.fast/reference/v5/replication/overview#cluster-record-locks), and the installed Harper 5.4.3 `ResourceInterface.d.ts` / `recordLock.d.ts` contracts. Current online documentation contains newer-version behavior; do not assume it exists in this pinned runtime.

Local verification on December 15, 2026: 176 unit tests passed, including concurrent grants/purchases/refunds and injected-save rollback. The Day 15 HTTP suite verified 12 identical requests creating one purchase, 12 competing purchases admitting only eight 12-buck gifts from a 100-buck wallet, twelve refund attempts returning funds once, two independent wallets racing for one sleigh, and aborted-response recovery. Chrome checks verified checkout replay, refund replay, reply-loss recovery, cookie persistence after reload, and a 390-pixel layout with no horizontal page overflow. These are local correctness results, not cluster throughput or failover measurements.

## Personal and operator statements

The most recent 64 personal wallet movements require the wallet cookie. Bank operator shows up to 100 anonymous movements from the past 24 hours and refreshes only while visible. The public read-only endpoint at `/day/15/api/operations` returns only timestamps, fixed activity labels, signed amounts and account categories.
