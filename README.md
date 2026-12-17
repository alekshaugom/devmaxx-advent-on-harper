# Devmaxx Advent on Harper · 2026

I'm Aleks Haugom, and I work at Harper. This is my build-in-public experiment: take the daily system-design themes from [Devmaxx’s Advent of System Design](https://www.devmaxx.dev/advent), build working implementations with AI assistance, and make the code, decisions, and evidence inspectable.

**The question:** how much of each system can we build in Harper’s application runtime, using its data and live-update capabilities, and deploy as one growing collection on Fabric?

My aim is to test that proposition, including where it needs additional components or more engineering. A running demo is the starting point; correctness, operational behavior, and performance each need their own evidence. This repository records what we have tested and what remains unproven.

**[Explore the calendar](https://2026.devmaxx-advent.harperfabric.com/)** · **[Try Day 1](https://2026.devmaxx-advent.harperfabric.com/day/1/)** · **[Try Day 2](https://2026.devmaxx-advent.harperfabric.com/day/2/)**

## What I’m attempting to validate

| Question | Evidence we will collect |
| --- | --- |
| Can one Harper application host the UI, request logic, persistent data, and live updates? | Runnable examples with explicit configuration and repeatable checks. |
| Does each implementation behave correctly under concurrency and reconnects? | Scenario-specific tests, counts, error cases, and documented failure behavior. |
| Can a single Fabric deployment grow into the whole Advent collection? | A calendar at `/`, daily paths, distinct database namespaces, and repeat deployments to `advent-hub`. |
| Where do additional infrastructure or design choices become necessary? | Documented tradeoffs, boundaries, and unresolved work for each day. |

This is not evidence that one runtime replaces every service for every workload. It does not yet establish internet-scale throughput, multi-region failover, strict global consistency, payment readiness, or production security. Future themes are a roadmap, not completed demonstrations.

## Day 1: Shortwave

A URL shortener with public, rate-limited link creation and a public live click dashboard. Harper serves the frontend, validates and stores campaigns, records each redirect as an independent event, and streams change notifications through native subscriptions. The build uses no separately deployed database, cache, or message broker.

On Fabric, a functional test sent **40 concurrent redirects and verified exactly 40 recorded events**, with live SSE delivery. A browser-created link redirected to its destination and updated the open dashboard without refreshing. Local checks use Harper 5.4.3. These are correctness checks, not throughput benchmarks.

New links use seven random letters/digits directly after the hostname, for example `https://2026.devmaxx-advent.harperfabric.com/aB3k9Xq` (illustrative). Existing longer links retain their routes, subject to expiration and the current destination policy. Codes are checked for collisions under the shared creation lock.

Anyone can create a link using a name and destination URL, with no account or owner key. Shared creation limits are 120/minute, 2,000/hour, and 10,000/day, enforced through a locked private Harper record. Over-limit requests return HTTP 429 with Retry-After. Campaign names and destination URLs are public, so never submit confidential links or secrets in query parameters.

The public demo accepts HTTPS destinations on example.com, Devmaxx, Harper, and github.com, plus the exact reviewed URLs used in Alex’s picks. Links expire after 30 days and raw click events after seven days. Campaign counters retain cumulative clicks beyond that event window. Redirect/dashboard quotas, connection ceilings, request limits, and security headers reduce abuse. See [SECURITY.md](SECURITY.md) for responsible reporting and demo limitations.

The calendar uses the light **Field Notes** styling, while daily demos retain **Build Season** styling with links to the DevMax Challenge. Its live-build count, featured build, and tiles follow the publication manifest. Harper logo assets retain their existing ownership.

## Day 2 — Rate limiter

[Open the playground](https://2026.devmaxx-advent.harperfabric.com/day/2/) · [Implementation notes](examples/day-02-rate-limiter/README.md)

Build a request queue, choose burst or paced delivery, and tune a token bucket’s capacity and refill rate. Real Harper responses drive the animation; native WebSocket subscriptions deliver pressure alerts. The interface distinguishes bucket rejections from separate public-demo safeguards, with a reason and countdown when those safeguards pause a run.

## Day 4 — Papertrail

A bounded plain-text paste-sharing app with expiration, separate deletion keys,
request receipts, and a visible application-cache lifecycle. Creation checks UTF-8
size; observed records provide approximate retained-text and paste-count limits.
Servers handle Day 4 independently without cluster record locks.
See [Day 4 implementation notes](examples/day-04-papertrail/README.md).

[Open Papertrail](https://2026.devmaxx-advent.harperfabric.com/day/4/).

To review locally, run `npm run dev` and open http://localhost:10426/day/4/.

## Days 5 and 6 — Launch Control and Commonroom

Day 5’s Launch Control and Day 6’s Commonroom use the existing Build Season daily frame, numbered learning sections, experiments, and source walkthroughs. They are published together in the existing hub.

Run `npm run dev`, then visit [Day 5](http://localhost:10426/day/5/) and [Day 6](http://localhost:10426/day/6/). Day 5 compares bounded shortener reads and cache freshness. Day 6 includes 30 fictional profiles, scheduled November–December conversations, source cards, three AI-generated Blob photos, browser-key guest participation, and whole-thread retention. See each example README for budgets and limitations. `npm run test:weekend` exercises both against the isolated local instance.

## Day 7 — Switchboard

A support-chat widget and a separately paired support desk, with browser-cookie recovery, ordered persistent messages, and 24-hour inactivity deletion. Start with `INCLUDE_DRAFTS=1 npm run dev` and open [Day 7 locally](http://localhost:10426/day/7/). Pair another browser from the widget to try both sides. [Open Switchboard](https://2026.devmaxx-advent.harperfabric.com/day/7/). See [implementation and retention notes](examples/day-07-switchboard/README.md).

## Day 8 — Dispatch

A persistent notification inbox with urgent capacity, campaign preferences, quiet hours, duplicate-event protection, and recovery after interrupted delivery. Run `npm run dev` and open [Day 8 locally](http://localhost:10426/day/8/), or [open Dispatch](https://2026.devmaxx-advent.harperfabric.com/day/8/). Copy the private read-only inbox link to another browser to watch live delivery. The walkthrough uses the actual backend source. Mobile provider failures are simulated; inbox storage and retry processing are real. See [implementation notes](examples/day-08-dispatch/README.md).

## Day 9 — Front Row

A shared 120-seat concert map with real WebSocket updates. Seat selections are held for five minutes; confirmed reservations last one hour and can be renewed before expiry. A personal seat booklet remembers previous tickets in the same browser and shows whether those seats are available or claimed. The fictional headliner is Midnight Hounds. Each browser can hold four seats per checkout, with unlimited confirmed batches. Open the same page in different browsers to watch actual visitors reserve, confirm, and release seats. No payment service or generated traffic is involved.

Run `npm run dev` and open [Front Row locally](http://localhost:10426/day/9/), or [open Front Row on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/9/). [Implementation notes](examples/day-09-front-row/README.md).

## Day 10 — North America River Lookup

A full-source river and stream directory across the United States, Canada, and Mexico, with Harper native full-text prefix and typo-tolerant search. The public interface uses one river search field; verified sections and channels are grouped underneath their parent river. The page includes source-linked river cards, request/cache counters, dataset coverage, actual storage and memory measurements, and a walkthrough of the deployed backend.

Run `DAY10_IMPORT=1 DAY10_ENDPOINT_IMPORT=1 DAY10_GEOMETRY_IMPORT=1 INCLUDE_DRAFTS=1 npm run dev` for the first import, then use `INCLUDE_DRAFTS=1 npm run dev` on subsequent starts. [Review North America River Lookup locally](http://localhost:10426/day/10/) and read the [implementation and measurement notes](examples/day-10-river-atlas/README.md). Day 10 is published at https://2026.devmaxx-advent.harperfabric.com/day/10/. The release bootstraps its checkpointed dataset automatically; local capacity measurements are not a free-cluster guarantee. Day 9’s header and introductory section now follow the earlier daily frame.

## Day 11 · Snowflake Factory

Generate time-sortable IDs on Harper and turn their timestamp, worker and sequence bits into deterministic six-arm snowflakes. Inspect or vary an ID, download its exact SVG, generate a bounded snowfall, and explore isolated clock/sequence/worker failures. Run `npm run dev` and [review Day 11 locally](http://localhost:10426/day/11/). [Implementation, geometry proof and deployment scope](examples/day-11-snowflake-factory/README.md).

## Day 12 — Premiere

A real adaptive HLS stream of the Harper LiveState film, with scene-aligned AI narration. Five renditions are served from Harper Blobs; connection controls pace actual segment responses. Inspect quality changes, buffering, seeking, captions, cache revalidation and one-hour playback reports. A separate, explicitly modeled premiere scenario covers the DevMax capacity and cost tradeoffs.

Day 12 opens the Video Booth: pick a prompt, record ten seconds, and share an expiring clip. Twenty active seats each allow three stored clips, with server encoding, thumbnails, deletion and 48-hour links. Premiere is the second tab. Run `npm run dev` (FFmpeg/ffprobe required) and [open Day 12 locally](http://localhost:10426/day/12/), or [open Day 12 on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/12/). [Implementation and limitations](examples/day-12-premiere/README.md).

## Day 14 — Web Garden

Paste a public HTTPS URL to discover a real site as an expanding link map. Select pages in the map or list to read extracted text, inspect responses, prioritize queued pages, and search the fetched corpus. The explorer uses real bounded HTTP crawling with robots checks and persistent Harper coordination. It does not execute the source site's scripts or embed a full browser.

Run `npm run dev` and [open Web Garden locally](http://localhost:10426/day/14/), or [explore on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/14/). [Implementation, limits, and verification](examples/day-14-web-garden/README.md). One authoritative node coordinates shared crawl limits.

## Day 15 — Christmas Market

100 fictional Santa Bucks, six Christmas gifts, shared daily stock, a persistent gift sack, and six ways to try to rob Santa. Purchases and refunds use Harper record locks and same-database transactions, with retained receipts and balanced ledger entries. Mrs. Claus keeps the receipt.

Run `INCLUDE_DRAFTS=1 npm run dev` and [open Christmas Market locally](http://localhost:10426/day/15/). [Implementation and verification](examples/day-15-christmas-market/README.md). [Open Christmas Market on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/15/).

## Day 16 — Santa’s Workshop (local draft)

Two browser-simulated assembly lines turn fabric into teddy bears and logs into wooden toys, then share one present wrapper. Tune nine machines, watch queues grow, allocate cooling, and clear jams. A real Harper pipeline accepts sensor batches, persists a backlog, processes readings in the background, and maintains minute/hour rollups. Disconnect telemetry, pause processing, or interrupt a worker after saving to inspect recovery and duplicate protection.

Run `INCLUDE_DRAFTS=1 npm run dev` and [review Santa’s Workshop locally](http://localhost:10426/day/16/). The page uses the shared daily frame and a source-derived walkthrough that explicitly separates browser simulation from Harper processing. See [implementation, limits, and verification](examples/day-16-workshop/README.md). [Open Santa’s Workshop on Fabric](https://2026.devmaxx-advent.harperfabric.com/day/16/).

## Status and approach

Days 1 through 16 are published; the remaining tiles are planned. Each day will include source, a runnable demo when ready, design decisions, verification steps, and limitations. AI helps implement and review the work; tests and visible outcomes are the evidence behind the claims.

Night Shift (Day 13) is a shared city: a real Denver map, Harper-backed driver locations and trips, H3 candidate matching, one shared public city with live visitor cursors, compact ride tracking, and an explicit rider-to-driver phone handoff with Accept and Decline. Run `INCLUDE_DRAFTS=1 npm run dev`, then [play Night Shift locally](http://localhost:10426/day/13/). See [implementation and limits](examples/day-13-night-shift/README.md). Dispatch uses one authoritative Harper node; the other Fabric node forwards requests and live streams to it.

Devmaxx’s quiz and simulator are separate activities. This repository is an independent companion, not an official submission or a copy of their questions, answers, or simulator solutions.

## Explore locally

```sh
npm ci
npm run dev
```

Node.js 24+ required; Harper is pinned to 5.4.3. The startup command assembles the complete hub and starts an isolated Harper instance:

- **Calendar:** http://localhost:10426/
- **Day 1 — Shortwave:** http://localhost:10426/day/1/
- **Day 2 — Rate limiter:** http://localhost:10426/day/2/
- **Management:** port 10425

Ports are checked before startup. Never use 9925, 9926, or the shared debugger port 9229 for this project. Persistent data stays in ignored `.harper/`. Stop and restart `npm run dev` after edits to rebuild the application. Existing Day 1 data is preserved.

## One hostname, one application

Fabric organization and cluster created for this project:

- Cluster: `Advent 2026` (hostname `2026`)
- Organization: `Devmaxx Advent` (subdomain `devmaxx-advent`)
- Address: `https://2026.devmaxx-advent.harperfabric.com`
- Component: `advent-hub`

| URL | Purpose |
| --- | --- |
| `/` | Calendar and project introduction |
| `/day/1/` | Day 1 application |
| `/day/1/api/*` | Day 1 APIs and live feeds |
| `/:code` | Seven-character, case-sensitive Day 1 short links |
| `/day/1/r/:id` | Existing Day 1 links (preserved) |
| `/day/2/` | Day 2 rate-limiter playground |
| `/day/2/api/*` | Session, policy, admission, state, and WebSocket alerts |
| `/day/3/` | Day 3 caching playground |
| `/day/3/api/*` | Cache sessions, requests, origin changes, and invalidation |
| `/day/4/` | Day 4 Papertrail |
| `/day/5/` | Day 5 Launch Control |
| `/day/6/` | Day 6 Commonroom |
| `/day/7/` | Day 7 Switchboard support chat |
| `/day/10/` | North America River Lookup |
| `/day/11/` | Snowflake Factory |
| `/day/12/` | Premiere streaming demo |
| `/day/13/` | Night Shift shared city |
| `/day/14/` | Web Garden website explorer |
| `/day/15/` | Christmas Market |
| `/day/16/` | Santa’s Workshop metrics pipeline |
| `/day/17/` | Commonroom at Scale · Interactive sharding simulator |
| `/day/18/` onward | Reserved for unpublished builds and unlisted previews |
| `/r/:id` | Compatibility redirect for previously created Day 1 links |

Deploy the combined application to the **same cluster and component** as the series grows. No new cluster or hostname per day. Each example uses a distinct database (`advent_day01`, `advent_day02`, etc.) and path prefix. These namespaces prevent accidental naming collisions, not resource or security isolation: all days share cluster capacity and the component deployment lifecycle.

## Automatic deployment from GitHub

`.github/workflows/deploy.yaml` runs on every push to `main` (and manually on `main`). It calls the reusable verification workflow, runs unit/integration/security checks against an isolated local Harper, and packages only the allowlisted hub. A separate production job downloads that exact artifact and uses Harper’s official deploy action to update `advent-hub` with a rolling deployment. Pull requests run checks without deployment permission. No Harper password is stored in GitHub.

One-time setup: in Fabric, open **advent-hub → Application → Deploy from GitHub**. Select this repository, branch `main`, environment `production`, and workflow `.github/workflows/deploy.yaml`. Review and enable the deployment trust, then set the GitHub repository variable `HARPER_CLI_TARGET` to the exact target shown by Fabric. The trust must pin this repository ID, workflow, branch, and environment. The generated deployment identity is deployment-only but can deploy components across this cluster; protect who can merge to `main`.

The production job has short-lived OIDC access; the build/test job does not. The deploy job never checks out or executes repository build scripts. Subsequent days use this same workflow and cluster. See [Harper’s CI/CD guide](https://docs.harper.fast/learn/developers/deploying-from-ci).

## Manual deployment fallback

Published days are packaged together. GitHub deployment is the preferred release path; use this fallback only when needed.

1. Choose a Fabric cluster running compatible Harper Pro (local behavior verified on Harper 5.4.3). This hub owns `/` and `/day/*`, so use a cluster/domain designated for this series. Preserve Fabric’s existing `/status` component.
2. Enable cluster-wide record locks. Creation uses the private `CreationQuota` table in `advent_day01` to serialize admission and persist shared counters. No owner secret is required. All writers must use this locked path.
3. Package the complete application:

   ```sh
   npm run package
   ```

4. Authenticate, then upload the assembled application directory:

   ```sh
   npx harper login https://YOUR-CLUSTER.YOUR-ORG.harperfabric.com
   cd dist/advent-hub
   ../../node_modules/.bin/harper deploy project=advent-hub target=https://YOUR-CLUSTER.YOUR-ORG.harperfabric.com restart=rolling replicated=true
   ```

   Omitting `package` uploads the current directory. **Do not deploy the repository root.** The allowlisted assembly excludes credentials, local databases, test data, node_modules, and Git history. `dist/advent-hub.tar.gz` is also produced for review/transport.

5. Visit `/` and both daily pages. Verify a Day 1 redirect and live total, then a Day 2 queue with admitted and limited receipts. Archive any verification campaigns afterward. Verify regional reliability separately before making failover claims.

Repeat steps 3–5 for future days using the same component name. A redeploy updates source; application tables persist. Avoid destructive schema changes and keep backups. Any future deploy of this component is a shared release across the whole calendar.

Reference: [Harper application deployment](https://docs.harper.fast/reference/v5/components/applications), [secrets](https://docs.harper.fast/reference/v5/security/secrets).

## Add tomorrow’s build

1. Create `examples/day-NN-topic/` with `schema.graphql`, `resources.js`, `lib/`, `web/index.html`, and `README.md`.
2. Put routes and assets under `/day/N/` and use a distinct `advent_dayNN` database. Daily `config.yaml` is not merged automatically: add required configuration and pinned dependencies to the hub explicitly.
3. Extend the explicit route, input, and traffic policies in `hub/security.js`; keep underlying tables private. Implement and verify the example, then set its `hub/days.json` entry to the matching `example` directory and `status: "published"`.
4. Run checks and review the assembled package. Push to `main` to deploy the combined `advent-hub` through GitHub. The packager includes published days and the calendar links them automatically.

Publication is explicit, never time-based. A planned day displays a topic tile without a dead demo link. Days are project themes, not copies of Devmaxx questions or answers.

## Repository map

- `hub/`: calendar, publication manifest, shared Harper configuration, compatibility routes.
- `examples/`: self-contained source and explanation for each day.
- `scripts/`: isolated local startup, allowlisted packaging, integration verification.
- `tests/`: domain checks.
- `dist/advent-hub/`: generated deployable application (ignored).
- `.github/workflows/`: verification, code scanning, and Fabric deployment.

## Verification

```sh
npm test
# With npm run dev running:
npm run test:integration
npm run test:security
node scripts/live-totals-check.mjs
node scripts/day02-integration.mjs
node scripts/day02-playground-check.mjs
npm run package
```

Run integration checks against the isolated local instance, not the public demo. Day 1’s test creates real test activity: 40 concurrent redirects, 40 recorded events, live SSE, public creation and usage limits, validation, missing links, and private raw tables. [Day 1 notes](examples/day-01-url-shortener/README.md) document behavior and limitations. Hub checks cover calendar state, namespaced assets/routes, and preservation of legacy links. The hub is deployed to Fabric; multi-region failover and performance benchmarks have not been performed.

## Publishing and attribution

One repository for the entire series: [alekshaugom/devmaxx-advent-on-harper](https://github.com/alekshaugom/devmaxx-advent-on-harper). New days are prepared on branches. Posts link to each day’s live URL and source folder. No reuse license has been granted yet; public visibility does not itself grant an open-source license.

Independent project inspired by [Devmaxx Advent](https://www.devmaxx.dev/advent), not affiliated with Devmaxx. No quiz questions, answers, or simulator solutions are reproduced.

## Demonstration data and privacy

The campaign table includes personal demonstration links alongside visitor-created links. Verification clicks are actual redirect requests, not evidence of independent visitors. Clicks do not represent unique people, and country estimates can be affected by proxies and VPNs. Campaign names and destinations are public; never submit private URLs or credentials.

Local state, credentials, private engineering assessments, and generated deployment files are excluded from Git. The package allowlist excludes local state and Git history. See [SECURITY.md](SECURITY.md) for private reporting and demo boundaries.

Day 13, Night Shift, is available at [the live Denver shared city](https://2026.devmaxx-advent.harperfabric.com/day/13/). Visitors share ride requests, driver handoffs, venue rushes, cursors, off-shift driver recruitment and fictional earnings through Harper.
