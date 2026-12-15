import { validHook } from "@/lib/withings-api";
import { syncScale } from "@/lib/withings-store";
export const maxDuration = 120;
type Context = {params: Promise<{id:string;key:string}>};
export async function HEAD(_request: Request, {params}:Context) {
  const {id,key} = await params;
  return new Response(null,{status: validHook(id,key) ? 200 : 404});
}
export async function POST(request:Request,{params}:Context) {
  const {id,key} = await params;
  if (!validHook(id,key)) return new Response(null,{status:404});
  // Data never comes from the notification itself. Fetch only trusted API measurements.
  if (Number(request.headers.get("content-length") ?? 0)>4096) return new Response(null,{status:413});
  const raw = await request.text();
  if (raw.length>4096) return new Response(null,{status:413});
  const form = new URLSearchParams(raw);
  const user = form.get("userid") ?? "";
  if (!/^\d{1,30}$/.test(user) || form.get("appli") !== "1") return new Response(null,{status:400});
  const result = await syncScale(id,user);
  return new Response(null,{status:result === "error" || result === "busy" ? 503 : 200,headers:{"Cache-Control":"no-store"}});
}
