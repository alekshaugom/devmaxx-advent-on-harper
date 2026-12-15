import test from 'node:test';
import assert from 'node:assert/strict';
import {position3D,project3D,DEFAULT_CAMERA,orbit,zoom} from '../examples/day-14-web-garden/web/graph3d.js';
test('3D map has stable nonplanar coordinates and a centered seed',()=>{
  assert.deepEqual(position3D({id:0,depth:0}),{x:0,y:0,z:0});
  const points=Array.from({length:99},(_,i)=>position3D({id:i+1,depth:i%3+1}));
  assert.ok(points.some(p=>p.z>100));assert.ok(points.some(p=>p.z< -100));
  assert.deepEqual(points[0],position3D({id:1,depth:1}));
});
test('orbit rotates in depth with perspective rather than translating a flat plane',()=>{
  const camera={yaw:0,pitch:0,zoom:1},p={x:100,y:0,z:0};
  const front=project3D(p,camera),turned=project3D(p,{...camera,yaw:Math.PI/2});
  assert.ok(front.x>450);assert.ok(Math.abs(turned.x-450)<1e-8);assert.equal(turned.z,-100);assert.ok(turned.size<front.size);
  const up=project3D({x:0,y:100,z:0},{...camera,pitch:Math.PI/2});assert.ok(Math.abs(up.y-335)<1e-8);assert.equal(up.z,100);
});
test('camera bounds keep all possible map coordinates finite',()=>{
  const bounded=orbit(DEFAULT_CAMERA,10000,10000);assert.equal(bounded.pitch,Math.PI/2);assert.equal(zoom(bounded,100).zoom,2.8);assert.equal(zoom(bounded,.001).zoom,.45);
  for(let id=0;id<100;id++)for(const yaw of [0,Math.PI/2,Math.PI]){const p=project3D(position3D({id,depth:4}),{yaw,pitch:1,zoom:2.8});assert.ok(Object.values(p).every(Number.isFinite));assert.ok(p.size>0);}
});
