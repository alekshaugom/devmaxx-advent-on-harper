// Keep the opening cast in place. The next names play off their original stories.
const cast = [
  "Aleks",
  "Rudolph",
  "Dasher",
  "Mrs Claus",
  "Prancer",
  "Drew",
  "Blitzen",
  "Vixen",
  "Barnaby Goldpocket",
  "Willa Bridgewood",
  "Tilda Ticktock",
  "Otto Manymitts",
  "Percival Pardon",
  "Mabel Hearthstone",
  "Gus Gingercrumb",
  "Nell Nightlight",
  "Felix Cloudbox",
  "Iris Inkwell",
  "Torchie Toast",
  "Hush Bellweather",
  "Basil Brassnote",
  "Ruby Bootwarmer",
  "Captain Kit Skylark",
  "Mina Mousegate",
  "Archibald Freepost",
  "Elsie Snowblind",
  "Hamish Honeyglaze",
  "Flora Frostline",
  "Bubbles Blackstone",
  "Reed Songbird",
  "Perry Pixelwick",
  "Cora Keepsake",
  "Graham Grapewrap",
  "Harriet Highroof",
  "Silas Silverlining",
  "Junie Woodwheel",
  "Waldo Tapetail",
  "Vera Softstep",
  "Milo Marmalade",
  "Dotty Starstitch",
  "Chester Changejar",
  "Bonnie Bluebell",
  "Mortimer Moon",
  "Faye Sugarplum",
];
const given = `Albie Ada Anders Anya Archie Astrid August Agnes Amos Alba
Bram Bea Bjorn Birdie Benny Briar Basil Bonnie Bruno Belle
Cleo Casper Clementine Crispin Cora Cosmo Chester Clover Claude Coco
Della Duncan Daisy Dashiell Daphne Dexter Dora Digby Dolly Dorian
Edie Elio Etta Elias Elodie Everett Edith Emmett Elsa Ernest
Fia Finn Flora Felix Frankie Freya Fritz Fern Fraser Fennel
Greta Gus Gemma Gideon Goldie Gilbert Gwen Griffin Georgie Grover
Hattie Hugo Hazel Henrik Heidi Hollis Hilde Heath Holly Herbert
Ivy Ivo Ingrid Ira Ida Iggy Iris Isak Imogen Ivan
Jasper Juno Jack Juniper Josie Jules Jory Jovie Johan Joy
Kip Kit Kiki Klaus Katja Kellan Kira Knut Kestrel Kirby
Lumi Leo Lina Louie Lottie Lars Lucy Linden Lulu Ludo
Mabel Milo Maisie Magnus Matilda Max Myrtle Moss Margot Monty
Nora Nico Nina Nils Nell Noel Nova Newton Nutmeg Ned
Olive Oscar Opal Otto Orla Ollie Oona Orrin Odette Oslo
Pip Pippa Percy Penny Poppy Peter Pearl Perry Polly Pascal
Quinn Rudy Rosie Rufus Ramona Rory Robin Remy Rowan Rue
Stella Silas Suki Sven Sylvie Simon Sadie Scout Sebastian Stella
Tess Theo Tillie Toby Tove Teddy Tansy Tomas Tilly Truman
Una Violet Victor Winnie Walter Willow Wren Wilbur Yara Ziggy
Alma Arlo Evie Indy Lumi Nola Merry Louis Clement Dottie
Puck Clove Maple Pecan Cinnamon Plum Cricket Pepper Basil Finch
Ari Aster Buster Elmer Ewan Effie Laurel Mira Finnian Nellie`.split(/\s+/);
const family =
  `Appleby Acornbell Ashwood Amberglow Almond Alderbrook Applecrisp Asterling
Belltower Birchwood Buttercup Bramblebrook Biscuit Brisket Brightwell Bowmaker
Bumbleby Bluebell Brownboots Briarpatch Buttonworth Butterfield Bristlewick Berryhill
Candlewick Clatterby Chestnut Copperpot Cranberry Coldwell Ciderhouse Cloudberry
Chimneysweep Cottonwood Crinkle Crumbly Clockwell Cherrywood Caramel Cobblestone
Dovetail Dewdrop Driftwood Dashwood Dimples Daybreak Dimpleby Drumroll
Evergreen Eggnog Emberly Elderflower Eversnow Evenstar Elmwood Everbright
Foxglove Frostfoot Fiddlestick Figgy Firbank Flurry Fairweather Firelight
Flint Fernwood Frosting Feltwell Foxcroft Featherstone Fable Farthing
Gingersnap Goldleaf Garland Greenbough Gumdrop Gooseberry Goodwin Glassblower
Hazelnut Hearthwood Hollyhock Honeycomb Hawthorn Huckleberry Hearthwick Hilltop
Icicle Inkwell Icehouse Ironwood Ivory Jingleberry Juniper Jackpine
Kettlecorn Knott Knickerbock Kestrel Keymaker Kingsley Kitewood Krumble
Lanternby Littlestar Lockwood Longstocking Larkspur Lightfoot Lemonpeel Lovelace
Mittens Marshmallow Mistletoe Moonbeam Maplewood Mulberry Marzipan McSpruce
Mossbank Merriweather Mincepie Milkglass Meadowbrook Muffin Moonrise Merrybell
Nutcracker Northwind Nightingale Nutbrown Needlepine Northcott Nightcap Nettleton
Oatcake Oakley Overhill Orangepeel Oldfield Oakenshade Orchard Otterbrook
Pinecone Plumtree Peppermint Patchwork Pudding Popcorn Parsnip Pinetop
Pennyworth Pocketwatch Paperwhite Pickle Pumpernickel Poinsettia Piebaker Powderhorn
Quill Quickstep Ribbon Reed Rookwood Rosehip Redcap Rockwell
Raspberry Rosethorn Riddle Rainboot Roundtree Rivermist Ribbonsmith Rustle
Snowdrop Spruce Sparkleberry Sugarplum Starling Sleighbell Snowshoe Shortbread
Silverpine Snowbank Stocking Sugarbaker Snowball Skates Sweetwater Starbright
Thistle Tinsel Teacake Twinkletoes Treetop Threadgold Tinwhistle Turnip
Underwood Vale Velvet VanFrost Wintergreen Waffle Whitlock Woolsey
Winterbottom Windchime Wishbone Wicker Wintersong Woodruff Yule Yarrow
Zest Zigzag Butterbell Candyfloss Frostvale Silverthread Snowfield Bellamy`.split(
    /\s+/,
  );

// Shuffle each pool once so a filtered page mixes initials and families.
function shuffle(values, seed) {
  const pool = [...new Set(values)];
  for (let i = pool.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 211);
}
const first = shuffle(given, 1225),
  last = shuffle(family, 2412);
export function nameFor(index) {
  if (index < cast.length) return cast[index];
  const n = index - cast.length;
  return first[n % 211] + " " + last[(n * 73 + Math.floor(n / 211) * 29) % 211];
}
export function replaceNumbers(rows) {
  const used = new Set(rows.map(([name]) => name.toLowerCase()));
  let spare = 6500,
    changed = false;
  const updated = rows.map((row, i) => {
    if (i < 9 || i > 6500 || row[0] !== "Elf " + String(i - 1).padStart(4, "0"))
      return row;
    let name = nameFor(i - 1);
    while (used.has(name.toLowerCase())) name = nameFor(spare++);
    used.add(name.toLowerCase());
    changed = true;
    return [name, ...row.slice(1)];
  });
  return changed ? updated : null;
}
