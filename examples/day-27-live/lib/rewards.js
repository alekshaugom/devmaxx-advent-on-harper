// Only accepted scene commands can earn. Chat, reactions and polls never pay.
const prizes = new Map([
  ...Array.from({ length: 5 }, (_, i) => [
    "throw " + (i + 1),
    "Air mail #" + (i + 1),
  ]),
  ["left", "Westbound"],
  ["right", "Eastbound"],
  ["boost", "Sleigh turbo"],
  ["blizzard", "Snow day"],
  ["chaos", "Sleigh stampede"],
  ["fireworks", "Sky painter"],
  ["dance", "Elf disco"],
  ["blackout", "Silent night"],
  ["repair", "Village rescue"],
  ["shake", "Needle shower"],
  ["window", "Window shopping"],
  ["door", "Open house"],
  ["derail", "Off the rails"],
  ["drop", "Special delivery"],
]);

export async function discover({ transaction, Wallet }, audit, owner, command) {
  const [verb, n] = command.split(" ");
  const id = verb === "throw" ? verb + " " + n : verb;
  const name = prizes.get(id);
  if (!name) return;
  return transaction({}, async () => {
    const row = await Wallet.lock(owner, { timeout: 3000 });
    if (!row.payload) throw Error("Wallet missing");
    const w = JSON.parse(row.payload);
    // The bank records each delta separately. Keep a single running journal
    // so the wallet stays small even after thousands of repeat actions.
    const points = 200;
    const running = (j) => j.kind === "village" && j.id === "live";
    const total = (w.ledger.find(running)?.amount || 0) + points;
    w.ledger = w.ledger.filter((j) => !running(j));
    const prior = w.ledger.reduce(
      (n, j) => (j.kind === "village" ? n + j.amount : n),
      0,
    );
    w.ledger.push({
      kind: "village",
      id: "live",
      name,
      at: Date.now(),
      amount: total,
      lastCredit: points,
      entries: [
        { account: "village", delta: -total },
        { account: "wallet", delta: total },
      ],
    });
    w.revision++;
    w.balance += points;
    const proof = audit(w);
    if (
      !Number.isSafeInteger(w.balance) ||
      !proof.balanced ||
      !proof.walletMatches ||
      !proof.giftsMatch
    )
      throw Error("Unbalanced village credit");
    row.update({ payload: JSON.stringify(w) });
    await row.save();
    return { name, points, total: prior + total, balance: w.balance };
  });
}
