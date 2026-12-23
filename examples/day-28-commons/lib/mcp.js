import { catalog, guide, colors } from "./town.js";
const coord = { type: "integer", minimum: 0, maximum: 19 };
const args = {
  code: {
    type: "string",
    description:
      "Private one-hour preview code from Design with AI, never a wallet key.",
  },
  kind: { type: "string", enum: Object.keys(catalog) },
  ops: {
    type: "array",
    minItems: 1,
    maxItems: 80,
    items: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["build", "move", "remove"] },
        x: coord,
        y: coord,
        id: { type: "integer" },
        kind: { type: "string", enum: Object.keys(catalog) },
        color: { type: "string", enum: colors },
      },
    },
  },
};
const definitions = [
  [
    "get_design_guide",
    "guide",
    "Read this before designing. Get the layout rules and spending limits.",
  ],
  [
    "get_building_catalog",
    "catalog",
    "Prices in Santa Bucks (SB) and square tile sizes.",
  ],
  [
    "get_earning_options",
    "earn",
    "Explain how the player can earn more Santa Bucks (SB).",
  ],
  [
    "inspect_village",
    "inspect",
    "Read current objects, IDs, protection expiry in epoch ms and wallet.",
    "code",
  ],
  [
    "get_wallet",
    "wallet",
    "Remaining rolling edit allowance and balance.",
    "code",
  ],
  [
    "find_buildable_area",
    "find",
    "All vacant [x,y] anchors for this kind.",
    "code",
    "kind",
  ],
  ["get_village_history", "history", "Recent public edits.", "code"],
  [
    "quote_construction",
    "quote",
    "Price without saving. Build requires kind,x,y and optional color. Move requires id,x,y. Remove requires id. Actions execute in order.",
    "code",
    "ops",
  ],
  [
    "preview_construction",
    "preview",
    "Save a quoted set of ops for 15 minutes. Ask player to review and approve inside the village. Never spends Santa Bucks.",
    "code",
    "ops",
  ],
];
export const tools = definitions.map(
  ([name, action, description, ...required]) => ({
    name,
    description,
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required,
      properties: Object.fromEntries(required.map((k) => [k, args[k]])),
    },
    annotations: {
      readOnlyHint: action !== "preview",
      destructiveHint: false,
      openWorldHint: false,
    },
  }),
);
export async function rpc(q, run) {
  const { id, method, params } = q || {};
  const error = (code, message) => ({
    jsonrpc: "2.0",
    id: id ?? null,
    error: { code, message },
  });
  if (
    q?.jsonrpc !== "2.0" ||
    typeof method !== "string" ||
    (id !== undefined && !["number", "string"].includes(typeof id))
  )
    return error(-32600, "Invalid request");
  if (id === undefined) return null;
  let result;
  if (method === "initialize") {
    const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
    result = {
      protocolVersion: versions.includes(params?.protocolVersion)
        ? params.protocolVersion
        : versions[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "north-pole-commons", version: "1.0.0" },
      instructions:
        "If the player has not described a design, ask what they would like to build and wait. Respect the available balance. Use only village tools. Quote first, then preview. The player alone confirms in the browser.",
    };
  } else if (method === "ping") result = {};
  else if (method === "tools/list") result = { tools };
  else if (method === "tools/call") {
    const def = definitions.find((d) => d[0] === params?.name);
    if (!def) return error(-32602, "Unknown tool");
    const input = params.arguments ?? {};
    const fields = def.slice(3);
    if (
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).some((k) => !fields.includes(k)) ||
      fields.some((k) => !Object.hasOwn(input, k))
    )
      return error(-32602, "Unexpected or missing tool fields");
    if (
      fields.includes("ops") &&
      (!Array.isArray(input.ops) ||
        !input.ops.length ||
        input.ops.length > 80 ||
        input.ops.some((op) => {
          if (!op || typeof op !== "object" || Array.isArray(op)) return true;
          const allowed =
            op.action === "build"
              ? ["action", "kind", "x", "y", "color"]
              : op.action === "move"
                ? ["action", "id", "x", "y"]
                : op.action === "remove"
                  ? ["action", "id"]
                  : [];
          return (
            !allowed.length ||
            Object.keys(op).some((k) => !allowed.includes(k)) ||
            allowed.some((k) => k !== "color" && !Object.hasOwn(op, k))
          );
        }))
    )
      return error(-32602, "Invalid construction fields");
    const action = def[1],
      { code, kind, ops } = params.arguments || {};
    try {
      const data =
        action === "guide"
          ? guide
          : action === "catalog"
            ? catalog
            : action === "earn"
              ? guide.earn
              : await run({ action, code, kind, ops });
      result = { content: [{ type: "text", text: JSON.stringify(data) }] };
    } catch (e) {
      result = {
        isError: true,
        content: [
          {
            type: "text",
            text: e instanceof RangeError ? e.message : "Village unavailable.",
          },
        ],
      };
    }
  } else return error(-32601, "Method not found");
  return { jsonrpc: "2.0", id, result };
}
