"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ARCHIVE_RETENTION_DAYS, paymentTag, type ReviewSummary } from "@/lib/cv-review-shared";

const COLORS = {
  panel: "#FDFAF6",
  ink: "#211C14",
  muted: "#8A7F68",
  line: "#E4D7B4",
  green: "#517228",
  greenSoft: "#E8EFDB",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

function daysLeftLabel(archivedAt: string, nowMs: number): string {
  const start = Date.parse(archivedAt);
  if (Number.isNaN(start)) return `${ARCHIVE_RETENTION_DAYS} days left`;
  const end = start + ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const remaining = end - nowMs;
  if (remaining <= 0) return "Removes today";
  const days = Math.ceil(remaining / (24 * 60 * 60 * 1000));
  if (days === 1) return "1 day left";
  return `${days} days left`;
}

function archivedOnLabel(archivedAt: string): string {
  const date = new Date(archivedAt);
  if (Number.isNaN(date.getTime())) return "Archived";
  const formatted = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
  return `Archived ${formatted}`;
}

export function ReviewArchive({
  reviews,
  renderedAtIso,
  paymentsKnown,
}: {
  reviews: ReviewSummary[];
  renderedAtIso: string;
  paymentsKnown: boolean;
}) {
  const [items, setItems] = useState(reviews);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const nowMs = useMemo(() => {
    const parsed = Date.parse(renderedAtIso);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }, [renderedAtIso]);

  async function putBack(review: ReviewSummary) {
    setRestoringId(review.id);
    setNotice("");
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}/restore`, { method: "POST" });
      if (res.status === 401) {
        setNotice("Log in again, then put the review back.");
        return;
      }
      if (!res.ok) {
        setNotice("That review is still in the archive. Try again.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== review.id));
    } catch {
      setNotice("That review is still in the archive. Try again.");
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {notice && (
        <p
          className="rounded-2xl px-4 py-3 text-sm font-semibold"
          style={{ background: COLORS.redSoft, color: COLORS.red }}
        >
          {notice}
        </p>
      )}

      {items.length === 0 ? (
        <div
          className="rounded-2xl px-6 py-14 text-center text-sm"
          style={{
            background: COLORS.panel,
            color: COLORS.muted,
            boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
          }}
        >
          Nothing in the archive. Deleted reviews stay here for {ARCHIVE_RETENTION_DAYS} days.
        </div>
      ) : (
        <div className="grid gap-2.5">
          {items.map((review) => {
            const restoring = restoringId === review.id;
            const when = review.archivedAt
              ? daysLeftLabel(review.archivedAt, nowMs)
              : `${ARCHIVE_RETENTION_DAYS} days left`;
            return (
              <div
                key={review.id}
                className="grid grid-cols-[1fr_auto] items-center gap-3.5 rounded-[14px] px-4 py-3.5"
                style={{ background: COLORS.panel }}
              >
                <Link href={`/admin/reviews/${review.id}`} className="min-w-0">
                  <div className="font-bold truncate" style={{ color: COLORS.ink }}>
                    {review.name}
                  </div>
                  <div className="text-[13px] truncate" style={{ color: COLORS.muted }}>
                    {review.roleWanted} &middot; {review.location}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
                      style={(() => {
                        const label = paymentTag(review.tier, review.paidAt, paymentsKnown);
                        if (label === "FREE") return { background: COLORS.greenSoft, color: COLORS.green };
                        if (label === "PAID PENDING") {
                          return { background: COLORS.amberSoft, color: COLORS.amber };
                        }
                        return { background: COLORS.green, color: "#fff" };
                      })()}
                    >
                      {paymentTag(review.tier, review.paidAt, paymentsKnown)}
                    </span>
                    <span className="text-xs font-semibold" style={{ color: COLORS.muted }}>
                      {review.archivedAt ? archivedOnLabel(review.archivedAt) : "Archived"}
                      {" · "}
                      {when}
                    </span>
                  </div>
                </Link>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void putBack(review)}
                  className="text-xs font-bold disabled:opacity-50"
                  style={{ color: COLORS.green }}
                >
                  {restoring ? "Putting back…" : "Put back"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
