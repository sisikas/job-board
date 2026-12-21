import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import type { Job } from "@/lib/jobs";
import { formatDate } from "@/lib/format";
import { GatedJobCard } from "@/components/GatedJobCard";
import { SignupTeaser } from "@/components/SignupTeaser";
import { CvLoggedInPromo, CvLoggedOutStrip } from "@/components/CvPromo";
import { CvHeroPanel, CvHowItWorks } from "@/components/CvReviewBits";
import { CV_REVIEW_OFFER_PRICE } from "@/lib/cv-review-shared";
import type { CvPromoKind } from "@/lib/cv-reviews";

const cardStyle = {
  background: "var(--brand-card)",
  border: "1.5px solid var(--brand-ink)",
};

function place(job: Job) {
  return `${job.city}${job.country ? `, ${job.country}` : ""}`;
}

function jobHref(id: string, returnTo: string) {
  if (!returnTo || returnTo === "/") return `/jobs/${id}`;
  return `/jobs/${id}?from=${encodeURIComponent(returnTo)}`;
}

function JobOpen({
  gate,
  href,
  className,
  style,
  children,
}: {
  gate: boolean;
  href: string;
  className: string;
  style: CSSProperties;
  children: ReactNode;
}) {
  if (gate) {
    return (
      <GatedJobCard next={href} className={`${className} w-full cursor-pointer text-left`} style={style}>
        {children}
      </GatedJobCard>
    );
  }
  return (
    <Link href={href} className={className} style={style}>
      {children}
    </Link>
  );
}

function ResultsSummary({
  count,
  q,
  location,
}: {
  count: number;
  q: string;
  location: string;
}) {
  if (!q && !location) return null;

  return (
    <div className="mb-4 flex items-center justify-between">
      <p className="text-sm" style={{ color: "var(--brand-muted)" }}>
        {count} {count === 1 ? "result" : "results"}
        {q && (
          <>
            {" "}for &ldquo;<span style={{ color: "var(--brand-ink)" }}>{q}</span>&rdquo;
          </>
        )}
        {location && (
          <>
            {" "}in <span style={{ color: "var(--brand-ink)" }}>{location}</span>
          </>
        )}
      </p>
      <Link
        href="/"
        className="text-sm underline underline-offset-2"
        style={{ color: "var(--brand-muted)" }}
      >
        Clear
      </Link>
    </div>
  );
}

function EmptyState() {
  return (
    <div
      className="rounded-2xl border border-dashed py-16 text-center"
      style={{ borderColor: "var(--brand-input-border)", background: "var(--brand-card)" }}
    >
      <p className="text-sm" style={{ color: "var(--brand-muted)" }}>
        No roles here just yet.
      </p>
      <p className="text-sm mt-1 font-bold" style={{ color: "var(--brand-logo-green)" }}>
        Fresh roles drop daily. Pop back tomorrow or try a broader location!
      </p>
    </div>
  );
}

const ticketClass = "tgs-ticket flex h-full flex-col gap-3 rounded-[14px] p-5 text-left";

function TicketBody({ job }: { job: Job }) {
  return (
    <>
      <span
        className="font-ticket flex justify-between gap-2.5 pb-2.5 text-xs tracking-[0.06em] uppercase"
        style={{ color: "var(--brand-logo-green)", borderBottom: "1.5px dashed var(--brand-input-border)" }}
      >
        <span className="min-w-0 truncate">
          {job.city}
          {job.country ? ` · ${job.country}` : ""}
        </span>
        <span className="shrink-0" style={{ color: "var(--brand-subtle)" }}>
          {formatDate(job.postedAt)}
        </span>
      </span>
      <h2 className="text-[22px] leading-[1.15] font-bold tracking-tight" style={{ color: "var(--brand-ink)" }}>
        {job.role}
      </h2>
      <span className="text-[15px] font-semibold" style={{ color: "var(--brand-body)" }}>
        {job.venue}
      </span>
      {job.description ? (
        <span className="flex-1 text-[15px] leading-normal line-clamp-3" style={{ color: "var(--brand-body)" }}>
          {job.description}
        </span>
      ) : (
        <span className="flex-1" />
      )}
      <span className="text-[15px] font-bold" style={{ color: "var(--brand-logo-green)" }}>
        View role &rarr;
      </span>
    </>
  );
}

function CardList({
  jobs,
  returnTo,
  gate = false,
  insertAfter,
}: {
  jobs: Job[];
  returnTo: string;
  gate?: boolean;
  insertAfter?: ReactNode;
}) {
  const insertAt = insertAfter ? Math.min(1, jobs.length - 1) : -1;

  return (
    <ul className="flex flex-col gap-3">
      {jobs.map((job, index) => (
        <Fragment key={job.id}>
          <li>
            <JobOpen
              gate={gate}
              href={jobHref(job.id, returnTo)}
              className={ticketClass}
              style={cardStyle}
            >
              <TicketBody job={job} />
            </JobOpen>
          </li>
          {index === insertAt ? <li>{insertAfter}</li> : null}
        </Fragment>
      ))}
    </ul>
  );
}

function JobGrid({
  jobs,
  twoColumns,
  returnTo,
  insertAfter,
}: {
  jobs: Job[];
  twoColumns?: boolean;
  returnTo: string;
  insertAfter?: ReactNode;
}) {
  // Logged-out grids change from 2 columns to 3 at the large breakpoint.
  // Order keeps the full-width strip on row 2 at both widths.
  const secondRow = Boolean(insertAfter) && !twoColumns;
  const insertAt = insertAfter && twoColumns ? Math.min(1, jobs.length - 1) : -1;

  return (
    <ul className={`grid grid-cols-2 gap-[18px] ${twoColumns ? "" : "lg:grid-cols-3"}`}>
      {jobs.map((job, index) => (
        <Fragment key={job.id}>
          <li
            className={
              secondRow && index === 2 ? "order-2 lg:order-0" : secondRow && index > 2 ? "order-2" : undefined
            }
          >
            <Link
              href={jobHref(job.id, returnTo)}
              className={ticketClass}
              style={cardStyle}
            >
              <TicketBody job={job} />
            </Link>
          </li>
          {index === insertAt ? <li className="col-span-full">{insertAfter}</li> : null}
        </Fragment>
      ))}
      {secondRow ? <li className="order-1 col-span-full">{insertAfter}</li> : null}
    </ul>
  );
}

function RowList({
  jobs,
  returnTo,
  gate = false,
}: {
  jobs: Job[];
  returnTo: string;
  gate?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-2.5">
      {jobs.map((job) => (
        <li key={job.id}>
            <JobOpen
              gate={gate}
              href={jobHref(job.id, returnTo)}
              className="flex items-center gap-6 rounded-2xl px-5 py-4 transition-shadow hover:shadow-md"
              style={cardStyle}
            >
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold leading-snug" style={{ color: "var(--brand-ink)" }}>
                  {job.role}
                </h2>
                <p className="mt-0.5 text-sm font-semibold" style={{ color: "var(--brand-meta)" }}>
                  {job.venue} &middot;{" "}
                  <span style={{ color: "var(--brand-brick)" }}>{place(job)}</span>
                </p>
                {job.description && (
                  <p className="mt-1.5 text-sm line-clamp-1" style={{ color: "var(--brand-body)" }}>
                    {job.description}
                  </p>
                )}
              </div>
              <div className="shrink-0 flex flex-col items-end gap-2">
                <span className="text-xs whitespace-nowrap" style={{ color: "var(--brand-date)" }}>
                  {formatDate(job.postedAt)}
                </span>
                <span className="text-sm font-bold whitespace-nowrap" style={{ color: "var(--brand-forest)" }}>
                  View &rarr;
                </span>
              </div>
            </JobOpen>
        </li>
      ))}
    </ul>
  );
}

const bar = { background: "var(--brand-card-border)" };

function PlaceholderCard() {
  return (
    <div className="flex flex-col gap-3 rounded-[14px] p-5" style={cardStyle}>
      <div className="h-3 w-1/2 rounded-full" style={bar} />
      <div className="h-5 w-4/5 rounded-full" style={bar} />
      <div className="h-3.5 w-1/2 rounded-full" style={bar} />
      <div>
        <div className="h-3 w-full rounded-full" style={bar} />
        <div className="mt-2 h-3 w-4/5 rounded-full" style={bar} />
      </div>
      <div className="h-3.5 w-24 rounded-full" style={{ background: "var(--brand-forest)", opacity: 0.4 }} />
    </div>
  );
}

function PlaceholderRow() {
  return (
    <div className="flex items-center gap-6 rounded-2xl px-5 py-4" style={cardStyle}>
      <div className="min-w-0 flex-1">
        <div className="h-5 w-1/3 rounded-full" style={bar} />
        <div className="mt-2 h-3.5 w-1/2 rounded-full" style={bar} />
        <div className="mt-2.5 h-3 w-4/5 rounded-full" style={bar} />
      </div>
      <div className="shrink-0 flex flex-col items-end gap-2">
        <div className="h-3 w-14 rounded-full" style={bar} />
        <div className="h-3.5 w-12 rounded-full" style={{ background: "var(--brand-forest)", opacity: 0.4 }} />
      </div>
    </div>
  );
}

// Stand-in cards, not real jobs, so hidden postings never reach the page source.
function LockedRows({
  teaser,
  className,
  frameClassName = "",
  teaserPosition = "items-center",
  children,
}: {
  teaser: ReactNode;
  className: string;
  frameClassName?: string;
  teaserPosition?: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative ${frameClassName}`}>
      <div aria-hidden="true" className={`${className} blur-[3px] select-none pointer-events-none`}>
        {children}
      </div>
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(to bottom, transparent, var(--brand-cream))" }}
      />
      <div className={`absolute inset-0 flex justify-center p-4 ${teaserPosition}`}>
        <div className="w-full max-w-sm rounded-2xl shadow-xl">{teaser}</div>
      </div>
    </div>
  );
}

function repeat(count: number, render: (key: number) => ReactNode) {
  return Array.from({ length: count }, (_, i) => render(i));
}

function WelcomeMotto() {
  return (
    <>
      <p
        className="font-ticket text-xs tracking-[0.08em] uppercase sm:text-[13px]"
        style={{ color: "var(--brand-logo-green)" }}
      >
        Free &middot; No recruiters &middot; Apply direct
      </p>
      <h1
        className="mt-4 text-[44px] leading-[0.98] font-extrabold tracking-[-0.03em] md:mt-5 md:text-6xl xl:text-[76px]"
        style={{ color: "var(--brand-ink)" }}
      >
        Culinary jobs in incredible places
      </h1>
      <p className="mt-4 max-w-[46ch] text-lg leading-normal md:mt-5 md:text-[19px]" style={{ color: "var(--brand-body)" }}>
        Farm kitchens, island cafes and small restaurants worth moving for. Every role is posted by the
        kitchen itself.
      </p>
    </>
  );
}

function CvTextLink() {
  return (
    <p className="text-[15px]" style={{ color: "var(--brand-body)" }}>
      Applying but not hearing back?{" "}
      <Link href="/cv-review" className="font-bold underline underline-offset-2" style={{ color: "var(--brand-logo-green)" }}>
        Get your CV checked for &pound;{CV_REVIEW_OFFER_PRICE}
      </Link>
    </p>
  );
}

function OpeningsHeading() {
  return (
    <h2
      className="mb-5 pb-3 text-2xl font-bold tracking-tight md:text-[28px]"
      style={{ color: "var(--brand-ink)", borderBottom: "1.5px solid var(--brand-ink)" }}
    >
      Latest openings
    </h2>
  );
}

function accountPromo(kind: CvPromoKind | null, email: string) {
  if (!kind || kind === "quiet") return null;
  return <CvLoggedInPromo kind={kind} email={email} />;
}

function HeroBoard({
  jobs,
  signedIn,
  searchRow,
  teaser,
  returnTo,
  cvPromo,
  userEmail,
  showCv,
}: {
  jobs: Job[];
  signedIn: boolean;
  searchRow: ReactNode;
  teaser: ReactNode;
  returnTo: string;
  cvPromo: CvPromoKind | null;
  userEmail: string;
  showCv: boolean;
}) {
  return (
    <>
      <section className="mx-auto flex max-w-6xl flex-col gap-8 px-6 pt-2 pb-14 lg:flex-row lg:items-stretch">
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-5">
          <div>
            <WelcomeMotto />
          </div>
          {searchRow}
          {showCv && <CvTextLink />}
        </div>
        {showCv && (
          <div className="shrink-0 lg:w-[400px]">
            <CvHeroPanel />
          </div>
        )}
      </section>
      <div className="max-w-6xl mx-auto px-6 pb-10">
        {accountPromo(cvPromo, userEmail)}
        <OpeningsHeading />
        {jobs.length === 0 ? (
          <EmptyState />
        ) : (
          <JobGrid
            jobs={jobs}
            twoColumns={signedIn}
            returnTo={returnTo}
            insertAfter={signedIn ? undefined : <CvLoggedOutStrip />}
          />
        )}
        {teaser && (
          <LockedRows teaser={teaser} className="mt-[18px] grid grid-cols-2 lg:grid-cols-3 gap-[18px]">
            {repeat(6, (i) => <PlaceholderCard key={i} />)}
          </LockedRows>
        )}
      </div>
    </>
  );
}

function SidebarBoard({
  jobs,
  totalCount,
  q,
  location,
  searchStacked,
  teaser,
  returnTo,
  gate,
  cvPromo,
  userEmail,
}: {
  jobs: Job[];
  totalCount: number;
  q: string;
  location: string;
  searchStacked: ReactNode;
  teaser: ReactNode;
  returnTo: string;
  gate: boolean;
  cvPromo: CvPromoKind | null;
  userEmail: string;
}) {
  return (
    <div className="max-w-6xl mx-auto px-6 pt-2 pb-8 grid grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[300px_minmax(0,1fr)] gap-8 items-start">
      <aside className="sticky top-6 rounded-2xl p-5" style={cardStyle}>
        <p className="mb-4 text-base font-bold" style={{ color: "var(--brand-ink)" }}>
          Refine your search
        </p>
        {searchStacked}
      </aside>
      <div>
        {accountPromo(cvPromo, userEmail)}
        <ResultsSummary count={totalCount} q={q} location={location} />
        {jobs.length === 0 ? (
          <EmptyState />
        ) : (
          <RowList jobs={jobs} returnTo={returnTo} gate={gate} />
        )}
        {teaser && (
          <LockedRows teaser={teaser} className="mt-2.5 flex flex-col gap-2.5">
            {repeat(4, (i) => <PlaceholderRow key={i} />)}
          </LockedRows>
        )}
      </div>
    </div>
  );
}

/**
 * For logged-out visitors `jobs` is just the preview: `hiddenCount` is how many
 * search results were held back, and `teaserCount` is the number on the
 * sign-up card shown over blurred stand-ins (0 hides the card).
 */
export function JobBoard({
  jobs,
  q,
  location,
  returnTo = "/",
  searchRow,
  searchStacked,
  signedIn,
  hiddenCount = 0,
  teaserCount = 0,
  cvPromo = null,
  userEmail = "",
}: {
  jobs: Job[];
  signedIn: boolean;
  q: string;
  location: string;
  returnTo?: string;
  searchRow: ReactNode;
  searchStacked: ReactNode;
  hiddenCount?: number;
  teaserCount?: number;
  cvPromo?: CvPromoKind | null;
  userEmail?: string;
}) {
  const searching = Boolean(q || location);
  const gateSearch = !signedIn && searching;
  const totalCount = jobs.length + hiddenCount;
  const next = searching ? returnTo : "/";
  const teaser = teaserCount > 0 ? <SignupTeaser hiddenCount={teaserCount} next={next} /> : null;

  const mobileTeaser = teaser;
  // The CV review panel leads for visitors and for members who have not sent a CV yet.
  const showCv = !signedIn || cvPromo === "nudge";
  const boardPromo = signedIn && !(showCv && !searching) ? cvPromo : null;

  return (
    <main className="flex-1">
      <div className="md:hidden">
        {searching ? (
          <div className="mt-5 max-w-3xl mx-auto px-4 pb-6">{searchRow}</div>
        ) : (
          <section className="mx-auto flex max-w-3xl flex-col gap-5 px-4 pt-2 pb-8">
            <div>
              <WelcomeMotto />
            </div>
            {searchRow}
            {showCv && <CvHeroPanel />}
          </section>
        )}
        <div className="max-w-3xl mx-auto px-4 pb-8">
          {accountPromo(boardPromo, userEmail)}
          {searching ? (
            <ResultsSummary count={totalCount} q={q} location={location} />
          ) : (
            <OpeningsHeading />
          )}
          {jobs.length === 0 ? (
            <EmptyState />
          ) : (
            <CardList
              jobs={jobs}
              returnTo={returnTo}
              gate={gateSearch}
              insertAfter={!signedIn && !searching ? <CvLoggedOutStrip /> : undefined}
            />
          )}
          {mobileTeaser && (
            <LockedRows
              teaser={mobileTeaser}
              className="mt-3"
              frameClassName="min-h-64"
              teaserPosition="items-center"
            >
              <PlaceholderCard />
            </LockedRows>
          )}
        </div>
      </div>
      <div className="hidden md:block">
        {searching ? (
          <SidebarBoard
            jobs={jobs}
            totalCount={totalCount}
            q={q}
            location={location}
            searchStacked={searchStacked}
            teaser={teaser}
            returnTo={returnTo}
            gate={gateSearch}
            cvPromo={signedIn ? cvPromo : null}
            userEmail={userEmail}
          />
        ) : (
          <HeroBoard
            jobs={jobs}
            signedIn={signedIn}
            searchRow={searchRow}
            teaser={teaser}
            returnTo={returnTo}
            cvPromo={boardPromo}
            userEmail={userEmail}
            showCv={showCv}
          />
        )}
      </div>
      {!searching && showCv && <CvHowItWorks />}
    </main>
  );
}
