"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { login, requestPasswordReset, signup, type AuthState } from "@/app/actions/auth";
import { trackClaritySignup } from "@/lib/clarity-consent";
import { trackGaEvent } from "@/lib/google-analytics";

type Mode = "signup" | "login" | "forgot";

const OPEN_EVENT = "tgs-open-auth";

type OpenDetail = { next: string; mode: Mode };

export function openAuth(next: string, mode: Mode = "signup") {
  window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail: { next, mode } }));
}

const GOOGLE_ERRORS: Record<string, string> = {
  unavailable: "Google sign-in isn't ready yet.",
  cancelled: "Google sign-in was cancelled.",
  unverified: "That Google account needs a verified email.",
  failed: "Google sign-in didn't work. Please try again.",
};

export function AuthModal() {
  const [request, setRequest] = useState<OpenDetail | null>(null);
  const [googleError, setGoogleError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("authError");
    const signedUp = params.get("signedUp");
    if (signedUp === "1") {
      trackClaritySignup();
      trackGaEvent("sign_up");
    }
    if (authError) {
      setGoogleError(GOOGLE_ERRORS[authError] ?? GOOGLE_ERRORS.failed);
      setRequest({ next: window.location.pathname || "/", mode: "login" });
    }
    if (authError || signedUp) {
      params.delete("authError");
      params.delete("signedUp");
      const search = params.toString();
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`
      );
    }
  }, []);

  useEffect(() => {
    const onOpen = (event: Event) => {
      setGoogleError("");
      setRequest((event as CustomEvent<OpenDetail>).detail);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRequest(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [request]);

  if (!request) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(33, 28, 20, 0.5)" }}
      onClick={() => setRequest(null)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-title"
    >
      <div
        className="w-full max-w-sm rounded-2xl p-6"
        style={{ background: "var(--brand-card)", border: "1px solid var(--brand-card-border)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {request.mode === "forgot" ? (
          <ForgotForm
            onSwitch={(mode) => setRequest({ ...request, mode })}
            onClose={() => setRequest(null)}
          />
        ) : (
          <AuthForm
            key={request.mode}
            mode={request.mode}
            next={request.next}
            googleError={googleError}
            onSwitch={(mode) => setRequest({ ...request, mode })}
            onClose={() => setRequest(null)}
          />
        )}
      </div>
    </div>
  );
}

const inputClass = "w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2";
const inputStyle = {
  background: "var(--brand-cream)",
  border: "1px solid var(--brand-input-border)",
  color: "var(--brand-ink)",
};

function FormHeader({
  title,
  subtitle,
  onClose,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 id="auth-title" className="text-xl font-bold" style={{ color: "var(--brand-ink)" }}>
          {title}
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--brand-muted)" }}>
          {subtitle}
        </p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="shrink-0 text-xl leading-none"
        style={{ color: "var(--brand-muted)" }}
      >
        &times;
      </button>
    </div>
  );
}

function ForgotForm({
  onSwitch,
  onClose,
}: {
  onSwitch: (mode: Mode) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    requestPasswordReset,
    undefined
  );

  const backToLogin = (
    <p className="mt-4 text-center text-sm" style={{ color: "var(--brand-muted)" }}>
      <button
        type="button"
        onClick={() => onSwitch("login")}
        className="font-bold underline underline-offset-2"
        style={{ color: "var(--brand-logo-green)" }}
      >
        Back to log in
      </button>
    </p>
  );

  if (state?.sent) {
    return (
      <>
        <FormHeader
          title="Check your inbox"
          subtitle={`If ${state.email} has an account, we've sent it a link to choose a new password. The link works for 1 hour.`}
          onClose={onClose}
        />
        <p className="mt-4 text-xs" style={{ color: "var(--brand-date)" }}>
          Nothing there after a few minutes? Check your spam folder.
        </p>
        {backToLogin}
      </>
    );
  }

  return (
    <>
      <FormHeader
        title="Forgot your password?"
        subtitle="Enter your email and we'll send you a link to choose a new one."
        onClose={onClose}
      />

      <form action={action} className="mt-5 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold" style={{ color: "var(--brand-ink)" }}>
          Email
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            defaultValue={state?.email}
            className={inputClass}
            style={inputStyle}
          />
        </label>

        {state?.error && (
          <p role="alert" className="text-sm font-semibold" style={{ color: "#b3412e" }}>
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-1 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-opacity disabled:opacity-60"
          style={{ background: "var(--brand-logo-green)" }}
        >
          {pending ? "One moment…" : "Send reset link"}
        </button>
      </form>

      {backToLogin}
    </>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.88 2.7-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.81.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.95 10.7A5.4 5.4 0 0 1 3.66 9c0-.59.1-1.16.29-1.7V4.97H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.03l2.99-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.97l2.99 2.33C4.66 5.17 6.65 3.58 9 3.58z"
      />
    </svg>
  );
}

function AuthForm({
  mode,
  next,
  googleError,
  onSwitch,
  onClose,
}: {
  mode: "signup" | "login";
  next: string;
  googleError: string;
  onSwitch: (mode: Mode) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    mode === "signup" ? signup : login,
    undefined
  );
  const isSignup = mode === "signup";
  const router = useRouter();
  const signupTracked = useRef(false);

  useEffect(() => {
    if (!isSignup || !state?.signedUp || signupTracked.current) return;
    signupTracked.current = true;
    trackClaritySignup();
    trackGaEvent("sign_up");
    onClose();
    router.push(state.next || "/onboarding");
    router.refresh();
  }, [isSignup, onClose, router, state]);

  return (
    <>
      <FormHeader
        title={isSignup ? "See every open job" : "Welcome back"}
        subtitle={
          isSignup
            ? "Create a free account to browse and search all the roles."
            : "Log in to browse and search all the roles."
        }
        onClose={onClose}
      />

      <a
        href={`/api/auth/google?next=${encodeURIComponent(next)}`}
        className="mt-5 flex items-center justify-center gap-2.5 rounded-xl px-5 py-2.5 text-sm font-bold"
        style={{
          background: "#fff",
          color: "var(--brand-ink)",
          border: "1px solid var(--brand-input-border)",
        }}
      >
        <GoogleMark />
        Continue with Google
      </a>
      {googleError && (
        <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "#b3412e" }}>
          {googleError}
        </p>
      )}
      <p className="mt-4 text-center text-xs font-semibold" style={{ color: "var(--brand-muted)" }}>
        or
      </p>

      <form action={action} className="mt-4 flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1 text-sm font-semibold" style={{ color: "var(--brand-ink)" }}>
          Email
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            defaultValue={state?.email}
            className={inputClass}
            style={inputStyle}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold" style={{ color: "var(--brand-ink)" }}>
          Password
          <input
            type="password"
            name="password"
            required
            minLength={isSignup ? 8 : undefined}
            autoComplete={isSignup ? "new-password" : "current-password"}
            className={inputClass}
            style={inputStyle}
          />
          {isSignup && (
            <span className="text-xs font-normal" style={{ color: "var(--brand-date)" }}>
              At least 8 characters.
            </span>
          )}
        </label>
        {!isSignup && (
          <button
            type="button"
            onClick={() => onSwitch("forgot")}
            className="-mt-1 self-end text-xs font-semibold underline underline-offset-2"
            style={{ color: "var(--brand-logo-green)" }}
          >
            Forgot password?
          </button>
        )}

        {state?.error && (
          <p role="alert" className="text-sm font-semibold" style={{ color: "#b3412e" }}>
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-1 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-opacity disabled:opacity-60"
          style={{ background: "var(--brand-logo-green)" }}
        >
          {pending ? "One moment…" : isSignup ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="mt-4 text-center text-sm" style={{ color: "var(--brand-muted)" }}>
        {isSignup ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          onClick={() => onSwitch(isSignup ? "login" : "signup")}
          className="font-bold underline underline-offset-2"
          style={{ color: "var(--brand-logo-green)" }}
        >
          {isSignup ? "Log in" : "Create account"}
        </button>
      </p>
    </>
  );
}
