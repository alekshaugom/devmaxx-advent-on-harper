import test from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import {
  createRoom,
  decode,
  encode,
  locationOf,
  sync,
  visitor,
} from "../examples/day-18-folio/lib/room.js";
import { routeSync } from "../examples/day-18-folio/lib/routing.js";
import { hosts } from "../examples/day-20-pulse/lib/model.js";
import { walkthroughData } from "../scripts/code-walkthroughs.mjs";
const guest = () => ({ id: crypto.randomUUID(), zone: -7, rev: 0 });
const action = (type, options) => ({
  type,
  key: crypto.randomUUID(),
  ...options,
});
function edit(room, text) {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment("default");
  Y.applyUpdate(doc, decode(room.snapshot));
  const vector = Y.encodeStateVector(doc);
  fragment.get(0).get(0).insert(0, text);
  return action("edit", { update: encode(Y.encodeStateAsUpdate(doc, vector)) });
}
test("Folio merges edits at the same position and ignores retries", () => {
  const room = createRoom(),
    a = guest(),
    b = guest();
  const first = edit(room, "Denver "),
    second = edit(room, "London ");
  sync(room, { ...a, action: first });
  const { data } = sync(room, { ...b, action: second });
  assert.equal(data.updates.length, 2);
  const title = data.history[0].body.content[0].content[0].text;
  assert.match(title, /London/);
  assert.match(title, /Denver/);
  assert.equal(sync(room, { ...a, action: first }).dirty, false);
  assert.equal(room.rev, 2);
  assert.deepEqual(sync(room, { ...a, rev: -1 }).data.updates, [room.snapshot]);
});
test("Folio keeps named snapshots separate and rejects stale draft saves", () => {
  const room = createRoom(),
    a = guest();
  const draft = () =>
    sync(room, { ...a, action: action("draft", { text: "Original" }) });
  draft();
  sync(room, { ...a, action: edit(room, "New ") });
  assert.throws(draft, /changed/);
  assert.equal(room.drafts[0].rev, 0);
  assert.notDeepEqual(room.drafts[0].body, room.history[0].body);
  assert.throws(
    () => sync(room, { ...a, action: edit(room, "x".repeat(12001)) }),
    /limit/,
  );
});
test("Folio threads retain quotes, replies and resolution across reloads", () => {
  const room = createRoom(),
    a = guest(),
    b = guest();
  const comment = action("comment", { text: "More?", quote: "Denver" });
  sync(room, { ...a, action: comment });
  sync(room, {
    ...b,
    action: action("reply", { target: comment.key, text: "Yes" }),
  });
  sync(room, {
    ...a,
    action: action("resolve", { target: comment.key, resolved: true }),
  });
  const [t] = sync(JSON.parse(JSON.stringify(room)), b).data.threads;
  assert.equal(t.quote, "Denver");
  assert.equal(t.replies[0].id, b.id);
  assert.equal(t.resolved, visitor(a).name);
  assert.equal(room.rev, 0);
});
test("Folio hides coordinates over controls and rejects malformed aliases", () => {
  assert.deepEqual(locationOf({ x: 1, y: 1, menu: "History" }), {
    menu: "History",
    selection: null,
  });
  assert.throws(() => visitor({ id: "-".repeat(36), zone: 0 }));
});
test("Folio uses only the designated owner even during failure", async () => {
  const input = guest();
  const commit = async (body) => ({ status: 200, data: { id: body.id } });
  const send = async (url, options) => {
    assert.equal(url, "https://" + hosts.central + "/day/18/api/sync");
    const result = await routeSync(
      hosts.central,
      JSON.parse(options.body),
      commit,
    );
    return Response.json(result.data);
  };
  const { data } = await routeSync(hosts.west, input, assert.fail, send);
  assert.deepEqual(data.route, { entry: "west", owner: "central" });
  assert.equal(data.id, input.id);
  await assert.rejects(
    routeSync(
      hosts.west,
      input,
      assert.fail,
      async () => new Response(null, { status: 503 }),
    ),
    /unavailable/,
  );
  await assert.rejects(routeSync("unknown", input, assert.fail), /Unknown/);
  assert.equal(
    (await routeSync(hosts.local, input, commit)).data.route.owner,
    "local",
  );
});
test("Folio walkthrough includes regional routing", async () => {
  assert.ok(
    (await walkthroughData(18)).sections.some(
      (s) => s.code.includes("routeSync") && s.file === "lib/routing.js",
    ),
  );
});

import { getSchema } from "@tiptap/core";
import { kit } from "../examples/day-18-folio/lib/room.js";
import {
  validateFormat,
  safeURL,
} from "../examples/day-18-folio/lib/format.js";
import { prosemirrorJSONToYXmlFragment } from "@tiptap/y-tiptap";
test("Folio persists styled links, alignment and table cells in a revision", () => {
  const room = createRoom(),
    doc = new Y.Doc(),
    frag = doc.getXmlFragment("default");
  Y.applyUpdate(doc, decode(room.snapshot));
  const vec = Y.encodeStateVector(doc);
  const paragraph = {
    type: "paragraph",
    attrs: { align: "center" },
    content: [
      {
        type: "text",
        text: "A link",
        marks: [
          { type: "webLink", attrs: { href: "https://example.org/" } },
          { type: "lettering", attrs: { size: "24px", ink: "#193e37" } },
        ],
      },
    ],
  };
  const cell = { type: "gridCell", content: [paragraph] };
  const body = {
    type: "doc",
    content: [
      { type: "grid", content: [{ type: "gridRow", content: [cell, cell] }] },
    ],
  };
  prosemirrorJSONToYXmlFragment(getSchema([kit]), body, frag);
  const result = sync(room, {
    ...guest(),
    action: action("edit", { update: encode(Y.encodeStateAsUpdate(doc, vec)) }),
  });
  assert.equal(result.data.formatVersion, 2);
  const saved = result.data.history[0].body.content[0].content[0].content;
  assert.equal(saved.length, 2);
  assert.equal(saved[0].content[0].attrs.align, "center");
  assert.equal(saved[0].content[0].content[0].marks.length, 2);
});
test("Folio rejects unsafe links and arbitrary styling in shared content", () => {
  const schema = getSchema([kit]);
  assert.equal(safeURL("javascript:alert(1)"), "");
  for (const mark of [
    schema.marks.webLink.create({ href: "data:text/html,bad" }),
    schema.marks.lettering.create({ ink: "red;position:fixed" }),
  ]) {
    const doc = schema.nodes.doc.create(
      null,
      schema.nodes.paragraph.create(null, schema.text("sample", [mark])),
    );
    assert.throws(() => validateFormat(doc));
  }
});
test("Folio accepts Tiptap position transfers but rejects other shared roots", () => {
  for (const key of ["__tiptap_position_migrations:root:default", "other"]) {
    const room = createRoom(),
      doc = new Y.Doc();
    Y.applyUpdate(doc, decode(room.snapshot));
    const vec = Y.encodeStateVector(doc);
    doc
      .getMap(key)
      .set(doc.clientID + ":0", {
        version: 1,
        client: doc.clientID,
        clock: 0,
        seen: [[1, 5]],
        transfers: [
          { source: { client: 1, clock: 2, length: 1 }, target: null },
        ],
      });
    const submit = () =>
      sync(room, {
        ...guest(),
        action: action("edit", {
          update: encode(Y.encodeStateAsUpdate(doc, vec)),
        }),
      });
    if (key === "other") assert.throws(submit, /Unknown document section/);
    else assert.equal(submit().data.rev, 1);
  }
});
