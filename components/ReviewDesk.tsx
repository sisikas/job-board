"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ARCHIVE_RETENTION_DAYS,
  MAX_REVIEW_SCREENSHOTS,
  paymentTag,
  RETENTION_DAYS_AFTER_SENT,
  type ImageTag,
  type RatingValue,
  type ReviewDetail,
  type ReviewImageMeta,
  type ReviewStatus,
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
  green2: "#63912F",
  greenSoft: "#E8EFDB",
  blue: "#4082A1",
  blueSoft: "#E3EEF3",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

const SNIPPETS: { label: string; text: string }[] = [
  {
    label: "+ Numbers sell you",
    text: "Put numbers on it: covers, team size, how many specials you wrote.",
  },
  {
    label: "+ Cut the generic intro",
    text: 'Lose "hard-working team player". Say what you cook and where you want to go.',
  },
  {
    label: "+ Pin your best plate",
    text: "Pin your three best plates so they’re the first thing a head chef sees.",
  },
  {
    label: "+ Put IG on your CV",
    text: "Add your Instagram handle under your name. Your grid is a portfolio, use it.",
  },
  {
    label: "+ Keep it to one page",
    text: "Keep it to one page. Nobody in a kitchen reads page two.",
  },
];

type RubricField =
  | "ratingCvLayout"
  | "ratingExperience"
  | "ratingProfile"
  | "ratingPhotography"
  | "ratingBio";

const RUBRIC_ROWS: { key: RubricField; label: string }[] = [
  { key: "ratingCvLayout", label: "CV layout & length" },
  { key: "ratingExperience", label: "Experience shows the level" },
  { key: "ratingProfile", label: "Profile / intro" },
  { key: "ratingPhotography", label: "Food photography" },
  { key: "ratingBio", label: "Instagram bio" },
];

type DraftFields = {
  status: ReviewStatus;
  ratingCvLayout: RatingValue | null;
  ratingExperience: RatingValue | null;
  ratingProfile: RatingValue | null;
  ratingPhotography: RatingValue | null;
  ratingBio: RatingValue | null;
  instagramBio: string;
  reviewerNote: string;
};

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function nextTag(current: ImageTag): ImageTag {
  if (current === "") return "pin";
  if (current === "pin") return "archive";
  return "";
}

/**
 * Converts WebP/GIF screenshots to JPEG in the browser before upload so
 * `@react-pdf/renderer` can always embed pinned screenshots inside the A4 PDF.
 */
async function ensurePdfCompatibleImage(file: File): Promise<File> {
  const mime = (file.type || "").toLowerCase();
  if (mime === "image/jpeg" || mime === "image/png") return file;
  if (typeof document === "undefined") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9)
    );
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "post";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function ReviewDesk({
  initialReview,
  paymentsKnown,
}: {
  initialReview: ReviewDetail;
  paymentsKnown: boolean;
}) {
  const router = useRouter();
  const [leftTab, setLeftTab] = useState<"cv" | "message">("cv");
  const [draft, setDraft] = useState<DraftFields>(() => ({
    status: initialReview.status,
    ratingCvLayout: initialReview.ratingCvLayout,
    ratingExperience: initialReview.ratingExperience,
    ratingProfile: initialReview.ratingProfile,
    ratingPhotography: initialReview.ratingPhotography,
    ratingBio: initialReview.ratingBio,
    instagramBio: initialReview.instagramBio,
    reviewerNote: initialReview.reviewerNote,
  }));
  const [images, setImages] = useState<ReviewImageMeta[]>(initialReview.images);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedTimeLabel, setSavedTimeLabel] = useState<string>("");
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [navigatingNotes, setNavigatingNotes] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const targetSlotRef = useRef<number | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<DraftFields>(draft);
  latestDraftRef.current = draft;

  const firstName = useMemo(() => {
    return initialReview.name.trim().split(/\s+/)[0] || "Chef";
  }, [initialReview.name]);

  const flushSave = useCallback(
    async (payload: DraftFields, keepalive = false): Promise<boolean> => {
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
          body: JSON.stringify(payload),
          keepalive,
        });
        if (!res.ok) {
          setSaveState("error");
          return false;
        }
        setSaveState("saved");
        setSavedTimeLabel(
          new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        );
        return true;
      } catch {
        setSaveState("error");
        return false;
      }
    },
    [initialReview.id]
  );

  const scheduleAutosave = useCallback(
    (nextDraft: DraftFields, immediate = false) => {
      setDraft(nextDraft);
      latestDraftRef.current = nextDraft;
      dirtyRef.current = true;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void flushSave(nextDraft);
        return;
      }
      setSaveState("saving");
      saveTimerRef.current = setTimeout(() => {
        void flushSave(latestDraftRef.current);
      }, 600);
    },
    [flushSave]
  );

  useEffect(() => {
    const onPageHide = () => {
      if (dirtyRef.current) {
        void flushSave(latestDraftRef.current, true);
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [flushSave]);

  function updateField<K extends keyof DraftFields>(
    key: K,
    value: DraftFields[K],
    immediate = false
  ) {
    const next: DraftFields = {
      ...latestDraftRef.current,
      [key]: value,
    };
    // Auto-advance from 'new' to 'in_review' when editing review fields.
    if (key !== "status" && next.status === "new") {
      next.status = "in_review";
    }
    scheduleAutosave(next, immediate);
  }

  function toggleRating(field: RubricField, value: RatingValue) {
    const current = latestDraftRef.current[field];
    const nextVal = current === value ? null : value;
    updateField(field, nextVal);
  }

  function appendSnippet(text: string) {
    const current = latestDraftRef.current.reviewerNote.replace(/\s*$/, "");
    const nextNote = current ? `${current}\n\n${text}` : text;
    updateField("reviewerNote", nextNote);
  }

  async function handleFilesSelected(fileList: FileList | null, preferredSlot: number | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setUploading(true);

    const files = Array.from(fileList);
    let currentImages = [...images];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        let slot: number | null = null;

        if (i === 0 && preferredSlot !== null) {
          slot = preferredSlot;
        } else {
          const occupied = new Set(currentImages.map((img) => img.slot));
          for (let s = 0; s < MAX_REVIEW_SCREENSHOTS; s += 1) {
            if (!occupied.has(s)) {
              slot = s;
              break;
            }
          }
        }

        if (slot === null) {
          setUploadError("Maximum of 9 post screenshots reached.");
          break;
        }

        const uploadFile = await ensurePdfCompatibleImage(file);
        const form = new FormData();
        form.set("image", uploadFile);
        form.set("slot", String(slot));

        const res = await fetch(`/api/admin/reviews/${initialReview.id}/images`, {
          method: "POST",
          body: form,
        });
        const data = (await res.json().catch(() => ({}))) as {
          image?: ReviewImageMeta;
          error?: string;
        };
        if (!res.ok || !data.image) {
          setUploadError(data.error || "Could not upload image.");
          break;
        }

        const uploaded = data.image;
        currentImages = [
          ...currentImages.filter((item) => item.slot !== uploaded.slot),
          uploaded,
        ].sort((a, b) => a.slot - b.slot);
        setImages(currentImages);

        if (latestDraftRef.current.status === "new") {
          setDraft((prev) => ({ ...prev, status: "in_review" }));
        }
      }
    } finally {
      setUploading(false);
      targetSlotRef.current = null;
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleCycleTile(img: ReviewImageMeta) {
    const updatedTag = nextTag(img.tag);
    setImages((prev) =>
      prev.map((item) => (item.id === img.id ? { ...item, tag: updatedTag } : item))
    );
    const res = await fetch(`/api/admin/reviews/${initialReview.id}/images/${img.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tag: updatedTag }),
    });
    if (!res.ok) {
      // Revert on failure
      setImages((prev) =>
        prev.map((item) => (item.id === img.id ? { ...item, tag: img.tag } : item))
      );
    }
  }

  async function handleDeleteTile(img: ReviewImageMeta) {
    const previous = images;
    setImages((prev) => prev.filter((item) => item.id !== img.id));
    const res = await fetch(`/api/admin/reviews/${initialReview.id}/images/${img.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setImages(previous);
    }
  }

  async function handleGoToNotes() {
    setNavigatingNotes(true);
    if (dirtyRef.current) {
      await flushSave(latestDraftRef.current);
    }
    router.push(`/admin/reviews/${initialReview.id}/notes`);
  }

  const imagesBySlot = useMemo(() => {
    const map = new Map<number, ReviewImageMeta>();
    for (const img of images) map.set(img.slot, img);
    return map;
  }, [images]);

  const pinCount = images.filter((img) => img.tag === "pin").length;
  const archiveCount = images.filter((img) => img.tag === "archive").length;
  const hasIg = !initialReview.noInstagram && Boolean(initialReview.instagramHandle);
  const isPdf =
    initialReview.cvMime === "application/pdf" ||
    Boolean(initialReview.cvFilename?.toLowerCase().endsWith(".pdf"));

  return (
    <div className="flex flex-col gap-4">
      {/* Top nav + chef header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={initialReview.archivedAt ? "/admin/reviews/archive" : "/admin/reviews"}
          className="text-sm font-medium underline underline-offset-4"
          style={{ color: COLORS.muted }}
        >
          {initialReview.archivedAt ? "← Back to archive" : "← Back to review queue"}
        </Link>
        <Link
          href={`/admin/reviews/${initialReview.id}/notes`}
          onClick={(e) => {
            e.preventDefault();
            void handleGoToNotes();
          }}
          className="text-sm font-semibold underline underline-offset-4"
          style={{ color: COLORS.green }}
        >
          Chef&rsquo;s notes &amp; PDF &rarr;
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: COLORS.ink }}>
            {initialReview.name}
          </h1>
          {initialReview.archivedAt && (
            <p className="mt-1 text-[13px] font-semibold" style={{ color: COLORS.amber }}>
              In the archive. Removed {ARCHIVE_RETENTION_DAYS} days after it was deleted.
            </p>
          )}
          <p className="mt-0.5 text-[13px]" style={{ color: COLORS.muted }}>
            {initialReview.roleWanted} &middot; {initialReview.location} &middot;{" "}
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold align-middle"
              style={(() => {
                const label = paymentTag(initialReview.tier, initialReview.paidAt, paymentsKnown);
                if (label === "FREE") return { background: COLORS.greenSoft, color: COLORS.green };
                if (label === "PAID PENDING") return { background: COLORS.amberSoft, color: COLORS.amber };
                return { background: COLORS.green, color: "#fff" };
              })()}
            >
              {paymentTag(initialReview.tier, initialReview.paidAt, paymentsKnown)}
            </span>
            {" "}&middot;{" "}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(initialReview.email);
                  setCopiedEmail(true);
                  setTimeout(() => setCopiedEmail(false), 1500);
                } catch {}
              }}
              className="underline underline-offset-2 cursor-pointer"
              style={{ color: COLORS.blue }}
              title="Click to copy chef email"
            >
              {copiedEmail ? "Copied email!" : initialReview.email}
            </button>
          </p>
        </div>

        {/* Status selector */}
        <div className="flex flex-col items-end gap-1">
          <div
            className="inline-flex rounded-full p-1 gap-1"
            style={{ background: COLORS.panel, boxShadow: `inset 0 0 0 1.5px ${COLORS.line}` }}
            role="group"
            aria-label="Review status"
          >
            {(
              [
                { id: "new", label: "New", bg: COLORS.blueSoft, fg: COLORS.blue },
                { id: "in_review", label: "In review", bg: COLORS.amberSoft, fg: COLORS.amber },
                { id: "sent", label: "Sent", bg: COLORS.greenSoft, fg: COLORS.green },
              ] as const
            ).map((s) => {
              const active = draft.status === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateField("status", s.id, true)}
                  className="rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer"
                  style={
                    active
                      ? { background: s.bg, color: s.fg }
                      : { background: "transparent", color: COLORS.muted }
                  }
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          {draft.status === "sent" && (
            <span className="text-[11px]" style={{ color: COLORS.muted }}>
              CV &amp; screenshots auto-delete {RETENTION_DAYS_AFTER_SENT} days after Sent
            </span>
          )}
        </div>
      </div>

      {/* Two-column workspace: Left CV, Right Instagram */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-start">
        {/* LEFT: CV + Form answers */}
        <div className="rounded-2xl p-5 flex flex-col gap-3" style={{ background: COLORS.panel }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex gap-1.5 rounded-full p-1"
              style={{ background: COLORS.page }}
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === "cv"}
                onClick={() => setLeftTab("cv")}
                className="rounded-full px-3.5 py-1.5 text-[13px] font-bold transition-all cursor-pointer"
                style={
                  leftTab === "cv"
                    ? {
                        background: COLORS.panel,
                        color: COLORS.ink,
                        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                      }
                    : { color: COLORS.muted }
                }
              >
                CV
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === "message"}
                onClick={() => setLeftTab("message")}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold transition-all cursor-pointer"
                style={
                  leftTab === "message"
                    ? {
                        background: COLORS.panel,
                        color: COLORS.ink,
                        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                      }
                    : { color: COLORS.muted }
                }
              >
                Form answers
                {initialReview.question.trim() && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: COLORS.blue }}
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>

            {initialReview.hasCv && (
              <div className="flex items-center gap-3 text-xs font-semibold">
                <a
                  href={`/api/admin/reviews/${initialReview.id}/cv`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2"
                  style={{ color: COLORS.blue }}
                >
                  Open full tab &#8599;
                </a>
                <a
                  href={`/api/admin/reviews/${initialReview.id}/cv?download=1`}
                  className="underline underline-offset-2"
                  style={{ color: COLORS.muted }}
                >
                  Download
                </a>
              </div>
            )}
          </div>

          {leftTab === "cv" ? (
            !initialReview.hasCv ? (
              <div
                className="rounded-[10px] bg-white px-6 py-16 text-center text-sm"
                style={{ boxShadow: `0 0 0 1px ${COLORS.line}`, color: COLORS.muted }}
              >
                {initialReview.filesDeletedAt
                  ? `This CV was automatically deleted ${RETENTION_DAYS_AFTER_SENT} days after the review was marked Sent.`
                  : "No CV file attached to this request."}
              </div>
            ) : isPdf ? (
              <div className="flex flex-col gap-2">
                <iframe
                  src={`/api/admin/reviews/${initialReview.id}/cv`}
                  title={`${initialReview.name} CV`}
                  className="h-[560px] w-full rounded-[10px] bg-white"
                  style={{ boxShadow: `0 0 0 1px ${COLORS.line}` }}
                />
                <p className="text-xs truncate" style={{ color: COLORS.muted }}>
                  {initialReview.cvFilename}
                  {initialReview.cvSize ? ` · ${formatBytes(initialReview.cvSize)}` : ""}
                </p>
              </div>
            ) : (
              <div
                className="rounded-[10px] bg-white px-6 py-14 text-center flex flex-col items-center gap-3"
                style={{ boxShadow: `0 0 0 1px ${COLORS.line}` }}
              >
                <span
                  className="inline-grid h-10 w-9 place-items-center rounded-md text-[10px] font-extrabold text-white"
                  style={{ background: COLORS.blue }}
                >
                  DOC
                </span>
                <p className="text-sm font-bold" style={{ color: COLORS.ink }}>
                  {initialReview.cvFilename || "Chef CV document"}
                </p>
                <p className="text-xs max-w-xs" style={{ color: COLORS.muted }}>
                  Word documents can&rsquo;t be embedded directly in the browser — download it to
                  read alongside your notes.
                </p>
                <a
                  href={`/api/admin/reviews/${initialReview.id}/cv?download=1`}
                  className="mt-1 inline-flex items-center rounded-full px-4 py-2 text-xs font-bold text-white"
                  style={{ background: COLORS.blue }}
                >
                  Download CV ({formatBytes(initialReview.cvSize)})
                </a>
              </div>
            )
          ) : (
            <div
              className="rounded-[10px] bg-white p-5 flex flex-col gap-4 text-sm"
              style={{ boxShadow: `0 0 0 1px ${COLORS.line}`, color: COLORS.body }}
            >
              <div>
                <p
                  className="text-[11px] font-extrabold uppercase tracking-wider pb-1 border-b"
                  style={{ color: COLORS.muted, borderColor: "#eee" }}
                >
                  Anything they asked you to look at
                </p>
                <p className="mt-2 whitespace-pre-line leading-relaxed">
                  {initialReview.question.trim() || "No specific question left."}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-100 text-xs">
                <div>
                  <span className="font-bold block" style={{ color: COLORS.ink }}>
                    Role wanted
                  </span>
                  <span style={{ color: COLORS.muted }}>{initialReview.roleWanted}</span>
                </div>
                <div>
                  <span className="font-bold block" style={{ color: COLORS.ink }}>
                    Preferred location
                  </span>
                  <span style={{ color: COLORS.muted }}>{initialReview.location}</span>
                </div>
                <div>
                  <span className="font-bold block" style={{ color: COLORS.ink }}>
                    Email
                  </span>
                  <a
                    href={`mailto:${initialReview.email}`}
                    className="underline"
                    style={{ color: COLORS.blue }}
                  >
                    {initialReview.email}
                  </a>
                </div>
                <div>
                  <span className="font-bold block" style={{ color: COLORS.ink }}>
                    Instagram
                  </span>
                  <span style={{ color: COLORS.muted }}>
                    {hasIg ? `@${initialReview.instagramHandle}` : "No Instagram"}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Instagram handle + up to 9 post screenshots */}
        <div className="rounded-2xl p-5 flex flex-col gap-3" style={{ background: COLORS.panel }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {hasIg ? (
              <a
                href={`https://instagram.com/${initialReview.instagramHandle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-bold hover:underline"
                style={{ color: COLORS.blue }}
              >
                @{initialReview.instagramHandle}
                <span aria-hidden="true">&#8599;</span>
              </a>
            ) : (
              <span className="text-sm font-bold" style={{ color: COLORS.muted }}>
                No Instagram provided
              </span>
            )}

            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold"
                style={{ background: COLORS.greenSoft, color: COLORS.green }}
              >
                {pinCount} to pin &middot; {archiveCount} to archive
              </span>
              {images.length < MAX_REVIEW_SCREENSHOTS && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    targetSlotRef.current = null;
                    fileInputRef.current?.click();
                  }}
                  className="rounded-full px-3 py-1 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                  style={{ background: COLORS.blue }}
                >
                  {uploading ? "Uploading…" : `+ Upload (${images.length}/9)`}
                </button>
              )}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files, targetSlotRef.current)}
          />

          <p className="text-xs" style={{ color: COLORS.muted }}>
            Upload up to 9 post screenshots (stored privately). Click a tile to cycle{" "}
            <b style={{ color: COLORS.green2 }}>Pin</b> &rarr;{" "}
            <b style={{ color: COLORS.ink }}>Archive</b> &rarr; clear.
          </p>

          {uploadError && (
            <p
              className="rounded-xl px-3 py-2 text-xs font-semibold"
              style={{ background: COLORS.redSoft, color: COLORS.red }}
            >
              {uploadError}
            </p>
          )}

          {/* 3x3 Grid */}
          <div
            className="grid grid-cols-3 gap-1.5"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFilesSelected(e.dataTransfer.files, null);
            }}
          >
            {Array.from({ length: MAX_REVIEW_SCREENSHOTS }, (_, slot) => {
              const img = imagesBySlot.get(slot);
              if (!img) {
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      targetSlotRef.current = slot;
                      fileInputRef.current?.click();
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void handleFilesSelected(e.dataTransfer.files, slot);
                    }}
                    className="aspect-square rounded-[6px] flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors cursor-pointer hover:opacity-80"
                    style={{
                      background: COLORS.page,
                      border: `1.5px dashed ${COLORS.line}`,
                      color: COLORS.muted,
                    }}
                    aria-label={`Upload screenshot to slot ${slot + 1}`}
                  >
                    <span className="text-lg leading-none">+</span>
                    <span className="text-[11px]">Post {slot + 1}</span>
                  </button>
                );
              }

              const isPin = img.tag === "pin";
              const isArch = img.tag === "archive";

              return (
                <div key={img.id} className="relative aspect-square group">
                  <button
                    type="button"
                    onClick={() => void handleCycleTile(img)}
                    aria-label={`Post ${slot + 1}${isPin ? " (Pinned)" : isArch ? " (Archived)" : ""} — click to cycle Pin or Archive`}
                    className="relative h-full w-full overflow-hidden rounded-[6px] p-0 border-0 cursor-pointer block"
                    style={{
                      outline: isPin ? `3px solid ${COLORS.green2}` : undefined,
                      outlineOffset: isPin ? "-3px" : undefined,
                      opacity: isArch ? 0.35 : 1,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/admin/reviews/${initialReview.id}/images/${img.id}?v=${encodeURIComponent(img.createdAt)}`}
                      alt={`Instagram post ${slot + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {(isPin || isArch) && (
                      <span
                        className="absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                        style={{ background: isPin ? COLORS.green2 : COLORS.ink }}
                      >
                        {isPin ? "PIN" : "ARCHIVE"}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteTile(img);
                    }}
                    aria-label={`Remove screenshot ${slot + 1}`}
                    title="Remove screenshot"
                    className="absolute right-1.5 top-1.5 h-5 w-5 rounded-full bg-black/65 text-white text-xs font-bold leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    &times;
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-1 pt-1">
            <label htmlFor="ig-bio" className="text-xs font-bold" style={{ color: COLORS.muted }}>
              Bio on their profile (optional)
            </label>
            <input
              id="ig-bio"
              type="text"
              value={draft.instagramBio}
              onChange={(e) => updateField("instagramBio", e.target.value)}
              placeholder='e.g. chef · bristol / dm for collabs'
              className="w-full rounded-xl px-3 py-2 text-xs outline-none"
              style={{
                background: COLORS.panel,
                border: `1.5px solid ${COLORS.line}`,
                color: COLORS.ink,
              }}
            />
          </div>
        </div>
      </div>

      {/* Bottom panel: Ratings + Snippets + Free-text Note + Autosave */}
      <div className="rounded-2xl p-5 flex flex-col gap-4" style={{ background: COLORS.panel }}>
        <div className="grid gap-2.5">
          {RUBRIC_ROWS.map((row) => {
            const val = draft[row.key];
            return (
              <div
                key={row.key}
                className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
              >
                <span className="text-sm font-semibold" style={{ color: COLORS.ink }}>
                  {row.label}
                </span>
                <div
                  className="inline-flex w-max rounded-full p-[3px] gap-0.5"
                  style={{ background: COLORS.page }}
                  role="group"
                  aria-label={row.label}
                >
                  {(
                    [
                      { id: "ready", label: "Ready", activeBg: COLORS.green2 },
                      { id: "nearly", label: "Nearly", activeBg: COLORS.amber },
                      { id: "needs_work", label: "Needs work", activeBg: COLORS.red },
                    ] as const
                  ).map((opt) => {
                    const pressed = val === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={pressed}
                        onClick={() => toggleRating(row.key, opt.id)}
                        className="rounded-full px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                        style={
                          pressed
                            ? { background: opt.activeBg, color: "#fff" }
                            : { background: "transparent", color: COLORS.muted }
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <label htmlFor="reviewer-note" className="text-sm font-bold" style={{ color: COLORS.ink }}>
            Your note to {firstName}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {SNIPPETS.map((snip) => (
              <button
                key={snip.label}
                type="button"
                onClick={() => appendSnippet(snip.text)}
                className="rounded-full px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer hover:opacity-90"
                style={{ background: COLORS.page, color: COLORS.body }}
              >
                {snip.label}
              </button>
            ))}
          </div>
          <textarea
            id="reviewer-note"
            rows={5}
            value={draft.reviewerNote}
            onChange={(e) => updateField("reviewerNote", e.target.value)}
            placeholder={`Write your main feedback for ${firstName}…`}
            className="w-full rounded-xl p-3.5 text-[15px] leading-relaxed outline-none resize-y"
            style={{
              background: COLORS.panel,
              border: `1.5px solid ${COLORS.line}`,
              color: COLORS.ink,
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-sm" style={{ color: saveState === "error" ? COLORS.red : COLORS.muted }}>
            {saveState === "saving"
              ? "Autosaving…"
              : saveState === "saved"
                ? `Autosaved at ${savedTimeLabel}`
                : saveState === "error"
                  ? "Could not autosave — check your connection"
                  : "Changes autosave automatically"}
          </span>

          <button
            type="button"
            disabled={navigatingNotes}
            onClick={() => void handleGoToNotes()}
            className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-60"
            style={{ background: COLORS.green }}
          >
            {navigatingNotes ? "Opening notes…" : "Make notes PDF \u2192"}
          </button>
        </div>
      </div>
    </div>
  );
}
