import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { getReviewCv } from "@/lib/cv-reviews";

function safeFilename(name: string): string {
  return name.replace(/["\\\r\n]+/g, "_").slice(0, 180) || "cv.pdf";
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthed())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  const cv = await getReviewCv(id);
  if (!cv) {
    return NextResponse.json({ error: "CV not found." }, { status: 404 });
  }

  const forceDownload = req.nextUrl.searchParams.get("download") === "1";
  const disposition =
    !forceDownload && cv.mime === "application/pdf" ? "inline" : "attachment";
  const filename = safeFilename(cv.filename);

  return new NextResponse(new Uint8Array(cv.bytes), {
    headers: {
      "Content-Type": cv.mime,
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
