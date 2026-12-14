# Night Shift · Day 13

A bounded, playable ride-sharing application on real Denver map tiles, backed by Harper. Join the shared city, click a Harper rider, click a destination anywhere inside the downtown service area, and request a ride. The matched driver's phone opens with **Accept ride** and **Decline ride**. Acceptance returns to the rider's phone; decline offers the ride to another available driver. Cars turn along streets, stop at intersections and between trips, and carry the rider’s tiny emoji centered on the roof while occupied. People appear by first name only, including activity from saved shifts. Completed trips earn fictional fares plus a $2 tip.

## Run

`npm run dev`, then http://localhost:10426/day/13/. Follow repository AGENTS.md port and process ownership checks before startup. The live application is https://2026.devmaxx-advent.harperfabric.com/day/13/.

## What is real

- Detailed OpenFreeMap/OSM vector map, MapLibre GL JS 6.22.0, self-hosted JS/CSS/worker assets.
- Denver's published Street Centerline geometry: 3,411 routing vertices and 6,896 directed edges in its largest strongly connected component. Curves, turns, segment-level destinations and source one-way directions are preserved. Isolated sections, reversible roads, highways and alleys are excluded from routing.
- The H3 overlay covers the entire service area plus a one-cell border, including empty cells, and works before a shift starts.
- H3 resolution 8 indexes the available cars in memory per match. Expanding cell neighborhoods shortlist candidates (at least three when possible); exact routed street distance ranks the shortlist. This is not a city-scale persistent spatial index, a global fastest-driver guarantee, or traffic-aware ETA.
- Harper `advent_day13` private records store shifts and publish native subscription events. A server timer advances simulated positions every 500 ms. Reads and event streams do not drive the simulation.
- A node-scoped record lock makes request, driver reservation, acceptance, decline, fare and trip transitions atomic within each shift. Command IDs deduplicate the last 100 actions; stale offer IDs are rejected. Current sessions and reservations survive process restarts. The runtime resumes at saved positions, without replaying a downtime backlog.
- Visitors join one public city with individual random 24-byte credentials in tab session storage. Only hashes are stored in Harper. Public links carry no credential. Other visitors can watch trips but only the requester may accept or decline a ride. The legacy private-session API and fragment links remain supported.
- Cursor coordinates and selected riders are persisted in private visitor records. Reports are throttled to roughly 3 per second, with a 10-second heartbeat. Presence disappears after 30 seconds; visitor ownership leases expire after 120 seconds. Abandoned unaccepted requests release cars; accepted trips continue.
- Minimal ride pills below the map focus ongoing offers, matching, pickups, boarding and trips. The shared daily frame and source-extracted code explorer use the same assets as the other days.

## Bounds and limitations

Eight initial cars grow automatically to 18 (up to 30 with off-shift support); twenty initial riders grow to 35 waiting riders. The public city permits 20 visitor leases, retains 16 log entries and deduplicates 100 recent commands. It runs at 1× without visitor pause/speed controls. Clicking a venue’s map label opens an inline panel with Create a rush. Each rush reserves 10–20 additional riders and emits them one at a time over 30 simulation seconds (real time in the public city). Arrivals are drawn from connected segments on named streets directly beside each venue: Chopper Circle, Blake/20th, Mile High Stadium Circle, or 13th/14th/Champa. Existing riders never relocate. New heads animate briefly; there is no neighborhood circle. Each venue has an independent one-minute cooldown. The base crowd remains 35, with a hard bound of 115 waiting riders including all reserved arrivals. When fewer than ten slots remain, another rush requires helping riders leave first. These simulated frontage points are not official rideshare pickup zones.

All public decisions use one authoritative Harper node. The secondary Fabric node forwards API requests and live streams to the explicit primary; unavailable primary requests fail closed. Local execution uses advent-local. The deployment workflow checks public assets, shared presence across both Fabric nodes, and forwarded live streams. The bounded city record and node-local locks are not distributed consensus or a production-scale dispatch architecture. Timing and report metrics are actual demo measurements.

Legacy private shifts retain one-hour expiry, 20 simultaneous shifts and 100 starts per day. Private controls may use 3× simulation speed. Raw tables remain private.

Map tiles need an Internet connection; the UI reports map-load failures. Routes use the bundled downtown network, not a live navigation service. Green road overlays indicate supported routing streets; clicks outside the service boundary are rejected. Clicks within it snap to a connected road, including mid-segment points. The city dataset does not supply a full navigation profile with every turn restriction, closure, or curb access rule. This is not for real driving.

## Sources

- Street source: https://services1.arcgis.com/zdB7qR0BtYrg0Xpl/ArcGIS/rest/services/ODC_TRANS_STREET_L/FeatureServer/145
- Routing bounds: [-105.034, 39.733, -104.975, 39.766]. Extracted December 14, 2026; coordinates rounded to six decimal places; source FNODE/TNODE preserve topology. Largest strongly connected component retained. The western boundary is roughly 350 metres beyond Irving Street. Rebuild explicitly with `python3 scripts/day13-import-roads.py`. `lib/denver.json` includes source metadata. Never join crossing lines just because they overlap on a map.
- Map: https://openfreemap.org/quick_start/ and OpenStreetMap contributors; attribution is visible on the map.
- Cast: employee and leadership names verified in Harper Flow Entities during design. All trip locations and fares are fictional. First names are reused across fictional game riders as the crowd grows. Emoji faces are varied game avatars, not portraits of employees. Only names are retained; no HR records, photos, or actual employee locations are used.

## Verification

`npm test` includes routing direction, arbitrary destination reachability, stale locations, reservations, decline/reoffer, duplicate commands and full trip lifecycle tests. `npm run test:integration` includes Day 13 when drafts are enabled; exercises actual Harper persistence, concurrency, live subscriptions, credentials and private table boundaries. `node scripts/day13-integration.mjs` runs that check alone. `npm run package` uses the existing hub allowlist and excludes this draft from a production archive.

Additional cars enter from connected roads near the service-area boundary every 12 simulated seconds when demand warrants it, up to 18. Riders arrive every four simulated seconds until 35 are waiting. Cars already assigned to a trip are never replaced or removed.

Venue labels and sources are retained in `lib/venues.js`; landmark coordinates are approximate map centers. The Arts Complex location is also published by [Denver](https://www.denvergov.org/Community/Parks-and-Public-Spaces/City-Venues-and-Buildings/Denver-Performing-Arts-Complex).

When waiting demand exceeds twice the free fleet (at least 12 riders), a pulsing **Call more drivers** button appears. This simulates a push notification; no external notifications are sent. A shared, persisted call brings up to three drivers in at three-second intervals, with a 45-second cooldown and a 30-car ceiling. Completion awards a fictional $5 dispatch bonus per driver exactly once, shows a brief reward, and highlights the new cars. All visitors see the same action and reward.
