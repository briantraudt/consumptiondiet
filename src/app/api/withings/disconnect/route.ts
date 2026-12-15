import { withingsEnabled } from "@/lib/withings-api";
import { disconnectScale } from "@/lib/withings-store";
import { browserScaleSession, scaleOrigin, scaleRedirect } from "@/lib/withings-web";
export async function POST(request: Request) {
  if (!scaleOrigin(request)) return new Response("Forbidden.",{status:403});
  if (!withingsEnabled()) return scaleRedirect("unavailable");
  try {
    const {session} = await browserScaleSession();
    if (!session?.user_id) return scaleRedirect("verify");
    if ((await request.formData()).get("confirm") !== "yes") return scaleRedirect("confirm");
    await disconnectScale(session.user_id);
    return scaleRedirect("disconnected");
  } catch { return scaleRedirect("error"); }
}
