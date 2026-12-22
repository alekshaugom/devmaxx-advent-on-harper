import { Resource, databases, transaction } from "harper";
import { store, owner, origin } from "../day-15-christmas-market/resources.js";
import { history } from "../day-15-christmas-market/lib/commerce.js";
const Manifest = databases.advent_day24.SleighManifest;
export class HolidayParcels extends Resource {
  static path = "/day/24/api/parcels";
  allowCreate() {
    return true;
  }
  async post() {
    const ctx = this.getContext();
    origin(ctx);
    const id = owner(ctx);
    const row = await store.Wallet.get(id);
    const w = JSON.parse(row?.payload || "{}");
    // Start the simulation once on first dispatch. Never reset it on refresh.
    const orders = w.parcels || [];
    let times = JSON.parse((await Manifest.get(id))?.payload || "{}");
    if (orders.some((p) => !times[p.number])) {
      times = await transaction({}, async () => {
        const record = await Manifest.lock(id, { timeout: 5000 });
        const dates = JSON.parse(record.payload || "{}");
        for (const p of orders) dates[p.number] ??= Date.now();
        record.update({ payload: JSON.stringify(dates) });
        await record.save();
        return dates;
      });
    }
    const now = Date.now();
    for (const order of orders) order.at = times[order.number];
    return {
      data: { now, parcels: history(w, now) },
      headers: { "Cache-Control": "no-store" },
    };
  }
}
