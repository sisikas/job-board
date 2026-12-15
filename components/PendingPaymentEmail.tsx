"use client";

import { useMemo, useState } from "react";
import { renderPendingEmail } from "@/lib/cv-pending-email";
import { formatShortDate } from "@/lib/cv-review-shared";

const COLORS = {
  page: "#F6E9BE",
  panel: "#FDFAF6",
  ink: "#211C14",
  body: "#2F2A22",
  muted: "#8A7F68",
  line: "#E4D7B4",
  green: "#517228",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
} as const;

/**
 * Nudge email for people who picked the £25 review but have not paid yet.
 * Shown on the review desk for PAID PENDING reviews only. Copy and paste into Gmail.
 */
export function PendingPaymentEmail({
  reviewId,
  name,
  email: chefEmail,
  nudgeSentAt,
}: {
  reviewId: string;
  name: string;
  email: string;
  nudgeSentAt: string | null;
}) {
  const email = useMemo(
    () => renderPendingEmail({ name, email: chefEmail, reviewId }),
    [name, chefEmail, reviewId]
  );
  const [notice, setNotice] = useState("");
  const [sentAt, setSentAt] = useState<string | null>(nudgeSentAt);
  const [marking, setMarking] = useState(false);
  const first = name.trim().split(/\s+/)[0] || "them";

  async function setSent(sent: boolean) {
    setMarking(true);
    try {
      const res = await fetch(`/api/admin/reviews/${reviewId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nudgeSent: sent }),
      });
      if (!res.ok) throw new Error("failed");
      const body = (await res.json()) as { review?: { nudgeSentAt?: string | null } };
      setSentAt(body.review?.nudgeSentAt ?? null);
      setNotice(sent ? "Marked as sent." : "Mark removed.");
    } catch {
      setNotice("Could not save that. Try again.");
    } finally {
      setMarking(false);
    }
  }

  async function copyText(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(message);
    } catch {
      setNotice("Could not copy. Select the text and copy it by hand.");
    }
  }

  async function copyEmailForGmail() {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([email.html], { type: "text/html" }),
          "text/plain": new Blob([email.text], { type: "text/plain" }),
        }),
      ]);
      setNotice("Email copied. In Gmail, click the message body and paste.");
    } catch {
      setNotice("Could not copy. Select the preview below, copy it, and paste it into Gmail.");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl p-5" style={{ background: COLORS.panel }}>
      {/* Brings the note's handwriting font into the preview. Inboxes may show a plain font instead. */}
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Kalam:wght@400&display=swap"
        precedence="default"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold" style={{ color: COLORS.ink }}>
            Nudge {first} to finish
          </h2>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-bold"
            style={{ background: COLORS.amberSoft, color: COLORS.amber }}
          >
            PAID PENDING
          </span>
          {sentAt && (
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-bold"
              style={{ background: COLORS.page, color: COLORS.body }}
            >
              &#10003; Emailed {formatShortDate(sentAt)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyText(email.subject, "Subject copied. Paste it into Gmail’s subject line.")}
            className="rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer"
            style={{ background: COLORS.page, color: COLORS.body }}
          >
            Copy subject
          </button>
          <button
            type="button"
            onClick={() => void copyEmailForGmail()}
            className="rounded-full px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            style={{ background: COLORS.green }}
          >
            Copy email for Gmail
          </button>
          <button
            type="button"
            disabled={marking}
            onClick={() => void setSent(!sentAt)}
            className="rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            style={
              sentAt
                ? { background: COLORS.page, color: COLORS.body }
                : { background: COLORS.panel, color: COLORS.green, boxShadow: `inset 0 0 0 1.5px ${COLORS.green}` }
            }
          >
            {sentAt ? "Undo sent mark" : "Mark as sent"}
          </button>
          <button
            type="button"
            onClick={() => void copyText(chefEmail, "Email address copied.")}
            className="rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer"
            style={{ background: COLORS.page, color: COLORS.body }}
          >
            Copy address
          </button>
        </div>
      </div>
      {notice && (
        <p className="text-xs font-semibold" style={{ color: COLORS.green }}>
          {notice}
        </p>
      )}
      <p className="text-xs" style={{ color: COLORS.muted }}>
        Subject: {email.subject}. The button opens their own payment link, so their email is
        filled in and the payment lands on this review.
      </p>
      <div
        className="overflow-hidden rounded-xl bg-white p-3"
        style={{ boxShadow: `inset 0 0 0 1.5px ${COLORS.line}` }}
        dangerouslySetInnerHTML={{ __html: email.html }}
      />
    </div>
  );
}
