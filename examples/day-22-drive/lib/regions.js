export const hosts = {
  west: "4hw-us-west4-a-1.2026.devmaxx-advent.harperfabric.com",
  central: "1ir-us-central1-a-1.2026.devmaxx-advent.harperfabric.com",
  local: "advent-local",
};
export const regionOf = (hostname) =>
  Object.keys(hosts).find((key) => hosts[key] === hostname);
