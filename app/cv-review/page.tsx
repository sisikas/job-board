import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { InstagramLink } from "@/components/InstagramLink";
import { CvReviewChoiceLink } from "@/components/CvReviewChoiceLink";
import { CV_STEPS, CvProof, MarkedCv, NotesSample } from "@/components/CvReviewBits";
import {
  CV_REVIEW_OFFER_PRICE,
  CV_REVIEW_PRICE,
  RETENTION_DAYS_AFTER_SENT,
} from "@/lib/cv-review-shared";
import { hasSessionCookie } from "@/lib/users";

export const metadata: Metadata = {
  title: "CV & Instagram review — The Good Sort",
  description:
    "Get your chef CV and Instagram looked at by someone who reads chef CVs all day, with matched jobs from The Good Sort.",
};

const INK = "var(--brand-ink)";
const BODY = "var(--brand-body)";
const GREEN = "var(--brand-logo-green)";
const PAPER = "var(--brand-card)";

const WHAT_YOU_GET = [
  {
    title: "Line-by-line CV notes",
    body: "Every section marked ready, nearly there or needs work, with the fix.",
  },
  {
    title: "How to sell your experience",
    body: "What to lead with, drawn from thousands of chef CVs.",
  },
  {
    title: "Length, layout and wording",
    body: "Specific cuts and rewrites, not general advice.",
  },
  {
    title: "Instagram and bio review",
    body: "Which posts to pin, which to archive, and a bio that reads like a chef\u2019s.",
  },
  {
    title: "Jobs that fit you",
    body: "Roles on the board matched to where you want to go next.",
  },
  {
    title: "A PDF you keep",
    body: "Everything in one document, sent to your email.",
  },
];

const QUESTIONS = [
  {
    q: "I don\u2019t have a food Instagram. Is it still worth it?",
    a: "Yes. Tick the box on the form and the whole review goes on your CV.",
  },
  {
    q: "How long does it take?",
    a: "Your notes arrive by email within 4\u20136 days of payment.",
  },
  {
    q: "Is it a template or software?",
    a: "Neither. Kate reads your CV herself and writes the notes for you.",
  },
  {
    q: "What happens to my CV afterwards?",
    a: `It\u2019s deleted ${RETENTION_DAYS_AFTER_SENT} days after your notes are sent.`,
  },
];

const sectionTitle = "text-[30px] leading-[1.05] font-extrabold tracking-tight md:text-[44px]";

export default async function CvReviewLandingPage() {
  const signedIn = await hasSessionCookie();
  const price = CV_REVIEW_OFFER_PRICE;
  return (
    <div className="flex-1 flex flex-col" style={{ background: "var(--brand-cream)", color: INK }}>
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto flex max-w-6xl flex-col gap-10 px-4 pt-2 pb-12 md:px-6 md:pb-16 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <p className="font-ticket text-xs tracking-[0.08em] uppercase sm:text-[13px]" style={{ color: GREEN }}>
              CV and Instagram review for chefs
            </p>
            <h1 className="text-[40px] leading-none font-extrabold tracking-[-0.03em] md:text-6xl xl:text-[68px]">
              Get your CV read by someone who reads chef CVs all day
            </h1>
            <p className="max-w-[48ch] text-lg leading-normal md:text-[19px]" style={{ color: BODY }}>
              Kate goes through your CV line by line and sends back a PDF of clear fixes, so the next kitchen
              you apply to actually replies. No Instagram? That&rsquo;s fine.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
              <CvReviewChoiceLink
                tier="full"
                signedIn={signedIn}
                className="tgs-hard-shadow w-full rounded-xl px-7 py-[18px] text-center text-lg font-extrabold text-white transition-opacity hover:opacity-90 sm:w-auto"
                style={{ background: GREEN }}
              >
                Get my CV checked for &pound;{price} &rarr;
              </CvReviewChoiceLink>
              <div className="flex items-baseline gap-2.5">
                <span className="text-lg line-through" style={{ color: "var(--brand-subtle)" }}>
                  <span className="sr-only">Was </span>&pound;{CV_REVIEW_PRICE}
                </span>
                <span className="font-ticket rounded px-2 py-1 text-[13px]" style={{ background: "var(--brand-gold)" }}>
                  Launch price
                </span>
              </div>
            </div>
            <CvProof ring="var(--brand-cream)" strong={INK} body={BODY} className="text-[15px] sm:text-base" />
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold" style={{ color: BODY }}>
              {["Notes in 4\u20136 days", "Read by a person, not software", "One payment, no subscription"].map((item) => (
                <li key={item}>
                  <span aria-hidden="true" style={{ color: GREEN }}>
                    ✓{" "}
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex shrink-0 justify-center lg:w-[440px]">
            <MarkedCv
              large
              className="w-full max-w-[440px] rotate-[1.5deg]"
              style={{ border: `1.5px solid ${INK}`, boxShadow: "8px 8px 0 var(--brand-dark)" }}
            />
          </div>
        </section>

        {/* What you get */}
        <section style={{ background: PAPER, borderTop: `1.5px solid ${INK}`, borderBottom: `1.5px solid ${INK}` }}>
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 md:px-6 md:py-16 lg:flex-row lg:items-start lg:gap-12">
            <div className="flex min-w-0 flex-1 flex-col gap-6">
              <h2 className={sectionTitle}>What lands in your inbox</h2>
              <ul className="grid gap-x-7 gap-y-5 sm:grid-cols-2">
                {WHAT_YOU_GET.map((item) => (
                  <li key={item.title} className="flex flex-col gap-1">
                    <span className="text-lg font-bold">{item.title}</span>
                    <span className="text-[15px] leading-normal" style={{ color: BODY }}>
                      {item.body}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="shrink-0 lg:w-[400px]">
              <NotesSample />
            </div>
          </div>
        </section>

        {/* Steps */}
        <section className="mx-auto flex max-w-6xl flex-col gap-7 px-4 py-12 md:px-6 md:py-16">
          <h2 className={sectionTitle}>Three steps, about two minutes of your time</h2>
          <ol className="grid gap-[18px] md:grid-cols-3">
            {CV_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-2 rounded-[14px] p-[22px]"
                style={{ background: PAPER, border: `1.5px solid ${INK}` }}
              >
                <span className="font-ticket text-[13px]" style={{ color: GREEN }}>
                  0{index + 1}
                </span>
                <span className="text-[22px] font-bold">{step.title}</span>
                <span className="text-base leading-normal" style={{ color: BODY }}>
                  {step.body}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* Questions */}
        <section className="mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-12 md:px-6 md:pb-16 lg:flex-row lg:gap-10">
          <h2 className={`${sectionTitle} lg:w-[300px] lg:shrink-0`}>Questions chefs ask first</h2>
          <dl className="min-w-0 flex-1" style={{ borderBottom: `1.5px solid ${INK}` }}>
            {QUESTIONS.map((item) => (
              <div key={item.q} className="flex flex-col gap-1.5 py-[18px]" style={{ borderTop: `1.5px solid ${INK}` }}>
                <dt className="text-[19px] font-bold">{item.q}</dt>
                <dd className="text-base leading-normal" style={{ color: BODY }}>
                  {item.a}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Closing call to action */}
        <section id="review-options" style={{ background: "var(--brand-gold)", borderTop: `1.5px solid ${INK}` }}>
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-11 md:px-6 md:py-14 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="text-[32px] leading-[1.02] font-extrabold tracking-tight md:text-[52px]">
                Send a CV that gets a reply
              </h2>
              <p className="text-lg" style={{ color: BODY }}>
                Full CV and Instagram review. One payment of &pound;{price}, down from &pound;{CV_REVIEW_PRICE}{" "}
                while it&rsquo;s new.
              </p>
              <CvProof ring="var(--brand-gold)" strong={INK} body={BODY} className="text-[15px]" />
            </div>
            <CvReviewChoiceLink
              tier="full"
              signedIn={signedIn}
              className="shrink-0 rounded-xl px-7 py-[18px] text-center text-lg font-extrabold whitespace-nowrap transition-opacity hover:opacity-90"
              style={{ background: INK, color: PAPER }}
            >
              Get my CV checked for &pound;{price} &rarr;
            </CvReviewChoiceLink>
          </div>
        </section>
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
