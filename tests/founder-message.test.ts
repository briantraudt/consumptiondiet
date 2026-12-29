import { describe, expect, it } from "vitest";
import { founderMorning, founderScopes, selectFounderMessage, validFounderNote } from "@/lib/founder-message";
import { texts } from "@/lib/texts";

const base = { day: 12, prompt: "Keep your reason in mind today.", videoUrl: null, missedYesterday: false };
describe("founder encouragement", () => {
  it("preserves the ordinary morning text when there is no founder content", () => {
    expect(founderMorning(base)).toBe(texts.morning(base));
  });
  it("labels real founder content and replaces the ordinary prompt and keeps the check-in instruction", () => {
    const body = founderMorning(base, { note: "I'm rooting for you.", youtube_id: "abcdefghijk" });
    expect(body).not.toContain(base.prompt);
    expect(body).toContain("Reply Y/N");
    expect(body).toContain("From Brian: I'm rooting for you.");
    expect(body).toContain("https://youtu.be/abcdefghijk");
  });
  it("uses the individual message before the broadcast", () => {
    const group = { enrollment_id: null, note: "Group note", youtube_id: null };
    const individual = { enrollment_id: "a", note: "Individual note", youtube_id: null };
    expect(selectFounderMessage([group,individual],"a")).toEqual(individual);
    expect(selectFounderMessage([group,individual],"b")).toEqual(group);
    expect(selectFounderMessage([individual],"b")).toBeUndefined();
  });
  it("bounds the combined SMS length while retaining a daily action", () => {
    const body = founderMorning({ ...base, prompt: "x".repeat(175), missedYesterday: true, videoUrl: "https://www.consumptiondiet.com/watch" }, { note: "x".repeat(100), youtube_id: null });
    expect(body.length).toBeLessThanOrEqual(160);
    expect(body).toContain("Reply Y/N");
    expect(body).toContain("Video:");
  });
  it("rejects sensitive notes, URLs and unsupported SMS characters", () => {
    for (const note of ["Avoid alcohol today.","https://example.com","hello\nthere","x".repeat(101),"hello 😀"]) expect(validFounderNote(note)).toBe(false);
    expect(validFounderNote("Keep going.")).toBe(true);
  });
});

describe("founder audiences", () => {
  const a = "10000000-0000-0000-0000-000000000001";
  const b = "10000000-0000-0000-0000-000000000002";
  it("accepts exclusive all, a single participant and deduplicated selected participants", () => {
    expect(founderScopes("all", undefined)).toEqual(["all"]);
    expect(founderScopes(a, undefined)).toEqual([a]);
    expect(founderScopes("selected", [a, b, a])).toEqual([a, b]);
  });
  it("rejects mixed, empty, oversized and malformed audiences", () => {
    expect(founderScopes("all", [a])).toBeNull();
    expect(founderScopes("selected", [])).toBeNull();
    expect(founderScopes("selected", ["all", a])).toBeNull();
    expect(founderScopes("selected", Array(501).fill(a))).toBeNull();
    expect(founderScopes(a, [b])).toBeNull();
  });
});
