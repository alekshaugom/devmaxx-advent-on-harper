import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { format } from 'prettier';
const root=resolve(import.meta.dirname,'..');
const examples={30:'day-30-cocoa-junction',28:'day-28-commons',31:'day-31-midnight',29:'day-29-exchange',26:'day-26-lodge',27:'day-27-live',25:'day-25-blackbox',1:'day-01-url-shortener',2:'day-02-rate-limiter',3:'day-03-caching',4:'day-04-papertrail',5:'day-05-launch-lab',6:'day-06-commonroom',7:'day-07-switchboard',8:'day-08-dispatch',9:'day-09-front-row',10:'day-10-river-atlas',11:'day-11-snowflake-factory',12:'day-12-premiere',13:'day-13-night-shift',14:'day-14-web-garden',15:'day-15-christmas-market',16:'day-16-workshop',17:'day-17-commonroom',18:'day-18-folio',19:'day-19-chimney-drop',20:'day-20-pulse',21:'day-21-north-pole',22:'day-22-drive',23:'day-23-store',24:'day-24-tracking'};
// Excerpts are extracted from the deployed source, never maintained as parallel implementations.
const specs={
30:[
 ['service','web/app.js','Brew and serve','function service(', 'const tick =','Follow one second from the order queue to the train.','Only staffed kettles brew. The number of bears limits how many mugs can leave the counter.'],
 ['changes','web/app.js','Change the stand','function applyChanges(', '[...buttons','Apply a new setup between handoffs.','A change cannot take a drink back from a passenger. A live squall starts its own four-second outage.'],
 ['pour','web/app.js','Pour one mug','function pourPhase(', 'function draw(', 'Split the pouring interval into one turn per mug.','Two stations can work in parallel, but each spout fills just one mug at a time.'],
 ['commit','web/app.js','Record a second','function commit(', 'function finish(', 'Save the handoffs, reserve and remaining mugs.','Only a completed step changes the totals. Rendering another frame never spends extra cocoa.'],
 ['clock','web/app.js','Depart on time','function frame(', "$('go').onclick", 'Check the clock, apply changes and decide when to depart.','Pause stops the simulation clock. Service ends when everyone boards or the deadline arrives.']
],
31:[
 ['clock','web/time.js','Agree on midnight','export function estimate','export function routeState','The fastest recent round trip anchors a monotonic clock.','A local tick needs no network message. Asymmetric latency still introduces error.'],
 ['sky','lib/sky.js','Keep launches distinct',null,null,'Days 2 and 11 meet in a bounded launch log.','A retry with the same viewer and launch ID counts once within 30 seconds.'],
 ['writer','resources.js','Order the fireworks','export class MidnightRoom','export class MidnightEvents','As in Day 20, a designated writer coordinates updates.','If the writer goes offline, the countdown continues locally.'],
 ['push','resources.js','Wake the crowd','export class MidnightEvents',null,'Day 27’s subscription pattern signals a change.','A snapshot repairs gaps. The counter survives even if a distant viewer misses a flash.']
],
29:[
 ['book','lib/market.js','Order the queue','export function book','export function match','Sort bids high to low and asks low to high.','At the same price the smaller sequence number wins.'],
 ['match','lib/market.js','Fill a limit order','export function match','// Two funded','The incoming order trades at each waiting order’s price.','Stop at the limit and leave the remainder on the book.'],
 ['holds','lib/market.js','Reserve spending power','export function available','export function book','Deduct pending commitments from available balances.','Removing an order automatically releases its hold.'],
 ['basis','lib/basis.js','Track gains and losses','export function averageCosts',null,'Weight each purchase by the shares filled at that price. Selling keeps the average cost of the remaining shares unchanged.','Keeping the average with the private trade history preserves the cost even when older trades drop off the list.'],
 ['retry','lib/market.js','Prevent duplicate orders','export function command','// Only the current wallet','Check the account version and replay the most recent receipt.','An older request cannot execute again.'],
 ['portfolio','lib/market.js','Value a portfolio','export function snapshot',null,'Use the latest trade since the last daily reference update. If nobody has traded a stock yet, use its scaled close.','The chart tracks daily closes. A new fill can change your holdings’ value while that chart stays still.'],
 ['refresh','lib/settle.js','Check for changes',"if (q.action === 'view')",'const row = await Exchange.lock','A visible tab checks every ten seconds. Compare both the book sequence and the wallet revision.','When both match, the server skips loading the book and returns a short reply. Pulse counts these checks separately from orders.'],
 ['cash','lib/settle.js','Read the bank entry','export function postCash','const parse =','New bids reserve Santa Bucks. A fill paid from that reserve has no second debit.','A sale credits the wallet. Canceling an open bid returns the unused reserve to the same wallet.'],
 ['write','lib/settle.js','Settle with Santa’s Bank','const row = await Exchange.lock',null,'Lock the book and bank wallets in the same transaction.','A resting buy holds cash outside the spendable balance. A sale credits the seller directly.'],
 ['route','lib/routing.js','Route to one writer','export async function routeMarket',null,'West sends the validated order and wallet cookie to Central. Only Central updates the shared book.','The order book and daily cache lock locally on the writer. Wallet locks still coordinate with the other banking apps across regions.'],
 ['prices','lib/prices.js','Cache daily closes','export async function prices',null,'One request obtains six closing prices.','Keep the previous complete date if the feed is unavailable.']
],
28:[
 ['tools','lib/mcp.js','Give the agent a limited tool set','const definitions','export async function rpc','Only the preview tool can write a proposal. The wallet key stays in the browser.','The server maps each name to a fixed action. An agent cannot insert an approval or a reward command.'],
 ['tiles','lib/town.js','Price the footprint','export function quote','function status','Count source and destination tiles, including moves by an agent.','The server derives prices from the catalog and checks both personal and shared limits.'],
 ['save','resources.js','Commit on one Harper node','async function execute','async function respond','The village and its latest receipt share a row. A payment updates the shared wallet in the same transaction.','The owner serializes writes with a node lock. Each approval rechecks the village version.'],
],
26:[
 ['record','resources.js','One lodge record','const key =','async post(','Every browser asks Harper for the same lodge-v1 record. The server reads the visitor’s wallet separately and returns a view tailored to that visitor.','The guest map, front desk, housekeeping queue and management charts all start with the same room inventory.'],
 ['lock','resources.js','Lock the lodge','async post(',null,'Harper locks the wallet, then the lodge, inside one transaction. The second request waits for the first writer before reading the lodge.','Even if both guests saw the same open room, the second request checks the first guest’s saved hold. A failed transaction rolls back both records.'],
 ['hold','lib/lodge.js','Check every night','if (\n      (start === today &&','if (!s) reject(\'Checkout expired','The server checks cleaning, availability and every existing stay for that room. An unpaid hold also blocks overlapping dates.','A Friday-to-Sunday stay blocks Saturday night. A second stay can start on Sunday because checkout day is excluded.'],
 ['race','scripts/day26-integration.mjs','Two guests, one room','const results = await Promise.all','const paid =','The integration test sends two requests for the same room and dates at once, using separate wallets.','Exactly one request must succeed. The other must receive a conflict and see the held room without getting the winner’s booking key.'],
 ['payment','lib/lodge.js','Pay for the stay','function post(amount)',"if (action === 'pay'",'The server checks the wallet balance before charging for the held nights. Guests can earn Santa Bucks in Chimney Drop and spend them here.','The wallet debit and lodge credit must balance. A room hold alone never spends Santa Bucks.'],
 ['expire','lib/lodge.js','Release a hold','h.stays = (h.stays','for (const n in h.dirty)','Harper checks the deadline when reading the lodge and before each change. An unpaid hold expires after five minutes, even if the guest closes the tab.','A browser countdown helps the guest. Server time decides when someone else can book.'],
 ['desk','lib/lodge.js','Move a guest','const first = Math.max(today, s.start)','if (action === \'clean\')','The desk checks the destination against the remaining nights and party size before moving the guest. An occupied room goes to housekeeping when vacated.','The move uses the same lock as checkout, so a new booking and a room transfer cannot claim the same nights.'],
 ['forecast','web/app.js','Forecast occupancy','function dashboard(today','const short = (n)','Management counts booked rooms for each of the next 30 nights using the current snapshot. Pending holds do not count as earnings or booked nights.','The room forecast is shared. Cleaning progress comes from the daily shift saved in this browser.']
],
27:[
 ['action','lib/room.js','Turn chat into action','export function update',null,'Each accepted command changes the shared scene immediately.','Text and controls use the same ordered message log.'],
 ['motion','lib/motion.js','Stack effects without moving the sleigh off course',null,null,'Each effect keeps its own start time. Turning preserves the current position.','A viewer joining mid-storm sees the remaining seconds of the same blizzard.'],
 ['write','resources.js','Serialize the room','export class VillageRoom','export class VillageEvents','One node owns the ordered chat log and the shared effects.','One hot record makes this a small-room demo.'],
 ['push','resources.js','Notify connected viewers','export class VillageEvents',null,'Harper subscriptions signal that the room changed.','Each browser coalesces signals and fetches the latest snapshot. Periodic reads repair missed signals.'],
 ['gesture','web/interact.js','Throw an elf',null,null,'Translate a mouse or finger gesture into village coordinates.','One release position and velocity let every browser replay the same throw without streaming every pointer movement.']
],
25:[
 ['payment','web/cases.js','Detect failed purchases','export function routePayment','export function lanesAfterChange','Compare device health with successful purchases.','A backup only helps if traffic reaches it.'],
 ['capacity','web/cases.js','Protect capacity','export function lanesAfterChange','export function acceptSale','Check the size of a maintenance request before taking lanes offline.','A single change can affect every waiting shopper.'],
 ['stock','web/cases.js','Authorize a sale','export function acceptSale','export function simulate','Decide who can sell the final unit when replication stops.','Local stock can be stale even when both shops are online.'],
 ['store','resources.js','Load the workload',null,null,'Harper stores fictional checkout attempts. The browser replays them under each policy.','The simulation never changes a customer wallet.']
],
23:[
 ['checkout','resources.js','Accept an order',null,null,'Use the browser wallet to check out. Record how long payment took once the transaction succeeds.','A timing error cannot undo a completed order.'],
 ['retry','../day-15-christmas-market/lib/commerce.js','Prevent duplicate charges','export async function checkout','const locked','Compare the contents of the bag with the receipt already saved for this key.','Retrying the same checkout returns its original receipt. A different bag needs a new key.'],
 ['commit','../day-15-christmas-market/lib/commerce.js','Pay for the whole bag','const locked','export function history','Lock inventory in a consistent order, check each item, then save the parcel and wallet together.','If any item fails, the transaction rolls back so you never pay for a partial bag.']
],
24:[
 ['owner','resources.js','Find my packages','export class HolidayParcels','let times','Use the wallet cookie to find the orders this browser can view.','A shared tracking link only selects a parcel in your own list.'],
 ['dispatch','resources.js','Remember dispatch','let times',null,'Save the first dispatch time for each tracking number in a private manifest.','Opening the page again or switching tabs keeps the same departure time.'],
 ['history','../day-15-christmas-market/lib/commerce.js','Rebuild the timeline','export function history',null,'Compare server time with the five simulated milestones and look up returns.','Even if you close the page for two minutes, the delivery history catches up when you return.'],
 ['schema','schema.graphql','Store the manifest',null,null,'Each wallet has a record of dispatch times in Harper.','Orders stay in the wallet while this table tracks the delivery simulation.']
],
22:[
 ['transfer','web/sync.js','Send missing chunks','export async function upload',null,'Ask Harper which 32 KiB pieces already exist before uploading bytes.','Retry the same file to reuse blocks that arrived before a disconnect.'],
 ['store','lib/drive.js','Store one copy','async function put','const usage','Check the content hash and count only new bytes against the shared quota.','A copied file can reuse its entire manifest.'],
 ['commit','lib/drive.js','Protect competing edits','export async function operate',null,'Compare the starting version with the latest version before saving.','If Santa saved first, the client can keep a separate copy.'],
 ['harper','resources.js','Serialize writes','export class PoleDrive',null,'Use a Harper row lock on one owner for the shared directory.','Publish a manifest only after checking every chunk.']
],
19:[
 ['commit','resources.js','Save a score','const data = await transaction','return { data','Each request locks the shared board, applies the validated change and saves it in one Harper transaction.','Without the lock, simultaneous readers could each save an older copy and erase the other player’s progress.'],
 ['bests','lib/board.js','Keep personal bests','function finish(run)','for (const run of','Take the player off the live list and keep the stronger result for this village. Sort the saved scores and trim the list to 50.','One browser can hold a personal best in every village. A weaker replay leaves the earlier best intact.'],
 ['public','lib/board.js','Share public scores','export function snapshot',null,'Build a snapshot of current runs and saved scores. Each active entry includes the time when its live indicator expires.','The public projection leaves out the private key, drop history and roof seed. Spectators see standings without watching anyone play.'],
 ['stream','resources.js','Stream changes','export class ChimneyLive',null,'A WebSocket connection subscribes to Harper changes before reading the initial standings. Each saved change triggers a fresh snapshot.','Subscribing first closes the gap between reading the board and listening for updates. Reconnecting clients get the current standings.'],
 ['rank','web/app.js','Rank the players','const players = new Map()', "$('#live span')",'Start with saved scores, replace them with active runs, then sort by score, start time and player ID.','Using a player ID as the map key keeps a player from appearing twice. A new run can climb from zero even if that player already holds a high score.'],
 ['motion','web/app.js','Animate a pass','const old = new Map(', 'for (const id of','Reuse each player’s row and measure how far it moved when the order changed. Animate that distance back to zero.','A stable row lets viewers follow one player across ranks. Players who prefer reduced motion see the new order immediately.']
],
18:[
 ['seats','lib/seats.js','Manage ten seats','export function admit',null,'Under one Harper row lock, admit ten writers in arrival order and queue the rest.','Real activity resets the six-minute deadline. Only the last minute shows a warning.'],
 ['socket','resources.js','Live updates','export class FolioLive',null,'Broadcast pointers and selections to connected writers. A saved edit wakes other editors to request the latest changes.','The server checks the seat before each edit. Moving a pointer never creates a revision.'],
 ['route','lib/routing.js','Route edits','export async function routeSync',null,'The West host forwards sync requests to Central. Local development stays on this machine.','A node lock protects one host. If Central is unavailable, tabs queue changes and retry.'],
 ['merge','lib/room.js','Merge edits','function mergeEdit','function discuss','Apply a binary Yjs update to the current shared copy. Check the resulting document before saving.','Each insertion has a stable identity, so two writers can type in the same sentence.'],
 ['save','resources.js','Commit on Harper','export class FolioSync','export class FolioLive','Lock the room for a short transaction and return the changes since the last sync.','A writer holds the lock only for the commit. Everyone can keep typing.'],
 ['presence','resources.js','Share presence','const peers','export class FolioSync','Share short-lived coordinates between workers on one host.','Only a broad menu label crosses the wire while a menu is open. Pointer motion never enters the revision log.'],
 ['notes','lib/room.js','Keep a thread','function discuss','export function sync','A thread keeps two relative positions and the original quote.','Nearby edits can move the selection. The quote survives even if the whole passage disappears.'],
 ['schema','schema.graphql','Room storage',null,null,'Harper stores the notebook and its seat queue in separate private records.','Only the sync route can apply changes. Recent revisions and named drafts have separate limits.']
],
17:[
 ['route','lib/placement.js','Choose an owner',null,'export function project','Turn a post ID into one of 42 positions on a circle. Its color tells us which shard owns the count.','Shard 7 gets one position from each shard. The other 36 positions keep their owners.'],
 ['count','lib/placement.js','Group the likes','export function project','export function workload','Count unique Day 6 edges by target. Store each target with one owner.','Only aggregate counts cross into Day 17. Rebuilding also removes deleted likes.'],
 ['mirror','resources.js','Reconcile with Commonroom','async function reconcile','export class ShardView','Refresh the six private rows when Commonroom changes.','The revision lets readers detect changes during a scan. This is a local read model, not a second source of truth.'],
 ['burst','lib/placement.js','Split a hot key','export function workload',null,'Distribute eight equal streams across the available owners.','These rates are calculated in the browser and never enter the community feed.']
],
21:[
 ['jobs','lib/scheduler.js','Schedule work','function enqueue','function fault','Each toy gets an ID and a due time. The earliest due job comes first.','A bounded sorted list fits the workshop. A larger queue would need an index on due time.'],
 ['leases','lib/scheduler.js','Recover a claim','function workers','function floor','Renew live claims, release expired ones and wait before retrying.','The assigned elf can change while the toy stays on the belt.'],
 ['receipt','lib/scheduler.js','Prevent duplicates','export function deliver','function workers','Check the attempt and ownership before releasing a gift.','A returning worker cannot deliver an old claim.'],
 ['metrics','lib/scheduler.js','Connect Day 16','function floor','export function advance','Step the same nine machines, then process readings through the Day 16 pipeline.','Both views inspect the same saved floor.'],
 ['commit','resources.js','Commit the shift','async function update','async function read','Central and West each own a separate workshop record. A node lock coordinates commands with that server’s timer.','The claim and delivery receipt are saved with the machine state.']
],
20:[
 ['probe','resources.js','Send a pulse','export class PulseProbe',null,'Write a unique marker to the serving node. Ask the other region to read that same marker.','Harper handles replication. The only data the probe sends directly to the other node is the lookup key.'],
 ['read','resources.js','Read on the peer','async function read(id)','export class PulseProbe','Look up the marker on the node that received the read request. Return its region and the stored source.','The destination must observe the write through its own copy of the table.'],
 ['confirm','lib/model.js','Verify the result','export async function checkMarker',null,'Check the responding region, marker ID and original writer. Retry a missing marker a few times.','A successful read proves visibility for this marker. The measured time includes network travel and retries.'],
 ['tables','schema.graphql','Define the tables',null,null,'Three private tables hold brief activity batches, tab presence and probe markers.','The same schema runs locally and in Fabric. Expiration limits how long observations stay in the tables.'],
 ['batch','lib/collector.js','Batch activity','let pending','async function recent','A worker groups observations for 750 milliseconds, keeping counts even when the sample list fills up.','The app can respond without waiting for a telemetry write. A failed batch leaves a gap in the feed.'],
 ['feed','resources.js','Stream the map','export class PulseFeed','async function read(id)','Send viewers the latest totals and only the events they have not already received.','Viewers on one worker share a snapshot. The server removes private tags before sending each personalized update.']
],
16:[
 ['schema','schema.graphql','Keep a shift private',null,null,'The durable log, saved readings, rollups and checkpoints live in one bounded private Harper record.','This deliberately small transactional model shares a storage failure domain; it is not a distributed broker.'],
 ['ingestion','lib/pipeline.js','Validate and durably buffer','export function validateFrames','function aggregate','Accept only fixed machine labels and numeric readings. Immutable sequence receipts make retries safe.','Ingestion is acknowledged only after the Harper transaction commits. Full queues reject new work for later retry.'],
 ['rollups','lib/pipeline.js','Aggregate by collection time','function aggregate','export function processBatch','Minute and hourly buckets retain count, sum, min and max. Late data updates its original time bucket.','Gauge averages use sum divided by count. Cumulative production counters require differences to obtain throughput.'],
 ['worker','lib/pipeline.js','Replay without double counting','export function processBatch','export function control','Save readings and aggregates before advancing the checkpoint. The fault exercise persists the intermediate state.','A saved sequence marker prevents replay from changing rollup totals a second time.'],
 ['runtime','resources.js','Persist and process on Harper',null,null,'Private credentials, origin validation, transactions and background processing connect the real stages.','The background scan runs without dashboard reads. Locks and a persisted next-run time coordinate runtime threads.'],
 ['simulation','web/model.js','Simulate the workshop honestly',null,null,'Each regional scheduler steps the same nine-machine model used in the private sandbox.','Only this factory is simulated. Its emitted frames pass through the real Harper ingestion and processing path.']
],
15:[
 ['statement','lib/statement.js','Trace a wallet change','export function movements','export function trackedWallet','Compare the prior and updated ledger to find new movements. The changes must add up to the difference in the wallet balance.','The statement can show individual earnings even when the ledger rolls repeated actions into one entry.'],
 ['privacy','lib/statement.js','Protect personal details','function publicMovement','export async function operatorRows','The public operator view receives a limited summary. Your detailed wallet statement stays private.','Keeping the two views separate lets everyone observe payments without exposing personal holdings.'],
 ['schema','schema.graphql','Keep the market private',null,null,'Wallet, stock, registry, exchange and movement tables share one private database.','The cookie identifies a server-side wallet; it does not contain a balance.'],
 ['locks','lib/store.js','Lock, check, then commit',null,null,'Every purchase and refund locks the wallet followed by the selected inventory record.','The default lock scope coordinates replicated tables. Coordination errors never trigger a node-local fallback.'],
 ['ledger','lib/domain.js','Keep Mrs. Claus’s receipts',null,null,'Bounded idempotency records, full-refund guards and balanced journals preserve money and ownership.','Stock rolls over once per UTC day under its lock; wallet money never refills daily.'],
 ['routes','resources.js','Recover a missing reply',null,null,'Same-origin cookie-authenticated routes serve the market. The failure exercise delays only a committed response.','The browser recovers with its original request key. A timeout is not proof that the transaction failed.']
],
14:[
 ['schema','schema.graphql','Save a private crawl',null,null,'Private Harper tables hold the run, its discovered pages, and shared admission state.','An explicit expiry check protects access; tab session credentials are hashed before storage.'],
 ['destination','lib/crawler.js','Validate the destination','export function normalize','export function domainOf','Restrict URLs to public HTTPS destinations and reject private network addresses.','The fetcher pins a validated DNS address to the TLS connection, rather than trusting a second lookup.'],
 ['fetch','lib/crawler.js','Fetch with a strict budget','export async function fetchPage','export function robotRules','Make a real HTTPS request with a timeout, a streaming byte ceiling, and no automatic redirects.','No cookies, authentication, or website scripts are passed through. Every redirect is checked separately.'],
 ['parse','lib/crawler.js','Read pages and discover links','export function parsePage','export function makeRun','Extract text and normalized links, honor page indexing preferences, and hash text for duplicate detection.','The portal renders text, not untrusted HTML. The source website’s scripts never execute in this reader.'],
 ['schedule','lib/engine.js','Reserve the next request','async function claim()', 'async function tick()','A shared locked coordinator reserves requests, checks domain pacing and crawl rules, and leases work to one worker.','Coordination is scoped to one authoritative Harper node. Interrupted page requests are not silently repeated.'],
 ['commit','lib/engine.js','Fetch and save the outcome','async function tick()',null,'Perform the request outside the lock, then verify the lease and persist its result.','Domain pacing is extended after completion; slow-down responses stop the crawl and impose a cooldown.'],
 ['orbit','web/graph3d.js','Orbit a real 3D layout',null,null,'Stable three-dimensional coordinates are rotated around two axes and projected with perspective.','Depth changes node size and draw order. Geometry is a visualization of discovery, not a measured network location.'],
 ['routes','resources.js','Expose the bounded explorer',null,null,'Authenticated session reads and actions run on the authoritative crawl node. A background timer advances the crawl.','Reading a snapshot does not perform a crawl step. Progress is polled, not pushed through a native subscription.']
],
13:[
 ['schema','schema.graphql','Store the city and visitor presence',null,null,'Private Harper tables hold the shared fleet, ride requests and short-lived visitor presence.','Visitor credentials are hashed; snapshots expose only public visitor labels.'],
 ['match','lib/domain.js','Find and reserve a nearby driver','export function match','export function action','H3 cells shortlist available cars. Connected street routes rank the candidates and reserve one car for the offer.','This is a bounded Denver simulation, not live traffic or a production navigation service.'],
 ['handoff','lib/city.js','Keep the handoff with its requester','export function cityAction','export function releaseAbandoned','A visitor can accept or decline only rides they requested. Everyone can watch the shared city.','Abandoned unaccepted offers release their cars after the visitor lease expires.'],
 ['commit','resources.js','Commit shared decisions under a lock','async function mutate','export class NightStart','Harper locks the city record across workers before validating and saving a change.','One authoritative node serializes this bounded public city; it is not a multi-writer dispatch design.'],
 ['presence','resources.js','Share cursors and selected riders','export class NightPresence','let streams','Validated cursor coordinates and visitor activity are persisted in Harper with a short lease.','The UI throttles cursor reports; the server limits write frequency and room size.'],
 ['live','resources.js','Push the saved city to every visitor','export class NightEvents','let running','Native Harper subscriptions publish committed city snapshots and active visitor presence.','Cars move in the server simulation; the browser renders the saved positions.'],
 ['routing','lib/routing.js','Keep one city across regions','export async function forwardNight',null,'The secondary node forwards API calls and live streams to one explicit primary.','If the primary is unavailable, requests fail instead of creating a conflicting city.']
],
12:[
 ['schema','schema.graphql','Keep media and publication state private',null,null,'Harper Blob fields store the original and encoded media. Publication state controls readiness.','Browser-reported playback summaries expire after one hour. Raw tables are not exported.'],
 ['publish','resources.js','Verify assets before publication','async function ready()', 'export class PremiereCatalog','Each immutable asset is imported under a local record lock and verified against the release checksum.','A release is advertised only after every asset is present. Interrupted imports can resume; FFmpeg runs outside the request path.'],
 ['serve','resources.js','Serve real media bytes','export class PremiereMedia','export class PremiereMeasurements','HLS playlists refer to versioned Harper Blob routes. Responses support ETags, byte ranges, and streaming.','Unpaced assets are cacheable. Controlled speed experiments use no-store and stream their actual bytes at the selected rate.'],
 ['pace','lib/delivery.js','Pace the response body','export function pacedBlob','export function reportInput','The server yields bytes over time at a chosen bitrate. The player adapts from the transfer it observes.','This is a bounded, per-request experiment, not a shared-link network emulator or CDN.']
],
11:[
 ['schema','schema.graphql','Remember the last safe timestamp',null,null,'Three private records per assigned node retain a high-water timestamp and twelve recent specimens each.','High-water marks never expire. Keeping them is essential to restart safety.'],
 ['generator','lib/generator.js','Pack a time-sortable ID','export function pack','// Isolated','BigInt packs timestamp, worker and sequence into 63 usable bits. JSON carries the result as a decimal string.','Clock rollback and sequence exhaustion stop generation instead of silently repeating an ID.'],
 ['persist','lib/store.js','Reserve one millisecond per batch','export async function issueWorker',null,'Lock the logical worker, generate a bounded batch, then commit the timestamp before returning.','There is no per-ID database call. Local locks protect each worker; permanent disjoint worker ranges separate the live nodes.'],
 ['geometry','web/crystal.js','Draw every bit into the branches',null,null,'A reversible bit permutation and 22 branch positions preserve every bit in the exact SVG geometry.','Distinct IDs have distinct vectors. Tiny raster previews may still look similar.'],
 ['experiments','lib/generator.js','Test failure without changing the server clock','export function experiment',null,'Synthetic clock rollback, sequence overflow and duplicate worker identities exercise the same generator.','The browser simulation is labeled separately from real Harper generation and persistence.']
],
10:[
 ['schema','schema.graphql','Declare the native search indexes',null,null,'Audited Harper tables store river and geographic records. FullText fields declare native indexes; they are not stored values.','Original names remain intact. Folded search fields support accent-insensitive queries; stop-word removal is disabled.'],
 ['query','lib/search.js','Combine prefix search and geography','export function queryFor',null,'Native prefix or fuzzy-prefix matching ranks names, while indexed country and region conditions narrow the results.','The API controls fields, page sizes and offsets. Search ranking describes text relevance, not river size or popularity.'],
 ['read','resources.js','Return a bounded page','export class AtlasSearch',null,'Consume the native async search, retain one extra result for pagination, and report actual server lookup time.','A loading or unavailable index produces an error rather than fabricated results. No public mutation or import endpoint exists.'],
 ['coordinates','resources.js','Attach coordinates and their evidence','async function attachEndpoints','const json','Join each bounded search result to its audited upstream point, mouth evidence, and separately reported coordinates.','Approximate upstream positions come from national named geometry. Mouths require independent receiving-water evidence or an official coordinate. Unresolved rivers remain searchable.'],
 ['enrichment','lib/import-endpoints.js','Load audited coordinate outcomes',null,null,'Offline processing evaluates U.S., Canadian, and Mexican national datasets. Harper imports compact outcomes and source attribution in committed batches.','Raw river networks stay outside the app. A version mismatch stops the import until an explicit migration; saved progress coordinates startup workers.'],
 ['import','lib/import.js','Import once, resume safely',null,null,'An operator-enabled import streams the compressed directory into batches of 250 and checkpoints each commit.','Record locks coordinate startup workers. All search indexes are built and maintained by Harper.']
],
9:[
 ['schema','schema.graphql','One record per seat',null,null,'Each seat has independent ownership, expiry and revision data. Visitor lock keys coordinate checkout batches.','The original sale record is used only for a one-time migration, never for reservations.'],
 ['ownership','lib/domain.js','Reserve, confirm, release',null,null,'The four-seat limit, lease identity and checkout deadline are checked inside the reservation transaction.','Repeated confirmations preserve the original expiry. Expired selections cannot confirm a newer hold.'],
 ['lock','lib/store.js','Lock the group, commit together','export async function changeSeats','export async function expireSeat','Lock this visitor, then the selected seats in sorted order. Validate the whole group before staging writes.','Different visitors choosing disjoint seats share no application lock. A failed save or validation aborts the entire group.'],
 ['live','resources.js','Push updates over WebSocket','let streams',null,'Subscribe to seat changes and send current snapshots after commits. Expiry locks only the affected seat.','Snapshots use the sum of seat revisions, avoiding a shared counter or activity-record lock.']
],
8:[
 ['schema','schema.graphql','Store the pending work',null,null,'A bounded private session holds delivery jobs and the recipient inbox in its own database.','One record makes inbox insertion and completion atomic; the demo expires after one hour.'],
 ['accept','lib/domain.js','Accept once, return quickly','export function enqueue','// One urgent','Stable event IDs deduplicate driver requests; routine orders cannot use the reserved urgent allowance.','The API persists pending work; it does not wait for a delivery attempt.'],
 ['claim','lib/domain.js','Reserve urgent capacity','export function claim','export function finish','One driver-request slot is independent of four routine slots. Expiring claims recover interrupted work.','Routine work is paced without blocking urgent requests. Twelve admission places are reserved for urgent work.'],
 ['retry','lib/domain.js','Retry and commit the inbox','export function finish','export function action','Transient failures schedule bounded exponential retries with jitter.','Inbox insertion and completion share a locked transaction. External push providers would require additional handling.'],
 ['customer','resources.js','Scope the customer view','function snapshot','async function mutate','Customer links receive only their order data; credentials are never included in snapshots.','The customer credential may acknowledge the current request but cannot send jobs or control processing.'],
 ['reply','resources.js','Authorize customer replies','export class DispatchAction','let streams','Only the owner sends work or changes processing. Customer links may acknowledge the current delivered request.','Read-only links cannot reply; the domain verifies that the request belongs to this order and is still current.'],
 ['lock','resources.js','Coordinate background processing','async function mutate','export class DispatchStart','US Central handles delivery and locks each session across its workers. West forwards requests to Central.','This deliberately bounded model keeps the delivery state and inbox together.'],
 ['live','resources.js','Subscribe and recover','let streams',null,'Native subscriptions update the browser; a separate background loop processes stored work.','The loop restarts with Harper and recovers expired claims. It does not depend on an open browser.']
],
7:[
 ['schema','schema.graphql','Keep the transcript private',null,null,'One bounded conversation record contains ordered messages and hashed credentials.','The demo caps conversations at 200 messages; raw tables are private.'],
 ['send','lib/domain.js','Retry without duplicate messages',null,null,'A client ID survives retries. Messages receive their sequence inside the conversation transaction.','A retry returns the original message; reusing its ID with different text is rejected.'],
 ['identity','resources.js','Remember this browser','function credential','async function change','HttpOnly cookies carry random credentials. Harper stores only their hashes.','Customer and support cookies are separate. No credential goes into a query string.'],
 ['transaction','resources.js','Serialize each conversation','async function change','export class ChatStart','West forwards chat requests to Central, where a record lock serializes changes to each conversation.','Ordering and retry checks run inside the same transaction; separate conversations have separate locks.'],
 ['pair','resources.js','Open a private support link','export class ChatPair','let streams','A private link exchanges its fragment secret for a browser cookie, granting access to one conversation.','The link lasts until conversation expiry or deletion. Creating a replacement revokes earlier support access.'],
 ['live','resources.js','Reconnect and expire','export class ChatEvents',null,'A conversation subscription prompts the client to fetch authoritative stored messages.','Expiry is enforced on every read; a bounded sweeper removes inactive conversations.']
],
5:[
 ['schema','schema.graphql','Keep each run isolated',null,null,'A private destination, bounded run, and individual click records expire after one hour.','The day has its own database and never changes Day 1 campaigns.'],
 ['resolve','lib/domain.js','Inspect freshness',null,null,'A cache copy reduces destination reads while introducing a freshness deadline.','Explicit invalidation clears that copy when the destination changes.'],
 ['requests','resources.js','Persist before reporting success','export class LaunchAttempt','export class LaunchChange','Admission, resolution, click persistence, and a receipt share a transaction.','The UI reports a redirect decision rather than navigating away.']
],
6:[
 ['schema','schema.graphql','Separate content, identity, and edges',null,null,'Canonical posts and comments are separate from following and like relationships.','Three reusable illustrations use native Harper Blob storage.'],
 ['retention','lib/domain.js','Bound storage without orphan replies','export function evictionIds','export function quota','Evict the oldest whole conversation and its dependent reshares and comments.','Related reactions are removed by the mutation transaction.'],
 ['delivery','resources.js','Persist, notify, and reconcile','export class CommunityEvents',null,'Native control-record subscriptions notify readers to reconcile persisted state.','A bounded shared scheduler is independent of browser count.']
],
4:[
 ['schema','schema.graphql','Separate metadata and text',null,null,'Small metadata records point to bounded text records. All tables remain private.','Paste bodies use Harper native Blob storage outside the metadata record.'],
 ['validate','lib/input.js','Bound and inspect input',null,null,'Enforce UTF-8 size, title length, and allowed expiry choices.','The shared ingress also bounds streamed request bytes before JSON parsing.'],
 ['create','resources.js','Create within the budget','async function create','export class PasteCreate','Count visible paste records and recent creation receipts before storing a new paste.','No cluster lock or shared counter: replication lag makes aggregate storage and creation targets approximate.'],
 ['read','resources.js','Validate before serving a copy','async function read','export class PasteRead','Check local availability before and after reading the application cache.','Expiration is checked on each read. Deletion can take time to reach another server; browser responses use no-store.'],
 ['delete','resources.js','Delete and purge','export class PasteDelete','export class PasteList','Verify the separate deletion credential, then remove the content and cache copy.','Servers exchange deletions in the background. A racing cache fill may linger until its TTL, but cannot bypass missing metadata.']
],
1:[
 ['schema','schema.graphql','Data model',null,null,'Short codes map to destinations. Each click is a separate event; cumulative totals have their own record.','Harper stores these records in the Day 1 database. The tables are private; the application exposes the routes.'],
 ['create','resources.js','Create a link','export class Links','export class Redirect','Validate a destination, allocate a short code, and save its mapping inside a transaction.','The shared creation lock protects code allocation and the demo’s creation quota.'],
 ['codes','lib/domain.js','Allocate a code','const alphabet','export function assertDestination','Generate seven random characters and reject collisions or reserved routes.','The caller holds the creation lock until the mapping is saved.'],
 ['redirect','resources.js','Resolve & redirect','export class Redirect','export class Dashboard','Read the mapping, record a GET visit, then return an HTTP 302 to the destination.','HEAD inspections do not create click events. Bot GET requests can still count.'],
 ['count','lib/campaigns.js','Count a visit','export function clickAccounting',null,'Store a unique click event and increment the cumulative total within one transaction.','An atomic delta avoids overwriting another concurrent increment.'],
 ['subscribe','resources.js','Subscribe to changes','function feed(', 'export class LinkFeed','Subscribe to Harper table changes and stream notifications to connected clients.','The subscription is backend functionality. Browser rendering and chart code are omitted.']
],
2:[
 ['schema','schema.graphql','Bucket schema',null,'type DemoQuota','One private record holds each client’s tokens, refill timestamp, and admission totals.','Session plus client key identifies the bucket; different clients have separate allowances.'],
 ['algorithm','lib/bucket.js','Refill & consume','export function snapshot','export function validate','Refill from elapsed time, cap at capacity, then spend one token or calculate a retry delay.','Capacity and refill rate are inputs to the same algorithm, not separate implementations.'],
 ['request','resources.js','Lock & respond','export class Attempt','export class State','Lock the bucket, compute a decision, save it, and return 200 or 429.','West forwards requests to Central. A transaction and record lock serialize decisions for each bucket there.'],
 ['configure','resources.js','Save the policy','export class Configure','let activeConnections','Persist the chosen capacity and refill rate, and reset the bucket to full.','Changing settings preserves accepted and rejected lifetime totals.'],
 ['policy','lib/bucket.js','Resolve the policy','export function policyFor','export function validateSettings','Use saved per-client settings when present; otherwise fall back to the default policy.','The selectors below and above edit the same playground settings.']
],
3:[
 ['schema','schema.graphql','Cache schema',null,null,'The origin and cached snapshot live in distinct Harper tables. Visits and push events are tracked separately.','The cache table’s default expiration is overridden per entry by the source adapter.'],
 ['origin','resources.js','Read the origin','async function origin','PageCache.sourcedFrom','Read the origin table and record the fetch. Optional upstream delay is explicitly simulated.','Direct reads use this helper without going through PageCache.'],
 ['source','resources.js','Cache source','PageCache.sourcedFrom','  async *subscribe','Register the native source adapter and set the freshness deadline for each loaded record.','Passive modes use the selected TTL. Active modes use the session deadline for cleanup, not a short freshness timer.'],
 ['request','resources.js','Choose the read path','export class CacheRead','export class CacheState','Route requests either to origin or through the native Harper cache.','mustRevalidate waits for fresh data except in stale-while-revalidate mode.'],
 ['push','resources.js','Listen & push','  async *subscribe','export class CacheStart','Subscribe to origin-table changes and deliver native cache update or invalidation events.','This runs independently of browser reads. Inspection polling only observes the result.'],
 ['change','resources.js','Change the origin','export class CacheChange','export class CacheInvalidate','The sale changes the origin price and version with atomic relative updates.','The sale handler does not update the cache. Active-cache subscriptions propagate the change.'],
 ['invalidate','resources.js','Invalidate a copy','export class CacheInvalidate',null,'Explicitly invalidate the selected cache entry. A subsequent read reloads it.','Invalidation does not itself fetch a replacement record.']
]};
const boothSpecs = [
 ['routing','lib/booth-routing.js','One booth across two regions','export async function forwardBooth',null,'The secondary region forwards booth requests to one explicit primary. Both tabs remain on the Advent website.','One writer owns admission and cleanup. If it is unavailable, the booth pauses instead of overselling seats; Premiere remains available.'],
 ['limits','lib/booth-domain.js','Keep the booth small','export const HOUR','export function fault','Twenty active seats, three stored clips per visitor, and separate 24-hour seat and 48-hour clip lifetimes bound this demo.','Limits are enforced on the server. Browser cookies identify visitors; this is not verified identity.'],
 ['reserve','lib/booth-domain.js','Reserve work before encoding','export function reserve','export function publish','Check seat capacity and current clip count before granting one short encoding lease.','Deleting a clip frees a slot. An expired lease allows processing to recover after an interrupted upload.'],
 ['encode','lib/booth-encode.js','Encode a small, playable clip','export async function encodeClip',null,'FFprobe checks the input; FFmpeg produces a ten-second-or-shorter 360p MP4 and a JPEG thumbnail.','Harper stores and serves the results. FFmpeg performs the encoding; size limits and temporary-file cleanup bound its work.'],
 ['publish','lib/booth-resources.js','Publish video and thumbnail','export class BoothPublish','export class BoothDelete','Encode the take, then save video and thumbnail as Harper Blobs and commit the clip metadata.','A seat is claimed only on successful publication. Replacing a clip does not extend the existing seat.'],
 ['delete','lib/booth-resources.js','Delete a clip and free its slot','export class BoothDelete','export class BoothInfo','Check the visitor owns the clip, then delete its Blob record and remove the clip from the stored list.','This removes both media fields, not just the visible card. Copies downloaded by others cannot be recalled.'],
 ['expire','lib/booth-resources.js','Expire clips under a shared lock','async function control','export class BoothState','Each operation prunes expired clips and deletes their media records. A background sweep also runs every 30 seconds.','All live booth operations route to one designated node. Its node-scoped lock serializes workers; outages pause the booth rather than opening another set of seats.'],
 ['serve','lib/booth-resources.js','Play real stored video','export class BoothMedia','export class BoothThumbnail','Read the Harper Blob only after checking the clip still exists, and support byte ranges for playback and seeking.','Unlisted links are accessible to anyone who has the URL. Expired or deleted clips return 410, and delivery has a daily byte allowance.']
];
export async function walkthroughData(day,variant){
 const example=examples[day];if(!example)return null;
 const sections=[];
 for(const [id,file,title,start,end,summary,why] of (variant==='booth'&&day===12?boothSpecs:specs[day])){
  const source=file==='scripts/day26-integration.mjs'?resolve(root,file):resolve(root,'examples',example,file);
  const raw=await readFile(source,'utf8');
  const formatted=await format(raw,{parser:file.endsWith('graphql')?'graphql':'babel',printWidth:68,singleQuote:true});
  let a=start?formatted.indexOf(start):0;if(a<0)throw Error(`Missing walkthrough start: ${day} ${id} ${start}`);
  let b=end?formatted.indexOf(end,a+1):formatted.length;if(b<0)throw Error(`Missing walkthrough end: ${day} ${id} ${end}`);
  const code=formatted.slice(a,b).trim();
  sections.push({id,file,title,summary,why,code});
 }
 return {day,example,sections};
}
export async function writeWalkthrough(day,dest){
 const data=await walkthroughData(day);if(!data)return;
 await writeFile(resolve(dest,'code.json'),JSON.stringify(data));
 if(day===12)await writeFile(resolve(dest,'code-booth.json'),JSON.stringify(await walkthroughData(day,'booth')));
 for(const file of ['code.js','code.css'])await copyFile(resolve(root,'hub/walkthrough',file),resolve(dest,file));
}

export async function linkWalkthrough(day,dir){
 const pages=day===12?['index.html','premiere/index.html','booth/index.html']:['index.html'];
 for(const path of pages){
  const page=resolve(dir,path);
  let html=await readFile(page,'utf8');
  if(!html.includes('href="#code-walkthrough"')){
    html=html.replace(/(Advent hub<\/a>)/,'$1<a href="#code-walkthrough">Explore the code</a>');
    await writeFile(page,html);
  }
  if(!html.includes('data-code-walkthrough="'+day+'"') || !html.includes('href="#code-walkthrough"') || !html.includes('/code.js') || !html.includes('/code.css'))throw Error('Missing code walkthrough on Day '+day+' '+path);
  const data=JSON.parse(await readFile(resolve(dir,html.includes('data-code-variant="booth"')?'code-booth.json':'code.json'),'utf8'));
  if(!data.sections.length || data.sections.some(s=>!s.code||!s.summary||!s.why))throw Error('Incomplete code walkthrough on Day '+day);
 }
}
