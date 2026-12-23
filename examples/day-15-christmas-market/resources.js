import { trackedWallet, operatorRows } from "./lib/statement.js";
import { Resource, databases, transaction, server } from "harper";
import { createHash, randomBytes } from "node:crypto";
import { enroll, change, snapshot } from "./lib/store.js";
import { redeem } from "./lib/commerce.js";
import { fail } from "./lib/domain.js";
const {
  ChristmasWallet: Wallet,
  ChristmasStock: Stock,
  ChristmasRegistry: Registry,
} = databases.advent_day15;
export const store = {
  transaction,
  Wallet: trackedWallet(Wallet, databases.advent_day15.ChristmasMovement),
  Stock,
  Registry,
};
export class BankOperations extends Resource {
  static path = "/day/15/api/operations";
  allowRead() {
    return true;
  }
  async get() {
    const ctx = this.getContext();
    const local =
      server.hostname === "advent-local" &&
      /^(localhost|127\.0\.0\.1):10426$/.test(header(ctx, "host"));
    if (!local) {
      const configured = process.env.ADVENT_BANK_OPERATOR_KEY;
      if (
        !configured ||
        configured.length < 32 ||
        header(ctx, "x-bank-operator") !== configured
      )
        fail("Operator access required.", 403);
    }
    return json({
      rows: await operatorRows(databases.advent_day15.ChristmasMovement),
    });
  }
}
const header = (ctx, name) => ctx.headers?.get?.(name) ?? ctx.headers?.[name];
function token(ctx) {
  return /(?:^|;\s*)christmas_wallet=([a-f0-9]{48})(?:;|$)/.exec(
    header(ctx, "cookie") || "",
  )?.[1];
}
const ownerOf = (value) => createHash("sha256").update(value).digest("hex");
export function owner(ctx) {
  const key = token(ctx);
  if (!key) fail("Open the market to create your wallet.", 401);
  return ownerOf(key);
}
const json = (data, headers = {}) => ({
  data,
  headers: { "Cache-Control": "no-store", ...headers },
});
export function origin(ctx) {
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
    if (databases.advent_day19?.ChimneyBoard)
      await redeem(store, ownerOf(key), databases.advent_day19.ChimneyBoard);
    const secure = !/^(localhost|127\.0\.0\.1)(:|$)/.test(
      header(ctx, "host") || "",
    );
    return json(await snapshot(store, ownerOf(key)), {
      "Set-Cookie": `christmas_wallet=${key}; Path=/day/; HttpOnly; SameSite=Strict; Max-Age=31536000${secure ? "; Secure" : ""}`,
    });
  }
}
export class ChristmasState extends Resource {
  static path = "/day/15/api/state";
  allowRead() {
    return true;
  }
  async get() {
    const id = owner(this.getContext());
    if (databases.advent_day19?.ChimneyBoard)
      await redeem(store, id, databases.advent_day19.ChimneyBoard);
    return json(await snapshot(store, id));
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
