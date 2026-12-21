"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions/auth";
import { openAuth } from "@/components/AuthModal";
import { CurrencyFlag } from "@/components/KitchenPrices";
import { CV_REVIEW_OFFER_PRICE } from "@/lib/cv-review-shared";

function isForKitchens(pathname: string) {
  return pathname === "/for-kitchens" || pathname.startsWith("/for-kitchens/");
}

const DARK_PILL = { background: "var(--brand-dark)", color: "var(--brand-card)" };

function DesktopNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const link = "py-3 text-[15px] font-semibold";
  const pill = "rounded-full px-5 py-3 text-[15px] font-semibold transition-opacity hover:opacity-90";
  const current = "underline decoration-2 underline-offset-[6px]";

  if (isForKitchens(pathname)) {
    return (
      <div className="flex items-center gap-4">
        <Link href="/" className={pill} style={DARK_PILL}>
          Find a job
        </Link>
        <CurrencyFlag menuAlign="right" />
      </div>
    );
  }

  const onCvReview = pathname === "/cv-review" || pathname.startsWith("/cv-review/");

  return (
    <nav
      aria-label="Main"
      className="flex flex-wrap items-center justify-end gap-x-[22px] gap-y-2"
      style={{ color: "var(--brand-ink)" }}
    >
      <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={link}>
        Jobs
      </Link>
      <Link
        href="/cv-review"
        aria-current={onCvReview ? "page" : undefined}
        className={`${link} inline-flex items-center gap-2 ${onCvReview ? current : ""}`}
      >
        CV review
        <span
          className="font-ticket rounded px-1.5 py-0.5 text-xs font-medium no-underline"
          style={{ background: "var(--brand-gold)", color: "var(--brand-ink)" }}
        >
          &pound;{CV_REVIEW_OFFER_PRICE}
        </span>
      </Link>
      <Link href="/for-kitchens" className={link}>
        Hiring?
      </Link>
      {signedIn ? (
        <form action={logout}>
          <button type="submit" className={pill} style={DARK_PILL}>
            Log out
          </button>
        </form>
      ) : (
        <>
          <button type="button" onClick={() => openAuth("/", "login")} className={link}>
            Log in
          </button>
          <button type="button" onClick={() => openAuth("/", "signup")} className={pill} style={DARK_PILL}>
            Sign up free
          </button>
        </>
      )}
    </nav>
  );
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {open ? (
        <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
    </svg>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9 6l6 6-6 6" stroke="#a89880" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MobileNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const forKitchens = isForKitchens(pathname);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const row = "flex w-full items-center justify-between py-4 text-left text-[17px] font-semibold";

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="md:hidden">
      <div className="relative mx-auto flex h-[88px] max-w-3xl items-center px-4">
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-full"
          style={
            open
              ? { background: "var(--brand-logo-green)", color: "#fff" }
              : { background: "var(--brand-dark)", color: "#fff" }
          }
          aria-expanded={open}
          aria-controls="phone-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <MenuIcon open={open} />
        </button>
        <Link href="/" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="The Good Sort" className="h-auto w-[76px]" />
        </Link>
        {forKitchens && (
          <div className="ml-auto">
            <CurrencyFlag menuAlign="right" />
          </div>
        )}
      </div>
      {open && (
        <div id="phone-menu" className="px-4 pb-4">
          <div className="rounded-[28px] px-5 pt-2 pb-4" style={{ background: "#FCFAF4" }}>
            {forKitchens ? (
              <Link href="/" className={row} style={{ color: "#231F17" }} onClick={close}>
                Find a job
                <Chevron />
              </Link>
            ) : signedIn ? (
              <form action={logout}>
                <button type="submit" className={row} style={{ color: "#231F17" }}>
                  Log out
                  <Chevron />
                </button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  className={row}
                  style={{ color: "#231F17" }}
                  onClick={() => {
                    close();
                    openAuth("/", "signup");
                  }}
                >
                  Free Sign up
                  <Chevron />
                </button>
                <button
                  type="button"
                  className={row}
                  style={{ color: "#231F17" }}
                  onClick={() => {
                    close();
                    openAuth("/", "login");
                  }}
                >
                  Log in
                  <Chevron />
                </button>
              </>
            )}
            {!forKitchens && (
              <>
                <Link href="/" className={row} style={{ color: "#231F17" }} onClick={close}>
                  Browse jobs
                  <Chevron />
                </Link>
                <Link href="/cv-review" className={row} style={{ color: "#231F17" }} onClick={close}>
                  <span className="inline-flex items-center gap-2">
                    CV review
                    <span
                      className="font-ticket rounded px-1.5 py-0.5 text-xs font-medium"
                      style={{ background: "var(--brand-gold)", color: "var(--brand-ink)" }}
                    >
                      &pound;{CV_REVIEW_OFFER_PRICE}
                    </span>
                  </span>
                  <Chevron />
                </Link>
              </>
            )}
            <div className="my-2 h-px" style={{ background: "#eadfc4" }} />
            <div className="rounded-3xl px-5 pt-5 pb-4" style={{ background: "#4E6B1F" }}>
              <Link href="/for-kitchens" className="block text-[28px] leading-tight font-bold text-white" onClick={close}>
                Hiring?
              </Link>
              <Link
                href={forKitchens ? "/post-a-job" : "/for-kitchens"}
                className="mt-4 block rounded-full py-3 text-center text-[16px] font-bold"
                style={{ background: "#F6E8BB", color: "#2E3F12" }}
                onClick={close}
              >
                Post a job
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SiteNav({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="relative z-20">
      <MobileNav signedIn={signedIn} />

      <div className="hidden md:flex max-w-6xl mx-auto px-6 py-5 items-center justify-between gap-6">
        <Link href="/" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="The Good Sort" className="h-16 w-auto" />
        </Link>
        <DesktopNav signedIn={signedIn} />
      </div>
    </header>
  );
}
