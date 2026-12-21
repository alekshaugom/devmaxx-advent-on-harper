# North Pole Drive

Use INCLUDE_DRAFTS=1 npm run dev when the project ports are free. Open /day/22/ in two tabs. Open Naughty, select a record, take Santa offline, switch the record and save, then reconnect Santa. Choose which revision to keep or preserve a separate file. Try a duplicate or restore and inspect the chunk counts. Compare with the Day 18 live handbook, where Yjs merges edits.

Anonymous, shared demo. Use fictional data only. Central owns writes. Other tabs poll the directory every four seconds and retrieve verified missing chunks on open. Offline drafts are tab-local in memory. A manual retry of the same file reuses staged blocks. Fixed 32 KiB boundaries favor in-place edits. Inserting bytes near the start can shift every following block. Counts exclude JSON, base64 and metadata overhead.

5 MiB of raw chunk capacity, 3,800 unique chunks, 96 entries, six revisions per file, 12 permanent extra Folio rooms, one level of folders. Trash retains data. User files expire 24 hours after the latest content revision. Unreferenced chunks are eligible for cleanup after 15 minutes from staging. Cleanup runs on requests. Public CSV and TXT downloads are untrusted. View as plain text. Never use real personal data.

## North Pole Sheets

Open /day/22/?sheet=budget or /day/22/?sheet=list&view=Naughty. Double-click a cell or type with the grid focused. Enter saves and advances, Tab moves across, and Escape discards a draft. Supported formulas are SUM, AVERAGE, MIN, MAX and COUNT over rectangular ranges of literal numbers. CSV formulas are retained as text on disk. The parser accepts quoted fields, doubled quotes and embedded newlines. Rendering is paged in groups of 60 rows.

Every 1.8 seconds a visible sheet checks its version, cell discussions and active selections. Central shares ephemeral selections across workers with an eight-second timeout. Cell threads are keyed by file and A1 coordinate and survive restores. A different-cell edit retries against the new snapshot. A competing same-cell edit requires a decision. The offline switch holds one draft in this tab. History retains the last six file versions.

During a localhost upgrade, an older Drive API only syncs files. The labeled fallback shares discussions and selections across tabs of that browser until the server loads the new resource. These local threads are not uploaded.
