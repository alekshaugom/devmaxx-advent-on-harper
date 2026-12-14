# Premiere — Day 12

A real 94-second HLS film with scene-aligned AI narration, served from Harper Blob storage. Open `/day/12/`, press play, switch from Wi-Fi to Phone, and watch measured fragment delivery and adaptive quality. The page also contains a separate capacity model for the DevMax premiere scenario.

## Reproduce the media

Place the approved narrated film in `lib/media/original.mp4`, then run `python3 scripts/day12-encode.py` from the repository root (FFmpeg required). The script produces five H.264/AAC renditions (240, 360, 480, 720, 1080p), aligned 180-frame GOPs, six-second MPEG-TS segments, VOD playlists, and a SHA-256 release manifest. The final segment is four seconds. Encoded bitrates include transport overhead and are measured in the release metadata; the capacity model deliberately uses the exercise's nominal bitrates.

FFmpeg is an offline processing worker here. Public uploads and a distributed encoder queue are not implemented. Production ingest should authenticate uploaders, limit source size/duration, use idempotent jobs with durable leases and retries, isolate encoder resources, and publish a version only when all renditions pass validation.

## Harper origin

Private `advent_day12` tables hold media Blobs, the ready release record, and one-hour browser-reported measurement records. The first catalog request imports packaged media into Harper, verifying each checksum and committing each Blob before publishing readiness. Imports are restartable and local worker races are serialized per asset. Production regional readiness must account for Blob replication: missing bytes on a destination node are retryable errors, not an assumption of instantaneous global readiness.

Media URLs contain the release hash. Normal responses have immutable cache headers and ETags; single byte ranges support MP4 seeking and inspection. Playlists only refer to the allowlisted version. Application routes and assets all live beneath `/day/12/`. The original MP4 is stored for provenance/download and is not the HLS playback source.

The connection selector paces actual segment response bytes at 2, 5 or 20 Mbps. It is per request, not a shared network limiter. Experiment responses are `no-store` so a browser cache cannot invalidate the speed experiment. The player starts on the lowest rendition; hls.js adapts from actual transfers. Existing buffered media delays the visible effect of changing connection speed. Manual quality pinning can intentionally produce stalls. Native Safari HLS is supported with reduced instrumentation; interactive speed changes require MediaSource support.

Only a bounded set of packaged assets is served. There is no public arbitrary upload, filesystem path, URL proxy or database export. Twelve concurrent paced responses per worker are permitted; ingress request quotas are independent of the other days. Playback reports validate finite bounded numbers and expire after one hour. They are browser-reported, not trustworthy audience analytics.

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
