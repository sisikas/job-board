"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ReviewStatus, ReviewSummary } from "@/lib/cv-review-shared";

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
}: {
  reviews: ReviewSummary[];
  renderedAtIso: string;
}) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [fullOnly, setFullOnly] = useState(false);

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

    for (const r of reviews) {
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
  }, [reviews, nowMs]);

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (fullOnly && r.tier !== "full") return false;
      return true;
    });
  }, [reviews, statusFilter, fullOnly]);

  const statusChips: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: reviews.length },
    { id: "new", label: "New", count: stats.newCount },
    { id: "in_review", label: "In review", count: stats.inReviewCount },
    {
      id: "sent",
      label: "Sent",
      count: reviews.filter((r) => r.status === "sent").length,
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

      {/* Filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        {statusChips.map((chip) => {
          const active = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setStatusFilter(chip.id)}
              className="rounded-full px-3.5 py-2 text-sm font-semibold transition-all cursor-pointer"
              style={
                active
                  ? { background: COLORS.green, color: "#fff" }
                  : {
                      background: COLORS.panel,
                      color: COLORS.body,
                      boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
                    }
              }
            >
              {chip.label}
              {chip.count > 0 && (
                <span className="ml-1.5 opacity-75 tabular-nums">{chip.count}</span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          aria-pressed={fullOnly}
          onClick={() => setFullOnly((v) => !v)}
          className="rounded-full px-3.5 py-2 text-sm font-semibold transition-all cursor-pointer"
          style={
            fullOnly
              ? { background: COLORS.green, color: "#fff" }
              : {
                  background: COLORS.panel,
                  color: COLORS.body,
                  boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
                }
          }
        >
          Full reviews only
        </button>
      </div>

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
          {reviews.length === 0
            ? "No CV review requests yet. New submissions from /cv-review/start will appear here."
            : "No review requests match that filter."}
        </div>
      ) : (
        <div className="grid gap-2.5">
          {filtered.map((review) => {
            const pill = statusPillStyle(review.status);
            const wait = formatWaiting(review, nowMs);
            const hasIg = !review.noInstagram && Boolean(review.instagramHandle);

            return (
              <Link
                key={review.id}
                href={`/admin/reviews/${review.id}`}
                className="grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto_auto] items-center gap-3.5 rounded-[14px] px-4 py-3.5 transition-shadow hover:shadow-[0_8px_20px_-14px_rgba(33,28,20,0.4)]"
                style={{ background: COLORS.panel }}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate" style={{ color: COLORS.ink }}>
                    {review.name}
                  </div>
                  <div className="text-[13px] truncate" style={{ color: COLORS.muted }}>
                    {review.roleWanted} &middot; {review.location}
                    {review.tier === "quick" ? " · Quick look" : ""}
                  </div>
                  {/* Mobile-only IG + status line */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 sm:hidden">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
                      style={{ background: pill.bg, color: pill.fg }}
                    >
                      {pill.label}
                    </span>
                    <span
                      className="text-xs font-bold"
                      style={{ color: hasIg ? COLORS.blue : COLORS.faint }}
                    >
                      {hasIg ? `@${review.instagramHandle}` : "No Instagram"}
                    </span>
                  </div>
                </div>

                <div className="hidden sm:block min-w-0 truncate">
                  {hasIg ? (
                    <span className="text-xs font-bold" style={{ color: COLORS.blue }}>
                      @{review.instagramHandle}
                    </span>
                  ) : (
                    <span className="text-xs font-bold" style={{ color: COLORS.faint }}>
                      No Instagram
                    </span>
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-1.5">
                  <span
                    className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                    style={{ background: pill.bg, color: pill.fg }}
                  >
                    {pill.label}
                  </span>
                  {wait.overdue && (
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                      style={{ background: COLORS.redSoft, color: COLORS.red }}
                    >
                      Waiting {wait.label}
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
            );
          })}
        </div>
      )}
    </div>
  );
}
