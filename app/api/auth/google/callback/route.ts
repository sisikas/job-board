import { NextRequest, NextResponse } from "next/server";
import {
  GOOGLE_OAUTH_COOKIE,
  exchangeGoogleCode,
  publicOrigin,
  safeNextPath,
} from "@/lib/google-auth";
import { findOrCreateGoogleUser, SESSION_COOKIE, startSession } from "@/lib/users";

function returnTo(origin: string, next: string, params: Record<string, string>) {
  const url = new URL(safeNextPath(next), origin);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = NextResponse.redirect(url);
  response.cookies.set(GOOGLE_OAUTH_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const origin = await publicOrigin();
  const stored = request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value;
  let next = "/";
  let expectedState = "";
  try {
    const parsed = JSON.parse(stored ?? "") as { state?: string; next?: string };
    expectedState = parsed.state ?? "";
    next = safeNextPath(parsed.next ?? null);
  } catch {
    expectedState = "";
  }

  const state = request.nextUrl.searchParams.get("state") ?? "";
  const code = request.nextUrl.searchParams.get("code");
  const denied = request.nextUrl.searchParams.get("error");
  if (!expectedState || state !== expectedState) {
    return returnTo(origin, next, { authError: "failed" });
  }
  if (denied || !code) {
    return returnTo(origin, next, { authError: denied === "access_denied" ? "cancelled" : "failed" });
  }

  try {
    const identity = await exchangeGoogleCode(origin, code);
    const { user, created } = await findOrCreateGoogleUser(identity.email, identity.sub);
    const session = await startSession(user.id);
    const dest = created && !next.startsWith("/cv-review") ? "/onboarding" : next;
    const response = returnTo(origin, dest, created ? { signedUp: "1" } : {});
    response.cookies.set(SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: session.expiresAt,
    });
    return response;
  } catch (err) {
    const unverified = err instanceof Error && err.message.includes("verified email");
    return returnTo(origin, next, { authError: unverified ? "unverified" : "failed" });
  }
}
