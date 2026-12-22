import type { PlanId } from "./types";

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  /** West AI per calendar month. Your own AI never counts. */
  tokens: number;
  meetingMinutes: number;
  /** Hours a month Buddy can sit in on calls. */
  buddyHours: number;
  /** Characters a day West says in his good voice. After that the computer's own voice takes over. */
  voice: number;
}

export const PLANS: readonly Plan[] = [
  { id: "free", name: "Free", price: 0, tokens: 150_000, meetingMinutes: 30, buddyHours: 1, voice: 2_000 },
  { id: "gotit", name: "Got it", price: 8, tokens: 1_500_000, meetingMinutes: 60, buddyHours: 3, voice: 4_000 },
  { id: "busy", name: "Busy", price: 18, tokens: 6_000_000, meetingMinutes: 120, buddyHours: 10, voice: 8_000 },
  { id: "workaholic", name: "Workaholic", price: 39, tokens: 20_000_000, meetingMinutes: 240, buddyHours: 25, voice: 15_000 },
];

/** With your own AI connected, Buddy gets this many more hours every day, on any plan. */
export const BUDDY_OWN_AI_HOURS = 2;

/** What one email reply uses, reading the thread included. Rounded up, for "about 150 replies". */
export const REPLY_TOKENS = 1000;

export const planFor = (id: PlanId): Plan => PLANS.find(plan => plan.id === id) ?? PLANS[0]!;
