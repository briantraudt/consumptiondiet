import { smsNumber } from "@/lib/config";
import { withingsEnabled } from "@/lib/withings-api";
import { closeScaleSession, createScaleSession, SCALE_COOKIE } from "@/lib/withings-store";
import { browserScaleSession, scaleOrigin, scaleRedirect } from "@/lib/withings-web";
export async function POST(request: Request) {
  if (!scaleOrigin(request)) return new Response("Forbidden.",{status:403});
  if (!withingsEnabled() || !smsNumber()) return scaleRedirect("unavailable");
  try {
    const { token, session } = await browserScaleSession();
    const action = (await request.formData()).get("action");
    if (action === "logout") {
      await closeScaleSession(token);
      const response = scaleRedirect();
      response.cookies.set(SCALE_COOKIE,"",{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:0});
      return response;
    }
    if (action !== "start") return new Response("Invalid action.",{status:400});
    if (session) return scaleRedirect();
    await closeScaleSession(token);
    const newToken = await createScaleSession();
    const response = scaleRedirect();
    response.cookies.set(SCALE_COOKIE,newToken,{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:40*60});
    return response;
  } catch {
    return scaleRedirect("error");
  }
}
