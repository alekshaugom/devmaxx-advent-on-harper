import { MACHINES } from "./model.js";

export function jobStation(f, job) {
  if (!job || job.status === "review") return -1;
  if (job.wrapped || job.status === "sent") return 8;
  return f.machines.findIndex(
    (m) => m.work?.id === job.id || m.queue.some((q) => q.id === job.id),
  );
}

export function jobReport(s, j) {
  const seconds = (ms) => Math.max(0, Math.ceil(ms / 1000)) + "s";
  const station = jobStation(s.f, j),
    elf = s.elves[j.owner];
  const machine = s.f.machines[station];
  const place = machine
    ? j.wrapped
      ? "At the dock"
      : (machine.work?.id === j.id ? "At " : "Heading to ") +
        MACHINES[station].name
    : "Waiting for a machine";
  const attempt = j.attempt > 1 ? " · attempt " + j.attempt : "";
  if (j.status === "review")
    return [0, "Needs review", "Four claims expired. Dispatch stopped."];
  if (j.status === "sent")
    return [
      4,
      "Delivered in " + seconds(j.at - j.due),
      elf.name +
        " signed off" +
        attempt +
        ". " +
        (j.at - j.due <= 65000
          ? "Within the 65s target."
          : "Past the 65s target."),
    ];
  if (j.due > s.now)
    return [
      0,
      "Starts in " + seconds(j.due - s.now),
      "No elf can claim this toy before " +
        new Date(j.due).toLocaleTimeString() +
        ".",
    ];
  if (!elf)
    return [
      1,
      j.retry > s.now
        ? "Retry in " + seconds(j.retry - s.now)
        : "Ready for an elf",
      j.attempt
        ? "Claim expired. The next elf inherits the same toy."
        : "Waiting for the next free elf.",
    ];
  if (elf.mode === "freeze" || elf.mode === "abduct")
    return [
      1,
      elf.name + " stopped checking in",
      "Claim expires in " +
        seconds(j.expires - s.now) +
        ". The machines can keep going, but dispatch must wait.",
    ];
  if (elf.mode === "break")
    return [
      2,
      elf.name + " is on break",
      "Still checking in. The job stays assigned.",
    ];
  return [
    j.started ? 3 : 2,
    elf.name + (j.attempt > 1 ? " took over" : " claimed it"),
    place +
      attempt +
      ". " +
      seconds(j.expires - s.now) +
      " left on the claim. Each check-in renews it.",
  ];
}

// Render the same job and its scheduler state on either side of the floor.
export function ticket(node, s, order, toy, onPick) {
  const list = [...s.jobs, ...s.done]
    .filter((j) => j.order === order)
    .sort((a, b) => a.id - b.id);
  const j =
    list.find((x) => x.id === toy) ?? list.find((x) => !x.status) ?? list[0];
  if (!j) {
    delete node.dataset.key;
    node.textContent = "This order is outside recent history.";
    return;
  }
  const [stage, title, detail] = jobReport(s, j);
  const key = list.map((x) => x.id).join();
  if (node.dataset.key !== key) {
    node.dataset.key = key;
    node.innerHTML =
      '<small></small><div class="toys"></div><strong></strong><ol>' +
      ["Scheduled", "Ready", "Claimed", "Making", "Sent"]
        .map((x) => "<li>" + x + "</li>")
        .join("") +
      '</ol><p></p><div class="history"></div>';
    for (const item of list) {
      const b = document.createElement("button");
      b.type = "button";
      b.onclick = () => onPick(item.id);
      node.querySelector(".toys").append(b);
    }
  }
  node.querySelector("small").textContent =
    "Order #" +
    order +
    " · " +
    list.filter((x) => x.status === "sent").length +
    " of " +
    list.length +
    " sent";
  node.querySelectorAll("button").forEach((b, i) => {
    const item = list[i];
    b.textContent =
      (item.line === "bear" ? "Bear" : "Train") +
      " #" +
      item.id +
      (item.status === "sent" ? " ✓" : "");
    b.setAttribute("aria-pressed", item.id === j.id);
  });
  node.querySelector("strong").textContent = title;
  node.querySelector("p").textContent = detail;
  node
    .querySelectorAll("li")
    .forEach(
      (li, i) =>
        (li.className = i === stage ? "current" : i < stage ? "past" : ""),
    );
  const history = node.querySelector(".history");
  const entries = (j.claims ?? []).map(
    (c) => s.elves[c.owner].name + (c.expired ? " · claim expired" : ""),
  );
  if (j.status === "sent") entries.push("Delivered");
  if (!j.claims && j.attempt > 1) {
    entries.unshift(
      "Claim expired",
      j.owner == null ? "Requeued" : s.elves[j.owner].name + " claimed the job",
    );
  }
  history.textContent = entries.length > 1 ? entries.join(" → ") : "";
  return j;
}
