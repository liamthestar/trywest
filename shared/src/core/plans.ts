import type { PlanId } from "./types";

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  /** West AI per calendar month. Your own AI never counts. */
  tokens: number;
  meetingMinutes: number;
  buddyHours: number;
}

export const PLANS: readonly Plan[] = [
  { id: "free", name: "Free", price: 0, tokens: 150_000, meetingMinutes: 30, buddyHours: 0 },
  { id: "gotit", name: "Got it", price: 8, tokens: 1_500_000, meetingMinutes: 60, buddyHours: 3 },
  { id: "busy", name: "Busy", price: 18, tokens: 6_000_000, meetingMinutes: 120, buddyHours: 10 },
  { id: "workaholic", name: "Workaholic", price: 39, tokens: 20_000_000, meetingMinutes: 240, buddyHours: 25 },
];

export const planFor = (id: PlanId): Plan => PLANS.find(plan => plan.id === id) ?? PLANS[0]!;
