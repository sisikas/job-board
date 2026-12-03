import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { InstagramLink } from "@/components/InstagramLink";
import { CvReviewStartForm } from "@/components/CvReviewStartForm";
import type { ReviewTier } from "@/lib/cv-review-shared";
import { getCurrentUser } from "@/lib/users";

export const metadata: Metadata = {
  title: "Start CV review — The Good Sort",
  description:
    "Send over your chef CV and Instagram handle for a personal review and matched roles from The Good Sort.",
};

export default async function CvReviewStartPage({
  searchParams,
}: {
  searchParams: Promise<{ tier?: string; email?: string; paid?: string }>;
}) {
  const { tier, email, paid } = await searchParams;
  const initialTier: ReviewTier = tier === "quick" ? "quick" : "full";
  const user = await getCurrentUser();
  const fromQuery = typeof email === "string" ? email.trim() : "";
  const initialEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromQuery) ? fromQuery : user?.email ?? "";

  return (
    <div className="flex-1 flex flex-col" style={{ background: "var(--brand-cream)", color: "#211C14" }}>
      <SiteHeader />

      <main className="flex-1">
        <div className="mx-auto max-w-2xl px-4 pt-2 pb-16 sm:px-6">
          <CvReviewStartForm
            initialTier={initialTier}
            initialEmail={initialEmail}
            initialPaid={paid === "1"}
            signedIn={Boolean(user)}
          />
        </div>
      </main>

      <footer>
        <div
          className="mx-auto max-w-3xl px-4 py-6 text-center text-xs"
          style={{ color: "var(--brand-logo-green)" }}
        >
          <div className="mb-3 flex justify-center">
            <InstagramLink
              href="https://www.instagram.com/the.goodsort/"
              venueName="The Good Sort"
              color="var(--brand-logo-green)"
            />
          </div>
          <p className="mt-3">
            <Link href="/privacy" className="underline underline-offset-2">
              Privacy policy
            </Link>
            {" · "}
            <Link href="/terms" className="underline underline-offset-2">
              Terms of service
            </Link>
          </p>
          <p className="mt-3">
            The Good Sort is run by STUBBORN PANDA LTD, a company registered in England and Wales.
          </p>
        </div>
      </footer>
    </div>
  );
}
