export type Mood = "start" | "heavy" | "stuck" | "light" | "back" | "evening";
export interface Quote { text: string; who: string; from: string; moods: Mood[] }

/** Real lines from works that can be looked up. No "attributed to". */
export const QUOTES: readonly Quote[] = [
  { text: "Eastward I go only by force; but westward I go free.", who: "Henry David Thoreau", from: "Walking, 1862", moods: ["start", "light"] },
  { text: "How we spend our days is, of course, how we spend our lives.", who: "Annie Dillard", from: "The Writing Life, 1989", moods: ["start", "evening"] },
  { text: "Bird by bird, buddy. Just take it bird by bird.", who: "Anne Lamott", from: "Bird by Bird, 1994", moods: ["heavy", "stuck"] },
  { text: "Far and away the best prize that life offers is the chance to work hard at work worth doing.", who: "Theodore Roosevelt", from: "Labor Day speech, Syracuse, 1903", moods: ["start", "heavy"] },
  { text: "If there is no struggle there is no progress.", who: "Frederick Douglass", from: "West India Emancipation speech, 1857", moods: ["stuck", "heavy"] },
  { text: "While we are postponing, life speeds by.", who: "Seneca", from: "Letters to Lucilius, letter 1", moods: ["stuck", "start"] },
  { text: "My advice is, never do to-morrow what you can do to-day. Procrastination is the thief of time. Collar him!", who: "Charles Dickens", from: "David Copperfield, 1850", moods: ["stuck", "start"] },
  { text: "No need to hurry. No need to sparkle. No need to be anybody but oneself.", who: "Virginia Woolf", from: "A Room of One's Own, 1929", moods: ["light", "evening"] },
  { text: "I dwell in Possibility.", who: "Emily Dickinson", from: "Poem 466", moods: ["light", "start"] },
  { text: "Not I, not any one else can travel that road for you, you must travel it for yourself.", who: "Walt Whitman", from: "Song of Myself, 46", moods: ["back", "stuck"] },
  { text: "If you have built castles in the air, your work need not be lost; that is where they should be. Now put the foundations under them.", who: "Henry David Thoreau", from: "Walden, 1854", moods: ["back", "start"] },
  { text: "Write it on your heart that every day is the best day in the year.", who: "Ralph Waldo Emerson", from: "Works and Days, 1870", moods: ["back", "light", "evening"] },
];

/** The same quote all day, and a different one the next time that kind of day comes round. */
export function quoteFor(mood: Mood, dayNumber: number): Quote {
  const fitting = QUOTES.filter(quote => quote.moods.includes(mood));
  return fitting[dayNumber % fitting.length]!;
}
