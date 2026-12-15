import { NextResponse } from "next/server";
import { authorizationUrl, withingsEnabled } from "@/lib/withings-api";
import { beginScaleOAuth, connectionForUser } from "@/lib/withings-store";
import { browserScaleSession, scaleOrigin, scaleRedirect } from "@/lib/withings-web";
export async function POST(request: Request) {
  if (!scaleOrigin(request)) return new Response("Forbidden.",{status:403});
  if (!withingsEnabled()) return scaleRedirect("unavailable");
  try {
    const {session} = await browserScaleSession();
    if (!session?.user_id) return scaleRedirect("verify");
    if ((await request.formData()).get("consent") !== "yes") return scaleRedirect("consent");
    if (await connectionForUser(session.user_id)) return scaleRedirect("connected");
    const state = await beginScaleOAuth(session);
    return NextResponse.redirect(authorizationUrl(state),{status:303,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  } catch { return scaleRedirect("error"); }
}
