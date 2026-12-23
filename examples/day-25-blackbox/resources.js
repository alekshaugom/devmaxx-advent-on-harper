import { Resource, databases } from "harper";
import { recordings } from "./lib/recorder.js";
const archive = databases.advent_day25.ChristmasRecording;
export class ChristmasArchive extends Resource {
  static path = "/day/25/api/recordings";
  allowRead() {
    return true;
  }
  async get() {
    const id = "dec25-v1";
    const existing = await archive.get(id);
    if (existing?.payload) return { data: JSON.parse(existing.payload) };
    const data = recordings();
    await archive.put({ id, payload: JSON.stringify(data) });
    return { data };
  }
}
