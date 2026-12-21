"use client";

import { useMemo, useState } from "react";
import {
  PENDING_EMAIL_VARIANTS,
  renderPendingEmailVariant,
  SIGN_OFF_IMAGE_PATH,
  type PendingEmailVariant,
} from "@/lib/cv-pending-email";
import { formatShortDate, SITE_HOME_URL } from "@/lib/cv-review-shared";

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
  preview = false,
}: {
  reviewId: string;
  name: string;
  email: string;
  nudgeSentAt: string | null;
  /** Sample data with no real review behind it: "Mark as sent" is disabled so nothing is saved. */
  preview?: boolean;
}) {
  const [variant, setVariant] = useState<PendingEmailVariant>("A");
  const email = useMemo(
    () => renderPendingEmailVariant(variant, { name, email: chefEmail, reviewId }),
    [variant, name, chefEmail, reviewId]
  );
  // The copied email points at the live site for the sign-off picture. The preview here uses this site's own copy.
  const previewHtml = useMemo(
    () => email.html.replace(`${SITE_HOME_URL}${SIGN_OFF_IMAGE_PATH}`, SIGN_OFF_IMAGE_PATH),
    [email.html]
  );
  const [notice, setNotice] = useState("");
  const [sentAt, setSentAt] = useState<string | null>(nudgeSentAt);
  const [marking, setMarking] = useState(false);
  const first = name.trim().split(/\s+/)[0] || "them";

  async function setSent(sent: boolean) {
    if (preview) return;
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
      setNotice(`Email ${variant} copied. In Gmail, click the message body and paste.`);
    } catch {
      setNotice("Could not copy. Select the preview below, copy it, and paste it into Gmail.");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl p-5" style={{ background: COLORS.panel }}>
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
            disabled={marking || preview}
            title={preview ? "Disabled in the preview" : undefined}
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
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label="Email version"
          className="inline-flex gap-1 rounded-full p-1"
          style={{ background: COLORS.page }}
        >
          {PENDING_EMAIL_VARIANTS.map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={variant === v}
              onClick={() => {
                setVariant(v);
                setNotice("");
              }}
              className="rounded-full px-4 py-1 text-xs font-bold cursor-pointer"
              style={
                variant === v
                  ? { background: COLORS.green, color: "#FFFFFF" }
                  : { background: "transparent", color: COLORS.body }
              }
            >
              {v}
            </button>
          ))}
        </div>
        <p className="text-xs" style={{ color: COLORS.muted }}>
          Subject: {email.subject}
        </p>
      </div>
      <div
        className="overflow-hidden rounded-xl bg-white p-3"
        style={{ boxShadow: `inset 0 0 0 1.5px ${COLORS.line}` }}
        dangerouslySetInnerHTML={{ __html: previewHtml }}
      />
    </div>
  );
}
