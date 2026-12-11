import crypto from "crypto";
import { headers } from "next/headers";

const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

const ALLOWED_HOSTS = new Set(["localhost:3000", "thegoodsort.vercel.app"]);

export const GOOGLE_OAUTH_COOKIE = "tgs_google_oauth";

export type GoogleIdentity = { sub: string; email: string };

type GoogleJwk = JsonWebKey & { kid: string };

let certsCache: { keys: GoogleJwk[]; expiresAt: number } | undefined;

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export async function publicOrigin(): Promise<string> {
  const configured = process.env.SITE_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  if (!ALLOWED_HOSTS.has(host)) return "https://thegoodsort.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function googleRedirectUri(origin: string): string {
  return `${origin}/api/auth/google/callback`;
}

/** Only same-site paths, so the return address can't point at another website. */
export function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function googleAuthUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(origin),
    response_type: "code",
    scope: "openid email",
    state,
    prompt: "select_account",
  });
  return `${AUTH_URL}?${params.toString()}`;
}

export async function exchangeGoogleCode(origin: string, code: string): Promise<GoogleIdentity> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google sign-in is not configured.");

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: googleRedirectUri(origin),
    grant_type: "authorization_code",
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await res.json().catch(() => null)) as { id_token?: string } | null;
  if (!res.ok || !json?.id_token) throw new Error("Google did not return a sign-in token.");
  return verifyGoogleIdToken(json.id_token, clientId);
}

async function googleCerts(): Promise<GoogleJwk[]> {
  if (certsCache && certsCache.expiresAt > Date.now()) return certsCache.keys;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error("Could not load Google's signing keys.");
  const data = (await res.json()) as { keys?: GoogleJwk[] };
  const keys = data.keys ?? [];
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  certsCache = { keys, expiresAt: Date.now() + maxAge * 1000 };
  return keys;
}

function decodePart(part: string): unknown {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

export async function verifyGoogleIdToken(idToken: string, clientId: string): Promise<GoogleIdentity> {
  const [headerPart, payloadPart, signaturePart] = idToken.split(".");
  if (!headerPart || !payloadPart || !signaturePart) throw new Error("Google token was incomplete.");

  const header = decodePart(headerPart) as { alg?: string; kid?: string };
  const payload = decodePart(payloadPart) as {
    iss?: string;
    aud?: string | string[];
    exp?: number;
    email?: string;
    email_verified?: boolean | string;
    sub?: string;
  };
  if (header.alg !== "RS256" || !header.kid) throw new Error("Google token used an unexpected signature.");

  const jwk = (await googleCerts()).find((key) => key.kid === header.kid);
  if (!jwk) throw new Error("Google token was signed by an unknown key.");
  const key = crypto.createPublicKey({ key: jwk as unknown as crypto.JsonWebKey, format: "jwk" });
  const valid = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${headerPart}.${payloadPart}`),
    key,
    Buffer.from(signaturePart, "base64url")
  );
  if (!valid) throw new Error("Google token signature did not match.");

  const issOk = payload.iss === "https://accounts.google.com" || payload.iss === "accounts.google.com";
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const verified = payload.email_verified === true || payload.email_verified === "true";
  if (!issOk || !aud.includes(clientId)) throw new Error("Google token was not issued for this site.");
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) {
    throw new Error("Google token has expired.");
  }
  if (!verified || !payload.email || !payload.sub) {
    throw new Error("That Google account has no verified email.");
  }
  return { sub: payload.sub, email: payload.email };
}
