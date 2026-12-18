/**
 * Client- and server-safe types, constants, and pure formatting helpers for
 * the CV & Instagram review feature. Keep free of Node/DB imports so Client
 * Components can import values as well as types.
 */

export const RETENTION_DAYS_AFTER_SENT = 30;
/** How long a deleted review stays on the Archive tab before it is removed. */
export const ARCHIVE_RETENTION_DAYS = 7;
export const MAX_REVIEW_SCREENSHOTS = 9;
// Kept under Vercel's 4.5 MB serverless request payload cap.
export const CV_MAX_BYTES = 4 * 1024 * 1024;
export const REVIEW_IMAGE_MAX_BYTES = 3_000_000;

export const ROLE_CHIPS = [
  "Commis",
  "Chef de Partie",
  "Sous Chef",
  "Head Chef",
  "Pastry / Baker",
  "Private chef",
  "Other",
] as const;

export type ReviewStatus = "new" | "in_review" | "sent";
export type ReviewTier = "quick" | "full";
export type RatingValue = "ready" | "nearly" | "needs_work";
/** Instagram bio can also be marked not applicable; other rows stay on the three score ratings. */
export type BioRatingValue = RatingValue | "not_applicable";
export type ImageTag = "" | "pin" | "archive";

export type ReviewImageMeta = {
  id: string;
  reviewId: string;
  slot: number;
  tag: ImageTag;
  imageType: string;
  imageSize: number;
  createdAt: string;
};

export type NotesCvPoint = {
  text: string;
  rating: BioRatingValue;
};

export type NotesMatchedJob = {
  id: string;
  role: string;
  venue: string;
  location: string;
  url: string;
};

export type ReviewNotesDoc = {
  ringLabel: string;
  headline: string;
  quote: string;
  cvPoints: NotesCvPoint[];
  igLead: string;
  igBioNote: string;
  matchedJobs: NotesMatchedJob[];
  closingHeading: string;
  closingBody: string;
  closingCtaLabel: string;
  closingCtaUrl: string;
};

/** The five rating rows, worded exactly as on the review desk. */
export const RUBRIC_LABELS = {
  ratingCvLayout: "CV layout & length",
  ratingExperience: "Experience shows the level",
  ratingProfile: "Profile / intro",
  ratingPhotography: "Food photography",
  ratingBio: "Instagram bio",
} as const;

type RatedFields = Pick<
  ReviewDetail,
  | "ratingCvLayout"
  | "ratingExperience"
  | "ratingProfile"
  | "ratingPhotography"
  | "ratingBio"
  | "noInstagram"
>;

/** True for Great / Nearly / Needs work. Unanswered and Not applicable are left out of the score. */
export function isScoredRating(
  rating: BioRatingValue | RatingValue | null | undefined
): rating is RatingValue {
  return rating === "ready" || rating === "nearly" || rating === "needs_work";
}

/**
 * Rows for the notes page and PDF, straight from what was rated on the review desk.
 * Unrated rows are left out. Food photography still appears when it was rated,
 * even if the applicant said they have no Instagram. Instagram bio is left out
 * when there is no Instagram.
 */
export function ratingRowsFromReview(review: RatedFields): NotesCvPoint[] {
  const rows: NotesCvPoint[] = [];
  const add = (key: keyof typeof RUBRIC_LABELS, rating: BioRatingValue | null) => {
    if (rating) rows.push({ text: RUBRIC_LABELS[key], rating });
  };
  add("ratingCvLayout", review.ratingCvLayout);
  add("ratingExperience", review.ratingExperience);
  add("ratingProfile", review.ratingProfile);
  add("ratingPhotography", review.ratingPhotography);
  if (!review.noInstagram) {
    add("ratingBio", review.ratingBio);
  }
  return rows;
}

export type NoteBlock =
  | { type: "heading"; text: string }
  | { type: "bullet"; text: string }
  | { type: "text"; text: string };

const BULLET_MARKER = /^([*\-\u2022\u2013]|\d+[.)])\s+/;

/**
 * Turns the free-text review into tidy blocks: lines starting with * - or a
 * number become bullets, a short line without a full stop becomes a heading,
 * anything else is a normal paragraph.
 */
export function parseNoteBlocks(raw: string): NoteBlock[] {
  const cleaned = raw
    .trim()
    .replace(/^[\u201C"]+/, "")
    .replace(/[\u201D"]+$/, "");
  const blocks: NoteBlock[] = [];
  for (const line of cleaned.split(/\r?\n/)) {
    const text = line.trim();
    if (!text) continue;
    if (BULLET_MARKER.test(text)) {
      blocks.push({ type: "bullet", text: text.replace(BULLET_MARKER, "") });
    } else if (text.length <= 60 && !/[.!?:,;]$/.test(text)) {
      blocks.push({ type: "heading", text });
    } else {
      blocks.push({ type: "text", text });
    }
  }
  return blocks;
}

export const SITE_HOME_URL = "https://thegoodsort.vercel.app";

/** Stripe payment link for the full CV review. Its price is set in Stripe and must match CV_REVIEW_OFFER_PRICE. */
export const STRIPE_CV_REVIEW_URL = "https://buy.stripe.com/00wdR2eWleOdc1u8543wQ02";

/** Shown on the pricing card as social proof. Update it by hand each month. */
export const CV_REVIEWS_THIS_MONTH = 125;

/** The crossed-out "was" price. */
export const CV_REVIEW_PRICE = 25;
/** What chefs actually pay. */
export const CV_REVIEW_OFFER_PRICE = 10;
export const CV_REVIEW_OFFER_NOTE = "Offer expires in 10 days";

export const DEFAULT_CLOSING = {
  heading: "Find your next kitchen",
  body: "Browse the latest chef jobs on The Good Sort.",
  ctaLabel: "Browse jobs",
  ctaUrl: SITE_HOME_URL,
} as const;

/** Fills the green closing card, and swaps the old "send me your changes" text for the website call to action. */
export function resolveClosing(raw: {
  heading?: unknown;
  body?: unknown;
  ctaLabel?: unknown;
  ctaUrl?: unknown;
}): Pick<ReviewNotesDoc, "closingHeading" | "closingBody" | "closingCtaLabel" | "closingCtaUrl"> {
  const heading = typeof raw.heading === "string" ? raw.heading : "";
  const body = typeof raw.body === "string" ? raw.body : "";
  const offersChanges =
    heading.trim() === "Made your changes?" || /^reply to my email/i.test(body.trim());
  const useDefaults = offersChanges || (!heading.trim() && !body.trim());
  return {
    closingHeading: useDefaults ? DEFAULT_CLOSING.heading : heading,
    closingBody: useDefaults ? DEFAULT_CLOSING.body : body,
    closingCtaLabel:
      typeof raw.ctaLabel === "string" && raw.ctaLabel.trim()
        ? raw.ctaLabel
        : DEFAULT_CLOSING.ctaLabel,
    closingCtaUrl:
      typeof raw.ctaUrl === "string" && raw.ctaUrl.trim() ? raw.ctaUrl : DEFAULT_CLOSING.ctaUrl,
  };
}

export type ReviewSummary = {
  id: string;
  name: string;
  email: string;
  roleWanted: string;
  location: string;
  instagramHandle: string;
  noInstagram: boolean;
  tier: ReviewTier;
  status: ReviewStatus;
  hasCv: boolean;
  cvFilename: string | null;
  cvMime: string | null;
  cvSize: number | null;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  filesDeletedAt: string | null;
  /** Set when Delete moved this review to the Archive tab. */
  archivedAt: string | null;
  /** Set when Stripe confirms the £25 payment. */
  paidAt: string | null;
  /** When the "finish your payment" email was sent, if it was. */
  nudgeSentAt: string | null;
};

export type PaymentTag = "FREE" | "PAID" | "PAID PENDING";

/** PAID only after Stripe confirms the charge. Until Stripe is connected, a full review stays PAID. */
export function paymentTag(
  tier: ReviewTier,
  paidAt: string | null,
  paymentsKnown: boolean
): PaymentTag {
  if (tier === "quick") return "FREE";
  if (paidAt || !paymentsKnown) return "PAID";
  return "PAID PENDING";
}

/** "Dec 15" in UTC, the same style the review list uses for sent dates. */
export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export type ReviewDetail = ReviewSummary & {
  question: string;
  ratingCvLayout: RatingValue | null;
  ratingExperience: RatingValue | null;
  ratingProfile: RatingValue | null;
  ratingPhotography: RatingValue | null;
  ratingBio: BioRatingValue | null;
  instagramBio: string;
  reviewerNote: string;
  notesDoc: ReviewNotesDoc | null;
  images: ReviewImageMeta[];
};

export function cleanInstagramHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
    .replace(/^@+/, "")
    .split(/[/?#\s]/)[0]
    .trim();
}

function firstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || "Chef";
}

function deriveRingLabel(review: ReviewDetail): string {
  const ratings = [
    review.ratingCvLayout,
    review.ratingExperience,
    review.ratingProfile,
    review.ratingPhotography,
    review.noInstagram ? null : review.ratingBio,
  ].filter(isScoredRating);

  if (ratings.length === 0) return "Nearly\nthere";
  const score =
    ratings.reduce((sum, r) => sum + (r === "ready" ? 3 : r === "nearly" ? 2 : 1), 0) /
    ratings.length;
  if (score >= 2.6) return "Ready\nto send";
  if (score >= 1.7) return "Nearly\nthere";
  return "Needs a\nrework";
}

export function buildDefaultNotesDoc(
  review: ReviewDetail,
  matchedJobs: NotesMatchedJob[]
): ReviewNotesDoc {
  const first = firstName(review.name);
  const noteTrimmed = review.reviewerNote.trim();

  const quote =
    noteTrimmed ||
    `You’ve got good kitchen miles behind you — let’s make your CV say it clearly for ${review.roleWanted} roles.`;

  // The Instagram notes start empty so they are always written by hand.
  const igLead = "";
  const igBioNote = "";

  return {
    ringLabel: deriveRingLabel(review),
    headline: `Your review, ${first}`,
    quote,
    cvPoints: ratingRowsFromReview(review),
    igLead,
    igBioNote,
    matchedJobs,
    ...resolveClosing({}),
  };
}

export function pdfFilenameForChef(fullName: string): string {
  const parts = fullName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9\s-]+/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "Chef-CV-review.pdf";
  if (parts.length === 1) return `${parts[0]}-CV-review.pdf`;
  const first = parts[0];
  const last = parts[parts.length - 1];
  return `${first}-${last}-CV-review.pdf`;
}
