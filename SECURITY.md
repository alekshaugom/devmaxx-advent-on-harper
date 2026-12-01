# Security

This repository contains educational demos, not a hardened public shortening service.

Do not publish credentials or exploit details in public issues. Use the repository’s **Security → Report a vulnerability** feature for private reports. Include the affected commit, route, reproduction steps, and impact, with secrets removed.

The owner key authorizes creation only. Dashboards and redirects are public. Use long random keys, HTTPS outside localhost, encrypted application-scoped Fabric secrets, and destinations that contain no confidential data. Do not reuse the demo key in another environment.

Public endpoints have no application-level rate limits, bot protection, or automatic retention. Operators must manage capacity, storage, and abuse. Audit upstream Harper runtime dependencies independently; a source-only application bundle does not make its hosting runtime vulnerability-free.

No independent penetration test or security certification has been performed. Reported fixes will be reviewed as project maintenance permits; no support SLA is promised.
