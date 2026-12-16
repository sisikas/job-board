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
  rating: RatingValue;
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

/** Rows for the PDF, straight from what was rated on the review desk (unrated rows are left out). */
export function ratingRowsFromReview(review: RatedFields): NotesCvPoint[] {
  const rows: NotesCvPoint[] = [];
  const add = (key: keyof typeof RUBRIC_LABELS, rating: RatingValue | null) => {
    if (rating) rows.push({ text: RUBRIC_LABELS[key], rating });
  };
  add("ratingCvLayout", review.ratingCvLayout);
  add("ratingExperience", review.ratingExperience);
  add("ratingProfile", review.ratingProfile);
  if (!review.noInstagram) {
    add("ratingPhotography", review.ratingPhotography);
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

/** Stripe payment link for the £25 full CV review. */
export const STRIPE_CV_REVIEW_URL = "https://buy.stripe.com/3cI7sE4hHfSh6Ha9983wQ01";

/** Shown on the pricing card as social proof. Update it by hand each month. */
export const CV_REVIEWS_THIS_MONTH = 125;

export const CV_REVIEW_PRICE = 25;
export const CV_REVIEW_OFFER_PRICE = 10;
/** Stripe payment link for the £10 offer price. Until it is set, offer checkouts skip payment. */
export const STRIPE_CV_REVIEW_OFFER_URL = "";
/** The £10 offer ends at the start of this day (UK time), then the price goes back to £25. */
export const CV_REVIEW_OFFER_ENDS_AT = "2026-12-26T00:00:00Z";

/** Whole days left on the £10 offer, rounded up. 0 once it has ended. */
export function cvReviewOfferDaysLeft(now: number = Date.now()): number {
  const ms = Date.parse(CV_REVIEW_OFFER_ENDS_AT) - now;
  return ms > 0 ? Math.ceil(ms / (24 * 60 * 60 * 1000)) : 0;
}

/** The Stripe link to send people to right now: the £10 link during the offer, otherwise £25. */
export function cvReviewPaymentUrl(offerDaysLeft: number = cvReviewOfferDaysLeft()): string {
  return offerDaysLeft > 0 ? STRIPE_CV_REVIEW_OFFER_URL : STRIPE_CV_REVIEW_URL;
}

export function offerExpiresLabel(daysLeft: number): string {
  if (daysLeft <= 1) return "Offer ends today";
  if (daysLeft === 2) return "Offer expires tomorrow";
  return `Offer expires in ${daysLeft} days`;
}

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
  ratingBio: RatingValue | null;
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
    review.noInstagram ? null : review.ratingPhotography,
    review.noInstagram ? null : review.ratingBio,
  ].filter((val): val is RatingValue => val !== null);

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
