import { Resource, databases, transaction, server } from "harper";
import { owner, origin, store } from "../day-15-christmas-market/resources.js";
import { audit } from "../day-15-christmas-market/lib/domain.js";
import { routeMarket } from "./lib/routing.js";
import { bankPositions } from "./lib/market.js";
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
      const relayed = await routeMarket(server.hostname, ctx.headers, q);
      if (relayed) return relayed;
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
      return {
        status: 200,
        data:
          q.action === "view" && q.portfolioOnly ? bankPositions(data) : data,
        headers,
      };
    } catch (e) {
      if (!(e instanceof RangeError))
        console.warn("Day 29 exchange unavailable", e?.name, e?.statusCode);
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
