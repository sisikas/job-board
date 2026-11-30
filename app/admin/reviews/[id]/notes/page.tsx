import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isAuthed } from "@/lib/auth";
import { getReview, matchJobsForReview, type NotesMatchedJob } from "@/lib/cv-reviews";
import { getAllJobs } from "@/lib/jobs";
import { ReviewNotesSheet } from "@/components/ReviewNotesSheet";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  if (!(await isAuthed())) return { title: "Admin" };
  const { id } = await params;
  const review = await getReview(id);
  if (!review) return { title: "Notes not found — Admin" };
  return { title: `${review.name} — Chef notes & PDF` };
}

export default async function AdminReviewNotesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await isAuthed())) {
    redirect("/admin");
  }

  const { id } = await params;
  const review = await getReview(id);
  if (!review) {
    notFound();
  }

  const [defaultMatchedJobs, allJobs] = await Promise.all([
    matchJobsForReview(review.roleWanted, review.location, 3),
    getAllJobs(),
  ]);

  const availableOpenJobs: NotesMatchedJob[] = allJobs
    .filter((job) => job.status === "open")
    .map((job) => ({
      id: job.id,
      role: job.role,
      venue: job.venue,
      location: [job.city, job.country].filter(Boolean).join(", "),
      url: `https://thegoodsort.vercel.app/jobs/${job.id}`,
    }));

  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date());

  return (
    <div className="flex-1" style={{ background: "#F6E9BE", color: "#211C14" }}>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <ReviewNotesSheet
          initialReview={review}
          defaultMatchedJobs={defaultMatchedJobs}
          availableOpenJobs={availableOpenJobs}
          dateLabel={dateLabel}
        />
      </main>
    </div>
  );
}
