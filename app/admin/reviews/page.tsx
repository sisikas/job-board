import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { listReviews, RETENTION_DAYS_AFTER_SENT } from "@/lib/cv-reviews";
import { ReviewQueue } from "@/components/ReviewQueue";

export const dynamic = "force-dynamic";
export const metadata = { title: "CV reviews — Admin" };

export default async function AdminReviewsPage() {
  if (!(await isAuthed())) {
    redirect("/admin");
  }

  const reviews = await listReviews();

  return (
    <div className="flex-1" style={{ background: "#F6E9BE", color: "#211C14" }}>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="text-[22px] sm:text-2xl font-bold tracking-tight" style={{ color: "#211C14" }}>
              CV reviews
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm" style={{ color: "#8A7F68" }}>
              Private CVs and post screenshots are automatically deleted {RETENTION_DAYS_AFTER_SENT}{" "}
              days after a review is marked Sent.
            </p>
          </div>
        </div>

        <ReviewQueue reviews={reviews} renderedAtIso={new Date().toISOString()} />
      </main>
    </div>
  );
}
