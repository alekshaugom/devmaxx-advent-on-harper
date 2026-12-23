// One journal per discovery doubles as the permanent claim check.
const prizes = new Map([
  ...Array.from({ length: 5 }, (_, i) => [
    "throw " + (i + 1),
    "Air mail #" + (i + 1),
  ]),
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
    const found = w.ledger.filter((j) => j.kind === "village");
    const points = found.some((j) => j.id === id) ? 0 : 200;
    if (points) {
      w.ledger.push({
        kind: "village",
        id,
        name,
        amount: points,
        at: Date.now(),
        entries: [
          { account: "village", delta: -points },
          { account: "wallet", delta: points },
        ],
      });
      w.revision++;
      w.balance += points;
      const proof = audit(w);
      if (!proof.balanced || !proof.walletMatches || !proof.giftsMatch)
        throw Error("Unbalanced village credit");
      row.update({ payload: JSON.stringify(w) });
      await row.save();
    }
    return {
      name,
      count: found.length + Number(points > 0),
      points,
      total: found.reduce((n, j) => n + j.amount, points),
      balance: w.balance,
    };
  });
}
