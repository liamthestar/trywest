import type { State } from "@west/shared/core/types";

export type MeetingEvent = "warn" | "end" | null;

/**
 * What should happen to a meeting right now. It compares clock times instead of counting down,
 * so a computer that slept through the end finishes the meeting when it wakes.
 */
export function meetingEvent(meeting: State["meeting"], now: number): MeetingEvent {
  if (!meeting) return null;
  if (now >= meeting.endsAt) return "end";
  const long = meeting.endsAt - meeting.startedAt > 10 * 60_000;
  return long && !meeting.warned && meeting.endsAt - now <= 5 * 60_000 ? "warn" : null;
}
