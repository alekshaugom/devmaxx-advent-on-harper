# Security

This repository contains educational demos, not a hardened public shortening service.

Do not publish credentials or exploit details in public issues. Use the repository’s **Security → Report a vulnerability** feature for private reports. Include the affected commit, route, reproduction steps, and impact, with secrets removed.

Creation, dashboards, and redirects are public. No owner key is used. Use HTTPS outside localhost and destinations that contain no confidential data. Creation limits are shared across the entire demo: 10/minute, 100/hour, 500/day, serialized with a private record lock.

Creation has fixed-window limits; redirects, dashboard reads, and SSE do not have app-level rate limits. There is no bot protection or automatic retention. Operators must manage capacity, storage, and abuse. Audit upstream Harper runtime dependencies independently; a source-only application bundle does not make its hosting runtime vulnerability-free.

No independent penetration test or security certification has been performed. Reported fixes will be reviewed as project maintenance permits; no support SLA is promised.
