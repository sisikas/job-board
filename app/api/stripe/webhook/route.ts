import { NextResponse } from "next/server";
import { markReviewPaid } from "@/lib/cv-reviews";
import { paidReviewIdFromEvent, verifyStripeWebhook } from "@/lib/stripe-payments";

export async function POST(request: Request) {
  const payload = await request.text();
  if (!verifyStripeWebhook(payload, request.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  let event: unknown;
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const reviewId = paidReviewIdFromEvent(event);
  if (reviewId) await markReviewPaid(reviewId);
  return NextResponse.json({ received: true });
}
