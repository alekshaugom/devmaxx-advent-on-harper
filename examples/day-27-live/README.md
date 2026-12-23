# North Pole Live · Day 27

An independent companion to [Devmaxx live stream chat](https://www.devmaxx.dev/advent/day/27). The build uses the announced theme. The quiz and build requirements were unavailable when it was written.

## Try it

After the ownership and port checks in AGENTS.md, run `npm run dev` and open [the room](http://localhost:10426/day/27/) in two tabs. Click Blizzard in one tab, then Boost in the other. Both effects appear together. The twelve controls also work as plain chat messages. The room is public to anyone who can reach the server.

For a standalone Chrome preview run `node scripts/preview-day27.mjs` and open `output/day27/North-Pole-Live.html`. This uses local storage, Web Locks and BroadcastChannel between tabs opening the same file in one browser profile. No live Harper connection is used. The source walkthrough describes the server implementation.

## Live room

- The browser draws original pixel art from a synchronized clock. Controls apply locally on click. Harper orders the commands and the browser reconciles with its response. Left and Right persist. Boost, Drop, Blizzard and Chaos last eight seconds each and can overlap. A repeated action restarts its effect. The older exclamation-prefixed commands still work.
- Harper stores one bounded VillageState row in advent_day27. A node-scoped lock serializes writes on the designated primary. The west node relays reads and writes to that primary. No automatic failover. Native subscriptions send change signals. Browsers coalesce them and reconcile every four seconds and on visibility changes. At most 20 subscriptions per worker are intended. Reconnects fetch a snapshot, with no guarantee of recovering every intervening message.
- The room displays at most 60 messages from the last ten minutes. Older entries are filtered on read and removed on subsequent writes. Stored data can remain while idle. There is no archival transcript. Viewer counts estimate active tab IDs seen in the past 12 seconds, capped at 200. Tab IDs are random and voluntary. Reloading creates a fresh identity. The 10 actions per three seconds limit, 800 ms ordinary chat delay, 140-character limit and basic text filtering are demo safeguards. There is no verified identity or human moderation.
- Drag and release one of five elves to throw it. The release point and velocity go to the room once. Each screen computes gravity, bounce and recovery from the same timestamp. The highlighted area follows the pointer and a dotted arc previews a throw. Tap a door or window (including the four round attic panes) to toggle it, or try the train, tree, sky, presents, sleigh and lamps. Repair restores doors, windows, power, elves and the train. Keyboard users can type Door 1–4, Window 1–12 or Throw 1–5 in chat.

## Verification

Run `npm test` and, against this checkout's running server, `npm run test:integration`. The local integration check verifies invalid command rejection and cross-viewer effect visibility. The [direct link](https://2026.devmaxx-advent.harperfabric.com/day/27/) opens on deployment. The homepage tile opens at midnight in Denver on December 27, 2026. Pulse tracks page opens and submissions without recording chat content or counting refreshes.
