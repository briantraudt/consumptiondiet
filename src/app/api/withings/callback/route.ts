import { after } from "next/server";
import { getTokens, withingsEnabled } from "@/lib/withings-api";
import { consumeOAuthState, createScaleConnection, syncScale } from "@/lib/withings-store";
import { browserScaleSession, scaleRedirect } from "@/lib/withings-web";
export const maxDuration = 120;
export async function GET(request: Request) {
  if (!withingsEnabled()) return scaleRedirect("unavailable");
  try {
    const {session} = await browserScaleSession();
    const url = new URL(request.url);
    const state = url.searchParams.get("state") ?? "";
    if (!session?.user_id || !(await consumeOAuthState(session,state))) return scaleRedirect("verify");
    const code = url.searchParams.get("code");
    if (url.searchParams.has("error") || !code || code.length > 1024) return scaleRedirect("canceled");
    const tokens = await getTokens({code});
    const id = await createScaleConnection(session.user_id,tokens);
    after(async () => { try { await syncScale(id); } catch { /* retry from private dashboard */ } });
    return scaleRedirect("connected");
  } catch { return scaleRedirect("error"); }
}
