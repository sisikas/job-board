"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ARCHIVE_RETENTION_DAYS,
  paymentTag,
  type PaymentTag,
  type ReviewStatus,
  type ReviewSummary,
} from "@/lib/cv-review-shared";

const COLORS = {
  page: "#F6E9BE",
  panel: "#FDFAF6",
  ink: "#211C14",
  body: "#2F2A22",
  muted: "#8A7F68",
  faint: "#C4B89A",
  line: "#E4D7B4",
  green: "#517228",
  greenSoft: "#E8EFDB",
  blue: "#4082A1",
  blueSoft: "#E3EEF3",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

type StatusFilter = "all" | ReviewStatus;
type PaymentFilter = "all" | PaymentTag;
type DateSort = "newest" | "oldest";

/** Sent reviews, and PAID PENDING people you already emailed. They fade and sit at the bottom of the list. */
function isFadedReview(review: ReviewSummary, paymentsKnown: boolean): boolean {
  return (
    review.status === "sent" ||
    (Boolean(review.nudgeSentAt) && paymentTag(review.tier, review.paidAt, paymentsKnown) === "PAID PENDING")
  );
}

function formatWaiting(review: ReviewSummary, nowMs: number): { label: string; overdue: boolean } {
  if (review.status === "sent") {
    const raw = review.sentAt || review.updatedAt || review.createdAt;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return { label: "Sent", overdue: false };
    const formatted = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
    return {
      label: review.filesDeletedAt ? `${formatted} · purged` : formatted,
      overdue: false,
    };
  }

  const createdMs = Date.parse(review.createdAt);
  if (Number.isNaN(createdMs)) return { label: "—", overdue: false };
  const diffMs = Math.max(0, nowMs - createdMs);
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) return { label: "Just now", overdue: false };
  if (hours < 24) return { label: `${hours} ${hours === 1 ? "hr" : "hrs"}`, overdue: false };
  const days = Math.floor(hours / 24);
  if (days === 1) return { label: "1 day", overdue: false };
  return { label: `${days} days`, overdue: days >= 5 };
}

function tierPillStyle(
  review: Pick<ReviewSummary, "tier" | "paidAt">,
  paymentsKnown: boolean
): { bg: string; fg: string; label: string } {
  const label = paymentTag(review.tier, review.paidAt, paymentsKnown);
  if (label === "FREE") return { bg: COLORS.greenSoft, fg: COLORS.green, label };
  if (label === "PAID PENDING") return { bg: COLORS.amberSoft, fg: COLORS.amber, label };
  return { bg: COLORS.green, fg: "#fff", label };
}

function TierPill({
  review,
  paymentsKnown,
}: {
  review: Pick<ReviewSummary, "tier" | "paidAt">;
  paymentsKnown: boolean;
}) {
  const pill = tierPillStyle(review, paymentsKnown);
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap sm:py-1"
      style={{ background: pill.bg, color: pill.fg }}
    >
      {pill.label}
    </span>
  );
}

/**
 * Opens the chef's Instagram in a new tab. The whole row is a link to the review,
 * and a link cannot sit inside a link, so this is a span that behaves like one.
 */
function InstagramLink({ handle }: { handle: string }) {
  const url = `https://instagram.com/${handle}`;
  function open(e: { preventDefault: () => void; stopPropagation: () => void }) {
    e.preventDefault();
    e.stopPropagation();
    window.open(url, "_blank", "noopener,noreferrer");
  }
  return (
    <span
      role="link"
      tabIndex={0}
      title={`Open @${handle} on Instagram`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter") open(e);
      }}
      className="text-xs font-bold underline-offset-2 hover:underline cursor-pointer"
      style={{ color: COLORS.blue }}
    >
      @{handle}
    </span>
  );
}

function FilterIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 3.75h11M4.75 8h6.5M6.75 12.25h2.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SortIcon({ direction }: { direction: DateSort }) {
  // Three bars that shrink, plus an arrow showing which way the dates run.
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d={direction === "newest" ? "M2 4.5h6.5M2 9h4.5M2 13.5h2.5" : "M2 4.5h2.5M2 9h4.5M2 13.5h6.5"}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d={
          direction === "newest"
            ? "M13.5 3.5v11M10.75 11.75 13.5 14.5l2.75-2.75"
            : "M13.5 14.5v-11M10.75 6.25 13.5 3.5l2.75 2.75"
        }
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const PAYMENT_OPTIONS: { id: PaymentTag; label: string; dot: string }[] = [
  { id: "PAID", label: "Paid", dot: COLORS.green },
  { id: "FREE", label: "Free", dot: "#9DB77A" },
  { id: "PAID PENDING", label: "Pending", dot: COLORS.amber },
];

function ToolbarDivider() {
  return <span className="hidden h-6 w-px sm:block" style={{ background: COLORS.line }} />;
}

function FilterToolbar({
  statusChips,
  statusFilter,
  onStatus,
  paymentCounts,
  paymentFilter,
  onPayment,
  dateSort,
  onSort,
}: {
  statusChips: { id: StatusFilter; label: string; count: number }[];
  statusFilter: StatusFilter;
  onStatus: (next: StatusFilter) => void;
  paymentCounts: Record<PaymentTag, number>;
  paymentFilter: PaymentFilter;
  onPayment: (next: PaymentFilter) => void;
  dateSort: DateSort;
  onSort: (next: DateSort) => void;
}) {
  const sortLabel = dateSort === "newest" ? "Newest first" : "Oldest first";
  return (
    <div
      role="toolbar"
      aria-label="Filter and sort CV reviews"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-3 py-2.5"
      style={{ background: COLORS.panel, boxShadow: `inset 0 0 0 1.5px ${COLORS.line}` }}
    >
      <span className="grid h-8 w-8 place-items-center" style={{ color: COLORS.muted }}>
        <FilterIcon />
      </span>

      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Status">
        {statusChips.map((chip) => {
          const active = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => onStatus(chip.id)}
              className="h-8 rounded-lg px-2.5 text-sm font-semibold cursor-pointer"
              style={
                active
                  ? { background: COLORS.greenSoft, color: COLORS.green }
                  : { background: "transparent", color: COLORS.muted }
              }
            >
              {chip.label}
              {chip.count > 0 && (
                <span className="ml-1.5 tabular-nums opacity-70">{chip.count}</span>
              )}
            </button>
          );
        })}
      </div>

      <ToolbarDivider />

      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Payment">
        {PAYMENT_OPTIONS.map((option) => {
          const active = paymentFilter === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              title={active ? `Showing ${option.label}. Click to clear.` : `Show ${option.label}`}
              onClick={() => onPayment(active ? "all" : option.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold cursor-pointer"
              style={
                active
                  ? { background: COLORS.greenSoft, color: COLORS.green }
                  : { background: "transparent", color: COLORS.muted }
              }
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: option.dot }}
                aria-hidden="true"
              />
              {option.label}
              {paymentCounts[option.id] > 0 && (
                <span className="tabular-nums opacity-70">{paymentCounts[option.id]}</span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onSort(dateSort === "newest" ? "oldest" : "newest")}
        aria-label={`Sort by date: ${sortLabel}. Click to reverse.`}
        title={`${sortLabel} (click to reverse)`}
        className="ml-auto inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold cursor-pointer"
        style={{ background: COLORS.page, color: COLORS.ink }}
      >
        <SortIcon direction={dateSort} />
        <span className="hidden sm:inline">{dateSort === "newest" ? "Newest" : "Oldest"}</span>
      </button>
    </div>
  );
}

function statusPillStyle(status: ReviewStatus): { bg: string; fg: string; label: string } {
  if (status === "in_review") {
    return { bg: COLORS.amberSoft, fg: COLORS.amber, label: "In review" };
  }
  if (status === "sent") {
    return { bg: COLORS.greenSoft, fg: COLORS.green, label: "Sent" };
  }
  return { bg: COLORS.blueSoft, fg: COLORS.blue, label: "New" };
}

export function ReviewQueue({
  reviews,
  renderedAtIso,
  paymentsKnown,
}: {
  reviews: ReviewSummary[];
  renderedAtIso: string;
  paymentsKnown: boolean;
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [dateSort, setDateSort] = useState<DateSort>("newest");
  const [items, setItems] = useState(reviews);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  const nowMs = useMemo(() => {
    const parsed = Date.parse(renderedAtIso);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }, [renderedAtIso]);

  const stats = useMemo(() => {
    const nowDate = new Date(nowMs);
    const utcYear = nowDate.getUTCFullYear();
    const utcMonth = nowDate.getUTCMonth();

    let newCount = 0;
    let inReviewCount = 0;
    let sentThisMonth = 0;
    let turnaroundSumDays = 0;
    let turnaroundCount = 0;

    for (const r of items) {
      if (r.status === "new") newCount += 1;
      else if (r.status === "in_review") inReviewCount += 1;
      else if (r.status === "sent") {
        const sentRef = r.sentAt || r.updatedAt;
        const sentDate = new Date(sentRef);
        if (
          !Number.isNaN(sentDate.getTime()) &&
          sentDate.getUTCFullYear() === utcYear &&
          sentDate.getUTCMonth() === utcMonth
        ) {
          sentThisMonth += 1;
        }
        const createdMs = Date.parse(r.createdAt);
        const sentMs = Date.parse(sentRef);
        if (!Number.isNaN(createdMs) && !Number.isNaN(sentMs) && sentMs >= createdMs) {
          turnaroundSumDays += (sentMs - createdMs) / (1000 * 60 * 60 * 24);
          turnaroundCount += 1;
        }
      }
    }

    const avgTurnaround =
      turnaroundCount > 0 ? `${(turnaroundSumDays / turnaroundCount).toFixed(1)}d` : "—";

    return { newCount, inReviewCount, sentThisMonth, avgTurnaround };
  }, [items, nowMs]);

  async function removeReview(review: ReviewSummary) {
    setRemovingId(review.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, { method: "DELETE" });
      if (res.status === 401) {
        setNotice({ text: "Log in again, then delete the review.", tone: "error" });
        return;
      }
      if (!res.ok) {
        setNotice({ text: "That review is still here. Try deleting it again.", tone: "error" });
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== review.id));
      setConfirmId(null);
      setNotice({
        text: `Moved to Archive. It stays there for ${ARCHIVE_RETENTION_DAYS} days.`,
        tone: "ok",
      });
    } catch {
      setNotice({ text: "That review is still here. Try deleting it again.", tone: "error" });
    } finally {
      setRemovingId(null);
    }
  }

  const filtered = useMemo(() => {
    const matched = items.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (paymentFilter !== "all" && paymentTag(r.tier, r.paidAt, paymentsKnown) !== paymentFilter) {
        return false;
      }
      return true;
    });
    return matched.sort((a, b) => {
      // Faded (sent / emailed) rows go to the bottom; the date sort applies inside each group.
      const aFaded = isFadedReview(a, paymentsKnown);
      const bFaded = isFadedReview(b, paymentsKnown);
      if (aFaded !== bFaded) return aFaded ? 1 : -1;
      const aMs = Date.parse(a.createdAt);
      const bMs = Date.parse(b.createdAt);
      const aTime = Number.isNaN(aMs) ? 0 : aMs;
      const bTime = Number.isNaN(bMs) ? 0 : bMs;
      return dateSort === "newest" ? bTime - aTime : aTime - bTime;
    });
  }, [items, statusFilter, paymentFilter, paymentsKnown, dateSort]);

  const paymentCounts = useMemo(() => {
    const counts: Record<PaymentTag, number> = { PAID: 0, FREE: 0, "PAID PENDING": 0 };
    for (const r of items) counts[paymentTag(r.tier, r.paidAt, paymentsKnown)] += 1;
    return counts;
  }, [items, paymentsKnown]);

  const statusChips: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: items.length },
    { id: "new", label: "New", count: stats.newCount },
    { id: "in_review", label: "In review", count: stats.inReviewCount },
    {
      id: "sent",
      label: "Sent",
      count: items.filter((r) => r.status === "sent").length,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Summary stats */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-[14px] px-3.5 py-3" style={{ background: COLORS.panel }}>
          <b
            className="block text-2xl font-bold tracking-tight tabular-nums"
            style={{ color: COLORS.ink }}
          >
            {stats.newCount}
          </b>
          <span className="text-xs font-semibold" style={{ color: COLORS.muted }}>
            New
          </span>
        </div>
        <div className="rounded-[14px] px-3.5 py-3" style={{ background: COLORS.panel }}>
          <b
            className="block text-2xl font-bold tracking-tight tabular-nums"
            style={{ color: COLORS.ink }}
          >
            {stats.inReviewCount}
          </b>
          <span className="text-xs font-semibold" style={{ color: COLORS.muted }}>
            In review
          </span>
        </div>
        <div className="rounded-[14px] px-3.5 py-3" style={{ background: COLORS.panel }}>
          <b
            className="block text-2xl font-bold tracking-tight tabular-nums"
            style={{ color: COLORS.ink }}
          >
            {stats.sentThisMonth}
          </b>
          <span className="text-xs font-semibold" style={{ color: COLORS.muted }}>
            Sent this month
          </span>
        </div>
        <div className="rounded-[14px] px-3.5 py-3" style={{ background: COLORS.panel }}>
          <b
            className="block text-2xl font-bold tracking-tight tabular-nums"
            style={{ color: COLORS.ink }}
          >
            {stats.avgTurnaround}
          </b>
          <span className="text-xs font-semibold" style={{ color: COLORS.muted }}>
            Avg turnaround
          </span>
        </div>
      </div>

      {notice && (
        <p
          className="rounded-2xl px-4 py-3 text-sm font-semibold"
          style={
            notice.tone === "ok"
              ? { background: COLORS.greenSoft, color: COLORS.green }
              : { background: COLORS.redSoft, color: COLORS.red }
          }
        >
          {notice.text}
        </p>
      )}

      <FilterToolbar
        statusChips={statusChips}
        statusFilter={statusFilter}
        onStatus={setStatusFilter}
        paymentCounts={paymentCounts}
        paymentFilter={paymentFilter}
        onPayment={setPaymentFilter}
        dateSort={dateSort}
        onSort={setDateSort}
      />

      {/* Queue list */}
      {filtered.length === 0 ? (
        <div
          className="rounded-2xl px-6 py-14 text-center text-sm"
          style={{
            background: COLORS.panel,
            color: COLORS.muted,
            boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
          }}
        >
          {items.length === 0
            ? "No CV review requests yet. New submissions from /cv-review/start will appear here."
            : "No review requests match that filter."}
        </div>
      ) : (
        <div className="grid gap-2.5">
          {filtered.map((review) => {
            const pill = statusPillStyle(review.status);
            const wait = formatWaiting(review, nowMs);
            const hasIg = !review.noInstagram && Boolean(review.instagramHandle);
            const isSent = isFadedReview(review, paymentsKnown);

            const confirming = confirmId === review.id;
            const removing = removingId === review.id;

            return (
              <div
                key={review.id}
                className={
                  "grid grid-cols-[1fr_auto_auto] sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto_auto_auto] items-center gap-3.5 rounded-[14px] px-4 py-3.5 transition-all " +
                  (isSent
                    ? "opacity-50 hover:opacity-100"
                    : "hover:shadow-[0_8px_20px_-14px_rgba(33,28,20,0.4)]")
                }
                style={{ background: isSent ? "rgba(253, 250, 246, 0.55)" : COLORS.panel }}
              >
              <Link
                href={`/admin/reviews/${review.id}`}
                className="contents"
              >
                <div className="min-w-0">
                  <div className="font-bold truncate" style={{ color: COLORS.ink }}>
                    {review.name}
                  </div>
                  <div className="text-[13px] truncate" style={{ color: COLORS.muted }}>
                    {review.roleWanted} &middot; {review.location}
                  </div>
                  {/* Mobile-only IG + status line */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 sm:hidden">
                    <TierPill review={review} paymentsKnown={paymentsKnown} />
                    {review.status === "sent" && (
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ background: pill.bg, color: pill.fg }}
                      >
                        {pill.label}
                      </span>
                    )}
                    {hasIg ? (
                      <InstagramLink handle={review.instagramHandle} />
                    ) : (
                      <span className="text-xs font-bold" style={{ color: COLORS.faint }}>
                        No Instagram
                      </span>
                    )}
                  </div>
                </div>

                <div className="hidden sm:block min-w-0 truncate">
                  {hasIg ? (
                    <InstagramLink handle={review.instagramHandle} />
                  ) : (
                    <span className="text-xs font-bold" style={{ color: COLORS.faint }}>
                      No Instagram
                    </span>
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-1.5">
                  <TierPill review={review} paymentsKnown={paymentsKnown} />
                  {review.status === "sent" && (
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      style={{ background: pill.bg, color: pill.fg }}
                    >
                      {pill.label}
                    </span>
                  )}
                </div>

                <div
                  className="text-right text-xs tabular-nums whitespace-nowrap"
                  style={{
                    color: wait.overdue ? COLORS.red : COLORS.muted,
                    fontWeight: wait.overdue ? 700 : 400,
                  }}
                >
                  {wait.label}
                </div>
              </Link>
                <div className="flex flex-col items-end gap-1">
                  {confirming ? (
                    <>
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => void removeReview(review)}
                        className="text-xs font-bold disabled:opacity-50"
                        style={{ color: COLORS.red }}
                      >
                        {removing ? "Archiving…" : "Archive"}
                      </button>
                      <button
                        type="button"
                        disabled={removing}
                        onClick={() => setConfirmId(null)}
                        className="text-xs font-semibold disabled:opacity-50"
                        style={{ color: COLORS.muted }}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(review.id)}
                      className="text-xs font-bold"
                      style={{ color: COLORS.red }}
                      aria-label={`Delete ${review.name}'s review`}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
