import { describe, expect, it } from "vitest";
import { dailyPrompt, safeDailyPrompt } from "@/lib/daily-prompts";
import { HABITS, HELD_HABITS } from "@/lib/habits";
import { namesSensitiveHabit } from "@/lib/parse";
import { texts } from "@/lib/texts";

describe("daily challenge curriculum", () => {
  for (const habit of HABITS.filter((h) => !HELD_HABITS.has(h.slug))) {
    it(`covers all 365 days for ${habit.slug} with distinct, private, SMS-safe prompts`, () => {
      const prompts = Array.from({ length: 365 }, (_, i) => dailyPrompt(habit.slug, i + 1));
      expect(new Set(prompts).size).toBe(365);
      for (const [i, prompt] of prompts.entries()) {
        expect(prompt).toBeTruthy();
        const body = texts.morning({ day: i + 1, prompt: prompt!, missedYesterday: true, videoUrl: "https://www.consumptiondiet.com/watch" });
        expect(namesSensitiveHabit(body)).toBe(false);
        expect(body.length).toBeLessThanOrEqual(160);
      }
    });
  }
  it("personalizes each milestone for the selected track", () => {
    const enabled = HABITS.filter((h) => h.slug !== "other" && !HELD_HABITS.has(h.slug));
    for (const day of [1,2,3,4,5,6,7,14,21,28]) {
      expect(new Set(enabled.map((h) => dailyPrompt(h.slug, day))).size).toBe(enabled.length);
    }
  });
  it("provides general prompts for unknown tracks and rejects invalid days", () => {
    expect(dailyPrompt("custom", 1)).toBe(dailyPrompt("other", 1));
    expect(dailyPrompt("constructor", 1)).toBe(dailyPrompt("other", 1));
    for (const day of [0, 366, 1.5, NaN]) expect(dailyPrompt("other", day)).toBeUndefined();
  });
  it("rejects unsafe database overrides and preserves neutral overrides", () => {
    expect(safeDailyPrompt("Avoid alcohol today.")).toBeUndefined();
    expect(safeDailyPrompt("x".repeat(176))).toBeUndefined();
    expect(safeDailyPrompt("Think about {habit}.")).toBe("Think about this habit.");
  });
});
