# Folio

Run INCLUDE_DRAFTS=1 npm run dev and open http://localhost:10426/day/18/ in two windows. A single shared notebook, open to anyone with the link. Use sample text only. Guests are pseudonymous and unverified. The broad time band is derived from the browser's UTC offset. No precise location is required.

Tiptap renders a Yjs XML fragment. Clients queue binary deltas locally until acknowledged. One Harper host serializes writes under a row lock, validates the resulting schema, serves a compact snapshot plus recent changes, and groups nearby edits by author. Presence is transient across worker threads. WebSockets carry transient cursor positions, selections, revision notifications and sync requests. HTTP handles initial admission, queued visitors, West relay and reconnect fallback. Fabric requests entering US West go to the US Central host for both presence and edits. If the owner is unavailable, open editors keep pending edits in session storage and retry. Round trip measures the full browser request, including any relay. This is a single writer design. Verify both hosts before publishing.

For a local-only preview run `node scripts/preview-day18.mjs` and open `output/day18/Folio.html` in two tabs of the same browser. This preview uses browser storage and Web Locks without Harper.

Limits per room include 12,000 text characters, 32 recent versions, 10 named drafts, 40 threads, 20 replies per thread and 60 visitors. Restoring replaces the shared text and creates a new version. Detached discussions retain their quote. Guests can edit or resolve each other's work. This is a demonstration without authentication or moderation.

### Editing and compatibility

Right-click text, a web link or a table cell for contextual commands. Shift+F10 opens the keyboard menu. Use the File menu to download HTML or text and to print. Word count includes selected text. Use Tab and Shift+Tab between table cells. Tables support up to 30 rows and 10 columns.

The shared editor enables rich controls when sync returns formatVersion 2. After upgrading, restart this project's Harper instance and reload all editor tabs before editing rich content. Older clients cannot render the additional document types. The old ?local URL now opens the same Harper document. Earlier browser-only drafts remain in local storage and are never merged automatically.

### Shared sessions

Open /day/18/ in Chrome and Safari. Each tab has a private session token and a visible guest alias. The owner serializes seat checks before reading or writing the shared document. Ten tabs may edit, followed by up to 100 queued in arrival order. After five minutes without keyboard, touch, mouse or wheel input there is one minute to keep editing. Heartbeats do not reset inactivity. A normal exit releases the seat immediately via beacon. A lost connection expires after 85 seconds without a heartbeat. A tab that times out must explicitly rejoin. Live cursor positions stay in memory.
