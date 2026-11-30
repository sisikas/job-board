"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildDefaultNotesDoc,
  pdfFilenameForChef,
  RETENTION_DAYS_AFTER_SENT,
  type NotesMatchedJob,
  type RatingValue,
  type ReviewDetail,
  type ReviewNotesDoc,
  type ReviewStatus,
} from "@/lib/cv-review-shared";

const COLORS = {
  outerBg: "#F6E9BE",
  sheetPage: "#FAF4E4",
  card: "#FDFAF6",
  ink: "#211C14",
  body: "#2F2A22",
  muted: "#8A7F68",
  faint: "#C4B89A",
  line: "#E4D7B4",
  green: "#517228",
  green2: "#63912F",
  greenSoft: "#E8EFDB",
  blue: "#4082A1",
  blueSoft: "#E3EEF3",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

function nextRating(current: RatingValue): RatingValue {
  if (current === "ready") return "nearly";
  if (current === "nearly") return "needs_work";
  return "ready";
}

function ratingPill(rating: RatingValue): { bg: string; fg: string; label: string } {
  if (rating === "ready") {
    return { bg: COLORS.greenSoft, fg: COLORS.green, label: "Ready" };
  }
  if (rating === "nearly") {
    return { bg: COLORS.amberSoft, fg: COLORS.amber, label: "Nearly" };
  }
  return { bg: COLORS.redSoft, fg: COLORS.red, label: "Fix this" };
}

export function ReviewNotesSheet({
  initialReview,
  defaultMatchedJobs,
  availableOpenJobs,
  dateLabel,
}: {
  initialReview: ReviewDetail;
  defaultMatchedJobs: NotesMatchedJob[];
  availableOpenJobs: NotesMatchedJob[];
  dateLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<ReviewStatus>(initialReview.status);
  const [doc, setDoc] = useState<ReviewNotesDoc>(
    () => initialReview.notesDoc ?? buildDefaultNotesDoc(initialReview, defaultMatchedJobs)
  );
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [downloading, setDownloading] = useState(false);
  const [downloadBanner, setDownloadBanner] = useState<string | null>(null);
  const [selectedAddJobId, setSelectedAddJobId] = useState("");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const latestDocRef = useRef<ReviewNotesDoc>(doc);
  latestDocRef.current = doc;

  const pinnedImages = useMemo(
    () => initialReview.images.filter((img) => img.tag === "pin").slice(0, 3),
    [initialReview.images]
  );

  const pdfFilename = useMemo(
    () => pdfFilenameForChef(initialReview.name),
    [initialReview.name]
  );

  const flushDoc = useCallback(
    async (nextDoc: ReviewNotesDoc, keepalive = false): Promise<boolean> => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      dirtyRef.current = false;
      setSaveState("saving");
      try {
        const res = await fetch(`/api/admin/reviews/${initialReview.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notesDoc: nextDoc }),
          keepalive,
        });
        if (!res.ok) {
          setSaveState("error");
          return false;
        }
        setSaveState("saved");
        return true;
      } catch {
        setSaveState("error");
        return false;
      }
    },
    [initialReview.id]
  );

  const updateDoc = useCallback(
    (updater: (prev: ReviewNotesDoc) => ReviewNotesDoc, immediate = false) => {
      const next = updater(latestDocRef.current);
      setDoc(next);
      latestDocRef.current = next;
      dirtyRef.current = true;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void flushDoc(next);
        return;
      }
      setSaveState("saving");
      saveTimerRef.current = setTimeout(() => {
        void flushDoc(latestDocRef.current);
      }, 500);
    },
    [flushDoc]
  );

  useEffect(() => {
    const onPageHide = () => {
      if (dirtyRef.current) {
        void flushDoc(latestDocRef.current, true);
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [flushDoc]);

  async function handleToggleEdit() {
    if (editing) {
      await flushDoc(latestDocRef.current);
      setEditing(false);
    } else {
      setEditing(true);
    }
  }

  async function handleDownloadPdf() {
    setDownloading(true);
    setDownloadBanner(null);
    try {
      // Always persist the current notesDoc so the server renders exact in-place text.
      await flushDoc(latestDocRef.current);
      const res = await fetch(`/api/admin/reviews/${initialReview.id}/pdf`);
      if (!res.ok) {
        setDownloadBanner("Could not generate PDF — please try again.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = pdfFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadBanner(
        `Saved ${pdfFilename} — ready to attach to your email to ${initialReview.email}.`
      );
    } catch {
      setDownloadBanner("Could not generate PDF — check your connection.");
    } finally {
      setDownloading(false);
    }
  }

  async function handleMarkSent() {
    const nextStatus: ReviewStatus = status === "sent" ? "in_review" : "sent";
    setStatus(nextStatus);
    await fetch(`/api/admin/reviews/${initialReview.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
  }

  const editBoxStyle = editing
    ? {
        outline: `1.5px dashed ${COLORS.faint}`,
        outlineOffset: "3px",
        borderRadius: "4px",
      }
    : undefined;

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] px-3.5 py-2.5"
        style={{ background: COLORS.card }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/admin/reviews/${initialReview.id}`}
            className="text-sm font-medium underline underline-offset-4"
            style={{ color: COLORS.ink }}
          >
            &larr; Back to review desk
          </Link>
          <span
            className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold"
            style={
              editing
                ? { background: COLORS.blueSoft, color: COLORS.blue }
                : { background: COLORS.amberSoft, color: COLORS.amber }
            }
          >
            {editing ? "Editing" : "Viewing"}
          </span>
          {saveState !== "idle" && (
            <span
              className="text-xs"
              style={{ color: saveState === "error" ? COLORS.red : COLORS.muted }}
            >
              {saveState === "saving"
                ? "Saving…"
                : saveState === "saved"
                  ? "Saved"
                  : "Save failed"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editing && (
            <button
              type="button"
              onClick={() =>
                updateDoc(() => buildDefaultNotesDoc(initialReview, defaultMatchedJobs), true)
              }
              className="rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer"
              style={{
                background: COLORS.outerBg,
                color: COLORS.muted,
              }}
              title="Rebuild text from the ratings and note on the review desk"
            >
              Reset from desk
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleEdit()}
            className="rounded-full px-4 py-2 text-sm font-bold transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              background: COLORS.card,
              color: COLORS.green,
              boxShadow: `inset 0 0 0 1.5px ${editing ? COLORS.green : COLORS.line}`,
            }}
          >
            {editing ? "Done editing" : "Edit"}
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="rounded-full px-5 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-60"
            style={{ background: COLORS.green }}
          >
            {downloading ? "Generating PDF…" : "Download PDF"}
          </button>

          <button
            type="button"
            onClick={() => void handleMarkSent()}
            className="rounded-full px-4 py-2 text-sm font-bold transition-colors cursor-pointer"
            style={
              status === "sent"
                ? { background: COLORS.greenSoft, color: COLORS.green }
                : { background: COLORS.blue, color: "#fff" }
            }
          >
            {status === "sent" ? "Sent \u2713" : "Mark as Sent"}
          </button>
        </div>
      </div>

      {downloadBanner && (
        <p
          className="rounded-xl px-4 py-2.5 text-sm font-semibold"
          style={{ background: COLORS.greenSoft, color: COLORS.green }}
        >
          {downloadBanner}
          {status === "sent" && (
            <span className="font-normal">
              {" "}
              (CV &amp; screenshots will auto-delete in {RETENTION_DAYS_AFTER_SENT} days.)
            </span>
          )}
        </p>
      )}

      {/* A4 Sheet Preview (#FAF4E4 page, #FDFAF6 16px cards) */}
      <div
        className="mx-auto w-full max-w-[740px] rounded-xl p-6 sm:p-8 flex flex-col gap-4"
        style={{
          background: COLORS.sheetPage,
          boxShadow: `0 0 0 1px ${COLORS.line}, 0 12px 30px -18px rgba(33, 28, 20, 0.35)`,
        }}
      >
        {/* Sheet header: Logo top-left + date */}
        <div
          className="flex items-start justify-between gap-3 pb-3"
          style={{ borderBottom: `1.5px solid ${COLORS.line}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="The Good Sort" className="w-20 h-auto" />
          <span className="text-xs font-medium mt-1" style={{ color: COLORS.muted }}>
            CV review &middot; {dateLabel}
          </span>
        </div>

        {/* Verdict block */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <div
            className="grid h-[84px] w-[84px] place-items-center rounded-full shrink-0"
            style={{
              background: `conic-gradient(${COLORS.green2} 0 75%, ${COLORS.line} 0)`,
            }}
          >
            <div
              className="grid h-[66px] w-[66px] place-items-center rounded-full px-1 text-center"
              style={{ background: COLORS.card }}
            >
              {editing ? (
                <textarea
                  rows={2}
                  value={doc.ringLabel}
                  onChange={(e) => updateDoc((prev) => ({ ...prev, ringLabel: e.target.value }))}
                  aria-label="Verdict badge"
                  className="w-full resize-none bg-transparent text-center text-xs font-extrabold leading-tight outline-none"
                  style={{ color: COLORS.green, ...editBoxStyle }}
                />
              ) : (
                <span
                  className="whitespace-pre-line text-[13px] font-extrabold leading-tight"
                  style={{ color: COLORS.green }}
                >
                  {doc.ringLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 min-w-0">
            {editing ? (
              <>
                <input
                  type="text"
                  value={doc.headline}
                  onChange={(e) => updateDoc((prev) => ({ ...prev, headline: e.target.value }))}
                  aria-label="Headline verdict"
                  className="w-full bg-transparent text-2xl font-bold tracking-tight outline-none"
                  style={{ color: COLORS.ink, ...editBoxStyle }}
                />
                <textarea
                  rows={2}
                  value={doc.quote}
                  onChange={(e) => updateDoc((prev) => ({ ...prev, quote: e.target.value }))}
                  aria-label="Summary quote"
                  className="w-full resize-y bg-transparent text-[18px] font-semibold leading-snug outline-none"
                  style={{ color: COLORS.ink, ...editBoxStyle }}
                />
                <input
                  type="text"
                  value={doc.signoff}
                  onChange={(e) => updateDoc((prev) => ({ ...prev, signoff: e.target.value }))}
                  aria-label="Sign-off"
                  className="w-full bg-transparent text-sm outline-none"
                  style={{ color: COLORS.muted, ...editBoxStyle }}
                />
              </>
            ) : (
              <>
                <h2
                  className="text-2xl font-bold tracking-tight"
                  style={{ color: COLORS.ink }}
                >
                  {doc.headline}
                </h2>
                {doc.quote.trim() && (
                  <p
                    className="text-[18px] font-semibold leading-snug"
                    style={{ color: COLORS.ink }}
                  >
                    {doc.quote}
                  </p>
                )}
                {doc.signoff.trim() && (
                  <p className="text-sm" style={{ color: COLORS.muted }}>
                    {doc.signoff}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Two-column cards: Your CV + Your Instagram */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Your CV card */}
          <div
            className="rounded-2xl p-5 flex flex-col gap-2.5"
            style={{ background: COLORS.card, border: `1px solid ${COLORS.line}` }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold" style={{ color: COLORS.ink }}>
                Your CV
              </h3>
              {editing && doc.cvPoints.length < 8 && (
                <button
                  type="button"
                  onClick={() =>
                    updateDoc((prev) => ({
                      ...prev,
                      cvPoints: [...prev.cvPoints, { text: "New CV point", rating: "nearly" }],
                    }))
                  }
                  className="rounded-full px-2.5 py-0.5 text-xs font-bold cursor-pointer"
                  style={{ background: COLORS.sheetPage, color: COLORS.green }}
                >
                  + Add point
                </button>
              )}
            </div>

            <div className="flex flex-col">
              {doc.cvPoints.map((pt, idx) => {
                const pill = ratingPill(pt.rating);
                const isLast = idx === doc.cvPoints.length - 1;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 py-2.5 text-sm"
                    style={{
                      borderBottom: isLast ? "none" : `1.5px solid ${COLORS.sheetPage}`,
                    }}
                  >
                    {editing ? (
                      <input
                        type="text"
                        value={pt.text}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDoc((prev) => ({
                            ...prev,
                            cvPoints: prev.cvPoints.map((item, i) =>
                              i === idx ? { ...item, text: val } : item
                            ),
                          }));
                        }}
                        className="w-full bg-transparent text-sm outline-none"
                        style={{ color: COLORS.body, ...editBoxStyle }}
                      />
                    ) : (
                      <span style={{ color: COLORS.body }}>{pt.text}</span>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!editing}
                        onClick={() => {
                          if (!editing) return;
                          updateDoc((prev) => ({
                            ...prev,
                            cvPoints: prev.cvPoints.map((item, i) =>
                              i === idx ? { ...item, rating: nextRating(item.rating) } : item
                            ),
                          }));
                        }}
                        title={editing ? "Click to cycle rating" : undefined}
                        className={
                          "rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap " +
                          (editing ? "cursor-pointer" : "cursor-default")
                        }
                        style={{ background: pill.bg, color: pill.fg }}
                      >
                        {pill.label}
                      </button>
                      {editing && doc.cvPoints.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDoc((prev) => ({
                              ...prev,
                              cvPoints: prev.cvPoints.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label="Remove CV point"
                          className="text-xs font-bold px-1 cursor-pointer"
                          style={{ color: COLORS.muted }}
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Your Instagram card */}
          <div
            className="rounded-2xl p-5 flex flex-col gap-2.5"
            style={{ background: COLORS.card, border: `1px solid ${COLORS.line}` }}
          >
            <h3 className="text-lg font-bold" style={{ color: COLORS.ink }}>
              Your Instagram
            </h3>

            {editing ? (
              <textarea
                rows={2}
                value={doc.igLead}
                onChange={(e) => updateDoc((prev) => ({ ...prev, igLead: e.target.value }))}
                placeholder="Note on their Instagram grid…"
                className="w-full resize-y bg-transparent text-sm outline-none"
                style={{ color: COLORS.body, ...editBoxStyle }}
              />
            ) : (
              doc.igLead.trim() && (
                <p className="text-sm" style={{ color: COLORS.body }}>
                  {doc.igLead}
                </p>
              )
            )}

            {pinnedImages.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5 my-0.5">
                {pinnedImages.map((img) => (
                  <div
                    key={img.id}
                    className="aspect-square overflow-hidden rounded-[6px]"
                    style={{ background: COLORS.sheetPage }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/admin/reviews/${initialReview.id}/images/${img.id}?v=${encodeURIComponent(img.createdAt)}`}
                      alt="Pinned Instagram post"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {editing ? (
              <textarea
                rows={2}
                value={doc.igBioNote}
                onChange={(e) => updateDoc((prev) => ({ ...prev, igBioNote: e.target.value }))}
                placeholder="Suggested Instagram bio…"
                className="w-full resize-y bg-transparent text-sm outline-none"
                style={{ color: COLORS.muted, ...editBoxStyle }}
              />
            ) : (
              doc.igBioNote.trim() && (
                <p className="text-sm" style={{ color: COLORS.muted }}>
                  {doc.igBioNote}
                </p>
              )
            )}
          </div>
        </div>

        {/* Matched jobs card */}
        {(doc.matchedJobs.length > 0 || editing) && (
          <div
            className="rounded-2xl p-5 flex flex-col gap-3"
            style={{ background: COLORS.card, border: `1px solid ${COLORS.line}` }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold" style={{ color: COLORS.ink }}>
                Jobs that fit you right now
              </h3>

              {editing && availableOpenJobs.length > 0 && doc.matchedJobs.length < 5 && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedAddJobId}
                    onChange={(e) => setSelectedAddJobId(e.target.value)}
                    className="max-w-[220px] rounded-full px-3 py-1 text-xs outline-none"
                    style={{
                      background: COLORS.sheetPage,
                      border: `1px solid ${COLORS.line}`,
                      color: COLORS.ink,
                    }}
                  >
                    <option value="">Pick an open role…</option>
                    {availableOpenJobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.role} — {j.venue}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedAddJobId}
                    onClick={() => {
                      const picked = availableOpenJobs.find((j) => j.id === selectedAddJobId);
                      if (!picked) return;
                      updateDoc((prev) => ({
                        ...prev,
                        matchedJobs: [...prev.matchedJobs, picked],
                      }));
                      setSelectedAddJobId("");
                    }}
                    className="rounded-full px-2.5 py-1 text-xs font-bold cursor-pointer disabled:opacity-50"
                    style={{ background: COLORS.green, color: "#fff" }}
                  >
                    + Add
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3">
              {doc.matchedJobs.map((job, idx) => (
                <div key={`${job.id}-${idx}`} className="flex items-start justify-between gap-2">
                  {editing ? (
                    <div className="grid flex-1 gap-1.5">
                      <input
                        type="text"
                        value={job.role}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDoc((prev) => ({
                            ...prev,
                            matchedJobs: prev.matchedJobs.map((item, i) =>
                              i === idx ? { ...item, role: val } : item
                            ),
                          }));
                        }}
                        placeholder="Role title"
                        className="w-full bg-transparent text-sm font-bold outline-none"
                        style={{ color: COLORS.ink, ...editBoxStyle }}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={job.venue}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDoc((prev) => ({
                              ...prev,
                              matchedJobs: prev.matchedJobs.map((item, i) =>
                                i === idx ? { ...item, venue: val } : item
                              ),
                            }));
                          }}
                          placeholder="Business"
                          className="w-full bg-transparent text-xs font-semibold outline-none"
                          style={{ color: COLORS.muted, ...editBoxStyle }}
                        />
                        <input
                          type="text"
                          value={job.location}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDoc((prev) => ({
                              ...prev,
                              matchedJobs: prev.matchedJobs.map((item, i) =>
                                i === idx ? { ...item, location: val } : item
                              ),
                            }));
                          }}
                          placeholder="Location"
                          className="w-full bg-transparent text-xs font-semibold outline-none"
                          style={{ color: COLORS.muted, ...editBoxStyle }}
                        />
                      </div>
                      <input
                        type="url"
                        value={job.url}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDoc((prev) => ({
                            ...prev,
                            matchedJobs: prev.matchedJobs.map((item, i) =>
                              i === idx ? { ...item, url: val } : item
                            ),
                          }));
                        }}
                        placeholder="https://thegoodsort.vercel.app/jobs/..."
                        className="w-full bg-transparent text-xs outline-none"
                        style={{ color: COLORS.blue, ...editBoxStyle }}
                      />
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="font-bold text-[15px]" style={{ color: COLORS.ink }}>
                        {job.role}
                      </p>
                      <p className="text-sm font-semibold" style={{ color: COLORS.muted }}>
                        {[job.venue, job.location].filter(Boolean).join(" · ")}
                      </p>
                      {job.url && (
                        <a
                          href={job.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs break-all hover:underline"
                          style={{ color: COLORS.blue }}
                        >
                          {job.url}
                        </a>
                      )}
                    </div>
                  )}

                  {editing && (
                    <button
                      type="button"
                      onClick={() =>
                        updateDoc((prev) => ({
                          ...prev,
                          matchedJobs: prev.matchedJobs.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove matched job"
                      className="text-sm font-bold px-1.5 cursor-pointer"
                      style={{ color: COLORS.muted }}
                    >
                      &times;
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Closing green card */}
        <div
          className="rounded-2xl p-5 flex flex-col gap-1"
          style={{ background: COLORS.green, color: "#fff" }}
        >
          {editing ? (
            <>
              <input
                type="text"
                value={doc.closingHeading}
                onChange={(e) =>
                  updateDoc((prev) => ({ ...prev, closingHeading: e.target.value }))
                }
                className="w-full bg-transparent text-lg font-bold text-white outline-none"
                style={{
                  outline: "1.5px dashed rgba(255,255,255,0.5)",
                  outlineOffset: "3px",
                  borderRadius: "4px",
                }}
              />
              <textarea
                rows={2}
                value={doc.closingBody}
                onChange={(e) =>
                  updateDoc((prev) => ({ ...prev, closingBody: e.target.value }))
                }
                className="w-full resize-y bg-transparent text-sm outline-none"
                style={{
                  color: COLORS.greenSoft,
                  outline: "1.5px dashed rgba(255,255,255,0.5)",
                  outlineOffset: "3px",
                  borderRadius: "4px",
                }}
              />
            </>
          ) : (
            <>
              <h3 className="text-lg font-bold text-white">{doc.closingHeading}</h3>
              <p className="text-sm" style={{ color: COLORS.greenSoft }}>
                {doc.closingBody}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
