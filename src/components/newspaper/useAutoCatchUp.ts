import { useEffect } from "react";
import type { Edition } from "@/lib/types";

export function useAutoCatchUp(
  journalId: string | null,
  editions: Edition[],
  generating: boolean,
  handleGenerateNow: (slot: "manual" | "morning" | "evening") => Promise<void>
) {
  // Auto-catchup: if user opens the app after 06:35 or 18:45 and today's scheduled slot wasn't published yet
  // (e.g. GitHub Actions queue delay), automatically generate it once, in full mode (1-2 min; 60-min cooldown, so an empty or failed run doesn't burn Gemini quota on every open tab).
  useEffect(() => {
    if (!journalId || generating) return;
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    const today = `${get("year")}-${get("month")}-${get("day")}`;
    const mins = Number(get("hour")) * 60 + Number(get("minute"));

    let expectedSlot: "morning" | "evening" | null = null;
    let slotStartMins = 0;
    if (mins >= 6 * 60 + 35 && mins < 18 * 60 + 40) {
      expectedSlot = "morning";
      slotStartMins = 6 * 60 + 30;
    } else if (mins >= 18 * 60 + 45) {
      expectedSlot = "evening";
      slotStartMins = 18 * 60 + 40;
    }
    if (!expectedSlot) return;

    const alreadyHasSlotToday = editions.some((e) => {
      if (e.editionDate !== today) return false;
      if (e.slot === expectedSlot) return true;
      const eParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Madrid",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(new Date(e.createdAt));
      const eh = Number(eParts.find((p) => p.type === "hour")?.value ?? "0");
      const em = Number(eParts.find((p) => p.type === "minute")?.value ?? "0");
      return eh * 60 + em >= slotStartMins;
    });
    if (alreadyHasSlotToday) return;

    const cooldownKey = `mp_autocatchup_${journalId}_${today}_${expectedSlot}`;
    const lastAttempt = Number(localStorage.getItem(cooldownKey) ?? "0");
    if (Date.now() - lastAttempt < 60 * 60 * 1000) return;

    localStorage.setItem(cooldownKey, String(Date.now()));
    void handleGenerateNow(expectedSlot);
  }, [journalId, editions, generating, handleGenerateNow]);
}
