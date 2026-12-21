// Each line pairs an incident and a good deed, in original ledger order.
const opening =
  `Deployed on a Friday and listed Santa as the rollback plan|Flew backward so the new reindeer could lead for a mile
Set the sleigh speed record in a school zone|Put the name of the elf who baked it on every cookie tin
Installed a full-length mirror in the landing lane|Took the blame for the typo on a nervous intern's first toy
Declared his antlers a separate carry-on business|Learned sign language to give a silent sleigh tour
Sold the same three kids the naming rights to December|Built a trapdoor so a wheelchair could board the treehouse
Filled the advent calendar with daylight saving reminders|Knitted eight tiny knee pads for a centipede learning to skate
Left a five-star review for his own apology|Put a porch light on the igloo for the late shift
Told the gingerbread men what the oven was for|Saved a seat at dinner for the kid on the video call
Gift-wrapped an empty box and called it cloud storage|Taught a snowman to read using the letters in alphabet soup
Replaced the sleigh horn with a recording of Santa sneezing|Found the original spelling of a name on a smudged letter
Used the emergency flare to toast one marshmallow|Built a quiet room for elves who have heard enough bells
Put a paywall on the second verse of Silent Night|Left a warm stone in each boot before the morning shift
Made the tooth fairy sign an airspace agreement|Cut a tiny door in the snowbank for the mail mouse
Ordered a second North Pole to qualify for free shipping|Painted the steps in stripes so Grandpa could see the edges
Labeled the office shredder Letters to Santa|Spent lunch teaching a wind-up duck how to turn left
Replaced every family photo with the same picture of a ham|Carried a sleeping drummer home without waking the drum
Claimed a hot tub was essential to the snowman program|Gave the last window seat to a penguin on its first flight
Changed the safe combination to the length of a candy cane|Recorded the school concert for the dad driving the plow
Taught the toy parrots the warehouse door code|Punched air holes in the box before wrapping the trumpet
Put a tracking pixel in a handwritten thank-you note|Made a stocking wide enough for a kid's new leg brace
Sent a calendar invite for a meeting inside another meeting|Built a ramp over the train tracks for a family of beetles
Hid the tape dispenser inside a perfectly taped box|Stayed up to paint freckles on a doll to match its new owner
Charged the choir by the breath|Left the good scissors where the left-handed elves could reach
Put all the batteries in a separate time zone|Sewed a map into the coat of a bear who gets lost
Fed the paper shredder a cease and desist letter|Reunited a mitten pair after six winters in lost and found
Listed the manger on a vacation rental site|Saved every letter addressed to the North Pool
Convinced the elves that January was a subscription|Removed the price sticker before Grandma could see it
Added a tip screen to the drinking fountain|Gave the snowplow a bell that sleepy foxes can hear
Wrapped a single grape in eleven nesting boxes|Built a little roof over the bus stop cocoa urn
Reclassified coal as a premium bath bomb|Tuned the squeak in a toy mouse to the choir's opening note
Sold tickets to watch paint dry on the new rocking horse|Fixed the one loose stair before Santa tried to sneak past
Made every password hint say try harder|Put the instructions on top of the box for once
Used a snow globe as evidence in a weather dispute|Walked the nervous star to the top of the tree
Turned the sleigh around to win a parking argument|Saved a patch of fresh snow for a first-ever snow angel
Started a rumor that the moon was a clearance ornament|Packed a spare set of wheels for a very ambitious skateboard
Requested a standing ovation during the fire drill|Put subtitles on the elves' annual puppet show
Sliced the office cake into two pieces and took the middle|Left one unpainted car for the kid who asked to do it herself
Sold a lifetime warranty on an ice cube|Wrote a bedtime story short enough for the night shift
Took the hinges off the door for an open-door policy|Made a tiny eye chart for the polar bear's new glasses
Replaced the lost and found with a silent auction|Taught the youngest elf how to fix a mistake without hiding it
Gave the backup singer a solo during the rest|Marked the thin ice with flags before the sled race
Put his own name in the suggestion box 83 times|Made the last delivery by canoe when the lake thawed
Tried to expense a yacht as a liquid sleigh|Found a way to wrap a bike without giving away the handlebars
Changed the elevator music to a live kazoo audition|Put the grand finale at the start so toddlers could see it
Took a bite out of every cookie to establish a baseline|Learned the old family recipe from a flour-stained postcard
Stapled the dress code to a borrowed sweater|Drew a dragon on the cast of a kid who missed the ski trip
Sold decaf to the night crew as a character exercise|Gave the snow fort a second exit after reading the fire code
Added a mandatory survey to the end of every dream|Made the first snowball soft enough for a practice catch
Put the polar bears on a strict no-paws keyboard policy|Shared the only umbrella with a very worried sugar sculpture
Filed a noise complaint against his own alarm clock|Packed the puzzle's missing piece in a marked envelope
Hired a body double for the employee photo|Turned a broken sled into a bench for tired skaters
Brought a leaf blower to the snowflake judging finals|Waited for the shyest elf to finish telling the joke
Marked every gift fragile except the chandelier|Taught the new postmaster how to read crayon in the rain
Took credit for inventing the other side of the pillow|Held a flashlight for three hours while Dad built the dollhouse
Convinced the printer it was out of cyan snow|Repaired a cracked bell with silver from a bent spoon
Billed the workshop for consulting with his reflection|Made a braille label for each jar in the spice rack
Used the wish list as a draft for his autobiography|Saved the crooked tree because it fit under a slanted ceiling
Started boarding the sleigh by social media following|Put all the loud toys on a single switch for the parents
Served a gingerbread house with an eviction notice|Warmed the stethoscope before checking a baby seal
Called dibs on the next available solar eclipse|Delivered a letter to a lighthouse by following its beam
Turned the chimney into a drive-through fondue fountain|Stitched a pocket for a lucky pebble into a ballet costume
Faked a snow day at the North Pole|Let a little brother win the snow race by half a boot
Filled Santa's boots with non-refundable gift cards|Fixed the carousel so the slow horse got a turn in front
Replaced the star on the tree with a performance dashboard|Saved the first clean copy of the paper for the crossword fan`
    .split("\n")
    .map((s) => s.split("|"));

// Each scene has its own cast or props. Pair each setup with each detail
// at most once, and stagger the scenes so a page never cycles one joke.
const scenes = [
  [
    `the chimney inspector|a retired yeti|the night baker|a nervous magician|the town crier|the sleigh mechanic|a homesick astronaut|the substitute Santa|the junior ice sculptor|a tap-dancing moose|the mall photographer|a sleepwalking pirate|the last lamplighter|the village dentist|the visiting mermaid|the goat in the pageant|a runaway prince|the choir director|a rookie firefighter|the tooth fairy|a blindfolded juggler|the mayor's twin|the gift shop cashier|a tiny orchestra conductor|the ice rink referee|the hot dog vendor|a queen in disguise|a soggy scarecrow|the new crossing guard|the world's tallest elf|a submarine captain|the grumpy puppeteer|the toy tester|a birthday clown|a penguin in a tuxedo|the lunch lady|the lighthouse keeper|a confused time traveler|the royal beekeeper|the reindeer vet|a retired stunt pilot|a lost opera singer|the chief gift wrapper|a dragon with a cold|the bus driver|the snowshoe champion|a very polite troll|the palace gardener|the parade marshal|a competitive knitter`,
    `Sold a fake moon permit to @
Blamed the bite marks on @
Sent @ a bill for breathing
Gave @ two left skis
Challenged @ to a duel over gravy
Forged a doctor's note for @
Drew a mustache on the portrait of @
Put @ on hold until Easter
Told @ the floor was marzipan
Signed @ up for midnight tuba lessons
Used @ as a human coat rack
Left @ in charge of a lit cannon
Mailed a live goose to @
Bet the payroll on a race against @
Swapped boarding passes with @
Tried to hypnotize @ with a bagel
Made @ pay the imaginary bridge toll
Named a suspicious smell after @
Picked @ as the designated decoy
Gave @ a fake key to the city`,
    `Saved the warm end of the bench for @
Learned the hometown anthem of @
Walked @ home through a whiteout
Caught the bouquet for @
Wrote a glowing job reference for @
Thawed the bicycle lock of @
Kept a surprise party secret for @
Made @ laugh during a power cut
Gave @ the first slice with a rose on it
Rehearsed a difficult phone call with @
Found the wedding ring lost by @
Carved a chess set for @
Kept the kettle on for @
Stood in the long passport line with @
Mended the parade costume of @
Invented a secret handshake with @
Covered a holiday shift for @
Translated a letter from home for @
Snuck a birthday cake backstage for @
Split a winning raffle prize with @`,
  ],
  [
    `a rubber chicken|a porcelain walrus|a souvenir snowball|a miniature foghorn|a tin of sardines|a scented eraser|a brass doorknob|a tiny disco ball|a wooden spoon|a wind-up crab|a fossilized waffle|a dented harmonica|a velvet potato|a pewter thimble|a hotel bath plug|a ceramic cactus|a bag of fake teeth|a brass compass|a tiny cowboy hat|a gold-plated acorn|a roll of raffle tickets|a sock puppet|a jar of blue sand|a pocket sundial|a maple syrup sample|a pocket dictionary|a marble egg|a toy submarine|a kazoo in a tuxedo|a jar of buttons|a lump of fool's gold|a boxing glove|a silver pinecone|a stack of milk caps|a bent dessert fork|a knitted turnip|a lemon-shaped timer|a glass mushroom|a silk bow tie|a teacup with feet|a lucky horseshoe|a bottle of stage fog|a red clown nose|a fake ice diamond|a bakery receipt|a snowman tooth|a tiny suit of armor|a glow stick|a felt lobster|a miniature gavel`,
    `Replaced the emergency brake with @
Asked for a ransom of @
Insured @ for more than the sleigh
Made the interns salute @
Declared @ the heir to the throne
Tried to pay the babysitter with @
Glued @ to the fire alarm
Demanded a round of applause for @
Submitted @ as proof of age
Tried to steer a blimp with @
Buried @ in the wedding cake
Offered @ as a holiday bonus
Put @ through the chocolate fountain
Awarded a medical degree to @
Bought a billboard to advertise @
Swore on the stand that @ did it
Hid @ in the principal's trombone
Used @ to jam the voting machine
Grounded all flights to look for @
Swapped the crown jewels for @`,
    `Dove under the pier to rescue @
Built a museum exhibit around @
Made a perfect ice replica of @
Taught a puppy to fetch @
Traded @ for a week's worth of soup
Returned @ with a handwritten apology
Wrote a children's mystery about @
Found room in the last crate for @
Won the orphanage a piano with @
Made a puppet audience howl using @
Brought @ for the class time capsule
Carried @ up a mountain for a friend
Found the rightful owner of @
Built a scavenger hunt around @
Made a rainproof case for @
Painted a gorgeous still life of @
Smuggled @ into a dull family photo
Hid a proposal inside a box shaped like @
Saved @ from the spring thaw
Told a campfire story starring @`,
  ],
  [
    `the sleigh hangar|the cocoa stand|the south chimney|the igloo library|the mayor's kitchen|the airport lounge|the wrapping room|the elf dormitory|the ski lodge|the penguin pool|the candy cane mill|the reindeer barn|the ice hotel|the train depot|the wish archive|the tunnel of lights|the old clock tower|the village hall|the rooftop rink|the cookie lab|the doll hospital|the lighthouse|the snow globe shop|the bell foundry|the lost mitten booth|the sleigh wash|the old observatory|the puppet theater|the school gym|the tree farm|the polar post office|the gingerbread bank|the frozen marina|the winter carnival|the ice cave|the star factory|the customs booth|the roller disco|the carousel|the ski patrol hut|the palace gates|the candy vault|the toy train museum|the bakery|the airport chapel|the fireworks tent|the mountain hostel|the parcel depot|the wool warehouse|the toy exchange`,
    `Started an illegal sauna at @
Painted a fake tunnel beside @
Installed a revolving exit at @
Moved the town dump next to @
Opened a rival North Pole inside @
Buried the key to @ in custard
Parked a submarine outside @
Piped whale song into @ at dawn
Sold the naming rights to @ twice
Staged a fake meteor strike at @
Taught wolves to yodel near @
Ran a glitter cannon test at @
Used @ as a bowling alley
Declared @ a sovereign state
Knocked down @ in a snowplow race
Set up a tollbooth outside @
Held a private cheese parade at @
Filled @ with sentient balloons
Listed @ as a spare bedroom
Launched a pumpkin through @`,
    `Set up a free coat rack at @
Reunited two old friends at @
Organized a lantern walk to @
Shoveled a shortcut to @
Restored the original sign at @
Ran a midnight soup kitchen at @
Built a sparrow shelter near @
Made a tactile map of @
Rescued a kitten stranded at @
Stopped a burst pipe from flooding @
Cleared a landing spot by @
Hosted a free dance class at @
Painted a welcome mural outside @
Put a reading nook beside @
Raised repair money for @
Kept the lights on at @ all night
Found a missing toddler near @
Led a lost parade back to @
Saved the old oak beside @
Installed a public piano at @`,
  ],
  [
    `the school play|a royal wedding|the sled finals|the night shift|a lunar eclipse|the toy recall|a blizzard|the cookie swap|a chimney rescue|the elf elections|a surprise inspection|the company picnic|the annual thaw|the tree lighting|a magic show|the union vote|the carol recital|the big freeze|a live broadcast|a chess tournament|the polar plunge|the morning roll call|a talent show|the midnight countdown|a snowshoe relay|the first snowfall|a power outage|the holiday market|the nativity rehearsal|the ski jump finals|a puppet convention|the gingerbread gala|a cake auction|the winter solstice|the sleigh weigh-in|a safety briefing|the candy cane strike|the ice fishing derby|a ballet performance|the costume contest|the fireworks finale|a pancake breakfast|the big toy launch|the longest night|a poetry reading|the curling playoffs|the charity raffle|an awards ceremony|the reindeer trials|a spelling bee`,
    `Released a flock of geese during @
Cut the microphone just before @
Sold fake VIP passes to @
Unplugged the clock halfway through @
Started a conga line during @
Took a personal snowplow to @
Ran a betting ring during @
Faked a fainting spell to skip @
Hoarded all the chairs at @
Rehearsed bagpipes throughout @
Announced the wrong year during @
Tried to privatize @
Made everyone do trust falls during @
Flew a blimp indoors for @
Ran off with the snacks before @
Wore a mechanical tail to @
Tested a new siren during @
Sent an invoice for attending @
Started a butter shortage during @
Let a goat narrate @`,
    `Brought spare hearing aids to @
Kept a baby asleep through @
Gave up the front row at @
Drove the last shuttle after @
Made a scrapbook of @
Served hot cider throughout @
Restored a lost recording of @
Kept the generator going during @
Helped a shy kid make friends at @
Packed extra blankets for @
Ran the coat check alone during @
Organized free childcare for @
Drew a comic strip about @
Saved the day with duct tape during @
Made space for a guide dog at @
Handed out dry socks after @
Interpreted for the crowd during @
Made the cleanup crew stars of @
Got a stuck ambulance past @
Fed the volunteers after @`,
  ],
].map(([details, ...sides]) => ({
  details: details.split("|"),
  sides: sides.map((s) => s.split("\n")),
}));

export function reasonFor(index, status) {
  const side = status === "Nice" ? 1 : 0;
  const n = Math.floor(index / 2);
  if (n < opening.length) return opening[n][side];
  const offset = (n - opening.length) % 4000;
  const round = Math.floor(offset / 80),
    slot = (offset * 37 + side * 17) % 80;
  const scene = scenes[slot % 4],
    action = Math.floor(slot / 4);
  const detail = (action * 13 + round * 17 + side * 7) % 50;
  return scene.sides[side][action].replace("@", scene.details[detail]);
}

const legacy = new Set([
  "Deployed on a Friday",
  "Returned a borrowed ladder",
  "Replied all to the entire workshop",
  "Shared the last cookie",
  "Appeal approved",
  "Cookie audit failed",
  "New arrival",
]);
export function nextReason(rows, index, status) {
  const used = new Set(rows.slice(1).map((row) => row[2]?.trim()));
  // Start in the unassigned pool for added rows and changed verdicts.
  for (let n = 0; n < 4000; n++) {
    const candidate = reasonFor(
      128 + 2 * ((3186 + index * 193 + n * 37) % 4000),
      status,
    );
    if (!used.has(candidate)) return candidate;
  }
  throw Error("Enter a custom reason in column C.");
}
export function refreshLegacy(rows) {
  if (rows.filter((row) => legacy.has(row[2]?.trim())).length < 1000)
    return null;
  const used = new Set(rows.map((row) => row[2]?.trim()));
  return rows.map((row, i) => {
    if (!i || !legacy.has(row[2]?.trim())) return row;
    let reason = reasonFor(i - 1, row[1]);
    for (let n = 0; used.has(reason); n++) {
      if (n >= 4000) throw Error("Too many entries for one list.");
      reason = reasonFor(128 + 2 * ((3186 + n) % 4000), row[1]);
    }
    used.add(reason);
    return [row[0], row[1], reason];
  });
}
