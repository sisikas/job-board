"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NoteFormatEditor, NoteHtmlView } from "@/components/NoteFormatEditor";
import { looksLikeNoteHtml } from "@/lib/cv-note-html";
import {
  buildDefaultNotesDoc,
  parseNoteBlocks,
  parseNoteInline,
  pdfFilenameForChef,
  RETENTION_DAYS_AFTER_SENT,
  RUBRIC_LABELS,
  type NoteBlock,
  type BioRatingValue,
  type NotesMatchedJob,
  type RatingValue,
  type ReviewDetail,
  type ReviewNotesDoc,
  type ReviewStatus,
} from "@/lib/cv-review-shared";
import { renderReviewEmail } from "@/lib/cv-review-email";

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

const RATING_SEGMENTS: { id: RatingValue; label: string; bg: string }[] = [
  { id: "ready", label: "Great", bg: COLORS.green2 },
  { id: "nearly", label: "Nearly", bg: COLORS.amber },
  { id: "needs_work", label: "Needs work", bg: COLORS.red },
];

const BIO_RATING_SEGMENTS: { id: BioRatingValue; label: string; bg: string }[] = [
  ...RATING_SEGMENTS,
  { id: "not_applicable", label: "Not applicable", bg: COLORS.muted },
];

function ratingSegmentsFor(label: string) {
  return label === RUBRIC_LABELS.ratingBio ? BIO_RATING_SEGMENTS : RATING_SEGMENTS;
}

function NoteInlineText({ text }: { text: string }) {
  return (
    <>
      {parseNoteInline(text).map((part, index) =>
        part.bold ? (
          <strong key={index} className="font-bold">
            {part.text}
          </strong>
        ) : (
          <span key={index}>{part.text}</span>
        )
      )}
    </>
  );
}

function NoteBlocksView({ blocks }: { blocks: NoteBlock[] }) {
  if (blocks.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col gap-1">
      {blocks.map((block, index) =>
        block.type === "bullet" ? (
          <div key={index} className="flex gap-2 text-[13px] leading-relaxed">
            <span aria-hidden="true" style={{ color: COLORS.green2 }}>
              &bull;
            </span>
            <span style={{ color: COLORS.body }}>
              <NoteInlineText text={block.text} />
            </span>
          </div>
        ) : block.type === "heading" ? (
          <h3 key={index} className="mt-1.5 text-sm font-bold" style={{ color: COLORS.ink }}>
            <NoteInlineText text={block.text} />
          </h3>
        ) : (
          <p key={index} className="text-[13px] leading-relaxed" style={{ color: COLORS.body }}>
            <NoteInlineText text={block.text} />
          </p>
        )
      )}
    </div>
  );
}

function NoteBody({ raw, blocks }: { raw: string; blocks: NoteBlock[] }) {
  if (looksLikeNoteHtml(raw)) {
    return (
      <div className="mt-3 text-[13px] leading-relaxed" style={{ color: COLORS.body }}>
        <NoteHtmlView raw={raw} />
      </div>
    );
  }
  return <NoteBlocksView blocks={blocks} />;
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

  const email = useMemo(() => renderReviewEmail({ name: initialReview.name }), [initialReview.name]);
  const [emailNotice, setEmailNotice] = useState("");

  async function copyText(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      setEmailNotice(message);
    } catch {
      setEmailNotice("Could not copy. Select the text and copy it by hand.");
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
      setEmailNotice("Email copied. In Gmail, click the message body and paste.");
    } catch {
      setEmailNotice("Could not copy. Select the preview below, copy it, and paste it into Gmail.");
    }
  }

  const noteBlocks = useMemo(() => parseNoteBlocks(doc.quote), [doc.quote]);
  const igLeadBlocks = useMemo(() => parseNoteBlocks(doc.igLead), [doc.igLead]);
  const igBioBlocks = useMemo(() => parseNoteBlocks(doc.igBioNote), [doc.igBioNote]);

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
          body: JSON.stringify({ notesDoc: nextDoc, reviewerNote: nextDoc.quote }),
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
              <input
                type="text"
                value={doc.headline}
                onChange={(e) => updateDoc((prev) => ({ ...prev, headline: e.target.value }))}
                aria-label="Headline verdict"
                className="w-full bg-transparent text-2xl font-bold tracking-tight outline-none"
                style={{ color: COLORS.ink, ...editBoxStyle }}
              />
            ) : (
              <h2 className="text-2xl font-bold tracking-tight" style={{ color: COLORS.ink }}>
                {doc.headline}
              </h2>
            )}
          </div>
        </div>

        {/* Ratings: one line each, same look as the review desk */}
        <div className="flex flex-col gap-1">
          {doc.cvPoints.map((pt, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 items-center gap-1.5 py-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3"
            >
              <span className="text-sm font-bold" style={{ color: COLORS.ink }}>
                {pt.text}
              </span>

              <div className="flex items-center gap-1.5">
                <div
                  className="inline-flex w-max max-w-full flex-wrap gap-0.5 rounded-full p-[3px]"
                  style={{ background: COLORS.outerBg }}
                  role="group"
                  aria-label={pt.text}
                >
                  {ratingSegmentsFor(pt.text).map((segment) => {
                    const active = pt.rating === segment.id;
                    return (
                      <span
                        key={segment.id}
                        aria-current={active ? "true" : undefined}
                        className="rounded-full px-2.5 py-1.5 text-xs font-bold whitespace-nowrap"
                        style={
                          active
                            ? { background: segment.bg, color: "#fff" }
                            : { background: "transparent", color: COLORS.muted }
                        }
                      >
                        {segment.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}

          {editing && (
            <p className="mt-1 text-xs" style={{ color: COLORS.muted }}>
              Ratings come from the review desk. Use the format bar above the note text.
              The preview below and the PDF show the formatting.
            </p>
          )}

          {editing ? (
            <div className="mt-3">
              <NoteFormatEditor
                value={doc.quote}
                onChange={(next) => updateDoc((prev) => ({ ...prev, quote: next }))}
                aria-label="Written review"
                placeholder="Write the review…"
                minHeight={140}
              />
              {doc.quote.trim() && (
                <div className="mt-2 rounded-lg px-3 py-2" style={{ background: COLORS.card }}>
                  <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: COLORS.muted }}>
                    Preview
                  </p>
                  <NoteBody raw={doc.quote} blocks={noteBlocks} />
                </div>
              )}
            </div>
          ) : (
            <NoteBody raw={doc.quote} blocks={noteBlocks} />
          )}

          {editing ? (
            <div className="mt-2">
              <NoteFormatEditor
                value={doc.igLead}
                onChange={(next) => updateDoc((prev) => ({ ...prev, igLead: next }))}
                aria-label="Instagram grid note"
                placeholder="Note on their Instagram grid…"
                minHeight={80}
              />
              {doc.igLead.trim() && (
                <div className="mt-2 rounded-lg px-3 py-2" style={{ background: COLORS.card }}>
                  <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: COLORS.muted }}>
                    Preview
                  </p>
                  <NoteBody raw={doc.igLead} blocks={igLeadBlocks} />
                </div>
              )}
            </div>
          ) : (
            doc.igLead.trim() && <NoteBody raw={doc.igLead} blocks={igLeadBlocks} />
          )}

          {pinnedImages.length > 0 && (
            <div className="my-1 grid grid-cols-3 gap-1.5 sm:max-w-[260px]">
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
            <div className="mt-2">
              <NoteFormatEditor
                value={doc.igBioNote}
                onChange={(next) => updateDoc((prev) => ({ ...prev, igBioNote: next }))}
                aria-label="Suggested Instagram bio"
                placeholder="Suggested Instagram bio…"
                minHeight={80}
              />
              {doc.igBioNote.trim() && (
                <div className="mt-2 rounded-lg px-3 py-2" style={{ background: COLORS.card }}>
                  <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: COLORS.muted }}>
                    Preview
                  </p>
                  <NoteBody raw={doc.igBioNote} blocks={igBioBlocks} />
                </div>
              )}
            </div>
          ) : (
            doc.igBioNote.trim() && <NoteBody raw={doc.igBioNote} blocks={igBioBlocks} />
          )}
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
                          className="mt-1.5 inline-flex w-max items-center rounded-full px-3.5 py-1.5 text-xs font-bold text-white"
                          style={{ background: COLORS.blue }}
                        >
                          View job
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
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={doc.closingCtaLabel}
                  onChange={(e) =>
                    updateDoc((prev) => ({ ...prev, closingCtaLabel: e.target.value }))
                  }
                  aria-label="Button text"
                  placeholder="Button text"
                  className="w-full bg-transparent text-sm font-bold text-white outline-none"
                  style={{
                    outline: "1.5px dashed rgba(255,255,255,0.5)",
                    outlineOffset: "3px",
                    borderRadius: "4px",
                  }}
                />
                <input
                  type="url"
                  value={doc.closingCtaUrl}
                  onChange={(e) =>
                    updateDoc((prev) => ({ ...prev, closingCtaUrl: e.target.value }))
                  }
                  aria-label="Button link"
                  placeholder="https://thegoodsort.vercel.app"
                  className="w-full bg-transparent text-sm outline-none"
                  style={{
                    color: COLORS.greenSoft,
                    outline: "1.5px dashed rgba(255,255,255,0.5)",
                    outlineOffset: "3px",
                    borderRadius: "4px",
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <h3 className="text-lg font-bold text-white">{doc.closingHeading}</h3>
              <p className="text-sm" style={{ color: COLORS.greenSoft }}>
                {doc.closingBody}
              </p>
              {doc.closingCtaUrl.trim() && (
                <a
                  href={doc.closingCtaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex w-max items-center rounded-full bg-white px-4 py-2 text-sm font-bold"
                  style={{ color: COLORS.green }}
                >
                  {doc.closingCtaLabel}
                </a>
              )}
            </>
          )}
        </div>

        <p className="mt-2 text-center text-[22px] font-bold" style={{ color: COLORS.green }}>
          Wishing you all the luck!! 🤞🤞🤞
        </p>
      </div>

      {/* Email to send with the PDF: same look as the job alert emails */}
      <div
        className="mx-auto flex w-full max-w-[740px] flex-col gap-3 rounded-2xl p-5"
        style={{ background: COLORS.card }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold" style={{ color: COLORS.ink }}>
            Email to {initialReview.name.trim().split(/\s+/)[0] || "the chef"}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyText(email.subject, "Subject copied. Paste it into Gmail’s subject line.")}
              className="rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer"
              style={{ background: COLORS.outerBg, color: COLORS.body }}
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
              onClick={() => void copyText(initialReview.email, "Email address copied.")}
              className="rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer"
              style={{ background: COLORS.outerBg, color: COLORS.body }}
            >
              Copy address
            </button>
          </div>
        </div>
        {emailNotice && (
          <p className="text-xs font-semibold" style={{ color: COLORS.green }}>
            {emailNotice}
          </p>
        )}
        <p className="text-xs" style={{ color: COLORS.muted }}>
          Subject: {email.subject}. Attach {email.pdfFilename} before sending.
        </p>
        <div
          className="overflow-hidden rounded-xl bg-white p-3"
          style={{ boxShadow: `inset 0 0 0 1.5px ${COLORS.line}` }}
          dangerouslySetInnerHTML={{ __html: email.html }}
        />
      </div>
    </div>
  );
}
