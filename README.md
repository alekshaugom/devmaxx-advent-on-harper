# Devmaxx Advent on Harper · 2026

I'm Aleks Haugom, and I work at Harper. This is my build-in-public experiment: take the daily system-design themes from [Devmaxx’s Advent of System Design](https://www.devmaxx.dev/advent), build working implementations with AI assistance, and make the code, decisions, and evidence inspectable.

**The question:** how much of each system can we build in Harper’s application runtime, using its data and live-update capabilities, and deploy as one growing collection on Fabric?

My aim is to test that proposition, including where it needs additional components or more engineering. A running demo is the starting point; correctness, operational behavior, and performance each need their own evidence. This repository records what we have tested and what remains unproven.

**[Explore the calendar](https://2026.devmaxx-advent.harperfabric.com/)** · **[Try Day 1](https://2026.devmaxx-advent.harperfabric.com/day/1/)** · **[Day 1 design notes](examples/day-01-url-shortener/README.md)**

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

The public demo accepts HTTPS destinations on example.com, Devmaxx, Harper, and github.com, plus the exact reviewed URLs used in Alex’s picks. Links expire after 30 days and clicks after seven days. Redirect/dashboard quotas, connection ceilings, request limits, and security headers reduce abuse. See [SECURITY.md](SECURITY.md) for responsible reporting and demo limitations.

The calendar uses the **Build Season** design with links to the DevMax Challenge. Its live-build count, featured build, and tiles follow the publication manifest. Harper logo assets retain their existing ownership.

## Day 2 — Rate limiter

[Open the playground](https://2026.devmaxx-advent.harperfabric.com/day/2/) · [Implementation notes](examples/day-02-rate-limiter/README.md)

Build a request queue, choose burst or paced delivery, and tune a token bucket’s capacity and refill rate. Real Harper responses drive the animation; native WebSocket subscriptions deliver pressure alerts. The interface distinguishes bucket rejections from separate public-demo safeguards, with a reason and countdown when those safeguards pause a run.

## Status and approach

Days 1 and 2 are live. The other 29 calendar tiles are planned. Each day will include source, a runnable demo when ready, design decisions, verification steps, and limitations. AI helps implement and review the work; tests and visible outcomes are the evidence behind the claims.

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
| `/day/2/`, etc. | Reserved convention for future builds; not live yet |
| `/r/:id` | Compatibility redirect for previously created Day 1 links |

Deploy the combined application to the **same cluster and component** as the series grows. No new cluster or hostname per day. Each example uses a distinct database (`advent_day01`, `advent_day02`, etc.) and path prefix. These namespaces prevent accidental naming collisions, not resource or security isolation: all days share cluster capacity and the component deployment lifecycle.

## Automatic deployment from GitHub

`.github/workflows/deploy.yaml` runs on every push to `main` (and manually on `main`). It calls the reusable verification workflow, runs unit/integration/security checks against an isolated local Harper, and packages only the allowlisted hub. A separate production job downloads that exact artifact and uses Harper’s official deploy action to update `advent-hub` with a rolling deployment. Pull requests run checks without deployment permission. No Harper password is stored in GitHub.

One-time setup: in Fabric, open **advent-hub → Application → Deploy from GitHub**. Select this repository, branch `main`, environment `production`, and workflow `.github/workflows/deploy.yaml`. Review and enable the deployment trust, then set the GitHub repository variable `HARPER_CLI_TARGET` to the exact target shown by Fabric. The trust must pin this repository ID, workflow, branch, and environment. The generated deployment identity is deployment-only but can deploy components across this cluster; protect who can merge to `main`.

The production job has short-lived OIDC access; the build/test job does not. The deploy job never checks out or executes repository build scripts. Subsequent days use this same workflow and cluster. See [Harper’s CI/CD guide](https://docs.harper.fast/learn/developers/deploying-from-ci).

## Manual deployment fallback

**Status: Deployed and verified on Fabric on 2026-12-01. Link creation is public with shared usage limits. Public link creation, redirects, and live dashboard updates passed end-to-end checks.**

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

5. Visit `/`, navigate to Day 1, create a campaign, follow its link, and verify live activity in a second browser. Verify cluster region behavior separately before making regional reliability claims.

Repeat steps 3–5 for future days using the same component name. A redeploy updates source; application tables persist. Avoid destructive schema changes and keep backups. Any future deploy of this component is a shared release across the whole calendar.

If you previously deployed the standalone `advent-day-01` component, do not run both versions together: retire its routes during migration, preserve the `advent_day01` database, and preserve quota data. No standalone Fabric deployment has been made by this project yet.

Reference: [Harper application deployment](https://docs.harper.fast/reference/v5/components/applications), [secrets](https://docs.harper.fast/reference/v5/security/secrets).

## Add tomorrow’s build

1. Create `examples/day-02-rate-limiter/` with `schema.graphql`, `resources.js`, `lib/`, `web/index.html`, and `README.md`.
2. Put every route and asset under `/day/2/`; use `advent_day02` for tables. Keep shared secrets declarations in `hub/config.yaml`. Daily `config.yaml` is for standalone use and is **not** merged into the hub automatically. Add any new plugin/dependency to the hub explicitly.
3. Adapt the shared POST validation and destination/security policy in `hub/security.js` for the new day explicitly; currently it accepts only Day 1’s two-field JSON schema. Implement and verify the example. Update the Day 2 entry in `hub/days.json` with `example: "day-02-rate-limiter"` and `status: "published"`.
4. Run checks, rebuild, then redeploy `advent-hub` to the same cluster. The packager includes published examples and the calendar automatically links them.

Publication is explicit, never time-based. A planned day displays a topic tile without a dead demo link. Days are project themes, not copies of Devmaxx questions or answers.

## Repository map

- `hub/`: calendar, publication manifest, shared Harper configuration, compatibility routes.
- `examples/`: self-contained source and explanation for each day.
- `scripts/`: isolated local startup, allowlisted packaging, integration verification.
- `tests/`: domain checks.
- `dist/advent-hub/`: generated deployable application (ignored).
- `docs/`: review records and supporting material; local screenshots are excluded from Git.

## Verification

```sh
npm test
# With npm run dev running:
npm run test:integration
npm run test:security
npm run package
```

Day 1’s test creates real test activity: 40 concurrent redirects, 40 recorded events, live SSE, public creation and usage limits, validation, missing links, and private raw tables. [Day 1 notes](examples/day-01-url-shortener/README.md) document behavior and limitations. Hub checks cover calendar state, namespaced assets/routes, and preservation of legacy links. The hub is deployed to Fabric; multi-region failover and performance benchmarks have not been performed.

## Publishing and attribution

One repository for the entire series: [alekshaugom/devmaxx-advent-on-harper](https://github.com/alekshaugom/devmaxx-advent-on-harper). New days are prepared on branches. Posts link to each day’s live URL and source folder. No reuse license has been granted yet; public visibility does not itself grant an open-source license.

Independent project inspired by [Devmaxx Advent](https://www.devmaxx.dev/advent), not affiliated with Devmaxx. No quiz questions, answers, or simulator solutions are reproduced.

## Fabric verification · 2026-12-01

Production integration checks passed: 40 concurrent redirects yielded exactly 40 click events, live SSE delivered updates,  unsafe URLs were rejected, and raw tables remained private. A separate browser-created campaign redirected to the Devmaxx Day 1 page and increased the open dashboard to 41 clicks without a refresh. These are functional checks, not a load benchmark or regional failover test.

The public dashboard contains labeled verification campaigns; repeated checks add test clicks. Secrets and local state are excluded from Git and the deployment archive. The earlier owner-key secret is no longer read by this application.

Alex’s picks are personal demonstration campaigns entered through the public form, not independent visitor endorsements. Verification clicks are real redirect requests; no visitor identities or locations are fabricated. The existing campaign table includes these alongside visitor-created links.

## Day 2 — Headroom

[Try the rate limiter](https://2026.devmaxx-advent.harperfabric.com/day/2/) · [Implementation and tradeoffs](examples/day-02-rate-limiter/README.md). A per-key token-bucket playground with real HTTP 429 responses, persistent private records, and record-locked admission.
