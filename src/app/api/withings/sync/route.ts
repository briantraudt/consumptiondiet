import { withingsEnabled } from "@/lib/withings-api";
import { connectionForUser, syncScale } from "@/lib/withings-store";
import { browserScaleSession, scaleOrigin, scaleRedirect } from "@/lib/withings-web";
export const maxDuration = 120;
export async function POST(request: Request) {
  if (!scaleOrigin(request)) return new Response("Forbidden.",{status:403});
  if (!withingsEnabled()) return scaleRedirect("unavailable");
  try {
    const {session} = await browserScaleSession();
    if (!session?.user_id) return scaleRedirect("verify");
    const c = await connectionForUser(session.user_id);
    if (!c) return scaleRedirect("error");
    if (c.last_sync_at && c.webhook_ready && Date.now()-Date.parse(c.last_sync_at)<30_000) return scaleRedirect("synced");
    const result = await syncScale(c.id);
    return scaleRedirect(result === "ok" ? "synced" : result === "busy" ? "busy" : "error");
  } catch { return scaleRedirect("error"); }
}
