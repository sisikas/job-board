import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import {
  allowedReviewImageType,
  getReview,
  MAX_REVIEW_SCREENSHOTS,
  REVIEW_IMAGE_MAX_BYTES,
  updateReview,
  upsertReviewImage,
} from "@/lib/cv-reviews";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const review = await getReview(id);
  if (!review) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  const slotRaw = form?.get("slot");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose an image." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > REVIEW_IMAGE_MAX_BYTES) {
    return NextResponse.json({ error: "Image must be under 3 MB." }, { status: 400 });
  }

  const type = (file.type || "image/jpeg").toLowerCase();
  if (!allowedReviewImageType(type)) {
    return NextResponse.json({ error: "Use a JPG, PNG, WebP, or GIF." }, { status: 400 });
  }

  let slot: number;
  if (typeof slotRaw === "string" && slotRaw.trim() !== "") {
    slot = Number(slotRaw);
  } else {
    const taken = new Set(review.images.map((img) => img.slot));
    slot = -1;
    for (let i = 0; i < MAX_REVIEW_SCREENSHOTS; i += 1) {
      if (!taken.has(i)) {
        slot = i;
        break;
      }
    }
  }

  if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_REVIEW_SCREENSHOTS) {
    return NextResponse.json({ error: "All 9 screenshot slots are full." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const image = await upsertReviewImage(id, slot, bytes, type);
  if (!image) {
    return NextResponse.json({ error: "Could not save screenshot." }, { status: 400 });
  }

  // Move from 'new' to 'in_review' automatically when work starts.
  if (review.status === "new") {
    await updateReview(id, { status: "in_review" });
  }

  return NextResponse.json({ image });
}
