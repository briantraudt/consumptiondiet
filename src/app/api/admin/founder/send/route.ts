import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
export async function POST() {
  if (!(await isAdmin())) return NextResponse.json({ message: "Sign in." }, { status: 401 });
  return NextResponse.json({ message: "Extra texts are disabled. Schedule encouragement within the daily message." }, { status: 410 });
}
