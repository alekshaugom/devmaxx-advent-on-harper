# Local development

Never start this project's Harper instance on the default ports 9925 or 9926. The user runs multiple Harper projects locally.

Use app port 10426 and management port 10425, with repository-local data under `.harper/`. Check ports before startup and refuse to start if occupied. Do not stop or alter another project's process. Do not enable the shared default debugger port 9229.

Run `npm test` and `npm run test:integration` after relevant changes. Package only the allowlisted combined hub via `npm run package`; never deploy the repository root or local data directory.

All daily application routes and assets must live under `/day/N/`, with a distinct database such as `advent_day01`. The root belongs to the hub. Exception: the hub exposes seven-character Day 1 short codes at `/:id`; keep the dashboard/API under `/day/1/` and preserve old `/day/1/r/:id` and `/r/:id` links. Register days in `hub/days.json` and mark them published only after verification. Deploy updates to the same Fabric component `advent-hub`. Preserve Fabric’s `/status` route.
