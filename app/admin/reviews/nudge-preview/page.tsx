import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { isAuthed } from "@/lib/auth";
import { PendingPaymentEmail } from "@/components/PendingPaymentEmail";

export const metadata: Metadata = { title: "Nudge email preview — Admin" };

/** Sample applicant only: this page reads no reviews and calls neither the database nor Stripe. */
const SAMPLE_CHEF = {
  reviewId: "preview-sample",
  name: "Sanket Rao",
  email: "sanket@example.com",
};

export default async function NudgePreviewPage() {
  if (!(await isAuthed())) {
    redirect("/admin");
  }

  return (
    <div className="flex-1" style={{ background: "#F6E9BE", color: "#211C14" }}>
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col gap-1">
          <Link href="/admin/reviews" className="text-xs font-semibold" style={{ color: "#517228" }}>
            &larr; Reviews
          </Link>
          <h1 className="text-xl font-bold">Nudge email preview</h1>
          <p className="text-sm" style={{ color: "#8A7F68" }}>
            Sample applicant, so you can compare versions A and B and try the copy buttons. Mark as sent is off here.
          </p>
        </div>
        <PendingPaymentEmail
          reviewId={SAMPLE_CHEF.reviewId}
          name={SAMPLE_CHEF.name}
          email={SAMPLE_CHEF.email}
          nudgeSentAt={null}
          preview
        />
      </main>
    </div>
  );
}
