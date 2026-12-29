import { diffDays, type LocalNow } from "./time";

export const CHALLENGE_DAYS = 365;

// Keep at least two scheduled opportunities before midnight (23:30 and 23:45).
export const LATEST_DAILY_MINUTES = 23 * 60 + 30;

// A text is only sent within this many minutes of its slot, and never after
// midnight. If the system is down for longer, the text is skipped.
export const SEND_WINDOW_MINUTES = 120;

export type SendKind = "morning";

export type DueSend = {
  kind: SendKind;
  sendDate: string;
  dayNumber: number;
};

export type ScheduleInput = {
  startDate: string;
  /** Days skipped by pausing. Day numbers shift later by this many days. */
  offsetDays?: number;
  morningMinutes: number;
  eveningMinutes: number;
};

/** Day 1 is the start date. Returns 0 or less before the challenge starts. */
export function dayNumber(startDate: string, localDate: string): number {
  return diffDays(localDate, startDate) + 1;
}

export function inWindow(minutes: number, slot: number): boolean {
  return minutes >= slot && minutes < slot + SEND_WINDOW_MINUTES;
}

/** Which texts are due for this enrollment right now. Pure: no I/O. */
export function dueSends(input: ScheduleInput, local: LocalNow): DueSend[] {
  const day = dayNumber(input.startDate, local.date) - (input.offsetDays ?? 0);
  const due: DueSend[] = [];
  const base = { sendDate: local.date, dayNumber: day };

  if (day >= 1 && day <= CHALLENGE_DAYS) {
    if (inWindow(local.minutes, input.morningMinutes)) {
      due.push({ kind: "morning", ...base });
    }

  }

  return due;
}
