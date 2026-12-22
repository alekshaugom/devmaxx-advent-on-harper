import { Resource, databases, transaction } from "harper";
import { randomBytes, createHash } from "node:crypto";
import { change, snapshot } from "./lib/board.js";
const Board = databases.advent_day19.ChimneyBoard;
const unpack = (row) =>
  row?.payload ? JSON.parse(row.payload) : { active: [], bests: [] };
const current = async () => snapshot(unpack(await Board.get("v2")), Date.now());
export class ChimneyPlay extends Resource {
  static path = "/day/19/api/play";
  allowCreate() {
    return true;
  }
  async post(body) {
    const input = await body;
    if (typeof input.key !== "string" || !/^[a-f0-9]{48}$/.test(input.key))
      throw Object.assign(Error("Invalid player key."), { statusCode: 400 });
    const id = createHash("sha256")
      .update(input.key)
      .digest("hex")
      .slice(0, 24);
    const ctx = this.getContext();
    const cookie = ctx.headers?.get?.("cookie") ?? ctx.headers?.cookie ?? "";
    const token = /(?:^|;\s*)christmas_wallet=([a-f0-9]{48})(?:;|$)/.exec(
      cookie,
    )?.[1];
    const wallet = token
      ? createHash("sha256").update(token).digest("hex")
      : null;
    const data = await transaction({}, async () => {
      const row = await Board.lock("v2");
      const board = unpack(row);
      const payouts = [];
      const result = change(
        board,
        input,
        id,
        Date.now(),
        randomBytes(4).readUInt32BE(),
        wallet,
        payouts,
      );
      // The board and cumulative credits commit together, including expired rounds.
      const credits = new Map();
      for (const p of payouts)
        credits.set(p.wallet, (credits.get(p.wallet) || 0) + p.cents);
      for (const [account, cents] of credits) {
        const tally = await Board.lock("earned-" + account);
        tally.update({ payload: String(Number(tally.payload || 0) + cents) });
        await tally.save();
      }
      if (wallet && credits.has(wallet) && input.action !== "start")
        result.award = credits.get(wallet);
      row.update({ payload: JSON.stringify(board) });
      await row.save();
      return result;
    });
    return { data, headers: { "Cache-Control": "no-store" } };
  }
}
let streams = 0;
export class ChimneyLive extends Resource {
  static path = "/day/19/api/live";
  allowRead() {
    return true;
  }
  connect(incoming) {
    if (streams >= 100)
      throw Object.assign(Error("Leaderboard busy."), { statusCode: 429 });
    const { signal } = this.getContext();
    return (async function* () {
      streams++;
      let iterator, timer;
      const close = () => iterator?.return?.();
      try {
        iterator = (await Board.subscribe({ omitCurrent: true }))[
          Symbol.asyncIterator
        ]();
        incoming.on("data", close);
        incoming.on("close", close);
        signal?.addEventListener("abort", close, { once: true });
        timer = setTimeout(close, 300000);
        yield await current();
        while (!(await iterator.next()).done) yield await current();
      } finally {
        streams--;
        clearTimeout(timer);
        incoming.off?.("data", close);
        incoming.off?.("close", close);
        signal?.removeEventListener("abort", close);
        await close();
      }
    })();
  }
}
