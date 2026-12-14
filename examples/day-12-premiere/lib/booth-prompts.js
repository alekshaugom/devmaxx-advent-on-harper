export const PROMPTS = [
  {
    id: "duck-sized",
    category: "Would you rather",
    text: "One horse-sized duck or a hundred duck-sized horses? Defend your choice.",
  },
  {
    id: "instant-talent",
    category: "Would you rather",
    text: "Speak every language or play every instrument? You have ten seconds to decide.",
  },
  {
    id: "tiny-joy",
    category: "Tiny joy",
    text: "Show us a tiny thing that makes your day.",
  },
  {
    id: "bad-invention",
    category: "Terrible pitch",
    text: "Pitch an invention that absolutely nobody needs.",
  },
  {
    id: "movie-trailer",
    category: "Make it dramatic",
    text: "Give your very ordinary day a blockbuster movie-trailer voice.",
  },
  {
    id: "alien-coffee",
    category: "Explain yourself",
    text: "Explain coffee to an alien who has never been tired.",
  },
  {
    id: "food-take",
    category: "Friendly debate",
    text: "What food combination do you love that deserves a fair trial?",
  },
  {
    id: "weather-report",
    category: "Silly forecast",
    text: "Give a weather forecast for your mood. Dramatic gestures encouraged.",
  },
  {
    id: "object-award",
    category: "Tiny awards",
    text: "Give an acceptance speech on behalf of something on your desk.",
  },
  {
    id: "time-travel",
    category: "Would you rather",
    text: "Visit the past or peek at the future? Where would you go first?",
  },
  {
    id: "pet-review",
    category: "Five-star review",
    text: "Review your day as if you were a very opinionated cat.",
  },
  {
    id: "kind-note",
    category: "Pass it on",
    text: "Give someone watching a ridiculously specific compliment.",
  },
];
export function findPrompt(id) {
  return PROMPTS.find((prompt) => prompt.id === id);
}
