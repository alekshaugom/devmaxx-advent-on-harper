import test from "node:test";
import assert from "node:assert/strict";
import { catalog, fresh } from "../examples/day-28-commons/lib/town.js";
import { advance, neighborhood } from "../examples/day-28-commons/web/elves.js";

const road = (x, y, kind = "Path") => ({ x, y, kind });

test("elves explore a new mixed-surface side street and its plaza without crossing gaps", () => {
  const { items } = fresh();
  let walkers = neighborhood(items, catalog);
  for (let i = 0; i < 500; i++) advance(walkers, i / 10, 0.1);
  const branch = [
    road(17, 10, "Brick"),
    road(17, 11, "Ice"),
    road(17, 12, "Plaza"),
  ];
  walkers = neighborhood([...items, ...branch], catalog, walkers);
  const reached = new Set();
  for (let i = 500; i < 1600; i++) {
    advance(walkers, i / 10, 0.1);
    for (const { at, to } of walkers) {
      reached.add(at.id);
      if (to) assert.equal(Math.abs(at.x - to.x) + Math.abs(at.y - to.y), 1);
    }
  }
  for (const id of ["17,10", "17,11", "17,12", "18,12", "17,13", "18,13"])
    assert.ok(reached.has(id), id);
});

test("replacing a destination with a building interrupts the step", () => {
  const path = [road(1, 3), road(2, 3), road(3, 3)];
  const walkers = neighborhood(path, catalog);
  advance(walkers, 1, 0.1);
  assert.equal(walkers[0].to.x, 3);
  const updated = neighborhood(
    [...path.slice(0, 2), road(3, 3, "Cabin")],
    catalog,
    walkers,
  );
  const { people } = advance(updated, 2, 0.1);
  assert.ok(people[0].x < 2);
  assert.equal(updated[0].to.x, 1);
});

test("elves enter through the front wall, stay inside, then return to the street", () => {
  const cabin = { ...road(4, 7, "Cabin"), id: 42 };
  const items = [cabin, road(4, 9), road(4, 6), road(5, 6)];
  const walkers = neighborhood(items, catalog);
  const visitor = walkers.find((w) => w.at.y === 9);
  assert.ok(visitor);
  assert.ok(walkers.filter((w) => w.at.y === 6).every((w) => !w.at.door));
  const tick = () => advance([visitor], 1, 0.5);
  const entering = tick();
  assert.equal(entering.doors.get(cabin), 1);
  assert.ok(entering.people[0].y < 9);
  tick();
  tick();
  const inside = tick();
  assert.equal(inside.people.length, 0);
  assert.equal(inside.doors.size, 0);
  tick();
  tick();
  tick();
  tick();
  const leaving = tick();
  assert.equal(leaving.doors.get(cabin), 1);
  assert.ok(leaving.people[0].dy > 0);
  assert.equal(tick().people[0].y, 9);
  assert.equal(tick().doors.size, 0);
});
