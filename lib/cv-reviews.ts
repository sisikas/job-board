import { randomUUID } from "crypto";
import { getSql } from "@/lib/db";
import { getAllJobs, type Job } from "@/lib/jobs";
import {
  cleanInstagramHandle,
  ratingRowsFromReview,
  RUBRIC_LABELS,
  resolveClosing,
  MAX_REVIEW_SCREENSHOTS,
  ARCHIVE_RETENTION_DAYS,
  RETENTION_DAYS_AFTER_SENT,
  type ImageTag,
  type NotesMatchedJob,
  type BioRatingValue,
  type RatingValue,
  type ReviewDetail,
  type ReviewImageMeta,
  type ReviewNotesDoc,
  type ReviewStatus,
  type ReviewSummary,
  type ReviewTier,
} from "@/lib/cv-review-shared";

export * from "@/lib/cv-review-shared";

/**
 * Server-only Postgres storage for CV & Instagram reviews.
 *
 * Privacy & data-retention note:
 * - Uploaded CVs (`reviews.cv_bytes`) and Instagram post screenshots
 *   (`review_images.image_bytes`) are stored privately in Postgres and must
 *   ONLY be served through admin-authenticated `/api/admin/reviews/...` routes.
 * - No public route ever exposes review notes, ratings, CVs, or screenshots;
 *   chefs only receive the A4 PDF emailed to them personally.
 * - Retention policy (`RETENTION_DAYS_AFTER_SENT = 30`): 30 days after a
 *   review's status becomes `'sent'` (`sent_at`), `purgeExpiredReviewFiles()`
 *   deletes its `review_images` rows and clears `cv_bytes` (marking
 *   `files_deleted_at`), so private files are not kept longer than 30 days.
 * - Delete moves a review to the Archive tab (`archived_at`). After
 *   `ARCHIVE_RETENTION_DAYS` (7), `purgeArchivedReviews()` deletes the row
 *   and its screenshots.
 */

export type CreateReviewInput = {
  name: string;
  email: string;
  roleWanted: string;
  location: string;
  instagramHandle: string;
  noInstagram: boolean;
  tier?: ReviewTier;
  question?: string;
  cvFilename: string;
  cvMime: string;
  cvBytes: Buffer;
  /** Set only when the chef is logged in while submitting. */
  userId?: string | null;
};

/** What the homepage shows a logged-in chef about their CV review. */
export type CvPromoKind = "nudge" | "reading" | "delivered" | "quiet";

export type UpdateReviewPatch = {
  status?: ReviewStatus;
  ratingCvLayout?: RatingValue | null;
  ratingExperience?: RatingValue | null;
  ratingProfile?: RatingValue | null;
  ratingPhotography?: RatingValue | null;
  ratingBio?: BioRatingValue | null;
  instagramBio?: string;
  reviewerNote?: string;
  notesDoc?: ReviewNotesDoc | null;
};

const UUID_RE = /^[0-9a-f-]{36}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_CV_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

type ReviewRow = {
  id: string;
  name: string;
  email: string;
  role_wanted: string;
  location: string;
  instagram_handle: string;
  no_instagram: boolean;
  tier: string;
  question: string;
  status: string;
  has_cv: boolean;
  cv_filename: string | null;
  cv_mime: string | null;
  cv_size: number | null;
  rating_cv_layout: string | null;
  rating_experience: string | null;
  rating_profile: string | null;
  rating_photography: string | null;
  rating_bio: string | null;
  instagram_bio: string;
  reviewer_note: string;
  notes_doc: unknown;
  created_at: Date | string;
  updated_at: Date | string;
  sent_at: Date | string | null;
  files_deleted_at: Date | string | null;
  archived_at: Date | string | null;
  paid_at: Date | string | null;
  nudge_sent_at: Date | string | null;
};

type ReviewImageRow = {
  id: string;
  review_id: string;
  slot: number;
  tag: string;
  image_type: string;
  image_size: number;
  created_at: Date | string;
};

let tablesReady: Promise<void> | undefined;
let lastPurgeCheckMs = 0;

export function ensureReviewTables(): Promise<void> {
  if (!tablesReady) {
    const sql = getSql();
    tablesReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS reviews (
          id                 text PRIMARY KEY,
          name               text NOT NULL,
          email              text NOT NULL,
          role_wanted        text NOT NULL,
          location           text NOT NULL,
          instagram_handle   text NOT NULL DEFAULT '',
          no_instagram       boolean NOT NULL DEFAULT false,
          tier               text NOT NULL DEFAULT 'full',
          question           text NOT NULL DEFAULT '',
          status             text NOT NULL DEFAULT 'new',
          cv_filename        text,
          cv_mime            text,
          cv_size            integer,
          cv_bytes           bytea,
          rating_cv_layout   text,
          rating_experience  text,
          rating_profile     text,
          rating_photography text,
          rating_bio         text,
          instagram_bio      text NOT NULL DEFAULT '',
          reviewer_note      text NOT NULL DEFAULT '',
          notes_doc          jsonb,
          created_at         timestamptz NOT NULL DEFAULT now(),
          updated_at         timestamptz NOT NULL DEFAULT now(),
          sent_at            timestamptz,
          files_deleted_at   timestamptz,
          archived_at        timestamptz,
          paid_at            timestamptz
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS reviews_status_created_idx
        ON reviews (status, created_at DESC)
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS reviews_sent_cleanup_idx
        ON reviews (sent_at)
        WHERE status = 'sent' AND files_deleted_at IS NULL
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS review_images (
          id          text PRIMARY KEY,
          review_id   text NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
          slot        integer NOT NULL,
          tag         text NOT NULL DEFAULT '',
          image_type  text NOT NULL,
          image_size  integer NOT NULL,
          image_bytes bytea NOT NULL,
          created_at  timestamptz NOT NULL DEFAULT now(),
          UNIQUE (review_id, slot)
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS review_images_review_idx
        ON review_images (review_id, slot ASC)
      `;
      await sql`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS user_id text`;
      await sql`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS archived_at timestamptz`;
      await sql`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS paid_at timestamptz`;
      await sql`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS nudge_sent_at timestamptz`;
      await sql`
        CREATE INDEX IF NOT EXISTS reviews_archived_idx
        ON reviews (archived_at)
        WHERE archived_at IS NOT NULL
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS reviews_user_created_idx
        ON reviews (user_id, created_at DESC)
      `;
    })().catch((err) => {
      tablesReady = undefined;
      throw err;
    });
  }
  return tablesReady;
}

/**
 * Deletes private CV bytes and post screenshots for reviews whose status has
 * been `'sent'` for more than `RETENTION_DAYS_AFTER_SENT` (30) days.
 */
export async function purgeExpiredReviewFiles(): Promise<number> {
  await ensureReviewTables();
  const sql = getSql();
  const expired = await sql<{ id: string }[]>`
    SELECT id
    FROM reviews
    WHERE status = 'sent'
      AND sent_at IS NOT NULL
      AND sent_at <= now() - (${RETENTION_DAYS_AFTER_SENT} * interval '1 day')
      AND files_deleted_at IS NULL
  `;
  if (expired.length === 0) return 0;
  const ids = expired.map((row) => row.id);
  await sql.begin(async (tx) => {
    await tx`DELETE FROM review_images WHERE review_id = ANY(${ids})`;
    await tx`
      UPDATE reviews
      SET cv_bytes = NULL,
          cv_size = NULL,
          files_deleted_at = now(),
          updated_at = now()
      WHERE id = ANY(${ids})
    `;
  });
  return ids.length;
}

/** Deletes reviews that have been on the Archive tab for 7 days. */
export async function purgeArchivedReviews(): Promise<number> {
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    DELETE FROM reviews
    WHERE archived_at IS NOT NULL
      AND archived_at <= now() - (${ARCHIVE_RETENTION_DAYS} * interval '1 day')
    RETURNING id
  `;
  return rows.length;
}

async function maybePurgeExpired(): Promise<void> {
  const now = Date.now();
  if (now - lastPurgeCheckMs < 60 * 60 * 1000) return;
  lastPurgeCheckMs = now;
  await purgeExpiredReviewFiles().catch(() => {});
  await purgeArchivedReviews().catch(() => {});
}

function stamp(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString();
}

function optionalStamp(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return stamp(value);
}

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function allowedCvFile(mime: string, filename: string): boolean {
  const normalized = mime.toLowerCase().trim();
  if (ALLOWED_CV_MIMES.has(normalized)) return true;
  const lowerName = filename.toLowerCase().trim();
  return lowerName.endsWith(".pdf") || lowerName.endsWith(".doc") || lowerName.endsWith(".docx");
}

export function inferCvMime(mime: string, filename: string): string {
  const normalized = mime.toLowerCase().trim();
  if (ALLOWED_CV_MIMES.has(normalized)) return normalized;
  const lower = filename.toLowerCase().trim();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".doc")) return "application/msword";
  return "application/octet-stream";
}

export function allowedReviewImageType(mime: string): boolean {
  return ALLOWED_IMAGE_MIMES.has(mime.toLowerCase().trim());
}

export function parseReviewStatus(value: unknown): ReviewStatus | null {
  if (value === "new" || value === "in_review" || value === "sent") return value;
  return null;
}

export function parseReviewTier(value: unknown): ReviewTier | null {
  if (value === "quick" || value === "full") return value;
  return null;
}

export function parseRating(value: unknown): RatingValue | null {
  if (value === "ready" || value === "nearly" || value === "needs_work") return value;
  return null;
}

/** Instagram bio ratings, including Not applicable. Other rubric rows reject this value. */
export function parseBioRating(value: unknown): BioRatingValue | null {
  if (value === "not_applicable") return value;
  return parseRating(value);
}

export function parseImageTag(value: unknown): ImageTag | null {
  if (value === "" || value === "pin" || value === "archive") return value;
  return null;
}

function asStatus(value: string): ReviewStatus {
  if (value === "in_review" || value === "sent") return value;
  return "new";
}

function asTier(value: string): ReviewTier {
  return value === "quick" ? "quick" : "full";
}

function asImageTag(value: string): ImageTag {
  if (value === "pin" || value === "archive") return value;
  return "";
}

function parseStoredNotesDoc(raw: unknown): ReviewNotesDoc | null {
  if (!raw) return null;
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const doc = obj as Record<string, unknown>;
  if (typeof doc.headline !== "string" || !Array.isArray(doc.cvPoints)) return null;
  return {
    ringLabel: typeof doc.ringLabel === "string" ? doc.ringLabel : "Nearly\nthere",
    headline: doc.headline,
    quote: typeof doc.quote === "string" ? doc.quote : "",
    cvPoints: doc.cvPoints
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => {
        const text = typeof item.text === "string" ? item.text : "";
        return {
          text,
          rating:
            text === RUBRIC_LABELS.ratingBio
              ? parseBioRating(item.rating) ?? "nearly"
              : parseRating(item.rating) ?? "nearly",
        };
      }),
    igLead: typeof doc.igLead === "string" ? doc.igLead : "",
    igBioNote: typeof doc.igBioNote === "string" ? doc.igBioNote : "",
    matchedJobs: Array.isArray(doc.matchedJobs)
      ? doc.matchedJobs
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => ({
            id: typeof item.id === "string" ? item.id : "",
            role: typeof item.role === "string" ? item.role : "",
            venue: typeof item.venue === "string" ? item.venue : "",
            location: typeof item.location === "string" ? item.location : "",
            url: typeof item.url === "string" ? item.url : "",
          }))
      : [],
    ...resolveClosing({
      heading: doc.closingHeading,
      body: doc.closingBody,
      ctaLabel: doc.closingCtaLabel,
      ctaUrl: doc.closingCtaUrl,
    }),
  };
}

/**
 * The ratings and the written review always come from the review desk, so what
 * is written there is exactly what prints in the PDF.
 */
function syncDocWithDesk(
  doc: ReviewNotesDoc | null,
  desk: {
    reviewerNote: string;
    noInstagram: boolean;
    ratingCvLayout: RatingValue | null;
    ratingExperience: RatingValue | null;
    ratingProfile: RatingValue | null;
    ratingPhotography: RatingValue | null;
    ratingBio: BioRatingValue | null;
  }
): ReviewNotesDoc | null {
  if (!doc) return doc;
  const note = desk.reviewerNote.trim();
  return {
    ...doc,
    cvPoints: ratingRowsFromReview(desk),
    quote: note || doc.quote,
  };
}

function rowToSummary(row: ReviewRow): ReviewSummary {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    roleWanted: row.role_wanted,
    location: row.location,
    instagramHandle: row.instagram_handle ?? "",
    noInstagram: Boolean(row.no_instagram),
    tier: asTier(row.tier),
    status: asStatus(row.status),
    hasCv: Boolean(row.has_cv),
    cvFilename: row.cv_filename,
    cvMime: row.cv_mime,
    cvSize: row.cv_size,
    createdAt: stamp(row.created_at),
    updatedAt: stamp(row.updated_at),
    sentAt: optionalStamp(row.sent_at),
    filesDeletedAt: optionalStamp(row.files_deleted_at),
    archivedAt: optionalStamp(row.archived_at),
    paidAt: optionalStamp(row.paid_at),
    nudgeSentAt: optionalStamp(row.nudge_sent_at),
  };
}

function rowToImageMeta(row: ReviewImageRow): ReviewImageMeta {
  return {
    id: row.id,
    reviewId: row.review_id,
    slot: Number(row.slot),
    tag: asImageTag(row.tag),
    imageType: row.image_type,
    imageSize: Number(row.image_size),
    createdAt: stamp(row.created_at),
  };
}

function rowToDetail(row: ReviewRow, images: ReviewImageMeta[]): ReviewDetail {
  return {
    ...rowToSummary(row),
    question: row.question ?? "",
    ratingCvLayout: parseRating(row.rating_cv_layout),
    ratingExperience: parseRating(row.rating_experience),
    ratingProfile: parseRating(row.rating_profile),
    ratingPhotography: parseRating(row.rating_photography),
    ratingBio: parseBioRating(row.rating_bio),
    instagramBio: row.instagram_bio ?? "",
    reviewerNote: row.reviewer_note ?? "",
    notesDoc: syncDocWithDesk(parseStoredNotesDoc(row.notes_doc), {
      reviewerNote: row.reviewer_note ?? "",
      noInstagram: Boolean(row.no_instagram),
      ratingCvLayout: parseRating(row.rating_cv_layout),
      ratingExperience: parseRating(row.rating_experience),
      ratingProfile: parseRating(row.rating_profile),
      ratingPhotography: parseRating(row.rating_photography),
      ratingBio: parseBioRating(row.rating_bio),
    }),
    images,
  };
}

export async function createReview(input: CreateReviewInput): Promise<ReviewSummary> {
  await ensureReviewTables();
  const sql = getSql();
  const id = randomUUID();
  const handle = input.noInstagram ? "" : cleanInstagramHandle(input.instagramHandle);
  const tier = input.tier ?? "full";
  const question = (input.question ?? "").trim();
  const mime = inferCvMime(input.cvMime, input.cvFilename);
  const rows = await sql<ReviewRow[]>`
    INSERT INTO reviews (
      id, name, email, role_wanted, location, instagram_handle, no_instagram,
      tier, question, status, cv_filename, cv_mime, cv_size, cv_bytes, user_id
    ) VALUES (
      ${id},
      ${input.name.trim()},
      ${input.email.trim().toLowerCase()},
      ${input.roleWanted.trim()},
      ${input.location.trim()},
      ${handle},
      ${input.noInstagram},
      ${tier},
      ${question},
      'new',
      ${input.cvFilename.trim()},
      ${mime},
      ${input.cvBytes.length},
      ${input.cvBytes},
      ${input.userId ?? null}
    )
    RETURNING
      id, name, email, role_wanted, location, instagram_handle, no_instagram,
      tier, question, status, (cv_bytes IS NOT NULL) AS has_cv,
      cv_filename, cv_mime, cv_size,
      rating_cv_layout, rating_experience, rating_profile, rating_photography, rating_bio,
      instagram_bio, reviewer_note, notes_doc,
      created_at, updated_at, sent_at, files_deleted_at, archived_at, paid_at, nudge_sent_at
  `;
  return rowToSummary(rows[0]);
}

const PROMO_VISIBLE_AFTER_SENT_MS = 7 * 24 * 60 * 60 * 1000;

/** Latest review linked to this account decides the homepage promo. */
export async function getCvPromoForUser(userId: string): Promise<CvPromoKind> {
  await ensureReviewTables();
  const rows = await getSql()<{ status: string; sent_at: Date | string | null }[]>`
    SELECT status, sent_at
    FROM reviews
    WHERE user_id = ${userId}
      AND archived_at IS NULL
    ORDER BY created_at DESC
  `;
  if (rows.length === 0) return "nudge";
  if (rows.some((row) => row.status !== "sent")) return "reading";
  const sentAt = rows[0]?.sent_at ? new Date(rows[0].sent_at).getTime() : 0;
  if (sentAt && Date.now() - sentAt <= PROMO_VISIBLE_AFTER_SENT_MS) return "delivered";
  return "quiet";
}

/** Distinct people who sent a CV review form between two inclusive dates (UTC). */
export async function countReviewSubmissions(
  start: string,
  end: string
): Promise<{ all: number; signedIn: number }> {
  await ensureReviewTables();
  const from = new Date(`${start}T00:00:00.000Z`);
  const to = new Date(`${end}T00:00:00.000Z`);
  to.setUTCDate(to.getUTCDate() + 1);
  const rows = await getSql()<{ all_count: number; signed_in: number }[]>`
    SELECT
      COUNT(DISTINCT lower(email))::int AS all_count,
      COUNT(DISTINCT lower(email)) FILTER (WHERE user_id IS NOT NULL)::int AS signed_in
    FROM reviews
    WHERE created_at >= ${from} AND created_at < ${to}
  `;
  return {
    all: Number(rows[0]?.all_count ?? 0),
    signedIn: Number(rows[0]?.signed_in ?? 0),
  };
}

export async function listReviews(): Promise<ReviewSummary[]> {
  await ensureReviewTables();
  await maybePurgeExpired();
  const sql = getSql();
  const rows = await sql<ReviewRow[]>`
    SELECT
      id, name, email, role_wanted, location, instagram_handle, no_instagram,
      tier, question, status, (cv_bytes IS NOT NULL) AS has_cv,
      cv_filename, cv_mime, cv_size,
      rating_cv_layout, rating_experience, rating_profile, rating_photography, rating_bio,
      instagram_bio, reviewer_note, NULL::jsonb AS notes_doc,
      created_at, updated_at, sent_at, files_deleted_at, archived_at, paid_at, nudge_sent_at
    FROM reviews
    WHERE archived_at IS NULL
    ORDER BY
      CASE status
        WHEN 'new' THEN 0
        WHEN 'in_review' THEN 1
        ELSE 2
      END ASC,
      created_at DESC
  `;
  return rows.map(rowToSummary);
}

export async function getReview(id: string): Promise<ReviewDetail | null> {
  if (!isValidUuid(id)) return null;
  await ensureReviewTables();
  await maybePurgeExpired();
  const sql = getSql();
  const [reviewRows, imageRows] = await Promise.all([
    sql<ReviewRow[]>`
      SELECT
        id, name, email, role_wanted, location, instagram_handle, no_instagram,
        tier, question, status, (cv_bytes IS NOT NULL) AS has_cv,
        cv_filename, cv_mime, cv_size,
        rating_cv_layout, rating_experience, rating_profile, rating_photography, rating_bio,
        instagram_bio, reviewer_note, notes_doc,
        created_at, updated_at, sent_at, files_deleted_at, archived_at, paid_at, nudge_sent_at
      FROM reviews
      WHERE id = ${id}
      LIMIT 1
    `,
    sql<ReviewImageRow[]>`
      SELECT id, review_id, slot, tag, image_type, image_size, created_at
      FROM review_images
      WHERE review_id = ${id}
      ORDER BY slot ASC
    `,
  ]);
  if (!reviewRows[0]) return null;
  return rowToDetail(reviewRows[0], imageRows.map(rowToImageMeta));
}

export async function getReviewCv(
  id: string
): Promise<{ bytes: Buffer; mime: string; filename: string } | null> {
  if (!isValidUuid(id)) return null;
  await ensureReviewTables();
  const sql = getSql();
  const rows = await sql<
    { cv_bytes: Buffer | null; cv_mime: string | null; cv_filename: string | null }[]
  >`
    SELECT cv_bytes, cv_mime, cv_filename
    FROM reviews
    WHERE id = ${id}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row?.cv_bytes) return null;
  const bytes = Buffer.isBuffer(row.cv_bytes) ? row.cv_bytes : Buffer.from(row.cv_bytes);
  if (bytes.length === 0) return null;
  const filename = row.cv_filename || "cv.pdf";
  return {
    bytes,
    mime: inferCvMime(row.cv_mime ?? "", filename),
    filename,
  };
}

export async function updateReview(
  id: string,
  patch: UpdateReviewPatch
): Promise<ReviewDetail | null> {
  if (!isValidUuid(id)) return null;
  const existing = await getReview(id);
  if (!existing) return null;

  const nextStatus = patch.status ?? existing.status;
  const ratingCvLayout =
    patch.ratingCvLayout !== undefined ? patch.ratingCvLayout : existing.ratingCvLayout;
  const ratingExperience =
    patch.ratingExperience !== undefined ? patch.ratingExperience : existing.ratingExperience;
  const ratingProfile =
    patch.ratingProfile !== undefined ? patch.ratingProfile : existing.ratingProfile;
  const ratingPhotography =
    patch.ratingPhotography !== undefined ? patch.ratingPhotography : existing.ratingPhotography;
  const ratingBio = patch.ratingBio !== undefined ? patch.ratingBio : existing.ratingBio;
  const instagramBio =
    patch.instagramBio !== undefined ? patch.instagramBio : existing.instagramBio;
  const reviewerNote =
    patch.reviewerNote !== undefined ? patch.reviewerNote : existing.reviewerNote;
  const notesDoc = patch.notesDoc !== undefined ? patch.notesDoc : existing.notesDoc;

  let nextSentAt: string | null = existing.sentAt;
  if (nextStatus === "sent" && existing.status !== "sent") {
    nextSentAt = new Date().toISOString();
  } else if (nextStatus !== "sent") {
    nextSentAt = null;
  }

  const sql = getSql();
  await sql`
    UPDATE reviews
    SET status = ${nextStatus},
        rating_cv_layout = ${ratingCvLayout},
        rating_experience = ${ratingExperience},
        rating_profile = ${ratingProfile},
        rating_photography = ${ratingPhotography},
        rating_bio = ${ratingBio},
        instagram_bio = ${instagramBio},
        reviewer_note = ${reviewerNote},
        notes_doc = ${notesDoc ? sql.json(notesDoc) : null},
        sent_at = ${nextSentAt},
        updated_at = now()
    WHERE id = ${id}
  `;

  return getReview(id);
}

export async function listArchivedReviews(): Promise<ReviewSummary[]> {
  await ensureReviewTables();
  await maybePurgeExpired();
  const rows = await getSql()<ReviewRow[]>`
    SELECT
      id, name, email, role_wanted, location, instagram_handle, no_instagram,
      tier, question, status, (cv_bytes IS NOT NULL) AS has_cv,
      cv_filename, cv_mime, cv_size,
      rating_cv_layout, rating_experience, rating_profile, rating_photography, rating_bio,
      instagram_bio, reviewer_note, NULL::jsonb AS notes_doc,
      created_at, updated_at, sent_at, files_deleted_at, archived_at, paid_at, nudge_sent_at
    FROM reviews
    WHERE archived_at IS NOT NULL
    ORDER BY archived_at DESC
  `;
  return rows.map(rowToSummary);
}

export async function countArchivedReviews(): Promise<number> {
  await ensureReviewTables();
  const rows = await getSql()<{ n: number }[]>`
    SELECT COUNT(*)::int AS n
    FROM reviews
    WHERE archived_at IS NOT NULL
  `;
  return Number(rows[0]?.n ?? 0);
}

/** Moves a review onto the Archive tab. A second delete does not reset the 7-day clock. */
export async function archiveReview(id: string): Promise<boolean> {
  if (!isValidUuid(id)) return false;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    UPDATE reviews
    SET archived_at = COALESCE(archived_at, now()),
        updated_at = now()
    WHERE id = ${id}
    RETURNING id
  `;
  return rows.length > 0;
}

/** Remembers that the "finish your payment" email went out (or clears it again). */
export async function setReviewNudgeSent(id: string, sent: boolean): Promise<ReviewDetail | null> {
  if (!isValidUuid(id)) return null;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    UPDATE reviews
    SET nudge_sent_at = ${sent ? new Date() : null}
    WHERE id = ${id}
    RETURNING id
  `;
  if (rows.length === 0) return null;
  return getReview(id);
}

export type RecentFullReview = {
  id: string;
  name: string;
  email: string;
  roleWanted: string;
  createdAt: string;
  paidAt: string | null;
};

/** Full reviews paid, or sent in, since a moment. Read only, for the admin payments bell. */
export async function listRecentFullReviews(since: Date): Promise<RecentFullReview[]> {
  await ensureReviewTables();
  const rows = await getSql()<
    {
      id: string;
      name: string;
      email: string;
      role_wanted: string;
      created_at: Date | string;
      paid_at: Date | string | null;
    }[]
  >`
    SELECT id, name, email, role_wanted, created_at, paid_at
    FROM reviews
    WHERE tier = 'full'
      AND (paid_at >= ${since} OR (paid_at IS NULL AND created_at >= ${since}))
  `;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    roleWanted: row.role_wanted,
    createdAt: stamp(row.created_at),
    paidAt: optionalStamp(row.paid_at),
  }));
}

/** Records that Stripe has received the payment for this full review, and takes it out of the Archive. */
export async function markReviewPaid(id: string, paidAt: Date = new Date()): Promise<boolean> {
  if (!isValidUuid(id)) return false;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    UPDATE reviews
    SET paid_at = ${paidAt},
        archived_at = NULL
    WHERE id = ${id}
      AND tier = 'full'
      AND paid_at IS NULL
    RETURNING id
  `;
  return rows.length > 0;
}

/**
 * Matches a Stripe payment to the newest unpaid full review with this email
 * that was sent before the charge.
 */
export async function markReviewPaidByEmail(email: string, paidAt: Date): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) return false;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    UPDATE reviews
    SET paid_at = ${paidAt},
        archived_at = NULL
    WHERE id = (
      SELECT id
      FROM reviews
      WHERE tier = 'full'
        AND paid_at IS NULL
        AND lower(email) = ${normalized}
        AND created_at <= ${paidAt}
      ORDER BY created_at DESC
      LIMIT 1
    )
    RETURNING id
  `;
  return rows.length > 0;
}

export async function restoreReview(id: string): Promise<boolean> {
  if (!isValidUuid(id)) return false;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    UPDATE reviews
    SET archived_at = NULL,
        updated_at = now()
    WHERE id = ${id}
      AND archived_at IS NOT NULL
    RETURNING id
  `;
  return rows.length > 0;
}

export async function deleteReview(id: string): Promise<boolean> {
  if (!isValidUuid(id)) return false;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    DELETE FROM reviews WHERE id = ${id} RETURNING id
  `;
  return rows.length > 0;
}

export async function upsertReviewImage(
  reviewId: string,
  slot: number,
  bytes: Buffer,
  imageType: string
): Promise<ReviewImageMeta | null> {
  if (!isValidUuid(reviewId)) return null;
  if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_REVIEW_SCREENSHOTS) return null;
  if (!allowedReviewImageType(imageType)) return null;
  await ensureReviewTables();
  const sql = getSql();
  const id = randomUUID();
  const normalizedType = imageType.toLowerCase().trim();
  const rows = await sql<ReviewImageRow[]>`
    INSERT INTO review_images (id, review_id, slot, tag, image_type, image_size, image_bytes)
    VALUES (${id}, ${reviewId}, ${slot}, '', ${normalizedType}, ${bytes.length}, ${bytes})
    ON CONFLICT (review_id, slot) DO UPDATE SET
      image_type = EXCLUDED.image_type,
      image_size = EXCLUDED.image_size,
      image_bytes = EXCLUDED.image_bytes,
      created_at = now()
    RETURNING id, review_id, slot, tag, image_type, image_size, created_at
  `;
  return rows[0] ? rowToImageMeta(rows[0]) : null;
}

export async function updateReviewImageTag(
  reviewId: string,
  imageId: string,
  tag: ImageTag
): Promise<ReviewImageMeta | null> {
  if (!isValidUuid(reviewId) || !isValidUuid(imageId)) return null;
  await ensureReviewTables();
  const rows = await getSql()<ReviewImageRow[]>`
    UPDATE review_images
    SET tag = ${tag}
    WHERE id = ${imageId} AND review_id = ${reviewId}
    RETURNING id, review_id, slot, tag, image_type, image_size, created_at
  `;
  return rows[0] ? rowToImageMeta(rows[0]) : null;
}

export async function deleteReviewImage(reviewId: string, imageId: string): Promise<boolean> {
  if (!isValidUuid(reviewId) || !isValidUuid(imageId)) return false;
  await ensureReviewTables();
  const rows = await getSql()<{ id: string }[]>`
    DELETE FROM review_images
    WHERE id = ${imageId} AND review_id = ${reviewId}
    RETURNING id
  `;
  return rows.length > 0;
}

export async function getReviewImage(
  reviewId: string,
  imageId: string
): Promise<{ bytes: Buffer; type: string } | null> {
  if (!isValidUuid(reviewId) || !isValidUuid(imageId)) return null;
  await ensureReviewTables();
  const rows = await getSql()<{ image_bytes: Buffer | null; image_type: string | null }[]>`
    SELECT image_bytes, image_type
    FROM review_images
    WHERE id = ${imageId} AND review_id = ${reviewId}
    LIMIT 1
  `;
  const row = rows[0];
  if (!row?.image_bytes || !row.image_type || !allowedReviewImageType(row.image_type)) return null;
  const bytes = Buffer.isBuffer(row.image_bytes) ? row.image_bytes : Buffer.from(row.image_bytes);
  if (bytes.length === 0) return null;
  return { bytes, type: row.image_type };
}

export async function getPinnedReviewImagesWithBytes(
  reviewId: string,
  limit = 3
): Promise<{ id: string; slot: number; type: string; bytes: Buffer }[]> {
  if (!isValidUuid(reviewId)) return [];
  await ensureReviewTables();
  const rows = await getSql()<
    { id: string; slot: number; image_type: string; image_bytes: Buffer }[]
  >`
    SELECT id, slot, image_type, image_bytes
    FROM review_images
    WHERE review_id = ${reviewId} AND tag = 'pin'
    ORDER BY slot ASC
    LIMIT ${limit}
  `;
  return rows.map((row) => ({
    id: row.id,
    slot: Number(row.slot),
    type: row.image_type,
    bytes: Buffer.isBuffer(row.image_bytes) ? row.image_bytes : Buffer.from(row.image_bytes),
  }));
}

function normalizeWords(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function roleKeywords(roleWanted: string): string[] {
  const norm = normalizeWords(roleWanted);
  if (!norm) return [];
  if (norm.includes("pastry") || norm.includes("baker")) {
    return ["pastry", "baker", "bakery", "viennoiserie"];
  }
  if (norm.includes("chef de partie") || norm === "cdp") {
    return ["chef de partie", "cdp", "demi", "senior chef de partie"];
  }
  if (norm.includes("sous")) {
    return ["sous chef", "sous", "junior sous"];
  }
  if (norm.includes("head chef")) {
    return ["head chef", "kitchen manager", "senior sous"];
  }
  if (norm.includes("commis")) {
    return ["commis", "kitchen assistant", "prep", "apprentice"];
  }
  if (norm.includes("private")) {
    return ["private", "head chef", "sous chef", "chef"];
  }
  return norm.split(" ").filter((word) => word.length > 2);
}

function locationKeywords(location: string): string[] {
  const stop = new Set(["or", "and", "in", "near", "around", "the", "uk", "anywhere", "open", "to"]);
  return normalizeWords(location)
    .split(" ")
    .filter((word) => word.length > 2 && !stop.has(word));
}

function scoreJobMatch(job: Job, roleTerms: string[], locTerms: string[]): number {
  const jobRole = normalizeWords(job.role);
  const jobPlace = normalizeWords(`${job.city} ${job.country}`);

  let score = 0;
  if (roleTerms.some((term) => jobRole.includes(term))) {
    score += 4;
  } else if (jobRole.includes("chef") && roleTerms.some((term) => term.includes("chef"))) {
    score += 1;
  }

  if (locTerms.some((term) => jobPlace.includes(term))) {
    score += 5;
  }

  return score;
}

export async function matchJobsForReview(
  roleWanted: string,
  location: string,
  limit = 3,
  siteOrigin = "https://thegoodsort.vercel.app"
): Promise<NotesMatchedJob[]> {
  const jobs = await getAllJobs();
  const open = jobs.filter((job) => job.status === "open");
  const roleTerms = roleKeywords(roleWanted);
  const locTerms = locationKeywords(location);

  const scored = open
    .map((job) => ({ job, score: scoreJobMatch(job, roleTerms, locTerms) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.job.postedAt.localeCompare(a.job.postedAt);
    })
    .slice(0, limit);

  const base = siteOrigin.replace(/\/$/, "");
  return scored.map(({ job }) => ({
    id: job.id,
    role: job.role,
    venue: job.venue,
    location: [job.city, job.country].filter(Boolean).join(", "),
    url: `${base}/jobs/${job.id}`,
  }));
}
