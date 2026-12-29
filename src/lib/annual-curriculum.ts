// Days 31–365: intentional living for the three launch-safe, non-food habits.
// Each 30-day chapter uses six concrete focus areas and five different actions.
export const ANNUAL_THEMES = [
  { name: "Attention", focus: ["your first waking minutes", "a quiet break", "your work space", "a meaningful conversation", "an unhurried meal", "your evening routine"] },
  { name: "Boundaries", focus: ["your phone's home screen", "your spending decisions", "your leisure time", "your bedtime routine", "your work breaks", "your weekend plans"] },
  { name: "Purpose", focus: ["a personal goal", "a skill you value", "a task you care about", "a creative project", "a small act of service", "something you want to learn"] },
  { name: "Relationships", focus: ["time with a friend", "one family conversation", "a shared activity", "a thoughtful thank-you", "an invitation to connect", "a moment of listening"] },
  { name: "Rest", focus: ["a relaxing evening", "an outdoor break", "a comfortable reading spot", "a quiet weekend hour", "time without notifications", "a calming bedtime activity"] },
  { name: "Choice", focus: ["an optional purchase", "an automatic routine", "a passing impulse", "a spare ten minutes", "an unexpected delay", "a tempting distraction"] },
  { name: "Environment", focus: ["one easy-to-reach hobby", "a helpful calendar reminder", "a clear table", "a device-free space", "a list of alternatives", "a visible note to yourself"] },
  { name: "Resilience", focus: ["a change of plans", "a difficult afternoon", "a busy morning", "a disappointing moment", "an unusual weekend", "a day when motivation is low"] },
  { name: "Generosity", focus: ["a kind message", "a practical favor", "time for a neighbor", "encouragement for a friend", "a shared experience", "a cause you care about"] },
  { name: "Gratitude", focus: ["a moment of joy", "a useful lesson", "someone who helped", "a recent small victory", "a favorite place", "a new opportunity"] },
  { name: "Sustainability", focus: ["your most helpful boundary", "a routine worth keeping", "your best replacement activity", "your source of encouragement", "a realistic future goal", "a plan for difficult days"] },
] as const;

const actions = [
  (focus: string) => `Make room for ${focus} today. Choose one small step now.`,
  (focus: string) => `Reflect on ${focus}. What is one thing you could do differently?`,
  (focus: string) => `Write a simple plan for ${focus}. Make it easy to follow.`,
  (focus: string) => `Notice what supports ${focus}. Keep what works, without judging setbacks.`,
  (focus: string) => `Review ${focus}. Choose one helpful practice to carry forward.`,
];

const finalWeek = [
  "Name three small changes you are proud of. Progress is more than a perfect streak.",
  "Write a kind note to the person you were on day one. What would you tell them?",
  "Choose the routines and people that will support your next chapter.",
  "Plan one small way to celebrate this year that reflects what matters to you.",
  "Reflect on what you learned this year. Choose your next meaningful step.",
];

export function annualPrompt(day: number): string | undefined {
  if (!Number.isInteger(day) || day < 31 || day > 365) return undefined;
  if (day > 360) return finalWeek[day - 361];
  const index = day - 31;
  const theme = ANNUAL_THEMES[Math.floor(index / 30)];
  const position = index % 30;
  return actions[Math.floor(position / 6)](theme.focus[position % 6]);
}
