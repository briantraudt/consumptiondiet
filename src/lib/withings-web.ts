import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appUrl } from "./config";
import { getScaleSession, SCALE_COOKIE } from "./withings-store";

export function scaleRedirect(status?: string) {
  const url = new URL("/scale",appUrl());
  if (status) url.searchParams.set("status",status);
  return NextResponse.redirect(url, { status: 303, headers: {"Cache-Control":"no-store", "Referrer-Policy":"no-referrer"} });
}
export function scaleOrigin(request: Request) {
  return request.headers.get("origin") === new URL(appUrl()).origin;
}
export async function browserScaleSession() {
  const token = (await cookies()).get(SCALE_COOKIE)?.value ?? "";
  return { token, session: await getScaleSession(token) };
}
