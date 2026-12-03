import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { InstagramLink } from "@/components/InstagramLink";
import { CvReviewChoiceLink } from "@/components/CvReviewChoiceLink";
import { hasSessionCookie } from "@/lib/users";

export const metadata: Metadata = {
  title: "CV & Instagram review — The Good Sort",
  description:
    "Get your chef CV and Instagram looked at by someone who reads chef CVs all day, with matched jobs from The Good Sort.",
};

const COLORS = {
  page: "#F6E9BE",
  panel: "#FDFAF6",
  ink: "#211C14",
  body: "#2F2A22",
  muted: "#8A7F68",
  line: "#E4D7B4",
  green: "#517228",
  green2: "#63912F",
  greenSoft: "#E8EFDB",
  blue: "#4082A1",
  blueSoft: "#E3EEF3",
  amber: "#B7791F",
  amberSoft: "#F8EBD2",
} as const;

export default async function CvReviewLandingPage() {
  const signedIn = await hasSessionCookie();
  return (
    <div
      className="flex-1 flex flex-col"
      style={{ background: "var(--brand-cream)", color: COLORS.ink }}
    >
      <SiteHeader />

      <main className="flex-1">
        <div className="mx-auto max-w-4xl px-4 pt-2 pb-16 sm:px-6 flex flex-col gap-5">
          {/* Hero */}
          <section
            className="rounded-[28px] px-6 py-10 sm:px-10 sm:py-12 text-center grid gap-3.5 justify-items-center"
            style={{
              background: COLORS.panel,
              border: `1px solid ${COLORS.line}`,
            }}
          >
            <h1
              className="text-2xl sm:text-4xl font-bold tracking-tight max-w-[24ch]"
              style={{ color: COLORS.ink }}
            >
              Get your CV looked at by someone who reads chef CVs all day
            </h1>
            <p className="max-w-[54ch] text-base" style={{ color: COLORS.muted }}>
              CV and Instagram, reviewed by a person. No Instagram? That&rsquo;s fine.
            </p>
            <div className="pt-1">
              <a
                href="#review-options"
                className="inline-flex items-center rounded-xl px-6 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
                style={{ background: COLORS.blue }}
              >
                Start my review
              </a>
            </div>
          </section>

          {/* 3 Steps */}
          <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {[
              {
                n: "1",
                title: "Send it over",
                body: "Upload your CV and add your Instagram handle if you have one.",
              },
              {
                n: "2",
                title: "I read it properly",
                body: "Layout, experience, how your food comes across on the grid.",
              },
              {
                n: "3",
                title: "Your notes land in your inbox",
                body: "A PDF with clear fixes, posts to pin, and jobs on the board that fit you.",
              },
            ].map((step) => (
              <div
                key={step.n}
                className="rounded-2xl p-5 grid gap-1.5 content-start"
                style={{
                  background: COLORS.panel,
                  border: `1px solid ${COLORS.line}`,
                }}
              >
                <div
                  className="grid h-7 w-7 place-items-center rounded-full text-sm font-extrabold"
                  style={{ background: COLORS.page, color: COLORS.green }}
                >
                  {step.n}
                </div>
                <h2 className="text-base font-bold pt-0.5" style={{ color: COLORS.ink }}>
                  {step.title}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: COLORS.body }}>
                  {step.body}
                </p>
              </div>
            ))}
          </section>

          {/* Two tiers */}
          <section id="review-options" className="grid scroll-mt-6 grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* Quick look */}
            <div
              className="rounded-2xl p-6 grid gap-3 content-start"
              style={{
                background: COLORS.panel,
                border: `1px solid ${COLORS.line}`,
              }}
            >
              <span
                className="inline-flex w-max items-center rounded-full px-2.5 py-1 text-xs font-bold"
                style={{ background: COLORS.blueSoft, color: COLORS.blue }}
              >
                Quick look
              </span>
              <div
                className="text-3xl font-extrabold tracking-tight"
                style={{ color: COLORS.ink }}
              >
                Free
              </div>
              <ul
                className="list-disc pl-4 space-y-1 text-sm marker:text-[#63912F]"
                style={{ color: COLORS.body }}
              >
                <li>Top 3 fixes for your CV</li>
                <li>One line on your Instagram</li>
                <li>Back within a week</li>
              </ul>
              <div className="pt-1">
                <CvReviewChoiceLink
                  tier="quick"
                  signedIn={signedIn}
                  className="inline-flex items-center rounded-full px-5 py-2.5 text-sm font-bold transition-opacity hover:opacity-90"
                  style={{
                    background: COLORS.panel,
                    color: COLORS.green,
                    boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
                  }}
                >
                  Choose quick look
                </CvReviewChoiceLink>
              </div>
            </div>

            {/* Full review */}
            <div
              className="rounded-2xl p-6 grid gap-3 content-start"
              style={{
                background: COLORS.panel,
                boxShadow: `inset 0 0 0 2px ${COLORS.green2}`,
              }}
            >
              <span
                className="inline-flex w-max items-center rounded-full px-2.5 py-1 text-xs font-bold"
                style={{ background: COLORS.greenSoft, color: COLORS.green }}
              >
                Full review
              </span>
              <div
                className="flex items-baseline gap-1.5 text-3xl font-extrabold tracking-tight"
                style={{ color: COLORS.ink }}
              >
                <span>&pound;25</span>
                <small className="text-[13px] font-semibold" style={{ color: COLORS.muted }}>
                  one-off
                </small>
              </div>
              <ul
                className="list-disc pl-4 space-y-1 text-sm marker:text-[#63912F]"
                style={{ color: COLORS.body }}
              >
                <li>Line-by-line CV notes</li>
                <li>Instagram grid + bio review</li>
                <li>3 posts to pin, posts to archive</li>
                <li>Matched jobs from the board</li>
                <li>One free re-check after edits</li>
              </ul>
              <div className="pt-1">
                <CvReviewChoiceLink
                  tier="full"
                  signedIn={signedIn}
                  className="inline-flex items-center rounded-full px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
                  style={{ background: COLORS.green }}
                >
                  Choose full review
                </CvReviewChoiceLink>
              </div>
            </div>
          </section>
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
