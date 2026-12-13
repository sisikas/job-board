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
  signoff: string;
  cvPoints: NotesCvPoint[];
  igLead: string;
  igBioNote: string;
  matchedJobs: NotesMatchedJob[];
  closingHeading: string;
  closingBody: string;
};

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

function defaultCvPointText(area: "layout" | "experience" | "profile", rating: RatingValue): string {
  if (area === "layout") {
    if (rating === "ready") return "Layout & length";
    if (rating === "nearly") return "Tighten the layout so it reads cleanly on one page";
    return "Cut it down to one clean, easy-to-scan page";
  }
  if (area === "experience") {
    if (rating === "ready") return "Experience clearly shows your level";
    if (rating === "nearly") return "Lead each kitchen with covers, section, and team size";
    return "Rewrite roles around sections run, covers, and responsibility";
  }
  if (rating === "ready") return "Profile & intro";
  if (rating === "nearly") return "Sharpen the intro around what you cook and want next";
  return "Swap the generic intro for one line on your cooking";
}

export function buildDefaultNotesDoc(
  review: ReviewDetail,
  matchedJobs: NotesMatchedJob[]
): ReviewNotesDoc {
  const first = firstName(review.name);
  const noteTrimmed = review.reviewerNote.trim();
  const firstParagraph = noteTrimmed.split(/\r?\n(?:\s*\r?\n)+/)[0]?.trim() ?? "";

  const quote = firstParagraph
    ? `“${firstParagraph.replace(/^[“"]+|[”"]+$/g, "")}”`
    : `“You’ve got good kitchen miles behind you — let’s make your CV say it clearly for ${review.roleWanted} roles.”`;

  const layoutRating = review.ratingCvLayout ?? "ready";
  const expRating = review.ratingExperience ?? "nearly";
  const profileRating = review.ratingProfile ?? "needs_work";

  const pinnedCount = review.images.filter((img) => img.tag === "pin").length;
  const igLead = review.noInstagram
    ? "No food Instagram needed — plenty of strong kitchens hire purely off a sharp one-page CV and trial."
    : pinnedCount > 0
      ? `Pin ${pinnedCount === 1 ? "this post" : `these ${Math.min(pinnedCount, 3)}`}. They show your plates clearly and in good light.`
      : "Pin three clean, well-lit plates at the top of your grid so head chefs see your cooking straight away.";

  const igBioNote = review.noInstagram
    ? ""
    : review.instagramBio.trim()
      ? `Current bio: “${review.instagramBio.trim()}” — make sure it states your role, cooking style, and city.`
      : `Keep your bio simple: "${review.roleWanted} · ${review.location}" so kitchens immediately know where you’re based.`;

  return {
    ringLabel: deriveRingLabel(review),
    headline: `Your review, ${first}`,
    quote,
    signoff: "Katie, The Good Sort",
    cvPoints: [
      { text: defaultCvPointText("layout", layoutRating), rating: layoutRating },
      { text: defaultCvPointText("experience", expRating), rating: expRating },
      { text: defaultCvPointText("profile", profileRating), rating: profileRating },
    ],
    igLead,
    igBioNote,
    matchedJobs,
    closingHeading: "Made your changes?",
    closingBody: "Reply to my email with your new CV and I’ll take one more look.",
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
