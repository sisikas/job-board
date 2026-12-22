import { NextResponse } from "next/server";
import { NOTIFICATIONS_SEEN_COOKIE } from "@/lib/admin-notifications";
import { isAuthed } from "@/lib/auth";

export async function POST() {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const seenAt = new Date().toISOString();
  const res = NextResponse.json({ seenAt });
  res.cookies.set(NOTIFICATIONS_SEEN_COOKIE, seenAt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
