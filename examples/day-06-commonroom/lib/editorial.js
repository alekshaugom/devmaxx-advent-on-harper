// Fictional community dialogue; linked editorial cards cite real, reviewed sources.
export const sources = {
  november: {
    title: "November’s night sky: meteors and a supermoon",
    site: "NASA / JPL",
    url: "https://www.jpl.nasa.gov/videos/whats-up-november-2026-skywatching-tips-from-nasa/",
    description:
      "NASA’s November guide covers meteor showers and the November 24 full moon.",
    available: "2026-11-02",
  },
  science: {
    title: "An invitation to bring science into the community",
    site: "UNESCO",
    url: "https://www.unesco.org/en/articles/first-international-day-engagement-science-sustainable-development-submit-activity",
    description:
      "UNESCO invited community science activities around November 27, 2026.",
    available: "2026-11-02",
  },
  december: {
    title: "Look up: NASA’s December skywatching guide",
    site: "NASA",
    url: "https://science.nasa.gov/solar-system/skywatching/skywatching-tips/whats-up-december-2026-skywatching-tips-from-nasa/",
    description:
      "A source guide for planning a December evening under the stars.",
    available: "2026-12-01",
  },
  volunteer: {
    title: "Every contribution matters",
    site: "United Nations",
    url: "https://www.unv.org/sites/default/files/2026/11/Statement%20in%20English.pdf",
    description:
      "The UN’s message for International Volunteer Day, December 5, 2026.",
    available: "2026-12-04",
  },
};
const names = [
  "Maya Chen",
  "Oliver Brooks",
  "Amara Okafor",
  "Leo Rivera",
  "Sofia Patel",
  "Noah Kim",
  "Isla Bennett",
  "Ethan Walker",
  "Zara Ali",
  "Theo Martin",
  "Lena Fischer",
  "Mateo Santos",
  "Ava Thompson",
  "Arjun Shah",
  "Freya Wilson",
  "Daniel Park",
  "Nia Johnson",
  "Lucas Silva",
  "Chloe Nguyen",
  "Owen Clarke",
  "Priya Rao",
  "Felix Meyer",
  "Ruby Scott",
  "Samira Hassan",
  "Ben Taylor",
  "Yuki Tanaka",
  "Elena Garcia",
  "Jasper Reed",
  "Imani Davis",
  "Finn Murphy",
];
const interests = [
  "Neighborhood gardens",
  "Baking & shared tables",
  "Community science",
  "Walking & photography",
  "Books & little libraries",
  "Making & repairing",
  "Stargazing",
  "Music & small gatherings",
  "Volunteering",
  "Seasonal traditions",
];
export const profiles = names.map((name, i) => ({
  id: `person-${i + 1}`,
  name,
  bio: `${interests[i % 10]}. Finding small things worth sharing.`,
  fictional: true,
  color: ["#d77c57", "#6f8b75", "#768ab3", "#b788aa", "#bd9c50"][i % 5],
  joinedAt: Date.parse("2026-11-01T12:00:00Z"),
}));
// One evolving seasonal conversation for every day, November 1 through December 31.
const november = [
  "November project: turn the spare shelf by our gate into a little free library. I have six books and absolutely no carpentry confidence.",
  "Saving NASA’s November skywatching guide. A blanket, a thermos, and a reason to put the phone away for a while.",
  "The library shelf has a roof now! It is slightly crooked, which I am choosing to call character.",
  "Soup-swap idea: bring one container, take a different one home. Who has a vegetarian recipe that freezes well?",
  "Tonight’s plan is a short walk and a look at the sky. No telescope, no expectations. Just making time for it.",
  "First repair-night experiment: a loose chair leg and a lamp that needs a new shade. Starting with the things we can safely fix.",
  "Found three handwritten recipe cards tucked into a donated cookbook. Tiny pieces of somebody’s kitchen history.",
  "Sunday walk report: golden leaves, cold hands, excellent coffee afterward. Keeping this ritual for the winter.",
  "I like this invitation to make science something a neighborhood does together. Thinking about a simple seed-growing activity.",
  "A windowsill, two jars, and some beans: our little science project is officially underway. What should we measure?",
  "The soup swap has grown to four households. Labeling ingredients clearly is the best suggestion so far.",
  "Another evening to look up. I am learning that waiting quietly is half of stargazing.",
  "Repair night update: the chair is solid again. The lamp needs a professional, so we stopped there. Still calling it progress.",
  "Dropped off the first stack of books. Someone left a note recommending the last chapter of their favorite novel.",
  "Planning Thanksgiving around a longer table and a shorter menu this year. One dish per person sounds lovely.",
  "The seedlings have roots! Our measurements are not especially tidy, but keeping a notebook makes the changes visible.",
  "A spacecraft traveling so far that light itself takes a day to reach it is the kind of story that makes an ordinary Tuesday feel bigger.",
  "Morning sky plans became a cloudy-window breakfast. Good company counts even when the weather does not cooperate.",
  "Collecting clean jars for the winter craft afternoon. Please bring only what you already have; this is a reuse project.",
  "Our book shelf now has a children’s corner. A neighbor made a tiny sign by hand.",
  "Tested the cranberry loaf before Thanksgiving. It needs more orange zest and considerably fewer distractions.",
  "Packing a few pantry donations with friends this weekend. Checking the local organization’s requested-items list first.",
  "Thanksgiving prep question: what can actually be made ahead? The oven schedule is becoming a small engineering problem.",
  "NASA’s guide has tonight’s full moon on the calendar. Hoping for a clear patch around sunset.",
  "Extra chairs borrowed, vegetables chopped, playlist assembled. Tomorrow’s goal is to sit down while the food is still warm.",
  "Happy Thanksgiving to everyone celebrating. Grateful for the people who bring a dish, wash a pan, or make room for one more chair.",
  "A quiet day for leftovers and our seed notebooks. Science feels less intimidating when it starts with a question on the kitchen table.",
  "Tree-shopping reconnaissance today. Looking for a small one that will actually fit through the front door.",
  "The tree is home. We underestimated the width, but the room smells wonderful.",
  "November recap: one book shelf, several repaired things, and a soup swap we want to keep. Small projects add up.",
];
const december = [
  "December’s skywatching guide is here. Putting an evening outside on the calendar before the month fills up.",
  "Made paper stars from leftover wrapping paper. They look especially good if you do not inspect the folds too closely.",
  "The little library has its first winter mystery pick. Leaving recommendations on slips of paper inside the cover.",
  "Planning a small volunteering afternoon. Reading the UN’s Volunteer Day message and thinking about what we can sustain beyond December.",
  "For Volunteer Day, our fictional neighborhood crew is choosing one small commitment we can keep into January. Consistency over spectacle.",
  "Sunday tree-decorating soundtrack: a little jazz, a little nostalgia, and everyone disagreeing about the best song.",
  "Soup-swap round two: lentil, squash, and a very good tomato. Returning containers is becoming its own social calendar.",
  "Winter-walk checklist: warm socks, daylight, and permission to turn around early. The coffee stop is optional but encouraged.",
  "The repaired chair is now the designated reading chair. It has earned its place beside the tree.",
  "Making gift tags from last year’s cards. The box of scraps finally has a purpose.",
  "Checking in on the windowsill garden. Slower growth this month, but the notebook keeps us noticing.",
  "Cookie afternoon plan: one dependable recipe and one experiment. We have learned not to make both experimental.",
  "Setting aside a quiet evening for the sky. Warm layers first, expectations second.",
  "The book exchange has become a recommendation exchange. What is a book that made your year better?",
  "Halfway through December already. Keeping a few evenings deliberately empty feels like a gift.",
  "Wrapping day: reused paper, string, and a very enthusiastic helper who keeps walking across the table.",
  "Our January repair list is on the fridge. Writing things down is helping us avoid buying replacements too quickly.",
  "A neighbor suggested a winter playlist swap. Ten songs each, with a sentence about why we picked them.",
  "Taking the long route past the neighborhood lights tonight. Bringing a thermos and leaving the car at home.",
  "Final soup swap before the holidays. Freezer meals are a very practical kind of kindness.",
  "Making space for a slower evening: candles, a book, and something warm in a mug.",
  "The library shelf has a new rain cover. Tested it with a watering can before trusting the weather.",
  "Holiday groceries are done. I am declaring a temporary truce with complicated recipes.",
  "A quiet Christmas Eve for those celebrating. Sending warmth to anyone working tonight or spending it on their own.",
  "Merry Christmas to those celebrating. May there be something good to eat and someone kind to share a moment with.",
  "Today is for leftovers, a long walk, and finding the instructions for the board game.",
  "Saving the reusable wrapping and flattening the boxes. Future us will appreciate an organized cupboard.",
  "One last book recommendation for the year. No reading targets, just something you enjoyed.",
  "Looking back through the seed notebook. The uneven photos and smudged measurements are my favorite parts.",
  "We are keeping the soup swap and repair evenings going in January. Small plans feel easier to keep.",
  "Last evening of the year. Thank you for the recipes, book notes, and small conversations. Here is to more of those in January.",
];
const replies = [
  [
    "I have spare brackets for that shelf. Happy to bring them over.",
    "That would help! I will measure the space before we choose them.",
  ],
  [
    "Adding this to my weekend list. A thermos makes almost any outing better.",
    "Agreed. I am packing an extra mug this time.",
  ],
  [
    "The small, repeatable version of this sounds perfect.",
    "That is the plan: something we can keep doing after the holidays.",
  ],
  [
    "Could we write down what worked so the next person can try it?",
    "Yes! I will add a short note with the steps and what I would change.",
  ],
  [
    "This is exactly the gentle pace I needed to hear about today.",
    "You are welcome to join for as little or as long as you like.",
  ],
  [
    "I can bring something from home rather than buying more supplies.",
    "Perfect. Using what we have is half the fun.",
  ],
];
const sideNotes = [
  "Small win today: finally finished the book that has been living in my bag. Ready to pass it on.",
  "Does anyone have a favorite walking route with a good place to stop for a warm drink?",
  "Trying a new soup recipe tonight. Keeping notes this time so I can actually make it twice.",
  "Taking ten minutes to mend a pocket instead of putting it back in the drawer. A tiny victory.",
  "A reminder from my afternoon walk: there is still plenty to notice when the trees are bare.",
  "Our kitchen-table project has become a weekly ritual. Sometimes the conversation is the best part.",
  "Putting together a short playlist for a quiet evening. Instrumental recommendations welcome.",
  "Today’s library find came with a handwritten note. I am leaving one for the next reader.",
  "Packed an extra portion for a friend. Cooking a little more turns out to be easier than planning two meals.",
  "Practicing making room in the calendar. Not every good idea needs to happen this week.",
  "Reusing a jar as a little vase. A branch from the garden is doing all the work.",
  "What is one small thing you learned this week? Mine was how to sharpen a pencil with patience.",
  "The winter light through the kitchen window is doing something lovely this afternoon.",
  "A walk with no headphones today. I had forgotten how much there is to hear.",
  "Writing three thank-you notes before I forget the things I meant to say.",
];
export function makeSchedule() {
  const all = [];
  const start = Date.parse("2026-11-01T16:00:00Z");
  [...november, ...december].forEach((body, d) => {
    const date = new Date(start + d * 86400000).toISOString().slice(0, 10),
      base = start + d * 86400000;
    const news = {
      1: "november",
      8: "science",
      16: "november",
      23: "november",
      26: "science",
      30: "december",
      33: "volunteer",
      34: "volunteer",
    }[d];
    const photo = [7, 17, 37, 48].includes(d)
      ? "walk"
      : [20, 25, 35, 41, 54].includes(d)
        ? "table"
        : [27, 28, 31, 35, 45].includes(d)
          ? "tree"
          : "";
    for (let slot = 0; slot < 2; slot++) {
      const id = `story-${date}-${slot}`,
        author = profiles[(d * 2 + slot) % 30].id,
        at = base + slot * 5 * 3600000;
      const source = slot === 0 && news ? sources[news] : null;
      all.push({
        id,
        kind: "post",
        author,
        text:
          slot === 0
            ? body
            : sideNotes[(d + Math.floor(d / 15)) % sideNotes.length],
        createdAt: at,
        fictional: true,
        photo: slot === 0 ? photo : "",
        link: source?.url || "",
        card: source || null,
      });
      const pair = replies[(d + slot) % replies.length];
      all.push({
        id: `${id}-c1`,
        kind: "comment",
        root: id,
        author: profiles[(d * 2 + slot + 7) % 30].id,
        text: pair[0],
        createdAt: at + 20 * 60000,
        fictional: true,
      });
      all.push({
        id: `${id}-c2`,
        kind: "comment",
        root: id,
        author,
        text: pair[1],
        createdAt: at + 45 * 60000,
        fictional: true,
      });
      for (let n = 0; n < 3; n++)
        all.push({
          id: `${id}-l${n}`,
          kind: "like",
          target: id,
          author: profiles[(d + n + 12) % 30].id,
          createdAt: at + (n + 1) * 10 * 60000,
          fictional: true,
        });
      if (slot === 0 && d % 2 === 0)
        all.push({
          id: `${id}-share`,
          kind: "reshare",
          root: id,
          author: profiles[(d + 19) % 30].id,
          text: "Passing this along to my corner of the neighborhood.",
          createdAt: at + 2 * 3600000,
          fictional: true,
        });
    }
  });
  return all.sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
}
export const schedule = makeSchedule();
export const liveComments = [
  "I would love to hear how this turns out.",
  "Saving this idea for a quieter afternoon.",
  "This is a lovely reminder to make time for small things.",
  "Thanks for sharing the details. They make it easier to try.",
  "Adding my vote for keeping this going into January.",
  "A small thing worth celebrating.",
];
