import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import { ARCHIVE_RETENTION_DAYS, listArchivedReviews } from "@/lib/cv-reviews";
import { ReviewArchive } from "@/components/ReviewArchive";
import { ReviewsSectionNav } from "@/components/ReviewsSectionNav";
import { stripePaymentsConfigured, syncPaidCvReviews } from "@/lib/stripe-payments";

export const dynamic = "force-dynamic";
export const metadata = { title: "CV review archive — Admin" };

export default async function AdminReviewsArchivePage() {
  if (!(await isAuthed())) {
    redirect("/admin");
  }

  await syncPaidCvReviews();
  const paymentsKnown = stripePaymentsConfigured();
  const reviews = await listArchivedReviews();

  return (
    <div className="flex-1" style={{ background: "#F6E9BE", color: "#211C14" }}>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5">
          <h1 className="text-[22px] sm:text-2xl font-bold tracking-tight" style={{ color: "#211C14" }}>
            CV reviews
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: "#8A7F68" }}>
            Deleted reviews stay here for {ARCHIVE_RETENTION_DAYS} days, then they are removed.
          </p>
        </div>

        <ReviewsSectionNav current="archive" archiveCount={reviews.length} />
        <ReviewArchive
          reviews={reviews}
          renderedAtIso={new Date().toISOString()}
          paymentsKnown={paymentsKnown}
        />
      </main>
    </div>
  );
}
