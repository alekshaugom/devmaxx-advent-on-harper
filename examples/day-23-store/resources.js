import { Resource, databases } from "harper";
import { store, owner, origin } from "../day-15-christmas-market/resources.js";
import { checkout } from "../day-15-christmas-market/lib/commerce.js";
export class HolidayCheckout extends Resource {
  static path = "/day/23/api/checkout";
  allowCreate() {
    return true;
  }
  async post(body) {
    const ctx = this.getContext();
    origin(ctx);
    const data = await checkout(store, owner(ctx), await body);
    // Telemetry is outside the payment transaction. Its failure cannot undo a charge.
    if (!data.replayed) {
      try {
        await databases.advent_day23.HolidayTiming.put(data.number, {
          id: data.number,
          duration: data.serverMs,
          gifts: data.lines.length,
        });
      } catch {
        data.telemetryUnavailable = true;
      }
    }
    return {
      data,
      headers: { "Cache-Control": "no-store" },
    };
  }
}
