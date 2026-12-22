import { CV_REVIEW_OFFER_PRICE, CV_REVIEW_PRICE } from "@/lib/cv-review-shared";
import { listRecentFullReviews } from "@/lib/cv-reviews";
import { listJobRequestsSince } from "@/lib/job-requests";
import {
  recentPaidSessions,
  sessionEmail,
  stripeSyncNote,
  type PaidSession,
} from "@/lib/stripe-payments";

export const NOTIFICATIONS_SEEN_COOKIE = "tgs-admin-payments-seen";

const WINDOW_DAYS = 30;
const MAX_ITEMS = 30;
/** Full price and offer price, each also with the 20% TASTY20 code. */
const CV_PENCE = [CV_REVIEW_PRICE, CV_REVIEW_OFFER_PRICE].flatMap((pounds) => [pounds * 100, pounds * 80]);

export type PaymentNotification = {
  id: string;
  kind: "cv" | "ad";
  name: string;
  detail: string;
  amount: string | null;
  at: string;
  href: string;
};

export type PaymentNotifications = {
  items: PaymentNotification[];
  stripeNote: string;
};

function formatAmount(session: PaidSession | undefined): string | null {
  if (!session || session.amount_total == null) return null;
  const whole = session.amount_total % 100 === 0;
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: (session.currency || "gbp").toUpperCase(),
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(session.amount_total / 100);
}

function isCvAmount(session: PaidSession): boolean {
  return (session.currency || "gbp").toLowerCase() === "gbp" && CV_PENCE.includes(session.amount_total ?? -1);
}

/**
 * Recent paid CV reviews and paid ad requests, newest first. Reads only.
 * A CV review is paid once `paid_at` is set (webhook or Stripe sync), or when a
 * paid checkout carries its id. Ad requests have no payment column: a paid
 * checkout counts when it carries the request id, or when its payer email
 * matches a request sent before it and the amount is not a CV review price.
 */
export async function listPaymentNotifications(): Promise<PaymentNotifications> {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const requestsSince = new Date(since.getTime() - 2 * 24 * 60 * 60 * 1000);
  const [reviews, requests, stripe] = await Promise.all([
    listRecentFullReviews(since),
    listJobRequestsSince(requestsSince),
    recentPaidSessions(since),
  ]);
  const sessions = [...stripe.sessions].sort((a, b) => a.created - b.created);
  const byReference = new Map(
    sessions.filter((s) => s.client_reference_id).map((s) => [s.client_reference_id as string, s])
  );
  const items: PaymentNotification[] = [];

  for (const review of reviews) {
    const referenced = byReference.get(review.id);
    const paidAt = review.paidAt ?? (referenced ? new Date(referenced.created * 1000).toISOString() : null);
    if (!paidAt || new Date(paidAt) < since) continue;
    const paidSec = Math.floor(new Date(paidAt).getTime() / 1000);
    const session =
      referenced ??
      sessions.find(
        (s) =>
          s.created === paidSec &&
          isCvAmount(s) &&
          sessionEmail(s).toLowerCase() === review.email.toLowerCase()
      );
    items.push({
      id: `cv:${review.id}`,
      kind: "cv",
      name: review.name,
      detail: review.roleWanted ? `CV review · ${review.roleWanted}` : "CV review",
      amount: formatAmount(session),
      at: paidAt,
      href: `/admin/reviews/${review.id}`,
    });
  }

  const requestIds = new Set(requests.map((request) => request.id));
  const matched = new Set<string>();
  for (const session of sessions) {
    const reference = session.client_reference_id;
    let requestId: string | undefined;
    if (reference) {
      if (requestIds.has(reference)) requestId = reference;
    } else if (!isCvAmount(session)) {
      const email = sessionEmail(session).toLowerCase();
      requestId = requests.find(
        (request) =>
          !matched.has(request.id) &&
          request.email.toLowerCase() === email &&
          new Date(request.createdAt).getTime() <= session.created * 1000
      )?.id;
    }
    const request = requestId ? requests.find((r) => r.id === requestId) : undefined;
    if (!request || matched.has(request.id)) continue;
    matched.add(request.id);
    items.push({
      id: `ad:${request.id}`,
      kind: "ad",
      name: request.business,
      detail: `Ad request · ${[request.role, request.city].filter(Boolean).join(", ")}`,
      amount: formatAmount(session),
      at: new Date(session.created * 1000).toISOString(),
      href: `/admin/requests#request-${request.id}`,
    });
  }

  items.sort((a, b) => b.at.localeCompare(a.at));
  const stripeNote = stripe.ok
    ? ""
    : stripe.reason === "missing"
      ? "Stripe isn't connected here, so ad payments and amounts can't be checked."
      : stripeSyncNote(stripe.reason);
  return { items: items.slice(0, MAX_ITEMS), stripeNote };
}
