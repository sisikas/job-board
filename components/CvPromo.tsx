"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { openAuth } from "@/components/AuthModal";
import {
  CV_REVIEW_OFFER_PRICE,
  CV_REVIEW_PRICE,
  cvReviewOfferDaysLeft,
} from "@/lib/cv-review-shared";
import type { CvPromoKind } from "@/lib/cv-reviews";

const HIDE_MS = 30 * 24 * 60 * 60 * 1000;
const STRIP_KEY = "tgs-cv-strip-hide-until";
const NUDGE_KEY = "tgs-cv-nudge-hide-until";

const GREEN = "#517228";
const GREEN_2 = "#63912F";
const SOFT = "#E8EFDB";
const LINE = "#CFDDB8";
const INK = "#211C14";
const BODY = "#2F2A22";
const MUTED = "#8A7F68";
const CREAM = "#FDFAF6";
const SAND = "#E4D7B4";

function hiddenUntil(key: string): boolean {
  try {
    const until = Number(window.localStorage.getItem(key) || 0);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function hideForThirtyDays(key: string) {
  try {
    window.localStorage.setItem(key, String(Date.now() + HIDE_MS));
  } catch {
    // Private browsing can block storage. Hiding for this visit is enough.
  }
}

function CvStack() {
  const sheet = "absolute h-[42px] w-8 rounded-[5px] shadow-[0_2px_7px_rgba(33,28,20,0.16)]";
  return (
    <div className="relative h-12 w-[58px] shrink-0" aria-hidden="true">
      <span
        className={`${sheet} left-0 top-1 -rotate-[8deg]`}
        style={{
          background:
            "linear-gradient(#fff 0 28%, #EDE6D6 28% 33%, #fff 33% 45%, #EDE6D6 45% 50%, #fff 50% 62%, #EDE6D6 62% 66%, #fff 66%)",
        }}
      />
      <span
        className={`${sheet} left-[13px] top-0`}
        style={{ background: "radial-gradient(circle, #E9C27A 0 30%, #9C5A2B 31% 37%, #F3EADB 38%)" }}
      />
      <span
        className={`${sheet} left-[26px] top-1 rotate-[8deg]`}
        style={{
          background: "radial-gradient(circle at 40% 45%, #4F6B2A 0 22%, #E6C77C 23% 31%, #2B2620 32%)",
        }}
      />
    </div>
  );
}

function HideButton({ onHide }: { onHide: () => void }) {
  return (
    <button
      type="button"
      onClick={onHide}
      aria-label="Hide for 30 days"
      className="absolute top-2 right-2.5 rounded-lg px-1.5 py-1 text-xl leading-none"
      style={{ color: MUTED }}
    >
      ×
    </button>
  );
}

function GreenPill({ children, onClick, href }: { children: string; onClick?: () => void; href?: string }) {
  const className =
    "inline-flex items-center rounded-full px-5 py-2.5 text-sm font-bold whitespace-nowrap text-white transition-opacity hover:opacity-90";
  const style = { background: GREEN };
  if (href) {
    return (
      <Link href={href} className={className} style={style}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className} style={style}>
      {children}
    </button>
  );
}

export function CvCheckRibbon() {
  const ribbonClass =
    "my-[30px] block border-y-[3px] border-solid border-[#e8efdb] bg-[#253513] py-[14px] text-center text-[18px] leading-[1.55] font-bold text-[#faf3e4] no-underline hover:bg-[#517228] active:bg-[#517228]";

  if (cvReviewOfferDaysLeft() > 0) {
    const percentOff = Math.round(((CV_REVIEW_PRICE - CV_REVIEW_OFFER_PRICE) / CV_REVIEW_PRICE) * 100);
    return (
      <Link
        href="/cv-review"
        className={`${ribbonClass} flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 px-3`}
      >
        <span className="cv-ribbon-star text-[#E9C27A]">★</span>
        <span className="inline-block -rotate-3 rounded-full bg-[#4082A1] px-3 py-0.5 text-sm font-extrabold tracking-[0.04em] text-white">
          {percentOff}% OFF
        </span>
        <span>CV check for chefs</span>
        <span className="relative font-semibold text-[#A9A58F]">
          <span className="sr-only">was </span>&pound;{CV_REVIEW_PRICE}
          <span
            aria-hidden="true"
            className="absolute top-[52%] -right-[3px] -left-[3px] h-[3px] -rotate-12 rounded-sm bg-[#7DB7D4]"
          />
        </span>
        <span className="text-2xl leading-none font-extrabold text-[#E9C27A]">
          <span className="sr-only">now </span>&pound;{CV_REVIEW_OFFER_PRICE}
        </span>
        <span>→</span>
        <span className="cv-ribbon-star cv-ribbon-star-3 text-[#E9C27A]">★</span>
      </Link>
    );
  }

  return (
    <Link href="/cv-review" className={ribbonClass}>
      <span className="cv-ribbon-star">★</span> NEW <span className="cv-ribbon-star cv-ribbon-star-2">★</span>
      {"\u00a0"}CV check for chefs →{"\u00a0"}
      <span className="cv-ribbon-star cv-ribbon-star-3">★</span> NEW <span className="cv-ribbon-star cv-ribbon-star-4">★</span>
    </Link>
  );
}

export function CvLoggedOutStrip() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(hiddenUntil(STRIP_KEY));
  }, []);

  if (hidden) return null;

  return (
    <div
      data-cv-strip=""
      className="relative flex scroll-mt-6 flex-col items-start gap-4 rounded-2xl py-4 pr-12 pl-5 sm:flex-row sm:items-center"
      style={{ background: SOFT, boxShadow: `inset 0 0 0 1.5px ${LINE}` }}
    >
      <CvStack />
      <div className="min-w-[220px] flex-1">
        <h3 className="text-lg font-bold" style={{ color: GREEN }}>
          Is your CV doing you justice?
        </h3>
        <p className="mt-0.5 text-sm" style={{ color: BODY }}>
          Sign up and I&rsquo;ll go through your CV and Instagram line by line.
        </p>
      </div>
      <GreenPill onClick={() => openAuth("/cv-review/start", "signup")}>Sign up free</GreenPill>
      <HideButton
        onHide={() => {
          hideForThirtyDays(STRIP_KEY);
          setHidden(true);
        }}
      />
    </div>
  );
}

function Tracker({ delivered }: { delivered: boolean }) {
  const steps = [
    { n: "1", label: "Sent", state: "done" as const },
    { n: "2", label: "Being read", state: delivered ? ("done" as const) : ("now" as const) },
    { n: "3", label: "In your inbox", state: delivered ? ("now" as const) : ("todo" as const) },
  ];

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] font-bold" style={{ color: MUTED }}>
      {steps.map((step, index) => (
        <span key={step.label} className="contents">
          {index > 0 && (
            <span
              aria-hidden="true"
              className="h-0.5 w-6"
              style={{ background: steps[index - 1].state === "done" ? GREEN_2 : SAND }}
            />
          )}
          <span className="inline-flex items-center gap-1.5" style={{ color: step.state === "todo" ? MUTED : GREEN }}>
            <b
              className="grid h-[22px] w-[22px] place-items-center rounded-full text-[11px]"
              style={
                step.state === "done"
                  ? { background: GREEN_2, color: "#fff" }
                  : step.state === "now"
                    ? { background: CREAM, color: GREEN, boxShadow: `inset 0 0 0 2.5px ${GREEN_2}` }
                    : { background: CREAM, color: MUTED, boxShadow: `inset 0 0 0 1.5px ${SAND}` }
              }
            >
              {step.state === "done" ? "✓" : step.n}
            </b>
            {step.label}
          </span>
        </span>
      ))}
    </div>
  );
}

export function CvLoggedInPromo({ kind, email }: { kind: Exclude<CvPromoKind, "quiet">; email: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (kind === "nudge") setHidden(hiddenUntil(NUDGE_KEY));
  }, [kind]);

  if (kind === "nudge" && hidden) return null;

  const startHref = email
    ? `/cv-review/start?email=${encodeURIComponent(email)}`
    : "/cv-review/start";

  return (
    <div
      className="relative mb-4 flex flex-col items-start gap-4 rounded-2xl py-4 pl-5 sm:flex-row sm:items-center"
      style={{
        background: CREAM,
        paddingRight: kind === "nudge" ? "3rem" : "1.25rem",
        color: INK,
      }}
    >
      <CvStack />
      {kind === "nudge" ? (
        <>
          <div className="min-w-[220px] flex-1">
            <h3 className="text-lg font-bold" style={{ color: GREEN }}>
              Is your CV doing you justice?
            </h3>
            <p className="mt-0.5 text-sm" style={{ color: BODY }}>
              Send it over with your Instagram and I&rsquo;ll tell you what to change before you apply.
            </p>
          </div>
          <GreenPill href={startHref}>Send my CV</GreenPill>
          <HideButton
            onHide={() => {
              hideForThirtyDays(NUDGE_KEY);
              setHidden(true);
            }}
          />
        </>
      ) : (
        <div className="min-w-[220px] flex-1">
          <h3 className="text-lg font-bold" style={{ color: GREEN }}>
            Your CV is with me
          </h3>
          <Tracker delivered={kind === "delivered"} />
          <p className="mt-1.5 text-sm" style={{ color: BODY }}>
            {kind === "delivered"
              ? "Your notes are in your inbox. Keep browsing in the meantime."
              : "Your notes will be in your inbox within 5 days. Keep browsing in the meantime."}
          </p>
        </div>
      )}
    </div>
  );
}
