import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  action,
  tick,
  snapshot,
  match,
} from "../examples/day-13-night-shift/lib/domain.js";
import {
  nodes,
  segments,
  snap,
  route,
  shortest,
  distance,
} from "../examples/day-13-night-shift/lib/roads.js";
const now = 1_800_000_000_000;
let serial = 0;
const command = (s, actionName, extra = {}) =>
  action(
    s,
    { action: actionName, command: `command-${++serial}`, ...extra },
    s.lastTick,
  );
function request(s, r = s.people[0]) {
  command(s, "request", { rider: r.id, destination: [-104.99, 39.75] });
  return r;
}
test("Day 13 connected routing excludes islands and supports arbitrary segment points", () => {
  for (let i = 0; i < nodes.length; i++) {
    assert.ok(shortest(0, i));
    assert.ok(shortest(i, 0));
  }
  for (let i = 0; i < 100; i++) {
    const point = [
      -105.011 + (i % 10) * 0.0039,
      39.738 + Math.floor(i / 10) * 0.003,
    ];
    const end = snap(point);
    assert.ok(end.edge >= 0);
    assert.ok(route(nodes[0].slice(0, 2), end.pos));
  }
  assert.throws(() => snap([-105.1, 39.75]), /service area/);
  assert.throws(() => snap([NaN, 39.75]));
});
test("Day 13 mid-street destinations honor one way travel", () => {
  const s = segments.find((s) => s.forward && !s.reverse && s.length > 100),
    a = nodes[s.a],
    b = nodes[s.b],
    point = (t) => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  assert.ok(
    Math.abs(route(point(0.2), point(0.7)).metres - s.length * 0.5) < 1,
  );
  assert.ok(route(point(0.7), point(0.2)).metres > s.length * 0.5);
  assert.ok(distance(snap(point(0.43)).pos, point(0.43)) < 0.1);
});
test("Day 13 explicit driver handoff, decline, stale offer rejection and idempotency", () => {
  const s = initial(now),
    r = request(s),
    first = r.car,
    offer = r.offer;
  assert.equal(r.state, "offer");
  tick(s, now + 1000);
  assert.equal(r.state, "offer");
  command(s, "decline", { rider: r.id, offer });
  assert.notEqual(r.car, first);
  assert.equal(s.cars.find((c) => c.id === first).rider, null);
  assert.throws(
    () => command(s, "accept", { rider: r.id, offer }),
    /no longer/,
  );
  const input = {
    action: "accept",
    rider: r.id,
    offer: r.offer,
    command: "same-command",
  };
  assert.equal(action(s, input, now + 1000), true);
  assert.equal(action(s, input, now + 1000), false);
  assert.equal(r.state, "pickup");
  assert.throws(
    () => action(s, { ...input, action: "decline" }, now + 1000),
    /already used/,
  );
  assert.equal(
    new Set(s.cars.filter((c) => c.rider).map((c) => c.rider)).size,
    1,
  );
});
test("Day 13 stale pings never match", () => {
  const s = initial(now),
    r = s.people[0];
  r.destination = snap([-104.99, 39.75]);
  match(s, r, now + 6000);
  assert.equal(r.state, "waiting");
  assert.equal(r.car, null);
});
test("Day 13 full journeys earn once, keep rider bounds, and survive JSON restoration", () => {
  let s = initial(now);
  const ids = s.people.slice(0, 8).map((r) => request(s, r).id);
  for (let i = 1; i < 5000; i++) {
    for (const r of s.people.filter((r) => r.state === "offer"))
      command(s, "accept", { rider: r.id, offer: r.offer });
    tick(s, now + i * 1000);
    if (i === 10) s = JSON.parse(JSON.stringify(s));
    const waiting = s.people.filter(
      (r) => !["trip", "done"].includes(r.state),
    ).length;
    assert.ok(waiting >= 5 && waiting <= 35);
    assert.equal(
      new Set(s.cars.filter((c) => c.rider).map((c) => c.rider)).size,
      s.cars.filter((c) => c.rider).length,
    );
    if (s.completed === ids.length) break;
  }
  assert.equal(s.completed, 8);
  assert.ok(s.earnings > 8 * 700);
  const earned = s.earnings;
  tick(s, s.lastTick + 1000);
  assert.equal(s.earnings, earned);
  s.ownerHash = "secret";
  assert.ok(!("ownerHash" in snapshot(s)));
  assert.ok(!("receipts" in snapshot(s)));
});
test("Day 13 destinations and speed cannot be supplied outside bounded policy", () => {
  const s = initial(now);
  assert.throws(() => command(s, "speed", { value: 50 }));
  assert.throws(() => command(s, "pause", { value: "yes" }));
  assert.throws(() =>
    command(s, "request", { rider: s.people[0].id, destination: [-90, 50] }),
  );
  assert.throws(() =>
    action(
      s,
      { action: "rush", command: "valid-command", earnings: 90000 },
      now,
    ),
  );
});

test("Day 13 grows a bounded crowd and brings additional cars in on connected roads", () => {
  const s = initial(now);
  assert.equal(s.people.length, 20);
  assert.equal(s.cars.length, 8);
  for (let i = 1; i <= 250; i++) tick(s, now + i * 1000);
  assert.equal(s.people.filter((r) => r.state === "ready").length, 35);
  assert.equal(s.cars.length, 18);
  assert.equal(new Set(s.people.map((r) => r.id)).size, 35);
  assert.equal(new Set(s.cars.map((c) => c.id)).size, 18);
  for (const car of s.cars) assert.ok(distance(car.pos, snap(car.pos).pos) < 1);
  assert.equal(s.earnings, 0);
  s.paused = true;
  const positions = s.cars.map((c) => c.pos.slice());
  tick(s, s.lastTick + 1000);
  assert.deepEqual(
    s.cars.map((c) => c.pos),
    positions,
  );
});

import {cityAction,presenceInput,releaseAbandoned,OWNER_LEASE_MS} from '../examples/day-13-night-shift/lib/city.js';
import {forwardNight,NIGHT_PRIMARY,NIGHT_SECONDARY} from '../examples/day-13-night-shift/lib/routing.js';
test('Day 13 shared handoff belongs to its requester and abandoned offers release',()=>{
 const s=initial(now,913),r=s.people[0],owner={id:'alice',label:'Visitor A'};
 cityAction(s,{action:'request',command:'shared-request',rider:r.id,destination:[-104.99,39.75]},owner,now);
 assert.equal(r.requestedBy,'alice');assert.equal(r.state,'offer');
 assert.throws(()=>cityAction(s,{action:'accept',command:'other-accept',rider:r.id,offer:r.offer},{id:'bob'},now),/another visitor/);
 assert.throws(()=>cityAction(s,{action:'pause',command:'pause-city',value:true},owner,now),/continuously/);
 assert.equal(releaseAbandoned(s,[{...owner,lastSeen:now}],now),false);
 assert.equal(releaseAbandoned(s,[{...owner,lastSeen:now}],now+OWNER_LEASE_MS),true);
 assert.equal(r.state,'ready');assert.equal(s.cars.filter(c=>c.state==='offer').length,0);
});
test('Day 13 presence validates bounded public coordinates and fields',()=>{
 assert.deepEqual(presenceInput({cursor:[-104.99,39.75],rider:1,mode:'placing'}),{cursor:[-104.99,39.75],rider:1,mode:'placing'});
 for(const input of [{cursor:[0,0]},{cursor:[NaN,39.75]},{key:'secret'},{mode:'admin'},{rider:-1}])assert.throws(()=>presenceInput(input));
});
test('Day 13 rush adds new riders gradually over 30 seconds without moving existing riders',()=>{
 let s=initial(now,913);for(let i=1;i<=150;i++)tick(s,now+i*500);
 const before=new Map(s.people.map(r=>[r.id,JSON.stringify(r.pos)])),start=s.lastTick;
 command(s,'rush',{venue:'ball'});let rush=s.rushes[0];const target=rush.target;
 assert.ok(target>=10&&target<=20);assert.equal(rush.emitted,0);assert.equal(s.people.length,35);
 for(let i=1;i<=60;i++){const old=rush.emitted;tick(s,start+i*500);rush=s.rushes[0];assert.ok(rush.emitted-old<=1);if(i===30){assert.ok(rush.emitted>=5&&rush.emitted<=10);s=JSON.parse(JSON.stringify(s));rush=s.rushes[0];}}
 assert.equal(rush.emitted,target);assert.equal(s.people.length,35+target);
 for(const [id,pos] of before)assert.equal(JSON.stringify(s.people.find(r=>r.id===id).pos),pos);
 tick(s,s.lastTick+1000);assert.equal(s.rushes[0].emitted,target);
});
test('Day 13 secondary forwards credentials and SSE to the one primary, failing closed',async()=>{
 const request={pathname:'/day/13/api/events/000000000000000000000013',method:'GET',headers:new Headers({'x-night-key':'test-key',accept:'text/event-stream'})};
 assert.equal(await forwardNight(request,NIGHT_PRIMARY),null);
 const response=await forwardNight(request,NIGHT_SECONDARY,async(url,options)=>{assert.ok(url.startsWith('https://'+NIGHT_PRIMARY));assert.equal(options.headers.get('x-night-key'),'test-key');return new Response('data: {}\n\n',{headers:{'Content-Type':'text/event-stream'}});});
 assert.equal(response.status,200);assert.equal(await new Response(response.body).text(),'data: {}\n\n');
 assert.equal((await forwardNight(request,NIGHT_SECONDARY,async()=>{throw Error('offline')})).status,503);
});

import {venues} from '../examples/day-13-night-shift/lib/venues.js';
import {bounds} from '../examples/day-13-night-shift/lib/roads.js';
import {serviceCells} from '../examples/day-13-night-shift/lib/domain.js';
import {latLngToCell} from 'h3-js';
test('Day 13 expanded streets connect Irving and every venue with H3 coverage',()=>{
 const irving=nodes.filter(n=>/Irving/.test(n[2]));assert.ok(irving.length);assert.ok(bounds[0]<Math.min(...irving.map(n=>n[0]))-.002);
 for(const v of venues){assert.ok(distance(snap(v.point).pos,v.point)<450);assert.ok(route(v.point,irving[0].slice(0,2)));assert.ok(route(irving[0].slice(0,2),v.point));assert.ok(serviceCells.some(c=>c.cell===latLngToCell(v.point[1],v.point[0],8)));}
});
test('Day 13 simultaneous venue waves reserve bounded capacity and use only adjacent street frontage',()=>{
 const s=initial(now,913);for(let i=1;i<=150;i++)tick(s,now+i*500);
 const existing=s.people.map(r=>JSON.stringify(r)),start=s.lastTick;
 for(const v of venues){command(s,'rush',{venue:v.id});assert.throws(()=>command(s,'rush',{venue:v.id}),/already gathering/);}
 for(let i=1;i<=60;i++)tick(s,start+i*500);
 const all=new Set();
 for(const v of venues){const rush=s.rushes.find(r=>r.venue===v.id);assert.equal(rush.emitted,rush.target);
 for(const id of rush.riders){assert.ok(!all.has(id));all.add(id);const p=s.people.find(r=>r.id===id);assert.ok(distance(p.pos,v.point)<v.frontageRadius);assert.ok(distance(p.pos,snap(p.pos).pos)<1);assert.ok(route(p.pos,[-104.99,39.75]));}}
 assert.ok(all.size>=40&&all.size<=80);assert.ok(s.people.length<=115);
 assert.deepEqual(s.people.slice(0,35).map(r=>JSON.stringify(r)),existing);
 assert.throws(()=>command(s,'rush',{venue:'fake'}),/four rush venues/);
 // Reserved arrivals count against capacity even before their first rider appears.
 s.time+=61;s.people=Array.from({length:106},(_,i)=>({...s.people[0],id:i+1}));
 assert.throws(()=>command(s,'rush',{venue:'ball'}),/streets are full/);
});

test('Day 13 off-shift drivers arrive gradually and award one persisted bonus', () => {
 let s=initial(now,913);const count=s.cars.length;
 const input={action:'recruit',command:'recruit-once'};
 cityAction(s,input,{id:'alice',label:'Visitor A'},now);
 assert.equal(s.driverCall.requestedBy,'alice');assert.equal(s.cars.length,count);
 assert.throws(()=>cityAction(s,{action:'recruit',command:'second-visitor'},{id:'bob',label:'Visitor B'},now),/notified/);
 tick(s,now+1000);tick(s,now+2000);assert.equal(s.driverCall.joined,0);
 tick(s,now+3000);assert.equal(s.driverCall.joined,1);assert.equal(s.cars.length,count+1);
 s=JSON.parse(JSON.stringify(s));
 for(let i=4;i<=9;i++)tick(s,now+i*1000);
 assert.equal(s.driverCall.joined,3);assert.equal(s.cars.length,count+3);
 assert.equal(s.earnings,1500);assert.equal(s.dispatchBonus,1500);
 assert.equal(action(s,input,s.lastTick),false);
 tick(s,now+10000);assert.equal(s.earnings,1500);
 assert.equal(snapshot(s,s.lastTick).support.pending,false);
});
test('Day 13 off-shift recruitment respects shortage and the 30-car ceiling', () => {
 const s=initial(now,913);
 s.people=s.people.slice(0,5);assert.throws(()=>command(s,'recruit'),/enough available/);
 const crowded=initial(now,914);crowded.cars=Array.from({length:29},(_,i)=>({...crowded.cars[i%8],id:i+1,state:'pickup'}));
 command(crowded,'recruit');assert.equal(crowded.driverCall.target,1);
 // Paused shifts do not recruit or pay out until resumed.
 crowded.paused=true;tick(crowded,now+3000);assert.equal(crowded.driverCall.joined,0);
 crowded.paused=false;for(let i=4;i<=6;i++)tick(crowded,now+i*1000);
 assert.equal(crowded.cars.length,30);assert.equal(crowded.dispatchBonus,500);
 crowded.driverCall.at=crowded.time-46;
 assert.throws(()=>command(crowded,'recruit'),/already here/);
});
