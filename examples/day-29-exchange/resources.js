import { Resource, databases, transaction } from "harper";
import { owner, origin, store } from "../day-15-christmas-market/resources.js";
import { audit } from "../day-15-christmas-market/lib/domain.js";
import { prices } from "./lib/prices.js";
import { settle } from "./lib/settle.js";
export class NorthExchange extends Resource {
  static path = "/day/29/api/market";
  allowCreate() {
    return true;
  }
  async post(body) {
    const headers = { "Cache-Control": "no-store" };
    const ctx = this.getContext();
    origin(ctx);
    const id = owner(ctx);
    try {
      const q = await body;
      const rows = await prices(
        databases.advent_day29.ExchangePrices,
        transaction,
        Date.now(),
      );
      const data = await settle(
        { ...store, Exchange: databases.advent_day15.ChristmasExchange, audit },
        id,
        q,
        rows,
      );
      return { status: 200, data, headers };
    } catch (e) {
      return {
        status: e instanceof RangeError ? 422 : 503,
        data: {
          message:
            e instanceof RangeError
              ? e.message
              : "Market unavailable. Reconnecting…",
        },
        headers,
      };
    }
  }
}
