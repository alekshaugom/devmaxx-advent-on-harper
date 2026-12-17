import { Resource, databases, transaction } from "harper";
import { project } from "./lib/placement.js";
const { CommunityControl, CommunityEdge } = databases.advent_day06;
const { ReactionPartition } = databases.advent_day17;
async function revision() {
  const control = await CommunityControl.get("community");
  return control ? JSON.parse(control.payload).revision : null;
}
async function reconcile() {
  return transaction({}, async () => {
    const marker = await ReactionPartition.lock("revision", { timeout: 4000 });
    const current = await revision();
    const version = "ring42/" + current;
    if (current == null) return null;
    if (marker.payload !== version) {
      const edges = [];
      for await (const edge of CommunityEdge.search({ limit: 5001 }))
        edges.push(JSON.parse(edge.payload));
      if (edges.length > 5000 || (await revision()) !== current) return null;
      const groups = project(edges);
      for (const [i, group] of groups.entries()) {
        const id = String(i),
          payload = JSON.stringify(group);
        if ((await ReactionPartition.get(id))?.payload !== payload)
          await ReactionPartition.put(id, { id, payload });
      }
      marker.update({ payload: version });
      await marker.save();
    }
    const groups = [];
    for (let i = 0; i < 6; i++)
      groups.push(JSON.parse((await ReactionPartition.get(String(i))).payload));
    return { revision: current, groups };
  });
}
export class ShardView extends Resource {
  static path = "/day/17/api/partitions";
  allowCreate() {
    return true;
  }
  async post() {
    const data = await reconcile();
    return {
      status: data ? 200 : 503,
      data: data || { message: "Commonroom is updating. Retry shortly." },
      headers: { "Cache-Control": "no-store" },
    };
  }
}
