import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import {
  buildDefaultNotesDoc,
  getPinnedReviewImagesWithBytes,
  getReview,
  matchJobsForReview,
  pdfFilenameForChef,
} from "@/lib/cv-reviews";
import { renderChefReviewPdf } from "@/lib/cv-review-pdf";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const review = await getReview(id);
  if (!review) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const matchedJobs = review.notesDoc
    ? review.notesDoc.matchedJobs
    : await matchJobsForReview(review.roleWanted, review.location, 3);
  const doc = review.notesDoc ?? buildDefaultNotesDoc(review, matchedJobs);
  const pinnedImages = await getPinnedReviewImagesWithBytes(id, 3);

  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date());

  const pdfBuffer = await renderChefReviewPdf({
    doc,
    dateLabel,
    pinnedImages,
  });

  const filename = pdfFilenameForChef(review.name);

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
