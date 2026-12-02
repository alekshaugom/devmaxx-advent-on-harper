# Security

This repository contains educational demos, not a hardened public shortening service.

Do not publish credentials or exploit details in public issues. Use the repository’s **Security → Report a vulnerability** feature for private reports. Include the affected commit, route, reproduction steps, and impact, with secrets removed.

Creation, dashboards, and redirects are public. No owner key is used. Use HTTPS outside localhost and destinations that contain no confidential data. Creation limits are shared across the entire demo: 120/minute, 2,000/hour, 10,000/day, serialized with a private record lock.

Creation and redirects have separate shared fixed-window budgets. Known static pages and assets do not consume action budgets; dashboard reads have separate per-worker guards. HTTP admission, SSE, and WebSocket connections also have per-worker ceilings. Destinations use an HTTPS host allowlist; links expire after 30 days and events after seven days. These controls reduce abuse but do not prevent distributed attacks or shared-quota exhaustion. Application controls do not replace maintenance of the hosting runtime.

No independent penetration test or security certification has been performed. Reported fixes will be reviewed as project maintenance permits; no support SLA is promised.

Day 2 uses one-hour random session capabilities, private bucket records, serialized admission, and separate session-creation and request safeguards. A capability grants control of that demo sandbox; do not share it. The playground does not protect a real downstream service.

The deployable app has its own pinned dependency lockfile in `hub/`. The root lockfile also contains Harper for local development; its audit is not an inventory of the managed Fabric runtime. Review both separately. GitHub deployment uses short-lived OIDC trust restricted to this repository, workflow, branch, and environment. Anyone able to change the trusted deployment workflow on `main` can affect the cluster: restrict repository write access accordingly.
