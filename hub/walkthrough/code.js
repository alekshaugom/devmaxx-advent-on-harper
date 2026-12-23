(async()=>{
 const host=document.querySelector('[data-code-walkthrough]');if(!host)return;
 const day=Number(host.dataset.codeWalkthrough),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const booth=day===12 && host.dataset.codeVariant==='booth';
 const modes={ttl:['Read-through','Wait for the source when a copy is missing or expired.','source'],direct:['Direct Harper origin','Read ProductOrigin directly; PageCache is bypassed.','origin'],swr:['Stale-while-revalidate','Return an expired copy while Harper refreshes it in the background.','source'],'push-update':['Push updates','Origin changes deliver a new value to the cache before the next request.','push'],'push-invalidate':['Push invalidation','Origin changes invalidate the copy. The next request reloads it.','push']};
 const rules=day===30?[
 [/const frozen/,'Check the pipes','The cold snap shuts off both kettles for four seconds. Stored cocoa still works.'],
 [/const staffed/,'Match bears to kettles','An extra kettle needs an operator. When Maple handles the flask alone, both kettles stay idle.'],
 [/prepared\[i\]/,'Check the previous second','A batch needs two uninterrupted seconds at the same station.'],
 [/const poured/,'Draw from the flask','Pour just enough to cover the shortfall, up to the remaining reserve.'],
 [/const give/,'Limit the handoffs','Each bear can serve at most one passenger this second.'],
 [/const ready/,'Count waiting mugs','Subtract handoffs from the mugs on hand and the drinks just poured.'],
 [/freezeAt =/,'Start the outage','The first frozen second follows the current handoff.'],
 [/Math.floor/,'Choose the mug','Only one mug per spout can sit under the stream at a time.'],
 [/reserve -=/,'Spend the reserve','Only drinks poured from the flask reduce its remaining supply.'],
 [/trace.push/,'Keep a snapshot','The replay reads the settings in effect during that second.'],
 [/commit\(\)/,'Advance the clock','The simulation updates its totals once per second.'],
 [/deadline\(\)/,'Check the stop length','The express train leaves after ten seconds instead of twelve.']
 ]:day===28?[
 [/preview_construction/,'Preview a design','The assistant can prepare a plan. Only the player can spend Santa Bucks by accepting it.'],
 [/occupied.has/,'Check the snow','Every tile in the new footprint has to be free.'],
 [/used\(p.edits/,'Limit the footprint','An edit can use only the tiles left in this wallet’s rolling 80-tile allowance.'],
 [/wallets.lock/,'Lock the wallet','An approval waits for any other purchase to finish before checking the balance.'],
 [/table.lock/,'Serialize village changes','Central checks one village update at a time.'],
 [/pay\(wallet/,'Charge once','A retried approval returns the original receipt without advancing the village version.']
 ]:day===31?[
 [/rtt/,'Estimate network delay','A short round trip reduces the effect of queues. Half the trip estimates the return journey.'],
 [/recent/,'Limit the launch history','Keep a short window for deduplication. Only the newest flashes are animated.'],
 [/lock\(/,'Serialize launches','A node-scoped lock protects the counter on the designated writer.'],
 [/subscribe|yield/,'Signal a change','Subscribers refresh their snapshots when the launch log changes.']
 ]:day===29?[
 [/a.id - b.id/,'Resolve a tie','Earlier orders have lower sequence numbers.'],
 [/maker.price/,'Use the resting price','The waiting order sets the price for these shares.'],
 [/Math.min/,'Bound the fill','Only the smaller of the two remaining quantities can trade at once.'],
 [/free.cash/,'Reserve funds','An open bid commits its full remaining quantity at the limit price.'],
 [/user.key/,'Recognize retries','The latest successful ticket can be replayed without another trade.'],
 [/Exchange\.lock\(key/,'Lock the order book','Concurrent orders on this node wait for the current transaction to finish.'],
 [/Wallet\.lock/,'Lock the wallet','Check the spendable balance before committing any cash movement.'],
 [/unchanged: true/,'Skip the full response','The portfolio already reflects this book sequence and bank revision.'],
 [/markAt:|const latest/,'Time the last trade','A refresh is not a trade. The timestamp comes from the fill that set this price.']
 ]:day===26?[
 [/lodge-v1|Stock\.get/,'Read one hotel','The key lodge-v1 identifies one shared inventory record in Harper. Switching roles changes how the browser presents it.'],
 [/Wallet\.get|owner\(/,'Find this guest’s wallet','The visitor’s cookie identifies the wallet. Other guests can see availability without seeing its balance.'],
 [/return view/,'Return the current snapshot','The response includes the room calendar and current stays. Only the booking owner receives a private reservation key.'],
 [/Wallet\.lock/,'Lock the wallet first','Every booking action takes locks in the same order. Another charge to this wallet must wait.'],
 [/Stock\.lock/,'Lock shared inventory','Both guests request the same lodge lock. Only one can change that inventory record at a time.'],
 [/hotel = load|change\(hotel/,'Recheck after waiting','Harper reads the lodge after acquiring the lock. A stale browser map cannot overwrite a newer booking.'],
 [/audit\(|save\(wallet|save\(row/,'Commit room and payment together','When payment changes the balance, the server checks the ledger and saves both records in the same transaction.'],
 [/start < x.end|end > x.start|first < x.end/,'Do the stays overlap?','Both comparisons must be true. Two stays can share a checkout and arrival date without sharing a night.'],
 [/h\.stays\.some/,'Look for conflicts','Check every existing hold and booking for this room, including stays that begin partway through the requested dates.'],
 [/h\.stays\.push|until: now/,'Hold the room for five minutes','The hold reserves every requested night before any payment. Its deadline comes from the server clock.'],
 [/Promise\.all|guests\.map/,'Send both requests together','Two separate wallets each request a hold for exactly the same room and nights. Neither request waits for the other to finish.'],
 [/200, 409/,'One success, one conflict','HTTP 200 means the hold succeeded. HTTP 409 means the room was taken. Sorting lets either guest win the test.'],
 [/shared\.key|shared\.status/,'Share availability safely','The other browser sees the hold but cannot use the winner’s private key to pay or cancel.'],
 [/shared\.until|300000|s\.until > now/,'Check the deadline','Five minutes is 300,000 milliseconds. At the deadline the server drops the unpaid hold before checking another request.'],
 [/h\.dirty|turnover/,'Prepare the room','A vacated room needs cleaning before a new guest can use it tonight.'],
 [/w\.balance < amount|Insufficient funds/,'Check funds before charging','A guest who is short can play Chimney Drop. Finishing a round earns one Santa Buck for every 100 points.'],
 [/w\.balance -=|h\.revenue|w\.ledger|delta:/,'Balance the payment','The guest pays the exact amount the lodge receives. A refund reverses both entries.'],
 [/s\.rate|s\.room = destination/,'Keep the original rate','The stay changes rooms while retaining the agreed nightly price.'],
 [/shiftCompletions|totalJobs|completion =/,'Track this shift','Each browser saves its own housekeeping tasks. Finishing a task contributes to this shift’s completion percentage.'],
 [/nightReport|roomNights|length: 30/,'Count room nights','Each booked room counts once per night. Divide the total by 61 rooms times 30 nights for the average occupancy.']
 ]:day===24?[
 [/owner\(ctx\)|Wallet.get/,'Identify this wallet','Harper looks up orders using the cookie on this request. A parcel number never selects someone else’s wallet.'],
 [/Manifest.lock|transaction\(/,'Coordinate open tabs','Only one writer sets dispatch times for this wallet at a time.'],
 [/dates\[|times\[/,'Keep the original departure','Reuse the stored dispatch time when rebuilding the route.'],
 [/30000|stage:|events.filter/,'Advance the simulated route','The five stops are 30 seconds apart. Server time determines which stops have passed.'],
 [/refundedAt|cancelled/,'Account for returns','Returned gifts are marked individually. Returning everything marks the parcel fully refunded.']
 ]:day===23?[
 [/previous|signature|replayed/,'Recognize a retry','A matching key and bag reuse the saved receipt without a second charge.'],
 [/Stock.lock|Wallet.lock/,'Reserve the records','Concurrent purchases wait for the same wallet or gift before updating it.'],
 [/performance.now|timing|HolidayTiming/,'Measure the work','The server measures elapsed time independently of the browser’s round trip.'],
 [/save\(|transaction\(/,'Commit the checkout','The wallet and stock are saved in one transaction. A failed transaction rolls back its changes.']
 ]:day===19?[
 [/Board\.lock|transaction\(/,'Protect simultaneous updates','Harper coordinates writes to this shared board so two players can score at the same time.'],
 [/row\.save|row\.update/,'Save the new standings','The transaction commits the changed board before subscribers receive an update.'],
 [/bests\.find|old\.score/,'Compare personal bests','Compare this run with the same player’s saved score for this village.'],
 [/bests\.sort|overflow/,'Keep the top 50','The shared list is sorted by score. The first entry outside the top 50 for this village is removed.'],
 [/publicRun|board\.bests/,'Project the public fields','Only the public result and timing metadata are shared with viewers.'],
 [/Board\.subscribe|omitCurrent/,'Listen for changes','The subscription starts before the first snapshot is read, so changes during setup are captured.'],
 [/yield await current/,'Send a fresh snapshot','Each yield sends the current public leaderboard to this WebSocket viewer.'],
 [/close|finally|clearTimeout/,'Release the subscription','Disconnects and time limits close the iterator and free the stream slot.'],
 [/players\.set|players\.get/,'One row per player','A current run takes the place of a saved best until the player finishes.'],
 [/b\.score|a\.start|localeCompare/,'Break ties consistently','Higher scores come first, then earlier starts. The public ID settles an exact tie.'],
 [/getBoundingClientRect|translateY|delta/,'Track the moving row','Measure its old position and slide the same row into its new rank.'],
 [/tick\(/,'Count toward the new score','The displayed number eases toward the latest score while the order already reflects the new total.']
 ]:day===21?[
 [/expires|heartbeat/,'Renew or release','A worker must renew before its lease expires. The sweeper releases abandoned work.'],
 [/attempt|token/,'Fence stale workers','A new claim increments the generation. Returning elves cannot dispatch an older attempt.'],
 [/processBatch|ingest/,'Use the Day 16 pipeline','The same saved floor produces readings and feeds the live monitor.'],
 [/transaction|Shift.lock/,'Serialize the shift','The scheduler and controls commit under a single row lock on one Harper node.']
 ]:day===20?[
 [/Marker\.put/,'Write once','Harper stores a fresh ID and its source region. Fabric replicates the table across this cluster.'],
 [/Marker\.get/,'Check the local copy','The node answering this request looks up the key in its own database.'],
 [/hosts\[peer\]/,'Address one region','A direct node hostname keeps the read from routing back to the writer.'],
 [/result\.region/,'Verify the destination','The response must come from the expected region.'],
 [/result\.source|result\.id/,'Match the write','A matching ID and source confirm that this particular write is visible.'],
 [/observedMs|committed/,'Time the observation','The clock runs on the writer, so the measurement does not depend on synchronized clocks.'],
 [/expiration/,'Expire temporary data','Harper removes old records according to each table’s lifetime in seconds.'],
 [/Batch\.put/,'Share activity','One write carries multiple observations across workers and regions.'],
 [/personalize/,'Keep highlights private','Each viewer gets a match flag without receiving anyone’s cookie or hash.']
 ]:day===17?[
 [/offset === 0/,'Give the new shard a share','Six positions switch to shard 7. Every other position keeps its original owner.'],
 [/kind !==/,'Exclude follows','Day 6 stores follows and likes together. Only reactions belong in these totals.'],
 [/ReactionPartition.lock/,'Coordinate refreshes','One worker at a time rebuilds the six grouped counts.'],
 [/10000 \/ streams/,'Share the burst','Each of eight counters receives 1,250 modeled writes per second.']
 ]:day===15?[
 [/delta\(j\) - delta\(old\)/,'Calculate the change','Only the difference between the old and new running totals belongs in recent activity.'],
 [/changes.reduce/,'Reconcile the balance','The signed sum of movements must equal the change in available Santa Bucks.'],
 [/Wallet\.lock/,'Wait for this wallet','Two purchases using the same balance must take turns.'],
 [/Stock\.lock/,'Check the inventory','The stock lock keeps two shoppers from buying the same last item.'],
 [/transaction\(/,'Keep the records together','Harper commits the related changes as one transaction.'],
 [/publicMovement/,'Limit the public view','The operator sees activity across wallets without receiving private wallet identifiers.'],
 [/replayed/,'Recognize a retry','A repeated checkout with the same key can return the previous result without a second charge.']
 ]:day===16?[
 [/receipts|digest|saved\[/,'Make retries safe','Immutable sequence receipts reject conflicting duplicates. Saved markers stop a replay from incrementing rollups again.'],
 [/processBatch|checkpoint|crashNext/,'Save before acknowledging progress','The worker persists points before the checkpoint. The interruption exercise retains the log for a safe replay.'],
 [/aggregate|stat\.|bucket/,'Preserve mergeable statistics','Group by collection time, retain count, sum, min and max, and update the original bucket for late data.'],
 [/\.lock\(|transaction\(/,'Coordinate the real Harper worker','Lock one private shift and commit its bounded state transactionally.'],
 [/temperature|progress|congestion/,'Browser simulation','Factory dynamics are a toy model, not real hardware telemetry or a Harper benchmark.']
 ]:day===14?[
 [/position3D|azimuth|vertical|ring|radius/,'Place pages in three dimensions','A stable page ID determines its direction; discovery depth determines its shell. New pages do not rearrange existing ones.'],
 [/perspective|1100|depth|Math.cos|Math.sin/,'Project the rotated 3D scene','Rotate points around two axes, then use perspective to make near points larger than distant points.'],
 [/yaw|pitch|zoom/,'Move the camera','Bound the camera controls so orbiting and zooming keep coordinates finite and the map usable.'],
 [/resolvePublic|publicAddress|lookup|servername/,'Validate and pin the destination','Reject non-public DNS answers and connect to a validated address while keeping TLS hostname verification.'],
 [/\.lock\(|transaction\(/,'Coordinate local workers','A private Harper coordinator record serializes admission and request reservations on this local node.'],
 [/lease|token/,'Protect ownership of in-flight work','Only the worker holding the current lease can commit that request’s result. Expired leases are recovered conservatively.'],
 [/robots|isAllowed/,'Respect the site’s crawl rules','Check the cached robots rules before a page request, including redirected destinations.'],
 [/maxBytes|runBytes|pageBytes|size >|timeout/,'Bound download work','Request deadlines and streaming byte limits cap how much work any page can consume.'],
 [/\.put\(|\.save\(/,'Persist the outcome','Commit the crawl state to a private Harper record so the browser can recover it later.'],
 [/noindex|nofollow/,'Respect indexing preferences','Exclude noindex page text from the reader and search, and do not expand nofollow links.']
 ]:day===13?[
 [/gridDisk|latLngToCell/,'Shortlist nearby cars with H3','Convert locations to hexagonal cells and expand the search through neighboring cells.'],
 [/requestedBy/,'Protect the driver handoff','Only the visitor who requested this ride may accept or decline its offer.'],
 [/\.lock\(/,'Serialize the shared city','Lock this city record across workers on its authoritative node before changing ride assignments.'],
 [/\.subscribe\(/,'Subscribe to saved city changes','Harper publishes committed city changes to the live stream.'],
 [/\.save\(/,'Persist the change','Save the staged record inside its transaction.'],
 [/lastSeen|OWNER_LEASE_MS|PRESENCE_MS/,'Expire inactive visitor presence','Presence is short-lived; abandoned offers are released when the owner lease ends.']
 ]:[
 [/@fullText|FullText/,'Declare a native full-text index','Harper builds and maintains a native search index over the declared stored fields. This declaration does not store a value on each record.'],
 [/matches_fuzzy_prefix|matches_prefix/,'Complete the final search term','Native prefix matching completes the last analyzed term. Optional fuzzy-prefix matching tolerates a bounded edit distance.'],
 [/maxIndexLagMilliseconds|waitForIndexMilliseconds/,'Wait for index coverage','Require current coverage and allow a bounded wait while committed changes reach the derived native index.'],
 [/table\.search/,'Search inside Harper','The native full-text predicate ranks candidates; geographic equality conditions narrow them before returning a bounded page.'],

 [/sourcedFrom/,'Connect the cache to its source','Harper calls the registered get method on a miss or expiry, and consumes the source subscription for active updates.'],
 [/mustRevalidate/,'Choose freshness behavior','True waits for a fresh record. The swr mode passes false so an expired copy can return while refresh runs.'],
 [/allowStaleWhileRevalidate/,'Permit background refresh','This source permits stale responses; the request’s mustRevalidate setting still controls whether a caller waits.'],
 [/context.expiresAt|expiresAt: s.deadline|freshUntil/,'Set the record’s deadline','Passive cache entries use the selected TTL. Active entries last until the experiment’s one-hour cleanup deadline.'],
 [/type: 'invalidate'|PageCache.invalidate/,'Invalidate without fetching','Harper marks this cache entry invalid. Fetching the replacement happens on a later read.'],
 [/type: 'put'/,'Push the new value','This event carries the new record into the cache. It avoids a subsequent source fetch to obtain that value.'],
 [/\.subscribe\(/,'Listen to Harper changes','A native table subscription receives change events. This is independent of browser polling or a request to read the cache.'],
 [/omitCurrent/,'Watch subsequent changes','Omit the initial table snapshot and subscribe to changes that occur after the subscription begins.'],
 [/transaction\(/,'Keep related writes together','Harper runs the enclosed work in a transaction. A transaction groups local changes; coordination across servers requires a separate choice.'],
 [/\.lock\(/,'Serialize this record’s decisions','The key-specific record lock prevents simultaneous requests from spending the same available tokens or quota.'],
 [/\.addTo\(/,'Increment without lost updates','Apply a relative delta to the cumulative count rather than overwriting it with a previously read value.'],
 [/__op__: 'add'/,'Apply an atomic relative change','Add the specified amount to the stored field, so concurrent changes do not overwrite one another.'],
 [/\.save\(/,'Persist the mutation','Save changes staged on this record. Enclosing transactions commit related changes together.'],
 [/ProductOrigin\.get/,'Read the source record','Read the product from Harper’s origin table. In the subscription block this materializes a complete record from a change notification.'],
 [/PageCache\.get/,'Read through the cache','Harper resolves the cached record and fetches from its source when the cache policy requires it.'],
 [/ShortLink\.get/,'Resolve the short code','Look up the destination stored under this short-link identifier.'],
 [/ShortLink\.put/,'Store the mapping','Persist the generated identifier and validated destination in Harper.'],
 [/loadedFromSource/,'Observe the path actually taken','Harper sets this flag on the request target when the read went to its source. Waiting on a shared fill can still count as a cache response.'],
 [/randomInt|alphabet\[/,'Generate a random short code','Choose characters using Node’s cryptographic random generator; collision checks happen before the mapping is stored.'],
 [/reserved|exists\(code\)/,'Reject unusable identifiers','Avoid reserved application paths and codes that already have a destination.'],
 [/status: 302|Location: link.destination/,'Send the redirect','Return a real HTTP redirect with the stored destination in the Location header.'],
 [/Retry-After|retryAfter/,'Explain when to retry','A rejected request includes a delay based on when a token or quota becomes available.'],
 [/decision.allowed \? 200 : 429/,'Return the admission decision','Successful admission returns HTTP 200. An empty bucket returns HTTP 429.'],
 [/Math.min|Math.max/,'Bound the calculation','Keep refill and time calculations within their defined limits, so tokens cannot exceed capacity or move backward in time.'],
 [/tokens.*- 1|tokens >= 1/,'Spend one token','An admitted request needs at least one token and consumes exactly one.'],
 [/policy.rate|policy.capacity/,'Use the current policy','The same algorithm works with the capacity and refill rate selected in the playground.'],
 [/record.capacity|record.rate/,'Use persisted settings','Prefer the saved settings for this client; use the default policy only when an override is absent.'],
 [/tokens: capacity/,'Reset the configured bucket','Saving a policy fills the bucket to its new capacity while retaining lifetime request totals.'],
 [/expiration:/,'Declare automatic expiration','The schema sets record lifetime in seconds. A source-provided per-entry expiration can override a cache table’s default.'],
 [/@table/,'Create a Harper table','This type is backed by a table in the day’s database. No separate database server is required by this application.'],
 [/@primaryKey/,'Choose the record identity','This field identifies one record for direct lookups, writes, and locks.'],
 [/@indexed/,'Index this field','An index supports the backend queries that filter or order records by this field.'],
 [/static path/,'Expose the application route','The resource handles this HTTP endpoint; the raw tables remain private.'],
 [/allowCreate|allowRead/,'Allow this public action','This resource opts into the demonstrated public action; request validation and demo safeguards still apply.'],
 [/validate|assertDestination/,'Validate before using input','The backend checks the supplied values before reading or changing records.'],
 [/yield/,'Deliver a stream event','Yield an event to the consumer. Here, the surrounding block determines whether it updates a cache or notifies a connected client.'],
 [/\.patch\(/,'Update selected fields','Change only the supplied fields on this stored record.'],
 [/\.put\(/,'Write a record','Persist this record under its identifier. This is backend storage, not a browser display update.']
 ];
 let data;try{const r=await fetch(`/day/${day}/${booth?'code-booth':'code'}.json`);if(!r.ok)throw Error();data=await r.json();}catch{host.append(el('p','The code walkthrough could not load. Refresh to try again.'));return;}
 host.className='cw';host.setAttribute('aria-labelledby','cw-heading');
 const heading=el('div',undefined,'cw-heading');heading.append(el('span',day===15?'15':day===30?'30':day===28?'28':day===31?'31':day===29?'29':day===26?'26':day===24?'24':day===23?'23':day===20?'20':[7,8,11,13].includes(day)?'03':[3,4,6,10].includes(day)?'05':'04','cw-number'),el('h2',"What’s in the code"));heading.lastChild.id='cw-heading';host.append(heading,el('p',day===30?'Choose a step, then hover, focus or tap a line to see how the cocoa stand works.':day===26?'Follow a booking through Harper. Pick a step, then select a line to see what it does.':'The Harper implementation, alongside the experiment. Choose a file, then hover, focus, or tap a line to explore it.','cw-intro'));
 const controls=el('div',undefined,'cw-controls');host.append(controls);const mirrors=[];
 const configs=day===2?[['key','Client','change'],['capacity','Token capacity','input'],['rate','Refill / second','input']]:day===3?[['mode','Cache strategy','change'],['ttl','TTL / seconds','change'],['delay','Added origin delay','change']]:[];
 for(const [id,label,event] of configs){const source=document.getElementById(id),wrap=el('label',label),input=source.cloneNode(true);input.id='cw-'+id;input.removeAttribute('aria-label');wrap.htmlFor=input.id;wrap.append(input);controls.append(wrap);mirrors.push({source,input,wrap,id});input.addEventListener(event,()=>{if(source.disabled)return;source.value=input.value;source.dispatchEvent(new Event(event,{bubbles:true}));sync();});}
 const context=el('div',undefined,'cw-context');host.append(context);
 const tabs=el('div',undefined,'cw-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',[11,14,16,17,18,19,22,26,30].includes(day)?'Implementation excerpts':'Backend code excerpts');host.append(tabs);
 const columns=el('div',undefined,'cw-columns'),editor=el('div',undefined,'cw-editor'),aside=el('aside',undefined,'cw-explanation');
 const filebar=el('div',undefined,'cw-filebar'),filename=el('span'),badge=el('span',[11,14,16,17,18,19,22,26,30].includes(day)?'IMPLEMENTATION EXCERPT':day===31?'SOURCE EXCERPT':'BACKEND EXCERPT');filebar.append(filename,badge);
 const code=el('div',undefined,'cw-code');code.setAttribute('role','group');code.setAttribute('aria-label','Code lines');editor.append(filebar,code);
 const noteLabel=el('p','LINE EXPLAINED','cw-kicker'),noteTitle=el('h3'),noteText=el('p'),whyLabel=el('p','WHY IT MATTERS','cw-kicker'),why=el('p'),selection=el('p',undefined,'cw-selection');aside.append(noteLabel,noteTitle,noteText,whyLabel,why,selection);columns.append(editor,aside);host.append(columns,el('p',day===30?'These excerpts come from the browser simulation served by Harper. Line numbers restart in each excerpt.':day===26?'Excerpts from the lodge, its dashboard and the two-guest integration test. Line numbers restart at each step.':[18,22].includes(day)?'Selected client and Harper excerpts. Line numbers refer to each excerpt.':day===17?'Harper stores the grouped likes. The browser calculates the viral workload and the seven-shard comparison.':day===16?'Actual Harper pipeline and browser simulation source, kept visibly separate. Line numbers refer to each excerpt.':day===14?'Selected excerpts from the actual crawler, Harper coordinator, schema, resource routes, and browser 3D renderer. Line numbers refer to each excerpt.':day===11?'Selected excerpts from the actual generator, Harper persistence, SVG rendering and isolated experiments. Line numbers refer to each excerpt.':'Selected excerpts from the backend source, formatted for reading. Imports and surrounding helpers may be omitted. Line numbers refer to this excerpt. No frontend rendering code is included.','cw-footnote'));
 let current,selectedId,signature='',selectedLine;
 function explain(line,index){if(selectedLine)selectedLine.classList.remove('is-selected');selectedLine=line;line.classList.add('is-selected');const raw=line.dataset.raw,match=rules.find(([re])=>re.test(raw));noteLabel.textContent=`LINE ${index+1} · ${current.file}`;noteTitle.textContent=match?.[1]||current.title;noteText.textContent=match?.[2]||current.summary;why.textContent=current.why;selection.textContent=day===15?'Compare the latest three entries above with My transactions in the full statement.':day===30?'Try a snow squall with Pip and the flask. Compare second five with the previous second.':day===28?'Try Surprise me, check the itemized list and discard the preview. Your balance stays the same.':day===29?'Try a bid below the lowest ask. Check the hold in Santa’s Bank, then cancel the bid.':day===26?'Try it in two browsers. Hold a room in one and watch the same dates become unavailable in the other.':day===24?'Sleigh Post reconstructs each simulated route using dispatch times saved for this wallet.':day===23?'Checkout uses the same wallet and inventory as Santa’s Bank.':day===19?'Chimney Drop scores the round on the server before crediting Santa Bucks.':day===21?'The workshop schedules toy production and delivery jobs.':day===22?'North Pole Sheets saves CSV versions through the same chunk store as Drive.':day===18?'Each shared document has its own revision history.':day===17?'The post ID is the routing key. Only real Commonroom reactions contribute to the stored totals.':day===20?'These excerpts come from the same Pulse application deployed to both regions.':day===16?'This excerpt powers Santa’s Workshop: simulated machines, real persisted readings, background processing and accurate aggregates.':day===15?'This excerpt powers Santa’s Bank: locked wallets and stock, durable receipts, and balanced Santa Buck journals.':day===14?'This excerpt powers Web Garden: bounded real crawling, saved progress, safe reading previews, and a 3D link map.':day===13?'This excerpt powers Night Shift: shared rides, H3 matching, visitor presence and explicit driver handoffs.':day===3?modes[document.getElementById('mode').value]?.[1]||'':day===2?'Changing the policy updates the parameters. The token-bucket algorithm stays the same.':day===4?'This excerpt is used by Papertrail. Content is stored as text and never executed.':day===5?'This excerpt powers the bounded launch lab; it does not benchmark cluster capacity.':day===6?'This excerpt powers Commonroom: stored conversations, bounded activity, and live reconciliation.':day===7?'This excerpt powers Switchboard: private support conversations, browser recovery, and live delivery.':day===8?'This excerpt powers Dispatch: stored deliveries, urgent capacity, retry recovery, and a live inbox.':booth?'This excerpt powers the Video Booth: bounded encoding, Harper Blob storage, visitor limits and automatic expiration.':day===12?'This excerpt powers Premiere: verified Blob publication, immutable media routes and paced streaming responses.':day===11?'This excerpt powers the Snowflake Factory: exact ID arithmetic, persisted worker state and deterministic vector geometry.':day===10?'This excerpt powers North America River Lookup: native full-text search, exact geographic filters, and a bounded read-only pilot.':day===9?'This excerpt powers Front Row: shared inventory, expiring holds, atomic reservations, and live WebSocket updates.':'This excerpt is used by the live short-link application.';}
 function highlight(text){const frag=document.createDocumentFragment();const pattern=/(\/\/.*|#.*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:async|await|return|const|let|if|else|for|of|export|class|extends|yield|try|finally|throw|type|true|false|null)\b|\b\d+\b)/g;let cursor=0;for(const m of text.matchAll(pattern)){frag.append(document.createTextNode(text.slice(cursor,m.index)));const token=m[0];frag.append(el('span',token,token.startsWith('//')||token.startsWith('#')?'cw-comment':/^['"]/.test(token)?'cw-string':/^\d/.test(token)?'cw-value':'cw-keyword'));cursor=m.index+token.length;}frag.append(document.createTextNode(text.slice(cursor)));return frag;}
 function show(id){selectedId=id;current=data.sections.find(s=>s.id===id);if(!current)return;filename.textContent=current.file+' / '+current.title;code.replaceChildren();selectedLine=null;const lines=current.code.split('\n');lines.forEach((raw,index)=>{const line=el('div',undefined,'cw-line');line.dataset.raw=raw;line.tabIndex=index===0?0:-1;line.setAttribute('role','button');line.setAttribute('aria-label',`Explain line ${index+1}: ${raw.trim()||'blank line'}`);line.append(el('span',String(index+1),'cw-line-number'));const value=el('code');value.append(highlight(raw||' '));line.append(value);const select=()=>explain(line,index);line.addEventListener('mouseenter',select);line.addEventListener('focus',select);line.addEventListener('click',()=>{code.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1');line.tabIndex=0;line.focus();select();});line.addEventListener('keydown',e=>{const next=e.key==='ArrowDown'?line.nextElementSibling:e.key==='ArrowUp'?line.previousElementSibling:e.key==='Home'?code.firstElementChild:e.key==='End'?code.lastElementChild:null;if(next){e.preventDefault();line.tabIndex=-1;next.tabIndex=0;next.focus();}if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});code.append(line);});code.scrollTop=0;tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===id)));const mode=day===3?document.getElementById('mode').value:null,needle=day===26?({lock:'Stock.lock',hold:'start < x.end',race:'200, 409',payment:'w.balance < amount',expire:'s.until > now',desk:'target.capacity',forecast:'nightReport'})[id]:mode==='push-update'?"type: 'put'":mode==='push-invalidate'?"type: 'invalidate'":mode==='swr'?'allowStaleWhileRevalidate':mode==='ttl'?'context.expiresAt':null;const active=needle?[...code.children].find(l=>l.dataset.raw.includes(needle)):null;if(active){active.classList.add('cw-current');explain(active,[...code.children].indexOf(active));code.scrollTop=Math.max(0,active.offsetTop-130);}else explain(code.firstElementChild,0);}
 function visibleSections(){if(day!==3)return data.sections;const mode=document.getElementById('mode').value;const ids=mode==='direct'?['origin','request','schema','change']:mode.startsWith('push-')?['push','source','request','schema','change','invalidate']:['source','request','schema','change','invalidate'];return ids.map(id=>data.sections.find(s=>s.id===id));}
 function sync(){for(const {source,input,wrap,id} of mirrors){if(document.activeElement!==input)input.value=source.value;input.disabled=source.disabled;wrap.hidden=day===3&&id==='ttl'&&document.getElementById('mode').value.startsWith('push-');}
 const values=mirrors.map(m=>m.source.value),key=JSON.stringify(values);if(key===signature)return;const previousMode=signature?JSON.parse(signature)[0]:null;signature=key;context.replaceChildren();
 if(day===2){const [client,capacity,rate]=values;context.append(el('strong',`${capacity||'—'} tokens · ${rate||'—'} refilled per second`),el('p','The policy changes; the algorithm does not. These are the same controls as the playground.'),el('pre',JSON.stringify({key:client,capacity:Number(capacity),rate:Number(rate)},null,2)));context.lastChild.setAttribute('aria-label','Current configure request fields, session omitted');context.append(el('small','Configuration request fields · session identifier omitted. Changes save through the playground.'));}
 if(day===3){const mode=values[0];context.append(el('strong',modes[mode][0]),el('p',modes[mode][1]),el('small',mode.startsWith('push-')?'No freshness TTL. Entries expire with the one-hour experiment. Changing active modes starts a new experiment.':mode==='direct'?'TTL does not affect direct origin reads.':`Freshness TTL: ${values[1]} seconds. Added origin delay: ${values[2]} ms.`));}
 if(day===4)context.append(el('strong','Validate → estimate → store → read → retire'),el('p','Follow the safeguards and lifecycle of a bounded plain-text paste.'));
 if(day===5)context.append(el('strong','Admit → resolve → persist → reconcile'),el('p','Compare destination-read work and freshness while click persistence stays on the request path.'));
 if(day===6)context.append(el('strong','Publish → persist → notify → reconcile → retire'),el('p','Follow the implementation behind the feed, guest credentials, and whole-thread retention.'));
 if(day===8)context.append(el('strong','Accept → claim → deliver → persist → notify'),el('p','Follow a driver access request through reserved capacity, retries, and live customer updates.'));
 if(day===19)context.append(el('strong','Save → stream → rank → animate'),el('p','Follow a score from a locked Harper record to a moving row in another player’s browser.'));
 if(day===30)context.append(el('strong','Brew → queue → serve'),el('p','Trace the cups through the stand, then check your results in the replay above.'));
 if(day===29)context.append(el('strong','Best price first, then earliest order'),el('p','Follow a limit order from the queue to a committed trade.'));
 if(day===26)context.append(el('strong','Four views, one lodge record'),el('p','Two guests can see Room 309 available at the same time. Harper checks one request at a time under a lock. Once the first hold is saved, the second request for those nights gets a conflict.'),el('small','The lodge shares room availability across browsers. Each wallet is private, and housekeeping progress stays in this browser.'));
 if(day===22)context.append(el('strong','When two elves save at once'),el('p','Compare versions before committing a manifest. A stale editor can preserve both copies without uploading every block again.'));
 else if(day===18)context.append(el('strong','One document, many writers'),el('p','See how Folio merges overlapping edits and keeps fleeting cursor movements out of the document history.'));
 if(day===21)context.append(el('strong','From order to dispatch'),el('p','Follow one toy through the queue, its worker lease and a safe handoff to the sleigh.'));
 if(day===20)context.append(el('strong','One write, two regions'),el('p','Follow a marker from the first write to the read that lights up the map. Harper replicates the record automatically.'));
 if(day===15)context.append(el('strong','Follow a Santa Buck'),el('p','Choose a file and tap a line to see how Harper updates your balance, records a receipt and protects against duplicate charges.'));
 if(day===16)context.append(el('strong','Simulate → collect → persist → replay → aggregate'),el('p','The factory model runs in the browser. The pipeline runs on Harper. These excerpts come directly from this build.'));
 if(day===14)context.append(el('strong','Validate → reserve → fetch → discover → orbit'),el('p','Follow the actual crawler and 3D renderer. These excerpts are generated from this build’s source files.'));
 if(day===11)context.append(el('strong','Reserve → generate → persist → draw'),el('p','Follow an ID from Harper through its exact branch geometry. Failure experiments use the same generator with synthetic clocks.'));
 if(day===10)context.append(el('strong','Type → match → filter → return'),el('p','Trace the real native full-text query from your letters to the river records.'));
 if(day===9)context.append(el('strong','Select → hold → confirm → release'),el('p','Follow real seat ownership through persistent transactions and live WebSocket updates.'));
 if(booth)context.append(el('strong','Reserve → encode → store → play → expire'),el('p','Follow a ten-second take through its limits, Harper Blobs, and automatic cleanup.'));
 if(day===1)context.append(el('strong','Create → resolve → record → subscribe'),el('p','Follow the backend path from a short code to a destination and a recorded click.'));
 const sections=visibleSections();tabs.replaceChildren(...sections.map(s=>{const b=el('button',s.title);b.type='button';b.dataset.section=s.id;b.onclick=()=>show(s.id);return b;}));
 const target=day===3&&previousMode!==values[0]?modes[values[0]][2]:sections.some(s=>s.id===selectedId)?selectedId:sections[0].id;show(target);
 }
 document.addEventListener('playground:changed',sync);sync();
})();
