# Security

This repository contains educational demos, not a hardened public shortening service.

Do not publish credentials or exploit details in public issues. Use the repository’s **Security → Report a vulnerability** feature for private reports. Include the affected commit, route, reproduction steps, and impact, with secrets removed.

Creation, dashboards, and redirects are public. No owner key is used. Use HTTPS outside localhost and destinations that contain no confidential data. Creation limits are shared across the entire demo: 10/minute, 100/hour, 500/day, serialized with a private record lock.

Creation, redirects, and dashboard reads have shared fixed-window budgets. HTTP admission and SSE connections also have per-worker ceilings. Destinations use an HTTPS host allowlist; links expire after 30 days and events after seven days. These controls reduce abuse but do not prevent distributed attacks or shared-quota exhaustion. Application controls do not replace maintenance of the hosting runtime.

No independent penetration test or security certification has been performed. Reported fixes will be reviewed as project maintenance permits; no support SLA is promised.
