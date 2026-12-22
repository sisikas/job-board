import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/users";
import { visitorCountry } from "@/lib/cv-review-pricing";
import {
  allowedCvFile,
  archiveReview,
  cleanInstagramHandle,
  createReview,
  CV_MAX_BYTES,
  isCvReviewRegionalCountry,
  isValidEmail,
  parseReviewTier,
} from "@/lib/cv-reviews";

const MAX_NAME = 150;
const MAX_EMAIL = 200;
const MAX_ROLE = 120;
const MAX_LOCATION = 200;
const MAX_HANDLE = 60;
const MAX_QUESTION = 3000;

function textField(form: FormData, key: string): string {
  const val = form.get(key);
  return typeof val === "string" ? val.trim() : "";
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Check the form and try again." }, { status: 400 });
  }

  // Honeypot spam trap: silently succeed without saving if filled by a bot.
  const honeypot = textField(form, "website_url");
  if (honeypot.length > 0) {
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const name = textField(form, "name");
  const email = textField(form, "email");
  const roleWanted = textField(form, "roleWanted");
  const location = textField(form, "location");
  const rawHandle = textField(form, "instagramHandle");
  const noInstagramRaw = textField(form, "noInstagram");
  const noInstagram = noInstagramRaw === "1" || noInstagramRaw === "true";
  const tier = parseReviewTier(textField(form, "tier")) ?? "full";
  const question = textField(form, "question");

  if (!name || name.length > MAX_NAME) {
    return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  }
  if (!email || email.length > MAX_EMAIL || !isValidEmail(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }
  if (!roleWanted || roleWanted.length > MAX_ROLE) {
    return NextResponse.json(
      { error: "Choose the role you’re going for next." },
      { status: 400 }
    );
  }
  if (!location || location.length > MAX_LOCATION) {
    return NextResponse.json(
      { error: "Let us know where you want to work." },
      { status: 400 }
    );
  }

  const instagramHandle = noInstagram ? "" : cleanInstagramHandle(rawHandle);
  if (!noInstagram && (!instagramHandle || instagramHandle.length > MAX_HANDLE)) {
    return NextResponse.json(
      {
        error:
          "Add your Instagram handle, or tick “I don’t have a food Instagram”.",
      },
      { status: 400 }
    );
  }

  if (question.length > MAX_QUESTION) {
    return NextResponse.json(
      { error: "Your question is a little too long — keep it under 3,000 characters." },
      { status: 400 }
    );
  }

  const cvFile = form.get("cv");
  if (!(cvFile instanceof File) || cvFile.size <= 0) {
    return NextResponse.json({ error: "Please attach your CV." }, { status: 400 });
  }
  if (cvFile.size > CV_MAX_BYTES) {
    return NextResponse.json(
      { error: "Your CV file is over 4 MB — export a smaller PDF and try again." },
      { status: 400 }
    );
  }
  if (!allowedCvFile(cvFile.type, cvFile.name)) {
    return NextResponse.json(
      { error: "Please upload a PDF or Word (.doc / .docx) file." },
      { status: 400 }
    );
  }

  try {
    const cvBytes = Buffer.from(await cvFile.arrayBuffer());
    const user = await getCurrentUser();
    const review = await createReview({
      name,
      email,
      roleWanted,
      location,
      instagramHandle,
      noInstagram,
      tier,
      question,
      cvFilename: cvFile.name || "cv.pdf",
      cvMime: cvFile.type,
      cvBytes,
      userId: user?.id ?? null,
    });
    // Unpaid regional reviews wait in the Archive; recording the payment brings them back.
    if (tier === "full" && isCvReviewRegionalCountry(await visitorCountry())) {
      await archiveReview(review.id).catch((err) => console.error("Failed to archive regional CV review", err));
    }
    return NextResponse.json({ ok: true, id: review.id }, { status: 201 });
  } catch (err) {
    console.error("Failed to create CV review request", err);
    return NextResponse.json(
      { error: "Something went wrong saving your request. Please try again." },
      { status: 500 }
    );
  }
}
