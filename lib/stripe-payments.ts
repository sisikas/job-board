import crypto from "crypto";
import { markReviewPaid } from "@/lib/cv-reviews";

const SESSION_URL = "https://api.stripe.com/v1/checkout/sessions";

let lastSyncMs = 0;

export function stripePaymentsConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

type PaidSession = {
  id: string;
  client_reference_id: string | null;
  payment_status: string;
};

/**
 * Asks Stripe which checkout sessions were paid, and marks the matching CV
 * reviews. The form already sends the review id as client_reference_id.
 */
export async function syncPaidCvReviews(): Promise<void> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return;
  const now = Date.now();
  if (now - lastSyncMs < 10 * 60 * 1000) return;

  try {
    let startingAfter = "";
    for (let page = 0; page < 8; page += 1) {
      const params = new URLSearchParams({ limit: "100", status: "complete" });
      if (startingAfter) params.set("starting_after", startingAfter);
      const res = await fetch(`${SESSION_URL}?${params}`, {
        headers: { Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (!res.ok) {
        console.error("Stripe payment sync failed", res.status);
        lastSyncMs = Date.now();
        return;
      }
      const body = (await res.json()) as { data?: PaidSession[]; has_more?: boolean };
      const sessions = body.data ?? [];
      for (const session of sessions) {
        if (session.payment_status !== "paid" || !session.client_reference_id) continue;
        await markReviewPaid(session.client_reference_id);
      }
      if (!body.has_more || sessions.length === 0) break;
      startingAfter = sessions[sessions.length - 1]?.id ?? "";
      if (!startingAfter) break;
    }
    lastSyncMs = Date.now();
  } catch {
    console.error("Stripe payment sync failed");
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

/** Review id when this Stripe event is a completed £25 payment. */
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
