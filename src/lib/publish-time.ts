import type { EditionSlot } from "./types";

const PUBLISH_TIMES = { morning: [6, 30], evening: [18, 40] } as const;

// Covers the earliest scheduled start (18:00 for the 18:40 slot). Anything earlier is a
// hand-made dispatch, which publishes right away instead of hitting the job timeout.
const MAX_PUBLISH_WAIT_MS = 45 * 60_000;

function madridOffsetMs(instant: number): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Madrid",
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(instant)
      .map((p) => [p.type, Number(p.value)])
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - instant;
}

/** Publication instant of a scheduled slot on a Madrid calendar date (YYYY-MM-DD). */
export function scheduledPublishAt(slot: Exclude<EditionSlot, "manual">, madridDate: string): Date {
  const [year, month, day] = madridDate.split("-").map(Number);
  const [hour, minute] = PUBLISH_TIMES[slot];
  const wallClock = Date.UTC(year, month - 1, day, hour, minute);
  // DST changes happen around 01:00 UTC, before both slots, so one offset lookup is enough.
  return new Date(wallClock - madridOffsetMs(wallClock));
}

// The web catch-up (useAutoCatchUp.ts) starts its own run 5 minutes after each publication time.
const CATCH_UP_DELAY_MS = 5 * 60_000;

/**
 * Deadline of the video phase without a web limit. Scheduled runs: 30 s before publishing, or
 * 3 minutes when already late, never later than 60 s before the catch-up. Manual and very early runs: 15 minutes.
 */
export function videoDeadlineMs(publishNotBefore: Date | undefined, nowMs: number): number {
  if (!publishNotBefore || publishNotBefore.getTime() - nowMs > MAX_PUBLISH_WAIT_MS) {
    return nowMs + 15 * 60_000;
  }
  const beforePublish = publishNotBefore.getTime() - 30_000;
  if (beforePublish > nowMs) return beforePublish;
  return Math.min(nowMs + 3 * 60_000, publishNotBefore.getTime() + CATCH_UP_DELAY_MS - 60_000);
}

export function publishWaitMs(publishNotBefore: Date, nowMs: number): number {
  const waitMs = publishNotBefore.getTime() - nowMs;
  return waitMs > 0 && waitMs <= MAX_PUBLISH_WAIT_MS ? waitMs : 0;
}