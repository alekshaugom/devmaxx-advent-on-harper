# Dispatch — Day 8

Local development: `npm run dev`, then `/day/8/`.

One private, expiring Harper record per demo holds at most 120 delivery jobs and inbox entries. This intentionally bounded teaching model makes inbox delivery and job completion atomic. It is not a production-scale queue benchmark. Record locks serialize each session; expiring claims recover interrupted work. Urgent work has an independent slot; campaigns are paced to make priority visible. The background processor runs without a connected browser. Harper subscriptions prompt authoritative snapshot reads.

Owner and read-only recipient credentials are random capabilities. Links carry recipient credentials in a fragment, stripped on arrival and retained in browser storage. API calls send a custom header, never a URL secret. Sessions expire after one hour. Creation is limited to 100 per day. Raw tables are private.

Quiet hours are a manual simulation (night/morning), not a timezone scheduler. The inbox is real and persistent; provider latency and 503 failures are simulated. No APNs/FCM delivery or external exactly-once guarantee is claimed. Fabric deployment uses the existing `advent-hub` component on Harper 5.4.3. Day 8 has its own cluster lock home map; verify activation on both nodes before serving traffic. Run the Day 8 integration checks and the bounded cross-node smoke check after release.
