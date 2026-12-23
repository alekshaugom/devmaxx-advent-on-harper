import { Resource } from "harper";
import { store, owner, origin } from "../day-15-christmas-market/resources.js";
import { audit, fail } from "../day-15-christmas-market/lib/domain.js";
import { view, change } from "./lib/lodge.js";
const json = (data) => ({ data, headers: { "Cache-Control": "no-store" } });
const load = (row) => JSON.parse(row?.payload || "null");
const save = async (row, obj) => {
  row.update({ payload: JSON.stringify(obj) });
  await row.save();
};
const key = "lodge-v1";
export class Lodge extends Resource {
  static path = "/day/26/api/lodge";
  allowRead() {
    return true;
  }
  allowCreate() {
    return true;
  }
  async get() {
    const id = owner(this.getContext());
    return json(
      await store.transaction({}, async () => {
        const w = load(await store.Wallet.get(id));
        if (!w) fail("Visit Payments to activate your wallet.", 401);
        return view(load(await store.Stock.get(key)), id, w, Date.now());
      }),
    );
  }
  async post(body) {
    const ctx = this.getContext();
    origin(ctx);
    const id = owner(ctx),
      input = await body;
    if (!input || typeof input.action !== "string") fail("Choose an action.");
    return json(
      await store.transaction({}, async () => {
        const wallet = await store.Wallet.lock(id, { timeout: 5000 }),
          w = load(wallet);
        if (!w) fail("Activate your wallet.", 401);
        const row = await store.Stock.lock(key, { timeout: 5000 }),
          hotel = load(row) || {};
        const now = Date.now(),
          rev = w.revision;
        change(hotel, id, w, input, now);
        if (rev !== w.revision) {
          const a = audit(w);
          if (!a.balanced || !a.walletMatches || !a.giftsMatch || w.balance < 0)
            fail("Ledger mismatch", 500);
          await save(wallet, w);
        }
        await save(row, hotel);
        return view(hotel, id, w, now);
      }),
    );
  }
}
