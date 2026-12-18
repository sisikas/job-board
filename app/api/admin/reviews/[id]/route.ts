import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import {
  archiveReview,
  parseBioRating,
  parseRating,
  parseReviewStatus,
  RUBRIC_LABELS,
  resolveClosing,
  setReviewNudgeSent,
  updateReview,
  type BioRatingValue,
  type NotesCvPoint,
  type NotesMatchedJob,
  type RatingValue,
  type ReviewNotesDoc,
  type UpdateReviewPatch,
} from "@/lib/cv-reviews";

const MAX_NOTE = 20_000;
const MAX_BIO = 1_000;

function sanitizeNotesDoc(raw: unknown): ReviewNotesDoc | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const doc = raw as Record<string, unknown>;
  if (typeof doc.headline !== "string" || !Array.isArray(doc.cvPoints)) return undefined;

  const cvPoints: NotesCvPoint[] = doc.cvPoints
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .slice(0, 10)
    .map((item) => {
      const text = typeof item.text === "string" ? item.text.slice(0, 500) : "";
      const rating =
        text === RUBRIC_LABELS.ratingBio
          ? parseBioRating(item.rating) ?? "nearly"
          : parseRating(item.rating) ?? "nearly";
      return { text, rating };
    });

  const matchedJobs: NotesMatchedJob[] = Array.isArray(doc.matchedJobs)
    ? doc.matchedJobs
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .slice(0, 6)
        .map((item) => ({
          id: typeof item.id === "string" ? item.id.slice(0, 100) : "",
          role: typeof item.role === "string" ? item.role.slice(0, 200) : "",
          venue: typeof item.venue === "string" ? item.venue.slice(0, 200) : "",
          location: typeof item.location === "string" ? item.location.slice(0, 200) : "",
          url: typeof item.url === "string" ? item.url.slice(0, 500) : "",
        }))
    : [];

  return {
    ringLabel: typeof doc.ringLabel === "string" ? doc.ringLabel.slice(0, 60) : "Nearly\nthere",
    headline: doc.headline.slice(0, 200),
    quote: typeof doc.quote === "string" ? doc.quote.slice(0, 20000) : "",
    cvPoints,
    igLead: typeof doc.igLead === "string" ? doc.igLead.slice(0, 4000) : "",
    igBioNote: typeof doc.igBioNote === "string" ? doc.igBioNote.slice(0, 4000) : "",
    matchedJobs,
    ...(() => {
      const closing = resolveClosing({
        heading: doc.closingHeading,
        body: doc.closingBody,
        ctaLabel: doc.closingCtaLabel,
        ctaUrl: doc.closingCtaUrl,
      });
      return {
        closingHeading: closing.closingHeading.slice(0, 200),
        closingBody: closing.closingBody.slice(0, 1000),
        closingCtaLabel: closing.closingCtaLabel.slice(0, 80),
        closingCtaUrl: closing.closingCtaUrl.slice(0, 500),
      };
    })(),
  };
}

function parseNullableRating(
  body: Record<string, unknown>,
  key: string
): { valid: boolean; value?: RatingValue | null };
function parseNullableRating(
  body: Record<string, unknown>,
  key: string,
  allowNotApplicable: true
): { valid: boolean; value?: BioRatingValue | null };
function parseNullableRating(
  body: Record<string, unknown>,
  key: string,
  allowNotApplicable = false
): { valid: boolean; value?: BioRatingValue | null } {
  if (!(key in body)) return { valid: true };
  const val = body[key];
  if (val === null || val === "") return { valid: true, value: null };
  const parsed = allowNotApplicable ? parseBioRating(val) : parseRating(val);
  if (!parsed) return { valid: false };
  return { valid: true, value: parsed };
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if ("nudgeSent" in body) {
    if (typeof body.nudgeSent !== "boolean") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const marked = await setReviewNudgeSent(id, body.nudgeSent);
    if (!marked) return NextResponse.json({ error: "Not found." }, { status: 404 });
    return NextResponse.json({ review: marked });
  }

  const patch: UpdateReviewPatch = {};

  if ("status" in body) {
    const status = parseReviewStatus(body.status);
    if (!status) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    patch.status = status;
  }

  const rLayout = parseNullableRating(body, "ratingCvLayout");
  const rExp = parseNullableRating(body, "ratingExperience");
  const rProf = parseNullableRating(body, "ratingProfile");
  const rPhoto = parseNullableRating(body, "ratingPhotography");
  const rBio = parseNullableRating(body, "ratingBio", true);
  if (!rLayout.valid || !rExp.valid || !rProf.valid || !rPhoto.valid || !rBio.valid) {
    return NextResponse.json({ error: "Invalid rating value." }, { status: 400 });
  }
  if (rLayout.value !== undefined) patch.ratingCvLayout = rLayout.value;
  if (rExp.value !== undefined) patch.ratingExperience = rExp.value;
  if (rProf.value !== undefined) patch.ratingProfile = rProf.value;
  if (rPhoto.value !== undefined) patch.ratingPhotography = rPhoto.value;
  if (rBio.value !== undefined) patch.ratingBio = rBio.value;

  if ("instagramBio" in body) {
    if (typeof body.instagramBio !== "string" || body.instagramBio.length > MAX_BIO) {
      return NextResponse.json({ error: "Bio is too long." }, { status: 400 });
    }
    patch.instagramBio = body.instagramBio;
  }

  if ("reviewerNote" in body) {
    if (typeof body.reviewerNote !== "string" || body.reviewerNote.length > MAX_NOTE) {
      return NextResponse.json({ error: "Note is too long." }, { status: 400 });
    }
    patch.reviewerNote = body.reviewerNote;
  }

  if ("notesDoc" in body) {
    const notesDoc = sanitizeNotesDoc(body.notesDoc);
    if (notesDoc === undefined) {
      return NextResponse.json({ error: "Invalid notes document." }, { status: 400 });
    }
    patch.notesDoc = notesDoc;
  }

  const review = await updateReview(id, patch);
  if (!review) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  return NextResponse.json({ review });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const ok = await archiveReview(id);
  if (!ok) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ ok: true, archived: true });
}
