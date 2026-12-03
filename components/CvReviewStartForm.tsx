"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Confetti } from "@/components/PostJobThanks";
import { trackCvReviewClick, trackCvReviewSubmit, trackCvReviewView } from "@/lib/google-analytics";
import {
  cleanInstagramHandle,
  CV_MAX_BYTES,
  RETENTION_DAYS_AFTER_SENT,
  ROLE_CHIPS,
  type ReviewTier,
} from "@/lib/cv-review-shared";

const STRIPE_CV_REVIEW_URL = "https://buy.stripe.com/3cI7sE4hHfSh6Ha9983wQ01";

const COLORS = {
  page: "#F6E9BE",
  panel: "#FDFAF6",
  ink: "#211C14",
  body: "#2F2A22",
  muted: "#8A7F68",
  faint: "#C4B89A",
  line: "#E4D7B4",
  green: "#517228",
  green2: "#63912F",
  greenSoft: "#E8EFDB",
  blue: "#4082A1",
  red: "#A6452F",
  redSoft: "#F5E1DA",
} as const;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function CvReviewStartForm({
  initialTier = "full",
  initialEmail = "",
  initialPaid = false,
  signedIn = false,
}: {
  initialTier?: ReviewTier;
  initialEmail?: string;
  initialPaid?: boolean;
  signedIn?: boolean;
}) {
  const [name, setName] = useState("");
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [igRaw, setIgRaw] = useState("");
  const [noInstagram, setNoInstagram] = useState(false);
  const [roleWanted, setRoleWanted] = useState<string>("Sous Chef");
  const [location, setLocation] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [question, setQuestion] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [tier, setTier] = useState<ReviewTier>(initialTier);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedFirstName, setSubmittedFirstName] = useState<string | null>(
    initialPaid ? "there" : null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialPaid) return;
    trackCvReviewView(signedIn);
  }, [initialPaid, signedIn]);

  const cleanedHandle = cleanInstagramHandle(igRaw);

  function pickCvFile(file: File | undefined | null) {
    if (!file) return;
    setError(null);
    if (file.size > CV_MAX_BYTES) {
      setError("Your CV file is over 4 MB — please choose a smaller PDF or Word file.");
      return;
    }
    const lower = file.name.toLowerCase();
    const okExt = lower.endsWith(".pdf") || lower.endsWith(".doc") || lower.endsWith(".docx");
    if (!okExt && file.type !== "application/pdf") {
      setError("Please choose a PDF or Word (.doc / .docx) file.");
      return;
    }
    setCvFile(file);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!cvFile) {
      setError("Please attach your CV.");
      return;
    }
    if (!noInstagram && !cleanedHandle) {
      setError("Enter your Instagram handle, or tick “I don’t have a food Instagram”.");
      return;
    }
    if (!roleWanted.trim()) {
      setError("Tap the role you’re going for next.");
      return;
    }
    if (!location.trim()) {
      setError("Let us know where you want to work.");
      return;
    }
    if (!email.trim()) {
      setError("Enter the email address where we should send your notes.");
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.set("name", name.trim());
      form.set("email", email.trim());
      form.set("roleWanted", roleWanted);
      form.set("location", location.trim());
      form.set("instagramHandle", noInstagram ? "" : cleanedHandle);
      form.set("noInstagram", noInstagram ? "1" : "0");
      form.set("tier", tier);
      form.set("question", question.trim());
      form.set("website_url", honeypot);
      form.set("cv", cvFile);

      const res = await fetch("/api/cv-reviews", {
        method: "POST",
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        id?: string;
      };
      if (!res.ok) {
        setError(body.error || "Could not send your review request. Please try again.");
        return;
      }

      trackCvReviewSubmit(signedIn);

      if (tier === "full" && STRIPE_CV_REVIEW_URL) {
        const url = new URL(STRIPE_CV_REVIEW_URL);
        url.searchParams.set("prefilled_email", email.trim());
        if (body.id) url.searchParams.set("client_reference_id", body.id);
        window.location.assign(url.toString());
        return;
      }

      const first = name.trim().split(/\s+/)[0] || "Chef";
      setSubmittedFirstName(first);
    } catch {
      setError("Could not send your review request. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedFirstName) {
    return (
      <div
        className="rounded-3xl p-7 sm:p-9 flex flex-col gap-5"
        style={{
          background: COLORS.panel,
          border: `1px solid ${COLORS.line}`,
        }}
      >
        <Confetti />
        <div>
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: COLORS.blue }}>
            Sent for review
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: COLORS.ink }}>
            You’re all set!
          </h2>
        </div>

        {/* 3-step tracker */}
        <div className="grid grid-cols-3 pt-2 pb-1" aria-label="Review progress">
          {[
            { step: "1", label: "Received", state: "done" as const },
            { step: "2", label: "Being read", state: "now" as const },
            { step: "3", label: "Notes sent", state: "todo" as const },
          ].map((item, idx) => (
            <div
              key={item.label}
              className="relative grid justify-items-center gap-1.5 text-center text-[13px] font-semibold"
              style={{ color: COLORS.ink }}
            >
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-[13px] -left-1/2 h-[3px] w-full"
                  style={{
                    background: item.state === "done" ? COLORS.green2 : COLORS.line,
                  }}
                />
              )}
              <b
                className="relative z-10 grid h-7 w-7 place-items-center rounded-full text-[13px]"
                style={
                  item.state === "done"
                    ? { background: COLORS.green2, color: "#fff" }
                    : item.state === "now"
                      ? {
                          background: COLORS.panel,
                          color: COLORS.ink,
                          boxShadow: `inset 0 0 0 3px ${COLORS.green2}`,
                        }
                      : {
                          background: COLORS.panel,
                          color: COLORS.muted,
                          boxShadow: `inset 0 0 0 2px ${COLORS.line}`,
                        }
                }
              >
                {item.state === "done" ? "\u2713" : item.step}
              </b>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <p className="text-sm leading-relaxed" style={{ color: COLORS.muted }}>
          Your notes will be in your inbox within 4 days! While you wait, have a nose at the latest
          jobs and pick the ones you&rsquo;ll be sending the new CV to.
        </p>

        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
            style={{ background: COLORS.green }}
          >
            Browse open roles &rarr;
          </Link>
        </div>
      </div>
    );
  }

  const isPdfSelected = cvFile?.name.toLowerCase().endsWith(".pdf") || cvFile?.type === "application/pdf";

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      className="rounded-3xl p-6 sm:p-8 flex flex-col gap-5"
      style={{
        background: COLORS.panel,
        border: `1px solid ${COLORS.line}`,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: COLORS.ink }}>
          CV review
        </h1>
        <div
          className="inline-flex rounded-full p-1"
          style={{ background: COLORS.page }}
          role="group"
          aria-label="Review tier"
        >
          {(
            [
              { value: "quick", label: "Quick look · Free" },
              { value: "full", label: "Full review · £25" },
            ] as const
          ).map((option) => {
            const active = tier === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setTier(option.value);
                  trackCvReviewClick(option.value, signedIn);
                }}
                className="rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer"
                style={
                  active
                    ? { background: COLORS.green, color: "#fff" }
                    : { background: "transparent", color: COLORS.muted }
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hidden honeypot spam trap */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "-9999px",
          width: "1px",
          height: "1px",
          opacity: 0,
          overflow: "hidden",
          pointerEvents: "none",
        }}
      >
        <label htmlFor="website_url">Website</label>
        <input
          id="website_url"
          name="website_url"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {/* Name */}
      <div className="grid gap-1.5">
        <label htmlFor="chef-name" className="text-sm font-bold" style={{ color: COLORS.ink }}>
          Your name
        </label>
        <input
          id="chef-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Maya Okafor"
          autoComplete="name"
          className="w-full rounded-xl px-3.5 py-3 text-[15px] outline-none"
          style={{
            background: COLORS.panel,
            border: `1.5px solid ${COLORS.line}`,
            color: COLORS.ink,
          }}
        />
      </div>

      {/* CV Upload */}
      <div className="grid gap-1.5">
        <span className="text-sm font-bold" style={{ color: COLORS.ink }}>
          Your CV
        </span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="hidden"
          onChange={(e) => pickCvFile(e.target.files?.[0])}
        />
        <div
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            pickCvFile(e.dataTransfer.files?.[0]);
          }}
          className="rounded-2xl p-5 text-center grid gap-2 justify-items-center cursor-pointer transition-colors"
          style={{
            background: COLORS.panel,
            border: `2px dashed ${dragActive ? COLORS.blue : COLORS.line}`,
          }}
        >
          {cvFile && (
            <div
              className="inline-flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold max-w-full"
              style={{ background: COLORS.page, color: COLORS.ink }}
            >
              <span
                className="grid h-[34px] w-[28px] shrink-0 place-items-center rounded-[5px] text-[9px] font-extrabold text-white"
                style={{ background: isPdfSelected ? COLORS.red : COLORS.blue }}
              >
                {isPdfSelected ? "PDF" : "DOC"}
              </span>
              <span className="truncate">{cvFile.name}</span>
              <span className="font-normal whitespace-nowrap" style={{ color: COLORS.muted }}>
                &middot; {formatFileSize(cvFile.size)}
              </span>
            </div>
          )}
          <span className="text-[13px]" style={{ color: COLORS.muted }}>
            Drop a PDF or Word file here, or{" "}
            <span className="underline font-semibold" style={{ color: COLORS.ink }}>
              browse
            </span>
          </span>
        </div>
      </div>

      {/* Instagram handle + "I don't have one" */}
      <div className="grid gap-2">
        <label htmlFor="chef-ig" className="text-sm font-bold" style={{ color: COLORS.ink }}>
          Instagram
        </label>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <span
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold"
              style={{ color: COLORS.muted }}
            >
              @
            </span>
            <input
              id="chef-ig"
              type="text"
              disabled={noInstagram}
              value={igRaw}
              onChange={(e) => setIgRaw(e.target.value)}
              placeholder="maya.cooks.fire"
              autoComplete="off"
              className="w-full rounded-xl pl-8 pr-3.5 py-3 text-[15px] outline-none disabled:opacity-50"
              style={{
                background: COLORS.panel,
                border: `1.5px solid ${COLORS.line}`,
                color: COLORS.ink,
              }}
            />
          </div>

          {!noInstagram && cleanedHandle && (
            <div
              className="flex items-center gap-2.5 rounded-xl px-3 py-2"
              style={{ background: COLORS.page }}
            >
              <div
                className="h-9 w-9 rounded-full p-[2px] shrink-0"
                style={{
                  background: "conic-gradient(#C96F3B, #E9B44C, #63912F, #C96F3B)",
                }}
              >
                <span
                  className="block h-full w-full rounded-full"
                  style={{
                    background: "radial-gradient(circle at 40% 35%, #F2D7A8, #B5703A)",
                  }}
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate" style={{ color: COLORS.ink }}>
                  @{cleanedHandle}
                </div>
                <div className="text-xs" style={{ color: COLORS.muted }}>
                  Public profile
                </div>
              </div>
            </div>
          )}
        </div>

        <label
          className="inline-flex items-center gap-2.5 text-sm cursor-pointer w-max max-w-full"
          style={{ color: COLORS.body }}
        >
          <input
            type="checkbox"
            checked={noInstagram}
            onChange={(e) => setNoInstagram(e.target.checked)}
            className="h-4 w-4 rounded cursor-pointer"
            style={{ accentColor: COLORS.green }}
          />
          <span>I don&rsquo;t have a food Instagram (that&rsquo;s fine)</span>
        </label>
      </div>

      {/* Role chips */}
      <div className="grid gap-2">
        <span className="text-sm font-bold" style={{ color: COLORS.ink }}>
          What are you going for next?
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Role you are going for">
          {ROLE_CHIPS.map((role) => {
            const active = roleWanted === role;
            const other = role === "Other";
            return (
              <button
                key={role}
                type="button"
                aria-pressed={active}
                onClick={() => setRoleWanted(role)}
                className="rounded-full px-3.5 py-2 text-sm font-semibold transition-all cursor-pointer"
                style={
                  active
                    ? { background: COLORS.green, color: "#fff" }
                    : other
                      ? {
                          background: "#E4E0D8",
                          color: COLORS.body,
                          boxShadow: "inset 0 0 0 1.5px #C9C3B6",
                        }
                      : {
                          background: COLORS.panel,
                          color: COLORS.body,
                          boxShadow: `inset 0 0 0 1.5px ${COLORS.line}`,
                        }
                }
              >
                {role}
              </button>
            );
          })}
        </div>
      </div>

      {/* Location + Email */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor="chef-where" className="text-sm font-bold" style={{ color: COLORS.ink }}>
            Which location are you interested in?
          </label>
          <input
            id="chef-where"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="type a city or country"
            className="w-full rounded-xl px-3.5 py-3 text-[15px] outline-none placeholder:text-[#8A7F68]"
            style={{
              background: COLORS.panel,
              border: `1.5px solid ${COLORS.line}`,
              color: COLORS.ink,
            }}
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="chef-email" className="text-sm font-bold" style={{ color: COLORS.ink }}>
            Email for your notes
          </label>
          <input
            id="chef-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="maya@example.com"
            autoComplete="email"
            className="w-full rounded-xl px-3.5 py-3 text-[15px] outline-none"
            style={{
              background: COLORS.panel,
              border: `1.5px solid ${COLORS.line}`,
              color: COLORS.ink,
            }}
          />
        </div>
      </div>

      {/* Question field */}
      <div className="grid gap-1.5">
        <label htmlFor="chef-question" className="text-sm font-bold" style={{ color: COLORS.ink }}>
          Do you have any particular questions?
        </label>
        <input
          id="chef-question"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Moving from pub kitchens into fine dining. Does my CV show that?"
          className="w-full rounded-xl px-3.5 py-3 text-[15px] outline-none"
          style={{
            background: COLORS.panel,
            border: `1.5px solid ${COLORS.line}`,
            color: COLORS.ink,
          }}
        />
      </div>

      {error && (
        <p
          className="rounded-xl px-4 py-2.5 text-sm font-semibold"
          style={{ background: COLORS.redSoft, color: COLORS.red }}
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl px-5 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-60"
          style={{ background: COLORS.blue }}
        >
          {submitting ? "Sending…" : "Next"}
        </button>
        <span className="text-[13px]" style={{ color: COLORS.muted }}>
          Your CV is deleted {RETENTION_DAYS_AFTER_SENT} days after your notes are sent.
        </span>
      </div>
    </form>
  );
}
