# Midnight · Day 31

An independent companion for the [DevMaxx New Year's countdown](https://www.devmaxx.dev/advent/day/31). The full brief was still locked when this draft was built. The direct link opens ahead of the calendar listing on December 31 at midnight in Denver.

## Try it

Run `node scripts/preview-day31.mjs` from the repository root and open `output/day31/Midnight.html` in Chrome. This portable edition uses the device clock and local fireworks. The code walkthrough shows the Harper implementation.

For shared launches, follow the port and ownership checks in AGENTS.md, run `INCLUDE_DRAFTS=1 npm run dev`, and open [Midnight](http://localhost:10426/day/31/) in two tabs. Launch a firework in one and check the other. Start a replay, rotate the globe, or pick a city. Replay launches stay in that tab. Sound is optional.

## How it works

- The schedule in `web/time.js` pins 37 distinct UTC instants to representative inhabited locations for January 1, 2027. Tests check those instants against IANA zones using Intl. The opening countdown uses the browser’s local midnight. The city label represents its time zone, without requesting location access. Click a marker, search by name or select a point on the rotating sphere. My midnight returns to the local countdown. The city picker uses IANA tzdb 2026d zone.tab reference points plus additional cities. Coordinates between markers use an offline estimate from [@photostructure/tz-lookup 11.8.0](https://github.com/photostructure/tz-lookup) (CC0). Border and offshore estimates can be inaccurate. The dot grid samples [Natural Earth land at 1:50m](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) via world-atlas, clipped at the antimeridian with d3-geo before sampling. Lights are illustrative.
- Gold outlines show every area that shares the selected New Year’s midnight, including separate regions with the same January offset. Replay steps through these groups. The overlay samples the same offline lookup every quarter degree, uses named zones at city markers and wraps across the date line. Boundaries and ocean bands are approximate.
- Day 21's scheduling problem reduces to comparing the clock with fixed event times. Each tab tracks the latest crossing to avoid firing twice after small clock corrections. The 60-second replay covers the half hour before Kiritimati through Pago Pago. A suspended tab can skip celebrations. There is no background scheduler.
- A short round trip estimates the difference between Harper time and the browser's monotonic timer. Four-second snapshots and visibility changes refresh it. Network asymmetry, server work and device sleep can cause error. With no initial sync the browser uses device time.
- Day 2's limits and Day 11's IDs protect a small shared launch log. One node locks one row in advent_day31. West forwards room requests to Central. There is no automatic failover. A viewer can launch once every two seconds. The room accepts 150 launches per rolling 30 seconds. Retries with the same random viewer and launch IDs are deduplicated in this window. Expired entries are discarded on the next write. Only the total and 3.5 seconds of sequence numbers and times are returned.
- As in Day 27, Harper subscriptions signal changes. Browsers coalesce signals and fetch snapshots. Streams are limited to 20 per worker and recycle after 30 seconds. Polling can miss individual fireworks. Presence estimates up to 200 recently seen tabs over 12 seconds across primary workers. IDs are voluntary. Replay keeps the shared connection open.
- The route advances through six cards at a time, one crossing per UTC offset. A gold card marks the next or celebrating region. The final six stay visible with checkmarks as the route finishes. Live crossings briefly show the celebrating region before returning to the selected city. The replay compresses this pause. Fireworks are anchored to points inside the gold region as the globe turns. Shared launches synchronize the event and counter, with each viewer seeing it along their own selected band.

## Release checks

Run `npm test` and `VERIFY_DAY31=1 npm run test:integration` against this checkout’s local server. Verify subscriptions across regions, the live clock and offline recovery. Only package the combined hub with `npm run package`.
