# Premiere — Day 12

A real 94-second HLS film with scene-aligned AI narration, served from Harper Blob storage. Open `/day/12/`, press play, switch from Wi-Fi to Phone, and watch measured fragment delivery and adaptive quality. The page also contains a separate capacity model for the DevMax premiere scenario.

## Reproduce the media

Place the approved narrated film in `lib/media/original.mp4`, then run `python3 scripts/day12-encode.py` from the repository root (FFmpeg required). The script produces five H.264/AAC renditions (240, 360, 480, 720, 1080p), aligned 180-frame GOPs, six-second MPEG-TS segments, VOD playlists, and a SHA-256 release manifest. The final segment is four seconds. Encoded bitrates include transport overhead and are measured in the release metadata; the capacity model deliberately uses the exercise's nominal bitrates.

FFmpeg is an offline processing worker here. The Premiere uses offline preparation; the separate booth below accepts bounded public uploads. A distributed encoder queue is not implemented. Production ingest should authenticate uploaders, limit source size/duration, use idempotent jobs with durable leases and retries, isolate encoder resources, and publish a version only when all renditions pass validation.

## Harper origin

Private `advent_day12` tables hold media Blobs, the ready release record, and one-hour browser-reported measurement records. The first catalog request imports packaged media into Harper, verifying each checksum and committing each Blob before publishing readiness. Imports are restartable and local worker races are serialized per asset. Production regional readiness must account for Blob replication: missing bytes on a destination node are retryable errors, not an assumption of instantaneous global readiness.

Media URLs contain the release hash. Normal responses have immutable cache headers and ETags; single byte ranges support MP4 seeking and inspection. Playlists only refer to the allowlisted version. Application routes and assets all live beneath `/day/12/`. The original MP4 is stored for provenance/download and is not the HLS playback source.

The connection selector paces actual segment response bytes at 2, 5 or 20 Mbps. It is per request, not a shared network limiter. Experiment responses are `no-store` so a browser cache cannot invalidate the speed experiment. The player starts on the lowest rendition; hls.js adapts from actual transfers. Existing buffered media delays the visible effect of changing connection speed. Manual quality pinning can intentionally produce stalls. Native Safari HLS is supported with reduced instrumentation; interactive speed changes require MediaSource support.

Only a bounded set of packaged assets is served. The Premiere does not accept uploads, filesystem paths, arbitrary URLs or database exports. Twelve concurrent paced responses per worker are permitted; ingress request quotas are independent of the other days. Playback reports validate finite bounded numbers and expire after one hour. They are browser-reported, not trustworthy audience analytics.

## Exercise model

Source: https://www.devmaxx.dev/advent/day/12 (checked December 14, 2026). This user's quiz is 4/4 and the gold-star build is complete.

- Two million premiere viewers; double-rate buffer filling.
- 50% at 20 Mbps, 30% at 5 Mbps, 20% at 2 Mbps. Select within 80% of connection capacity.
- Phone startup = 1 second setup + one full segment download.
- Origin capacity 40 Gbps; 3,000 cold CDN edges; shield coalesces rendition fetches.
- Targets: stalls below 1%, startup no more than 3 seconds, origin below 40 Gbps, within budget.
- Two million monthly watch-hours; 0.45 GB per Mbps-hour; exercise's rounded historical delivery/storage/request costs. $120,000 is an explicitly editable demo budget, not a verified budget threshold from the DevMax implementation.

Default model: five nominal renditions totaling 12 Mbps, shield, six-second segments. Startup 2.5 s; connection stalls 0%; origin burst 0.024 Gbps; monthly cost $112,372. Actual UI playback measurements are separate. No CDN or shield is deployed by this app, and no two-million-client test has been run. A deployed edge experiment and a load test are required before claiming production-scale performance.

## Verification

Run `npm test`, `npm run test:integration`, and `node scripts/day12-integration.mjs` against the isolated Harper instance. Media verification decodes the renditions and checks aligned durations, segment independence, manifest bandwidth, and file hashes. Browser checks cover adaptive playback, paced network switching, seeking, captions and responsive layout. Package only using `npm run package`; deploy to the existing `advent-hub` component.

## Dependencies

Self-hosted hls.js 1.7.5 (Apache-2.0), license in `web/vendor/HLS-LICENSE.txt`. No external player script, font or media CDN is required. Media prepared with FFmpeg; Harper remains the serving runtime and storage system.

## Narration

The current film uses a stock synthetic voice (Kokoro af_heart), generated locally under the model's Apache-2.0 license. It does not clone Aleks or another real speaker. Nine passages fit the existing scene boundaries, with controlled pauses; automated transcription matches all 207 script words. Timing and script provenance are in `lib/narration.json`. Captions are aligned to the generated speech and offered as an optional English WebVTT track. The previous personal narration is retained in Downloads, outside the packaged application.

Model: https://huggingface.co/hexgrad/Kokoro-82M · runtime: https://github.com/thewh1teagle/kokoro-onnx (MIT). The model itself is not shipped in this app.

## Visual identity and sharing

The page shares the Build Season frame used by the published Advent days: Ubuntu and IBM Plex Mono, deep purple panels, mint controls and a magenta feature card. Streaming behavior and the narration are unchanged by this styling pass. `web/assets/social-preview-v1.png` is a 1734 × 907 Open Graph image matching Days 9 and 11; the page includes canonical, Open Graph and Twitter large-image metadata.

The social image was created with the built-in image generator using Days 9 and 11 as visual references. Prompt direction: cream graph paper, burgundy typography, lime highlights, paper diagram card; exact headline “One film. Every connection.”; Day 12 Premiere; “ENCODE / STORE / STREAM” illustrated with film frames, media blocks and laptop/phone playback; series footer “Try the build. Follow the experiment.”

## Ten-second booth and Premiere

Day 12 opens the Video Booth at `/day/12/`; Premiere is at `/day/12/premiere/`. Both share the same header and persistent tabs. `/day/12/booth/` remains an alias. Run `DAY10_RELEASE=1 npm run dev` locally; FFmpeg and ffprobe must be installed.

The public booth forwards all API operations from the secondary region to the explicit primary node `1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com`. Its node-scoped record lock serializes admission, encoding leases, metadata and deletion across workers. Only this primary runs the expiration sweep. A primary outage returns 503; it never silently creates a second set of seats. Premiere continues serving from either region. The primary must be explicitly reassigned and reconciled before failover. This is a bounded single-writer design, not multi-region consensus.

Production packages include a checksum-pinned FFmpeg 8.1 shared Linux x64 build from FFmpeg-Builds. The two executables share their codec libraries to reduce disk usage. The cluster allows only `ffmpeg` and `ffprobe` in addition to its existing commands. No runtime download, shell, arbitrary URL or client-selected path is used. Package provenance and license accompany the binaries. The local recorder uses the installed tools instead.

A visitor claims one of **20 concurrent seats** on their first successful publication. The seat lasts **24 hours from that publication** and permits **three stored clips at a time**. Deleting a clip removes its video and thumbnail records and opens a replacement slot without extending the seat window. Admission counts live clips instead of historical usage, including for seats created before this change. Each clip lasts **48 hours from its own publication**, independently of the seat. Expired seats can be claimed by new visitors. Browser cookies identify visitors; this is not verified per-person identity, and clearing cookies can create another visitor subject to the shared seat cap. This small public demo does not promise one seat per verified person.

The recorder requests camera/microphone only after an explicit click, stops at ten seconds (or earlier when hidden), previews locally, and uploads only on publication. Server encoding accepts bounded WebM/MP4 input, permits only local file protocols and known video codecs, constrains source dimensions and subprocess time, strips metadata, and creates a 360×360 letterboxed 24 fps H.264/AAC MP4 of at most 1 MB. Temporary originals are removed after processing; stale temporary files are swept after five minutes. One encoding lease spans all local Harper workers; a second publication is refused while it is held. The 4 MB source cap is enforced before encoding and the JSON transport is independently bounded. No arbitrary URLs or file paths are accepted.

Seat/clip transitions and playback-byte reservations use one durable **node-scoped** lock. All regions route booth operations to the designated writer, so there is one shared admission count. Worst-case late-seat publications can leave three cohorts' clips alive: at most **180 clips / 180 MB of published video payload plus at most 7.2 MB of thumbnails**, plus a 4 MB source, output buffer, database/log overhead and delayed reclamation. Playback is capped conservatively at 100 MB per UTC day. That is a prototype limit, not a claim about the remaining Fabric free-tier allowance. There is one rendition, no autoplay feed, no list of other visitors' videos, and no public gallery.

A 30-second sweep deletes expired Blob records; serving also checks expiry, so an overdue link returns 410 even between sweeps. Creator deletion removes the Blob record immediately. Harper reclaims backing Blob files asynchronously; expired access is not a promise of instant physical erasure, backup deletion, or recall of downloaded copies. A larger service would need authenticated invitations, moderation/takedown operations and isolated encoding workers. Unlisted links are bearer links, not private access control. Public links use the Advent host. Localhost links still work only on the developer’s computer.

Validation: `node --test tests/booth.test.mjs`; with the local booth running, `node scripts/booth-integration.mjs`. This intentionally does not turn on anyone's webcam. The integration fixture is a generated test pattern with a synthetic tone.

### Two experiences, one Day 12

The booth offers twelve curated prompts. The prompt selected at recording time is attached to the saved clip and its unlisted viewing page; “Answer this prompt” opens the same question for the recipient. Preview and saved playback have explicit play buttons, and curtains cannot intercept video controls. “My clips” lists the visitor's playable saved responses with expiry, a share link, and an MP4 download for sharing outside this computer. Prompt metadata is validated server-side; old clips without prompt metadata remain viewable.

One unsaved take of at most 4 MB is retained in this origin's IndexedDB, so moving between Booth and Premiere does not silently lose it. Drafts are recoverable for 24 hours, cleared after saving, and replaced on a retake; expired drafts are removed the next time the booth is opened. They are not uploaded automatically. An optional MP4/WebM file chooser uses the same preview, size limits, server validation, encoding and seat accounting as webcam takes. Downloaded copies cannot be recalled by the hosted clip's expiry.


### Full seats, thumbnails, and expiry feedback

A full three-clip shelf replaces the recorder with an explanation and a “Choose a clip to delete” action. Every saved clip has a 240×240 JPEG poster (maximum 40 KB) stored as a second Blob on its clip record, plus a seconds-level countdown. New clips receive thumbnails during encoding; existing clips receive one on demand under the local control lock. Deleting or expiring the record reclaims both Blob fields. At the deadline the UI removes the video from view, stops playback, and refreshes availability; the server remains authoritative for access expiry.

When all 20 seats are occupied, a visitor without a seat sees the next scheduled opening with local date, time, and time zone, a countdown, a manual availability check, and a primary Premiere action. Availability refreshes every 15 seconds, and every second after the opening deadline until reconciled. This is not a reservation. Active seat holders retain access. Premiere displays the same next-seat countdown while the visitor watches and offers a return link when a seat opens; it never interrupts an ongoing film with automatic navigation.
