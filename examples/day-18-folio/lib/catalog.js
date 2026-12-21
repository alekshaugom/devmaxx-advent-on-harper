export const catalog = {
  world: ["Community field guide"],
  handbook: [
    "North Pole Employee Handbook",
    "Dress code",
    "Pointy shoes remain mandatory. The ergonomics committee has been reassigned to mittens.",
    "Remote work",
    "Employees may work from anywhere within 14 feet of the workshop.",
    "Overtime",
    "Payroll has been instructed to stop listing Christmas spirit as a currency.",
    "Proposed amendments",
    "Leave a comment or add a rule. HR is out until January.",
  ],
  union: [
    "Elf Union Demands",
    "Local 1225 • Collective bargaining proposal",
    "1. A chair for every elf. The current ratio of one chair per shift is untenable.",
    "2. All bells must have a mute switch.",
    "3. December 26 is a holiday, regardless of what the calendar department says.",
    "Add a demand below. Management is reading this in real time.",
  ],
  review: [
    "Santa’s Performance Review",
    "Annual review • Prepared by Mrs. Claus",
    "Delivery • Exceeds expectations",
    "Completed the entire annual workload in one night. Consider spreading it out.",
    "Delegation • Needs improvement",
    "Still insists on personally checking every list twice.",
    "Peer feedback",
    "Please comment before the sleigh departs.",
  ],
  incident: [
    "Reindeer Incident Report",
    "Hangar 3 • Filed by Rudolph",
    "The runway lights were off. I was on a legally mandated break.",
    "Corrective action",
    "Install a second light.",
  ],
};
export function validRoom(id) {
  return (
    typeof id === "string" &&
    (Object.hasOwn(catalog, id) || /^note-(?:[1-9]|1[0-2])$/.test(id))
  );
}
