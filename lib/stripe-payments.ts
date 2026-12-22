import crypto from "crypto";
import { CV_REVIEW_OFFER_PRICE, CV_REVIEW_PRICE, CV_REVIEW_REGIONAL_PRICE_USD } from "@/lib/cv-review-shared";
import { markReviewPaid, markReviewPaidByEmail } from "@/lib/cv-reviews";

const SESSION_URL = "https://api.stripe.com/v1/checkout/sessions";
/** Minor units by currency. The pound prices also with the 20% TASTY20 code; the regional link takes no codes. */
const CV_REVIEW_CHARGES: Record<string, number[]> = {
  gbp: [CV_REVIEW_PRICE, CV_REVIEW_OFFER_PRICE].flatMap((pounds) => [pounds * 100, pounds * 80]),
  usd: [CV_REVIEW_REGIONAL_PRICE_USD * 100],
};

let lastSyncMs = 0;
let lastSyncOk = false;

export type StripeSyncReason = "missing" | "test_key" | "denied" | "error";

export function stripePaymentsConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripeSyncNote(reason?: StripeSyncReason): string {
  if (reason === "test_key") {
    return "The Stripe key is a test key, so live payments are hidden. Create it again with Test mode turned off.";
  }
  if (reason === "denied") {
    return "Stripe refused this key. Edit it and set Checkout Sessions to Read.";
  }
  if (reason === "missing") return "";
  return "Stripe didn't answer, so paid and unpaid reviews can't be split yet.";
}

export type PaidSession = {
  id: string;
  client_reference_id: string | null;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  created: number;
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
  currency_conversion?: { amount_total?: number | null; source_currency?: string | null } | null;
};

export function sessionEmail(session: PaidSession): string {
  return session.customer_details?.email || session.customer_email || "";
}

/**
 * The amount in the payment link's own currency. With Stripe's Adaptive Pricing
 * the customer pays in their local currency, and the link price sits in
 * `currency_conversion`.
 */
export function sessionPrice(session: PaidSession): { amount: number | null; currency: string } {
  const conversion = session.currency_conversion;
  if (conversion?.source_currency && conversion.amount_total != null) {
    return { amount: conversion.amount_total, currency: conversion.source_currency.toLowerCase() };
  }
  return { amount: session.amount_total, currency: (session.currency || "gbp").toLowerCase() };
}

export function isCvReviewCharge(session: PaidSession): boolean {
  const { amount, currency } = sessionPrice(session);
  return (CV_REVIEW_CHARGES[currency] ?? []).includes(amount ?? -1);
}

function liveStripeKey(): { key: string } | { reason: StripeSyncReason } {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { reason: "missing" };
  if (key.startsWith("rk_test_") || key.startsWith("sk_test_")) return { reason: "test_key" };
  return { key };
}

export type RecentPaidSessions =
  | { ok: true; sessions: PaidSession[] }
  | { ok: false; reason: StripeSyncReason; sessions: PaidSession[] };

const RECENT_CACHE_MS = 60 * 1000;
let recentCache: { at: number; since: number; result: RecentPaidSessions } | undefined;

/** Paid checkouts since a moment, read only. Cached for a minute because the admin bell polls it. */
export async function recentPaidSessions(since: Date): Promise<RecentPaidSessions> {
  const live = liveStripeKey();
  if ("reason" in live) return { ok: false, reason: live.reason, sessions: [] };
  const sinceSec = Math.floor(since.getTime() / 1000);
  if (recentCache && Date.now() - recentCache.at < RECENT_CACHE_MS && recentCache.since <= sinceSec) {
    return recentCache.result;
  }

  try {
    const sessions: PaidSession[] = [];
    let startingAfter = "";
    for (let page = 0; page < 3; page += 1) {
      const params = new URLSearchParams({ limit: "100", status: "complete", "created[gte]": String(sinceSec) });
      if (startingAfter) params.set("starting_after", startingAfter);
      const res = await fetch(`${SESSION_URL}?${params}`, {
        headers: { Authorization: `Bearer ${live.key}` },
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) return { ok: false, reason: "denied", sessions: [] };
      if (!res.ok) return { ok: false, reason: "error", sessions: [] };
      const body = (await res.json()) as { data?: PaidSession[]; has_more?: boolean };
      const pageSessions = body.data ?? [];
      sessions.push(...pageSessions);
      if (!body.has_more || pageSessions.length === 0) break;
      startingAfter = pageSessions[pageSessions.length - 1]?.id ?? "";
      if (!startingAfter) break;
    }
    const result: RecentPaidSessions = {
      ok: true,
      sessions: sessions.filter((session) => session.payment_status === "paid"),
    };
    recentCache = { at: Date.now(), since: sinceSec, result };
    return result;
  } catch {
    return { ok: false, reason: "error", sessions: [] };
  }
}

/**
 * Asks Stripe which CV review checkouts were paid, and marks those CV reviews.
 * A review id on the payment wins. Otherwise the payer email is matched to
 * the review they had just submitted.
 */
export async function syncPaidCvReviews(): Promise<{ ok: boolean; reason?: StripeSyncReason }> {
  const live = liveStripeKey();
  if ("reason" in live) return { ok: false, reason: live.reason };
  const { key } = live;
  const now = Date.now();
  if (now - lastSyncMs < 10 * 60 * 1000) return { ok: lastSyncOk };

  try {
    const sessions: PaidSession[] = [];
    let startingAfter = "";
    for (let page = 0; page < 8; page += 1) {
      const params = new URLSearchParams({ limit: "100", status: "complete" });
      if (startingAfter) params.set("starting_after", startingAfter);
      const res = await fetch(`${SESSION_URL}?${params}`, {
        headers: { Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        console.error("Stripe payment sync denied", res.status);
        lastSyncMs = Date.now();
        lastSyncOk = false;
        return { ok: false, reason: "denied" };
      }
      if (!res.ok) {
        console.error("Stripe payment sync failed", res.status);
        return { ok: false, reason: "error" };
      }
      const body = (await res.json()) as { data?: PaidSession[]; has_more?: boolean };
      const pageSessions = body.data ?? [];
      sessions.push(...pageSessions);
      if (!body.has_more || pageSessions.length === 0) break;
      startingAfter = pageSessions[pageSessions.length - 1]?.id ?? "";
      if (!startingAfter) break;
    }

    const paid = sessions
      .filter((session) => session.payment_status === "paid")
      .sort((a, b) => a.created - b.created);
    for (const session of paid) {
      const paidAt = new Date(session.created * 1000);
      if (session.client_reference_id) {
        await markReviewPaid(session.client_reference_id, paidAt);
        continue;
      }
      const email = sessionEmail(session);
      if (email && isCvReviewCharge(session)) {
        await markReviewPaidByEmail(email, paidAt);
      }
    }
    lastSyncMs = Date.now();
    lastSyncOk = true;
    return { ok: true };
  } catch {
    console.error("Stripe payment sync failed");
    return { ok: false, reason: "error" };
  }
}

export function verifyStripeWebhook(payload: string, header: string | null): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const items = header.split(",").map((part) => part.trim());
  const timestamp = items.find((part) => part.startsWith("t="))?.slice(2);
  const signatures = items.filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!timestamp || signatures.length === 0) return false;
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > 5 * 60) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  const expectedBuf = Buffer.from(expected);
  return signatures.some((sig) => {
    const actual = Buffer.from(sig);
    return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
  });
}

/** Review id when this Stripe event is a completed CV review payment. */
export function paidReviewIdFromEvent(event: unknown): string | null {
  if (!event || typeof event !== "object") return null;
  const record = event as {
    type?: string;
    data?: { object?: { client_reference_id?: unknown; payment_status?: unknown } };
  };
  const type = record.type;
  const paidEvent =
    type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded";
  if (!paidEvent) return null;
  const session = record.data?.object;
  const reviewId = session?.client_reference_id;
  if (typeof reviewId !== "string") return null;
  if (type === "checkout.session.completed" && session?.payment_status !== "paid") return null;
  return reviewId;
}
