import { Resource, databases, transaction } from "harper";
import { createHash, randomBytes } from "node:crypto";
import { enroll, change, snapshot } from "./lib/store.js";
import { fail } from "./lib/domain.js";
const {
  ChristmasWallet: Wallet,
  ChristmasStock: Stock,
  ChristmasRegistry: Registry,
} = databases.advent_day15;
const store = { transaction, Wallet, Stock, Registry };
const header = (ctx, name) => ctx.headers?.get?.(name) ?? ctx.headers?.[name];
function token(ctx) {
  return /(?:^|;\s*)christmas_wallet=([a-f0-9]{48})(?:;|$)/.exec(
    header(ctx, "cookie") || "",
  )?.[1];
}
const ownerOf = (value) => createHash("sha256").update(value).digest("hex");
function owner(ctx) {
  const key = token(ctx);
  if (!key) fail("Open the market to create your wallet.", 401);
  return ownerOf(key);
}
const json = (data, headers = {}) => ({
  data,
  headers: { "Cache-Control": "no-store", ...headers },
});
function origin(ctx) {
  const source = header(ctx, "origin"),
    host = header(ctx, "host");
  if (!source || !host)
    fail("Use the Christmas Market website to make changes.", 403);
  let url;
  try {
    url = new URL(source);
  } catch {
    fail("Use the Christmas Market website.", 403);
  }
  if (url.host !== host || !["http:", "https:"].includes(url.protocol))
    fail("Use the Christmas Market website to make changes.", 403);
}
export class ChristmasJoin extends Resource {
  static path = "/day/15/api/join";
  allowCreate() {
    return true;
  }
  async post() {
    const ctx = this.getContext();
    origin(ctx);
    const key = token(ctx) || randomBytes(24).toString("hex");
    await enroll(store, ownerOf(key));
    const secure = !/^(localhost|127\.0\.0\.1)(:|$)/.test(
      header(ctx, "host") || "",
    );
    return json(await snapshot(store, ownerOf(key)), {
      "Set-Cookie": `christmas_wallet=${key}; Path=/day/15/; HttpOnly; SameSite=Strict; Max-Age=31536000${secure ? "; Secure" : ""}`,
    });
  }
}
export class ChristmasState extends Resource {
  static path = "/day/15/api/state";
  allowRead() {
    return true;
  }
  async get() {
    return json(await snapshot(store, owner(this.getContext())));
  }
}
export class ChristmasAction extends Resource {
  static path = "/day/15/api/action";
  allowCreate() {
    return true;
  }
  async post(body) {
    const ctx = this.getContext();
    origin(ctx);
    const input = await body;
    const result = await change(store, owner(ctx), input);
    // Delay only the reply, after the transaction has committed and released locks.
    // The browser may abort this response and recover with the identical key.
    if (input.slowReply === true)
      await new Promise((resolve) => setTimeout(resolve, 1500));
    return json({ ...result, servedBy: ctx.server?.hostname || "Harper" });
  }
}
