"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const SEEN_KEY = "tgs-cv";
const DELAY_MS = 15000;

export function FirstVisitCvPrompt() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SEEN_KEY) === "1") return;
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      if (window.location.pathname.startsWith("/admin")) return;
      if (window.location.pathname.startsWith("/cv-review")) return;
      if (document.querySelector("[role='dialog']")) return;
      try {
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        // Private browsing can block storage. Showing it this once is enough.
      }
      setOpen(true);
    }, DELAY_MS);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(33, 28, 20, 0.5)" }}
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-prompt-title"
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border-2 border-dashed p-5 text-center shadow-xl"
        style={{ borderColor: "var(--brand-logo-green)", background: "var(--brand-card)" }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute top-3 right-3 text-xl leading-none"
          style={{ color: "var(--brand-muted)" }}
        >
          &times;
        </button>
        <h2 id="cv-prompt-title" className="text-lg font-bold leading-snug" style={{ color: "var(--brand-logo-green)" }}>
          <span className="cv-ribbon-star">★</span> Free CV check <span className="cv-ribbon-star cv-ribbon-star-2">★</span>
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--brand-muted)" }}>
          Get your CV looked at by someone who reads chef CVs all day.
        </p>
        <div className="mt-4">
          <Link
            href="/cv-review"
            onClick={() => setOpen(false)}
            className="inline-flex rounded-full px-5 py-2 text-sm font-bold text-white"
            style={{ background: "var(--brand-logo-green)" }}
          >
            Start my review
          </Link>
        </div>
      </div>
    </div>
  );
}
