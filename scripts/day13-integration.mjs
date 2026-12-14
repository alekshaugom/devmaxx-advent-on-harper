import assert from "node:assert/strict";
const base = process.env.TEST_BASE_URL || "http://localhost:10426";
const request = (path, body, key) =>
  fetch(base + "/day/13/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(key ? { "x-night-key": key } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(12000),
  });
for (const file of [
  "",
  "app.js",
  "style.css",
  "vendor/maplibre-gl.mjs",
  "vendor/maplibre-gl-shared.mjs",
  "vendor/maplibre-gl-worker.mjs",
  "vendor/maplibre-gl.css",
]) {
  const response = await request(file);
  assert.equal(response.status, 200, file);
  if (!file)
    assert.match(
      response.headers.get("content-security-policy"),
      /tiles.openfreemap.org/,
    );
  await response.arrayBuffer();
}
const start = await request("api/start", {});
assert.equal(start.status, 200, await start.clone().text());
const { id, key, state } = await start.json();
assert.equal(state.cars.length, 8);
assert.equal(state.people.length, 20);
assert.ok(!state.ownerHash);
assert.equal((await request("api/state/" + id)).status, 403);
assert.equal(
  (await request("api/state/" + id, null, "f".repeat(48))).status,
  403,
);
const act = (body) =>
  request("api/action", { id, command: crypto.randomUUID(), ...body }, key);
const r = state.people[0];
const target = await request(
  "api/destination",
  { id, rider: r.id, point: [-104.99, 39.75] },
  key,
);
assert.equal(target.status, 200);
const destination = await target.json();
assert.ok(destination.route.metres > 0);
const concurrent = await Promise.all(
  Array.from({ length: 4 }, () =>
    act({ action: "request", rider: r.id, destination: destination.pos }),
  ),
);
assert.equal(concurrent.filter((r) => r.status === 200).length, 1);
assert.equal(concurrent.filter((r) => r.status === 409).length, 3);
for (const response of concurrent) await response.arrayBuffer();
let s = await (await request("api/state/" + id, null, key)).json();
let rider = s.people.find((p) => p.id === r.id);
const firstCar = rider.car,
  oldOffer = rider.offer;
assert.equal(rider.state, "offer");
await new Promise((resolve) => setTimeout(resolve, 1200));
s = await (await request("api/state/" + id, null, key)).json();
assert.equal(s.people.find((p) => p.id === r.id).state, "offer");
assert.ok(s.metrics.pings > 0);
let result = await act({ action: "decline", rider: r.id, offer: oldOffer });
assert.equal(result.status, 200);
s = await result.json();
rider = s.people.find((p) => p.id === r.id);
assert.notEqual(rider.car, firstCar);
assert.equal(
  (await act({ action: "accept", rider: r.id, offer: oldOffer })).status,
  409,
);
const input = {
  id,
  command: crypto.randomUUID(),
  action: "accept",
  rider: r.id,
  offer: rider.offer,
};
result = await request("api/action", input, key);
assert.equal(result.status, 200);
s = await result.json();
assert.equal(s.people.find((p) => p.id === r.id).state, "pickup");
assert.equal((await request("api/action", input, key)).status, 200);
assert.equal(
  (
    await request(
      "api/destination",
      { id, rider: state.people[1].id, point: [-105.2, 39.75] },
      key,
    )
  ).status,
  400,
);
// Independent riders racing for the remaining fleet cannot share a car.
const otherRiders = s.people.filter((p) => p.state === "ready");
const requests = await Promise.all(
  otherRiders.map((p) =>
    act({
      action: "request",
      rider: p.id,
      destination: [-104.99, p.pos[1] > 39.75 ? 39.741 : 39.761],
    }),
  ),
);
for (const response of requests) {
  assert.equal(response.status, 200);
  await response.arrayBuffer();
}
s = await (await request("api/state/" + id, null, key)).json();
const assigned = s.cars.filter((c) => c.rider !== null);
assert.equal(assigned.length, s.cars.length);
assert.ok(assigned.length >= 8 && assigned.length <= 18);
assert.equal(new Set(assigned.map((c) => c.rider)).size, assigned.length);
assert.ok(s.people.some((p) => p.state === "waiting"));

const control = new AbortController();
const events = await fetch(base + "/day/13/api/events/" + id, {
  headers: { Accept: "text/event-stream", "x-night-key": key },
  signal: control.signal,
});
assert.equal(events.status, 200);
const reader = events.body.getReader(),
  decoder = new TextDecoder();
let text = "";
const timeout = setTimeout(() => control.abort(), 8000);
try {
  while ((text.match(/"revision":/g) || []).length < 2) {
    const { value, done } = await reader.read();
    assert.ok(!done);
    text += decoder.decode(value);
  }
} finally {
  clearTimeout(timeout);
  control.abort();
}
assert.match(text, /pickup|boarding|trip/);

for (const path of [
  "/NightShift/",
  "/advent_day13/NightShift/",
  "/NightShiftQuota/",
])
  assert.ok([401, 403, 404].includes((await fetch(base + path)).status));
await act({ action: "pause", value: true });
console.log(
  "PASS: Day 13 map assets, authenticated saved state, one reservation across concurrent requests, explicit accept/decline, stale offers, retry safety, server location reports, native live subscriptions and private tables.",
);

// Distinct visitors join one city; ownership stays with the requester.
const joinA=await request('api/city/join',{}),joinB=await request('api/city/join',{});
assert.equal(joinA.status,200,await joinA.clone().text());assert.equal(joinB.status,200);
const a=await joinA.json(),b=await joinB.json();assert.equal(a.id,b.id);assert.notEqual(a.key,b.key);
assert.notEqual(a.state.viewer.id,b.state.viewer.id);assert.equal(a.state.shared,true);
assert.ok(!JSON.stringify(a.state).includes(a.key));assert.ok(!JSON.stringify(a.state).includes('recordId'));
await new Promise(r=>setTimeout(r,250));
assert.equal((await request('api/presence',{cursor:[-104.99,39.75],rider:null,mode:'browsing'},a.key)).status,200);
const shared=await (await request('api/state/'+b.id,null,b.key)).json();
assert.deepEqual(shared.visitors.find(v=>v.id===a.state.viewer.id).cursor,[-104.99,39.75]);
assert.equal((await request('api/presence',{cursor:[0,0]},b.key)).status,400);
const available=shared.people.find(p=>p.state==='ready');assert.ok(available);
const sharedAct=(key,extra)=>request('api/action',{id:a.id,command:crypto.randomUUID(),...extra},key);
const races=await Promise.all([a.key,b.key].map(key=>sharedAct(key,{action:'request',rider:available.id,destination:[-104.99,39.75]})));
assert.equal(races.filter(r=>r.status===200).length,1);assert.equal(races.filter(r=>r.status===409).length,1);
const winner=races[0].status===200?a:b,loser=winner===a?b:a;
let city=await races.find(r=>r.status===200).json(),pending=city.people.find(p=>p.id===available.id);
assert.equal(pending.state,'offer');
assert.equal((await sharedAct(loser.key,{action:'accept',rider:pending.id,offer:pending.offer})).status,403);
const accepted=await sharedAct(winner.key,{action:'accept',rider:pending.id,offer:pending.offer});assert.equal(accepted.status,200);
city=await (await request('api/state/'+loser.id,null,loser.key)).json();assert.equal(city.people.find(p=>p.id===pending.id).state,'pickup');
assert.equal((await sharedAct(a.key,{action:'pause',value:true})).status,403);
for(const path of ['frame.css','code.css','code.js','code.json'])assert.equal((await request(path)).status,200,path);
for(const path of ['/NightCity/','/NightVisitor/'])assert.ok([401,403,404].includes((await fetch(base+path)).status));
console.log('PASS: Day 13 shared city, distinct visitor identities, persisted cursors, concurrent ownership, protected driver handoff, private tables and shared daily code explorer.');

const geography=await(await request('api/network')).json();
assert.equal(geography.venues.length,4);assert.ok(geography.bounds[0]<-105.032);
const rushSession=await(await request('api/start',{})).json();assert.ok(rushSession.key);
const rushActions=(venue)=>request('api/action',{id:rushSession.id,command:crypto.randomUUID(),action:'rush',venue,rider:rushSession.state.people[0].id},rushSession.key);
for(const venue of geography.venues){const result=await rushActions(venue.id);assert.equal(result.status,200,await result.clone().text());const city=await result.json();const rush=city.rushes.find(r=>r.venue===venue.id);assert.ok(rush.target>=10&&rush.target<=20);assert.equal(rush.emitted,0);assert.ok(city.people.filter(r=>r.state==='ready').length<=115);assert.equal((await rushActions(venue.id)).status,429);}
assert.equal((await rushActions('unknown')).status,400);
const west=await request('api/destination',{id:rushSession.id,rider:rushSession.state.people[0].id,point:[-105.031,39.742]},rushSession.key);assert.equal(west.status,200);
let wave=await(await request('api/state/'+rushSession.id,null,rushSession.key)).json();
const waveStart=wave.time;let observedPartial=false;
for(let i=0;i<45;i++){
 await new Promise(r=>setTimeout(r,1000));wave=await(await request('api/state/'+rushSession.id,null,rushSession.key)).json();
 if(wave.rushes.some(r=>r.emitted>0&&r.emitted<r.target))observedPartial=true;
 if(wave.rushes.every(r=>r.emitted===r.target))break;
}
assert.ok(observedPartial);assert.ok(wave.time-waveStart>=28);
assert.ok(wave.rushes.every(r=>r.emitted===r.target));assert.ok(wave.people.filter(r=>r.state==='ready').length<=115);
for(const venue of geography.venues){const waveIds=wave.rushes.find(r=>r.venue===venue.id).riders;assert.ok(waveIds.length>=10&&waveIds.length<=20);}
const recruitInput={id:rushSession.id,command:crypto.randomUUID(),action:'recruit'};
const recruited=await request('api/action',recruitInput,rushSession.key);assert.equal(recruited.status,200,await recruited.clone().text());
const beforeSupport=await recruited.json();assert.equal(beforeSupport.driverCall.joined,0);
assert.equal((await request('api/action',{...recruitInput,command:crypto.randomUUID()},rushSession.key)).status,429);
let supported;
for(let i=0;i<14;i++){await new Promise(r=>setTimeout(r,1000));supported=await(await request('api/state/'+rushSession.id,null,rushSession.key)).json();if(supported.driverCall.rewarded)break;}
assert.equal(supported.driverCall.joined,3);assert.equal(supported.dispatchBonus,1500);assert.equal(supported.earnings,beforeSupport.earnings+1500);
const retried=await(await request('api/action',recruitInput,rushSession.key)).json();assert.equal(retried.dispatchBonus,1500);
console.log('PASS: Day 13 persisted off-shift recruitment, scheduled arrivals, cooldown and exactly-once dispatch bonus.');
await request('api/action',{id:rushSession.id,command:crypto.randomUUID(),action:'pause',value:true},rushSession.key);
console.log('PASS: Day 13 west-of-Irving routing, four gradual 30-second venue waves, bounded new arrivals, independent cooldowns and unknown-venue rejection.');
