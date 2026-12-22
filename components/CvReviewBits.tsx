import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import {
  CV_REVIEW_OFFER_PRICE,
  CV_REVIEW_PRICE,
  CV_REVIEWS_THIS_MONTH,
} from "@/lib/cv-review-shared";

const INK = "var(--brand-ink)";
const DARK = "var(--brand-dark)";
const GOLD = "var(--brand-gold)";
const SOFT = "var(--brand-green-soft)";
const PEN = "var(--brand-pen)";
const PAPER = "var(--brand-card)";

const FACES = [
  { initials: "MO", color: "#517228" },
  { initials: "JK", color: "#4082A1" },
  { initials: "AS", color: "#E83E8C" },
  { initials: "TL", color: "#9C5A2B" },
];

/** "125 chefs trusted me this month" with the initials stack. `ring` matches the background it sits on. */
export function CvProof({
  ring,
  strong,
  body,
  className = "text-sm",
}: {
  ring: string;
  strong: string;
  body: string;
  className?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex shrink-0" aria-hidden="true">
        {FACES.map((face, index) => (
          <span
            key={face.initials}
            className="grid h-[34px] w-[34px] place-items-center rounded-full text-[11px] font-extrabold text-white"
            style={{
              background: face.color,
              border: `2px solid ${ring}`,
              marginLeft: index === 0 ? 0 : -8,
            }}
          >
            {face.initials}
          </span>
        ))}
      </div>
      <p className={`text-left leading-snug ${className}`} style={{ color: body }}>
        <strong style={{ color: strong }}>{CV_REVIEWS_THIS_MONTH} chefs</strong> trusted me this month.
        Still no dinner invitations, but I&rsquo;m waiting&hellip;
      </p>
    </div>
  );
}

function Bar({ width, style }: { width: string; style?: CSSProperties }) {
  return <div className="h-2 rounded-[3px]" style={{ width, background: "var(--brand-card-border)", ...style }} />;
}

function PenNote({ children, size }: { children: ReactNode; size: string }) {
  return (
    <span className={`font-hand leading-none ${size}`} style={{ color: PEN }}>
      {children}
    </span>
  );
}

/** A CV marked up in the reviewer's handwriting. Decorative. */
export function MarkedCv({ large = false, className = "", style }: { large?: boolean; className?: string; style?: CSSProperties }) {
  const note = large ? "text-[25px]" : "text-[21px]";
  return (
    <div
      aria-hidden="true"
      className={`flex flex-col gap-2.5 rounded-xl ${large ? "px-6 pt-7 pb-5" : "px-[18px] pt-[18px] pb-3.5"} ${className}`}
      style={{ background: PAPER, ...style }}
    >
      <div className={`${large ? "h-4" : "h-3"} w-[48%] rounded-[3px]`} style={{ background: INK }} />
      <Bar width="30%" style={{ background: "var(--brand-input-border)" }} />
      <div className="mt-2 flex items-center gap-3">
        <div className={`${large ? "h-5" : "h-4"} shrink-0 basis-[58%] rounded-[3px]`} style={{ background: GOLD }} />
        <PenNote size={note}>lead with this!</PenNote>
      </div>
      <Bar width="90%" />
      <Bar width="82%" />
      <div className="mt-1.5 flex items-center gap-3">
        <div
          className="h-2 shrink-0 basis-[50%] rounded-[3px]"
          style={{
            background: "var(--brand-card-border)",
            boxShadow: `0 0 0 3px ${PAPER}, 0 0 0 4.5px ${PEN}`,
          }}
        />
        <PenNote size={note}>which section? say it</PenNote>
      </div>
      <Bar width="86%" />
      {large && (
        <>
          <Bar width="64%" />
          <div className="mt-1.5 flex items-center gap-3">
            <div className="flex shrink-0 basis-[44%] flex-col gap-2.5">
              <Bar width="100%" />
              <Bar width="80%" />
              <Bar width="90%" />
            </div>
            <PenNote size={note}>3 pages is too long. Cut these to one line each</PenNote>
          </div>
        </>
      )}
      <Bar width="72%" />
      <div className={`font-hand self-end leading-none ${large ? "text-[34px]" : "text-[26px]"}`} style={{ color: PEN }}>
        Kate x
      </div>
    </div>
  );
}

const RATINGS = [
  { label: "Opening summary", rating: "Needs work", bg: PEN, fg: "#fff" },
  { label: "Kitchen experience", rating: "Nearly there", bg: GOLD, fg: INK },
  { label: "Skills and sections worked", rating: "Ready", bg: "var(--brand-logo-green)", fg: "#fff" },
  { label: "Instagram bio", rating: "Nearly there", bg: GOLD, fg: INK },
];

/** A made-up example of the notes PDF, labelled as a sample. Decorative. */
export function NotesSample() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-3.5 rounded-[14px] p-6"
      style={{ background: "var(--brand-cream)", border: `1.5px solid ${INK}`, color: INK }}
    >
      <div className="font-ticket flex justify-between text-xs tracking-[0.06em] uppercase" style={{ color: "var(--brand-subtle)" }}>
        <span>Your CV notes</span>
        <span>Sample</span>
      </div>
      <div className="text-2xl leading-[1.15] font-bold tracking-tight">
        Strong experience, buried under a long first page
      </div>
      <div style={{ borderBottom: "1.5px dashed var(--brand-input-border)" }}>
        {RATINGS.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 py-3 text-[15px]"
            style={{ borderTop: "1.5px dashed var(--brand-input-border)" }}
          >
            <span>{row.label}</span>
            <span
              className="rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap"
              style={{ background: row.bg, color: row.fg }}
            >
              {row.rating}
            </span>
          </div>
        ))}
      </div>
      <div className="font-hand text-2xl leading-[1.15]" style={{ color: PEN }}>
        Move your sous chef role to the top. It&rsquo;s the best thing on here and it&rsquo;s on page two.
      </div>
    </div>
  );
}

export const CV_STEPS = [
  {
    title: "Send it over",
    body: "Upload your CV and add your Instagram handle if you have one. Takes two minutes.",
  },
  {
    title: "Kate reads it properly",
    body: "Layout, experience, wording, and how your food comes across on the grid.",
  },
  {
    title: "Notes land in your inbox",
    body: "A PDF with clear fixes, posts to pin, and jobs on the board that fit you. Within 4–6 days.",
  },
];

/** Dark CV review card that sits beside the job search on the homepage. */
export function CvHeroPanel() {
  return (
    <aside
      className="flex flex-col gap-5 rounded-3xl p-6 sm:p-7"
      style={{ background: DARK, color: PAPER }}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-ticket text-xs tracking-[0.08em] uppercase" style={{ color: SOFT }}>
          CV review for chefs
        </span>
        <span className="font-ticket rounded px-2 py-1 text-xs" style={{ background: GOLD, color: INK }}>
          Launch price
        </span>
      </div>
      <MarkedCv className="-rotate-[1.5deg] shadow-[0_10px_24px_rgba(0,0,0,0.3)]" />
      <h2 className="text-[26px] leading-[1.08] font-bold tracking-tight sm:text-3xl">
        Your CV, read line by line by someone who reads chef CVs all day
      </h2>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[52px] leading-none font-extrabold tracking-[-0.03em]" style={{ color: GOLD }}>
          &pound;{CV_REVIEW_OFFER_PRICE}
        </span>
        <span className="text-xl line-through" style={{ color: SOFT }}>
          <span className="sr-only">was </span>&pound;{CV_REVIEW_PRICE}
        </span>
        <span className="text-sm" style={{ color: SOFT }}>
          Notes in 4&ndash;6 days
        </span>
      </div>
      <CvProof ring={DARK} strong={PAPER} body={SOFT} />
      <Link
        href="/cv-review"
        className="rounded-xl px-5 py-4 text-center text-[17px] font-extrabold transition-opacity hover:opacity-90"
        style={{ background: GOLD, color: INK }}
      >
        Get my CV checked &rarr;
      </Link>
    </aside>
  );
}

/** Full-width dark section at the foot of the homepage. */
export function CvHowItWorks() {
  return (
    <section style={{ background: DARK, color: PAPER }}>
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 md:px-6 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <h2 className="max-w-[18ch] text-[32px] leading-[1.05] font-extrabold tracking-tight md:text-5xl">
            Good chefs get passed over for bad CVs
          </h2>
          <p className="max-w-[44ch] text-lg leading-normal" style={{ color: SOFT }}>
            The CV review fixes that. A person reads yours properly and tells you exactly what to change
            before you apply.
          </p>
        </div>
        <ol className="grid gap-[18px] md:grid-cols-3">
          {CV_STEPS.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-2 pt-4" style={{ borderTop: `1.5px solid ${GOLD}` }}>
              <span className="font-ticket text-[13px]" style={{ color: GOLD }}>
                0{index + 1}
              </span>
              <span className="text-[22px] font-bold">{step.title}</span>
              <span className="text-base leading-normal" style={{ color: SOFT }}>
                {step.body}
              </span>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3.5">
          <Link
            href="/cv-review"
            className="w-full rounded-xl px-6 py-4 text-center text-[17px] font-extrabold transition-opacity hover:opacity-90 sm:w-auto"
            style={{ background: GOLD, color: INK }}
          >
            Get my CV checked for &pound;{CV_REVIEW_OFFER_PRICE} &rarr;
          </Link>
          <span className="text-[15px]" style={{ color: SOFT }}>
            Was &pound;{CV_REVIEW_PRICE}. No Instagram? That&rsquo;s fine.
          </span>
        </div>
      </div>
    </section>
  );
}
