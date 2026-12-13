import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { isAuthed } from "@/lib/auth";
import { getReview } from "@/lib/cv-reviews";
import { ReviewDesk } from "@/components/ReviewDesk";
import { stripePaymentsConfigured, syncPaidCvReviews } from "@/lib/stripe-payments";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  if (!(await isAuthed())) return { title: "Admin" };
  const { id } = await params;
  const review = await getReview(id);
  if (!review) return { title: "Review not found — Admin" };
  return { title: `${review.name} — CV review` };
}

export default async function AdminReviewDeskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await isAuthed())) {
    redirect("/admin");
  }

  const { id } = await params;
  await syncPaidCvReviews();
  const review = await getReview(id);
  if (!review) {
    notFound();
  }

  return (
    <div className="flex-1" style={{ background: "#F6E9BE", color: "#211C14" }}>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <ReviewDesk initialReview={review} paymentsKnown={stripePaymentsConfigured()} />
      </main>
    </div>
  );
}
