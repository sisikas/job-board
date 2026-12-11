import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  GOOGLE_OAUTH_COOKIE,
  googleAuthUrl,
  googleConfigured,
  publicOrigin,
  safeNextPath,
} from "@/lib/google-auth";

export async function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const origin = await publicOrigin();
  if (!googleConfigured()) {
    return NextResponse.redirect(new URL(`/?authError=unavailable`, origin));
  }

  const state = crypto.randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(googleAuthUrl(origin, state));
  response.cookies.set(GOOGLE_OAUTH_COOKIE, JSON.stringify({ state, next }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 10 * 60,
  });
  return response;
}
