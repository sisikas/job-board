"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PaymentNotification } from "@/lib/admin-notifications";

const POLL_MS = 60 * 1000;

function timeAgo(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function PaymentsBell() {
  const [items, setItems] = useState<PaymentNotification[]>([]);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [stripeNote, setStripeNote] = useState("");
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as {
        items: PaymentNotification[];
        seenAt: string | null;
        stripeNote: string;
      };
      setItems(body.items);
      setSeenAt(body.seenAt);
      setStripeNote(body.stripeNote);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoaded(true);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const first = setTimeout(refreshIfVisible, 0);
    const timer = setInterval(refreshIfVisible, POLL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isUnread = (item: PaymentNotification) => !seenAt || item.at > seenAt;
  const unread = items.filter(isUnread).length;

  async function markSeen() {
    const res = await fetch("/api/admin/notifications/seen", { method: "POST" });
    if (!res.ok) return;
    const body = (await res.json()) as { seenAt: string };
    setSeenAt(body.seenAt);
  }

  function toggle() {
    setNow(Date.now());
    setOpen((value) => !value);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={unread > 0 ? `Payments, ${unread} new` : "Payments"}
        title="Payments"
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-neutral-700 transition-colors hover:bg-neutral-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-5 w-5"
          fill={unread > 0 ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2H4.5L6 16z" />
          <path d="M10 19a2 2 0 0 0 4 0" fill="none" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#b8432f] px-1 text-[11px] leading-none font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Payments"
          className="absolute top-full left-0 z-40 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-lg"
        >
          <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-neutral-900">Payments</p>
              <p className="text-xs text-neutral-500">CV reviews and ad requests, last 30 days</p>
            </div>
            <button
              type="button"
              onClick={markSeen}
              disabled={unread === 0}
              className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:cursor-default disabled:text-neutral-400 disabled:hover:bg-transparent"
            >
              Mark all as seen
            </button>
          </div>

          {!loaded ? (
            <p className="px-4 py-6 text-center text-sm text-neutral-500">Loading…</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-neutral-500">
              {failed ? "Couldn't load payments. Trying again shortly." : "No payments in the last 30 days."}
            </p>
          ) : (
            <ul className="max-h-[min(26rem,70vh)] divide-y divide-neutral-100 overflow-y-auto">
              {items.map((item) => {
                const fresh = isUnread(item);
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={
                        "flex items-start gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 " +
                        (fresh ? "bg-[#fbf6e7]" : "")
                      }
                    >
                      <span
                        className={
                          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold " +
                          (item.kind === "cv" ? "bg-[#e3eef3] text-[#246482]" : "bg-[#f8ebd2] text-[#8a5a14]")
                        }
                        aria-hidden="true"
                      >
                        {item.kind === "cv" ? "CV" : "Ad"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {fresh && <span className="h-2 w-2 shrink-0 rounded-full bg-[#b8432f]" aria-label="New" />}
                          <span className="truncate text-sm font-semibold text-neutral-900">{item.name}</span>
                        </span>
                        <span className="block truncate text-xs text-neutral-500">{item.detail}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        {item.amount && (
                          <span className="block text-sm font-semibold text-neutral-900">{item.amount}</span>
                        )}
                        <span className="block text-xs text-neutral-500" title={new Date(item.at).toLocaleString("en-GB")}>
                          {timeAgo(item.at, now)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {(stripeNote || (failed && items.length > 0)) && (
            <p className="border-t border-neutral-100 px-4 py-2.5 text-xs text-neutral-500">
              {failed && items.length > 0 ? "Couldn't refresh just now. Trying again shortly." : stripeNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
