import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => {
  const ids = ["10000000-0000-0000-0000-000000000001", "10000000-0000-0000-0000-000000000002"];
  return { ids, eligible: [...ids], admin: true, upsert: vi.fn<(...args: unknown[]) => Promise<{ error: null }>>(async () => ({ error: null })), remove: vi.fn<(...args: unknown[]) => Promise<{ error: null }>>(async () => ({ error: null })) };
});
vi.mock("@/lib/admin", () => ({ isAdmin: async () => state.admin, parseYouTubeId: () => null }));
vi.mock("@/lib/founder-video", () => ({ hasFounderVideo: async (path: string) => path === "a".repeat(32) + ".webm" }));
vi.mock("@/lib/db", () => ({
  db: () => ({
    from: (table: string) => {
      if (table === "enrollments") {
        let ids: string[] = [];
        const chain = {
          select: () => chain,
          in: (col: string, values: string[]) => { if (col === "id") ids = values; return chain; },
          not: () => chain,
          is: async () => ({ data: ids.filter(id => state.eligible.includes(id)).map(id => ({ id })), error: null }),
        };
        return chain;
      }
      if (table === "founder_messages") return {
        upsert: state.upsert,
        delete: () => ({ eq: () => ({ in: state.remove }) }),
      };
      throw new Error("Unexpected table");
    }
  })
}));
import { POST } from "@/app/api/admin/founder/route";
import { localNow } from "@/lib/time";

function request(body: Record<string, unknown>, origin = "https://www.consumptiondiet.com") {
  return new Request(origin + "/api/admin/founder", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ date: localNow(new Date(), "America/Chicago").date, confirm: true, scope: "selected", selected: state.ids, videoPath: "a".repeat(32) + ".webm", ...body })
  });
}
beforeEach(() => {
  vi.stubEnv("FOUNDER_OUTREACH_ENABLED", "true");
  vi.stubEnv("APP_URL", "https://www.consumptiondiet.com");
  state.admin = true;
  state.eligible = [...state.ids];
  state.upsert.mockClear();
  state.remove.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("schedule recorded video", () => {
  it("checks all selected enrollments and saves one atomic batch", async () => {
    expect((await POST(request({}))).status).toBe(200);
    expect(state.upsert).toHaveBeenCalledOnce();
    expect(state.upsert).toHaveBeenCalledWith(state.ids.map(id => expect.objectContaining({
      scope_key: id, enrollment_id: id, video_path: "a".repeat(32) + ".webm",
    })), { onConflict: "send_date,scope_key" });
  });
  it("rejects the whole batch when any participant is ineligible", async () => {
    state.eligible = [state.ids[0]];
    expect((await POST(request({}))).status).toBe(400);
    expect(state.upsert).not.toHaveBeenCalled();
  });
  it("rejects unauthorized and unconfirmed saves", async () => {
    expect((await POST(request({ confirm: false }))).status).toBe(400);
    expect((await POST(request({}, "https://other.example"))).status).toBe(403);
    state.admin = false;
    expect((await POST(request({}))).status).toBe(401);
    expect(state.upsert).not.toHaveBeenCalled();
  });
  it("allows removing scheduled content even if the upload is no longer available", async () => {
    expect((await POST(request({ remove: true, videoPath: "expired" }))).status).toBe(200);
    expect(state.remove).toHaveBeenCalledWith("scope_key", state.ids);
    expect(state.upsert).not.toHaveBeenCalled();
  });
});
