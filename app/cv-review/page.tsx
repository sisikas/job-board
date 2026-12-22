import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { InstagramLink } from "@/components/InstagramLink";
import { CvReviewChoiceLink } from "@/components/CvReviewChoiceLink";
import {
  CV_REVIEW_OFFER_PRICE,
  CV_REVIEW_PRICE,
  CV_REVIEWS_THIS_MONTH,
  CV_REVIEW_OFFER_NOTE,
  CV_REVIEW_REGIONAL_PRICE_USD,
} from "@/lib/cv-review-shared";
import { cvReviewPricing } from "@/lib/cv-review-pricing";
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
  dark: "#253513",
  gold: "#E9C27A",
  red: "#B8432F",
} as const;

export default async function CvReviewLandingPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string | string[] }>;
}) {
  const signedIn = await hasSessionCookie();
  const { regional } = await cvReviewPricing((await searchParams).country);
  const price = regional ? `$${CV_REVIEW_REGIONAL_PRICE_USD}` : `£${CV_REVIEW_OFFER_PRICE}`;
  const percentOff = Math.round(((CV_REVIEW_PRICE - CV_REVIEW_OFFER_PRICE) / CV_REVIEW_PRICE) * 100);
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

          {/* Full review */}
          <section id="review-options" className="grid scroll-mt-6 justify-items-center">
            <div
              className="w-full max-w-[440px] overflow-hidden rounded-[22px]"
              style={{
                background: COLORS.panel,
                boxShadow: `0 0 0 3px ${COLORS.dark}, 0 14px 30px rgba(37, 53, 19, 0.18)`,
              }}
            >
              {!regional && (
                <div className="px-3 pt-3.5 pb-3 text-center" style={{ background: COLORS.dark }}>
                  <div
                    className="text-[44px] leading-none font-extrabold tracking-[-0.03em]"
                    style={{ color: COLORS.gold }}
                  >
                    {percentOff}% OFF
                  </div>
                  <div className="mt-1 text-[13px] font-bold tracking-[0.08em]" style={{ color: "#FAF3E4" }}>
                    <span className="mx-1.5" style={{ color: COLORS.gold }} aria-hidden="true">
                      ★
                    </span>
                    LIMITED TIME ONLY
                    <span className="mx-1.5" style={{ color: COLORS.gold }} aria-hidden="true">
                      ★
                    </span>
                  </div>
                </div>
              )}
              <div
                className="flex items-center justify-center gap-3 px-5 py-3.5"
                style={{ background: COLORS.greenSoft, borderBottom: "1.5px solid #CFDDB8" }}
              >
                <div className="flex shrink-0" aria-hidden="true">
                  {[
                    { initials: "MO", color: COLORS.green },
                    { initials: "JK", color: COLORS.blue },
                    { initials: "AS", color: "#E83E8C" },
                    { initials: "TL", color: "#9C5A2B" },
                  ].map((face, index) => (
                    <span
                      key={face.initials}
                      className="grid h-8 w-8 place-items-center rounded-full text-[10px] font-extrabold tracking-[0.02em] text-white"
                      style={{
                        background: face.color,
                        border: `2px solid ${COLORS.greenSoft}`,
                        marginLeft: index === 0 ? 0 : -6,
                      }}
                    >
                      {face.initials}
                    </span>
                  ))}
                </div>
                <p className="text-left text-[13px] leading-snug" style={{ color: COLORS.body }}>
                  <strong style={{ color: COLORS.ink }}>{CV_REVIEWS_THIS_MONTH} chefs</strong> trusted me this
                  month. Still no dinner invitations, but I&rsquo;m waiting&hellip; 😜
                </p>
              </div>
              <div className="grid justify-items-center gap-3.5 px-6 pt-[22px] pb-6 text-center">
                <span
                  className="rounded-full px-3 py-1 text-[13px] font-bold"
                  style={{ background: COLORS.greenSoft, color: COLORS.green }}
                >
                  Full CV &amp; Instagram review
                </span>
                <div className="flex items-center gap-4">
                  {!regional && (
                    <span className="relative text-[34px] font-bold" style={{ color: COLORS.muted }}>
                      <span className="sr-only">Was </span>&pound;{CV_REVIEW_PRICE}
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 -right-1.5 -left-1.5 h-1 -rotate-[14deg] rounded-sm"
                        style={{ background: COLORS.red }}
                      />
                    </span>
                  )}
                  <span
                    className="text-[76px] leading-[0.9] font-extrabold tracking-[-0.04em]"
                    style={{ color: COLORS.green }}
                  >
                    {!regional && <span className="sr-only">Now </span>}
                    {price}
                  </span>
                </div>
                <ul className="mt-1 grid gap-1.5 text-left text-sm" style={{ color: COLORS.body }}>
                  {[
                    "Line-by-line CV notes",
                    "Insight from thousands of chef CVs",
                    "How to sell your skills & experience",
                    "Fixes for length, layout & wording",
                    "Instagram & bio review (if you have one)",
                    "Jobs on the board that fit you",
                  ].map((item) => (
                    <li key={item}>
                      <span className="mr-2 font-extrabold" style={{ color: COLORS.green2 }} aria-hidden="true">
                        ✓
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
                <CvReviewChoiceLink
                  tier="full"
                  signedIn={signedIn}
                  className="block w-full rounded-full px-6 py-3.5 text-[15px] font-extrabold text-white transition-opacity hover:opacity-90"
                  style={{ background: COLORS.green }}
                >
                  Claim my {price} review &rarr;
                </CvReviewChoiceLink>
                {!regional && (
                  <span className="text-xs font-semibold" style={{ color: COLORS.muted }}>
                    {CV_REVIEW_OFFER_NOTE}
                  </span>
                )}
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
