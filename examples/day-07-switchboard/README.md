# Day 7 — Switchboard

A fictional Fieldwork shop with a bottom-right support widget and a separate support desk. No staff or bot is on standby: visitors open a private link in another browser and exchange real messages through Harper.

Run `INCLUDE_DRAFTS=1 npm run dev`, then visit http://localhost:10426/day/7/. The support desk is http://localhost:10426/day/7/?side=support. Start a customer conversation, choose Get support link, copy the single URL, and open it in another browser. The support desk connects automatically without login or a separate code. A separate tab works too. Use the same hostname on return: localhost and 127.0.0.1 have separate cookies. Live URL: https://2026.devmaxx-advent.harperfabric.com/day/7/. Published with the combined advent-hub.

## Identity and lifecycle

Separate customer/support HttpOnly, SameSite=Strict cookies carry random 192-bit credentials, with Secure outside the approved local HTTP host. Only credential hashes are stored. Cookies are scoped to /day/7/; scope is not a security boundary against other same-origin application code. Returning from the same browser restores a valid transcript. Clearing cookies loses access. No verified identity, account recovery, third-party tracking, or staff login.

Private support links contain a random 192-bit secret in the URL fragment (`#support=...`), so the secret is not included in HTTP request URLs or referrers. The page removes the fragment with replaceState before exchanging it for an HttpOnly cookie through a POST. A link is reusable until conversation expiry/deletion or replacement. Generating a replacement immediately revokes previous support cookies and links. Anyone holding a valid link can read and reply to that conversation. Links are never generated into public HTML, indexes, robots.txt, llms.txt, or sitemaps; all Day 7 pages return noindex/nofollow/noarchive and include a robots meta tag. These indexing hints are not access control: every private API and stream verifies the credential. Missing cookies return 403 without a WWW-Authenticate header, avoiding Harper's browser Basic-login dialog. Customer and support can both end or delete the conversation.

Minimizing and closing tabs do not end or delete a conversation. Sending a new message, explicitly reopening the widget, and successful support pairing extend inactivity to 24 hours. Heartbeats, automatic reads, and retries of already-stored messages do not. Ended conversations reject new sends and retain their transcript. Expired records are inaccessible immediately; a per-worker bounded sweeper removes them within a minute while running or after startup. Manual deletion removes the conversation, messages, credential hashes, support-link hash, and presence in one transaction. Cookies on another browser can remain until expiry but no longer authorize reads. Application deletion does not erase historical database transaction logs or backups; no transcript is intentionally logged by the application.

## Harper design

Private `SupportRoom` and `SupportControl` tables in `advent_day07`. A bounded transcript is embedded in its conversation record. Each send holds that conversation's record lock and atomically assigns the next sequence and stores the message. A client-generated ID scoped to participant makes retrying safe; the same ID with different text is a conflict. The whole transcript is returned on reconciliation (at most 200 messages), avoiding pagination/replay races for this bounded demo. Rendering uses textContent.

Native per-record SSE subscriptions expose only ready/change signals after authorization. Every event rechecks access. Streams end after 30 seconds, reconnect, and trigger reconciliation; a 15-second visible-page refresh repairs missed notifications. An open widget also sends heartbeats. Presence expires after 45 seconds and means connected browser, not human attention. Pausing stops this browser's stream, polling, heartbeats, and sends. Pending sends retain their ID in page memory for retry, but are not a persistent offline outbox. Closing a tab can lose an unconfirmed, uncommitted draft.

100 new conversations per UTC day; 100 active conversations; 200 messages per conversation; 2,000 UTF-8 bytes per message; 30 sends/minute/participant. Ingress has separate bounded chat read/write pools. SSE has a per-worker ceiling of 20. These are demo limits, not production capacity measurements. Cluster record locks and regional behavior require separate Fabric verification; local behavior is tested on pinned Harper 5.4.3. No multi-region or power-loss durability claim.

## Verification

`npm test`, `npm run test:integration`, `node scripts/day07-integration.mjs`, `npm run test:security`, `node scripts/day07-expiry-check.mjs`, plus desktop/mobile browser checks. The expiry check creates and removes its own expired fixture through this repository’s local management socket. The Day 7 integration harness refuses non-local targets and deletes its test conversations. Publication follows local user review and verification.

## Verified locally — December 7, 2026

65 unit tests passed, plus hub/Day 7 integration and security checks. Integration covers cookie restoration, unauthorized access, cross-site rejection, private-link access and support credential rotation, native SSE, concurrent ordered sends, duplicate-send retries, reconnect history, heartbeat retention behavior, end/delete, and private tables. A separate expired fixture was rejected on reads and resume, then physically removed by the background sweeper. Browser checks exercised customer/support exchange, pause/reconnect recovery, page reload, and recovery after a Harper restart, at desktop and 390-pixel phone widths. The release package was checked to exclude unpublished Day 7; the running local application was then rebuilt with drafts enabled. No push or Fabric deployment was performed.

## Session ownership on Fabric

US Central owns all session decisions. West relays the session API over HTTPS and never takes over writes. Node-scoped record locks serialize the owner’s workers. Replication still copies records to West. If the owner cannot be reached, requests fail closed. Restore cluster lock history before considering multiple writers again.
