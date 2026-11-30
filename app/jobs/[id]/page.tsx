import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getJob, getSimilarJobs, getApplyInfo, getInstagramHref } from "@/lib/jobs";
import { formatDate } from "@/lib/format";
import { ApplyButton } from "@/components/ApplyButton";
import { SiteHeader } from "@/components/SiteHeader";
import { InstagramLink } from "@/components/InstagramLink";
import { TrackJobView } from "@/components/GoogleAnalytics";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) return { title: "Position not found" };

  const title = `${job.role} — ${job.venue}`;
  const description = [job.city, job.country].filter(Boolean).join(", ");

  return {
    title,
    description: description || "Open position at The Good Sort",
    openGraph: {
      title,
      description,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "The Good Sort" }],
    },
  };
}

function searchReturn(from: string | undefined) {
  if (!from || !from.startsWith("/") || from.startsWith("//") || from.includes("\\")) return "/";
  try {
    const url = new URL(from, "https://thegoodsort.local");
    if (url.origin !== "https://thegoodsort.local" || url.pathname !== "/") return "/";
    return `/${url.search}`;
  } catch {
    return "/";
  }
}

export default async function JobDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id } = await params;
  const { from } = await searchParams;
  const backHref = searchReturn(from);
  const job = await getJob(id);

  if (!job) {
    notFound();
  }

  const apply = getApplyInfo(job);
  const instagramHref = getInstagramHref(job.instagramUrl);
  const similar = await getSimilarJobs(job);
  const isFilled = job.status === "filled";

  return (
    <div className="flex-1 flex flex-col" style={{ background: "var(--brand-cream)" }}>
      <TrackJobView />
      <SiteHeader />

      <main className="flex-1">
        <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-sm font-medium mb-6"
            style={{ color: "var(--brand-muted)" }}
          >
            &larr; Back
          </Link>

          <div
            className="rounded-2xl p-6 sm:p-8"
            style={{
              background: "var(--brand-card)",
              border: "1px solid var(--brand-card-border)",
            }}
          >
            {isFilled && (
              <div
                className="inline-block mb-4 rounded-full px-3 py-1 text-xs font-bold"
                style={{ background: "var(--apply-link-bg)", color: "var(--brand-ink)" }}
              >
                This position has been filled
              </div>
            )}

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: "var(--brand-ink)" }}>
              {job.role}
            </h1>

            <div className="mt-4 flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 shrink-0"
                  fill="none"
                  stroke="var(--brand-brick)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 21h18M6 21V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v14M15 21V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v17M9 9h.01M9 13h.01M18 9h.01M18 13h.01" />
                </svg>
                <p className="text-base sm:text-lg" style={{ color: "var(--brand-ink)" }}>
                  <span className="font-bold">Business:</span> {job.venue}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 shrink-0"
                  fill="none"
                  stroke="var(--brand-brick)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <p className="text-base sm:text-lg" style={{ color: "var(--brand-ink)" }}>
                  <span className="font-bold">Location:</span> {job.city}
                  {job.country ? `, ${job.country}` : ""}
                </p>
              </div>
              {instagramHref && (
                <div className="flex items-center">
                  <InstagramLink
                    href={instagramHref}
                    venueName={job.venue}
                    color="var(--brand-brick)"
                    label="Socials"
                  />
                </div>
              )}
            </div>

            <p className="mt-3 text-sm" style={{ color: "var(--brand-date)" }}>
              Posted {formatDate(job.postedAt)}
            </p>

            {job.description.trim() && (
              <div className="mt-6 space-y-4 text-base leading-relaxed" style={{ color: "var(--brand-body)" }}>
                {job.description
                  .trim()
                  .split(/\r?\n(?:\s*\r?\n)+/)
                  .map((paragraph, index) => (
                    <p key={index} className="whitespace-pre-line">
                      {paragraph.trim()}
                    </p>
                  ))}
              </div>
            )}

            <div className="mt-8 flex flex-col items-start gap-4">
              {isFilled ? (
                <p className="text-sm" style={{ color: "var(--brand-muted)" }}>
                  This role isn't accepting new applicants right now — check the other open
                  positions below.
                </p>
              ) : apply?.method === "text" ? (
                <p className="text-base leading-relaxed whitespace-pre-wrap" style={{ color: "var(--brand-body)" }}>
                  <span className="font-bold" style={{ color: "var(--brand-ink)" }}>Ways to apply: </span>
                  {apply.contact}
                </p>
              ) : apply ? (
                <ApplyButton apply={apply} venueName={job.venue} size="large" />
              ) : (
                <p className="text-sm" style={{ color: "var(--brand-muted)" }}>
                  Send a DM mentioning this role for more info on how to apply.
                </p>
              )}

              <p className="text-sm" style={{ color: "var(--brand-muted)" }}>
                {isFilled ? "Looking for your next kitchen? " : "Applying for this one? "}
                <Link
                  href="/cv-review"
                  className="font-bold hover:underline underline-offset-2"
                  style={{ color: "var(--brand-logo-green)" }}
                >
                  Get your CV checked first &rarr;
                </Link>
              </p>
            </div>
          </div>

          {similar.length > 0 && (
            <div className="mt-10">
              <h2 className="text-lg font-bold mb-4" style={{ color: "var(--brand-ink)" }}>
                More roles like this
              </h2>
              <ul className="flex flex-col gap-3">
                {similar.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={
                        backHref === "/"
                          ? `/jobs/${s.id}`
                          : `/jobs/${s.id}?from=${encodeURIComponent(backHref)}`
                      }
                      className="block rounded-2xl p-4 transition-shadow hover:shadow-md"
                      style={{
                        background: "var(--brand-card)",
                        border: "1px solid var(--brand-card-border)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-bold" style={{ color: "var(--brand-ink)" }}>
                            {s.role}
                          </p>
                          <p className="text-sm mt-0.5" style={{ color: "var(--brand-meta)" }}>
                            {s.venue} &middot; {s.city}
                            {s.country ? `, ${s.country}` : ""}
                          </p>
                        </div>
                        <span
                          className="shrink-0 text-xs whitespace-nowrap mt-0.5"
                          style={{ color: "var(--brand-date)" }}
                        >
                          {formatDate(s.postedAt)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </main>

      <footer>
        <div
          className="max-w-2xl mx-auto px-4 py-6 text-xs text-center"
          style={{ color: "var(--brand-logo-green)" }}
        >
          Have a question about this role? Send a DM and mention the role and
          location.
        </div>
      </footer>
    </div>
  );
}
