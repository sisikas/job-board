import Link from "next/link";
import { searchJobs } from "@/lib/jobs";
import { getCvPromoForUser } from "@/lib/cv-reviews";
import { getCurrentUser } from "@/lib/users";
import { SiteHeader } from "@/components/SiteHeader";
import { SearchForm } from "@/components/SearchForm";
import { JobBoard } from "@/components/JobBoard";
import { InstagramLink } from "@/components/InstagramLink";

export const dynamic = "force-dynamic";

function asList(value: string | string[] | undefined) {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).map((item) => item.trim()).filter(Boolean);
}

// How many jobs logged-out visitors see before the sign-up blur.
const PREVIEW_COUNT = 6;
const SEARCH_PREVIEW_COUNT = 2;

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    location?: string;
    city?: string;
    country?: string;
    role?: string | string[];
    roleText?: string | string[];
    place?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const user = await getCurrentUser();
  const signedIn = !!user;
  const cvPromo = user ? await getCvPromoForUser(user.id) : null;
  const q = params.q || "";
  const city = params.city || "";
  const country = params.country || "";
  const location = params.location || "";
  const pickedRoles = asList(params.role);
  const pickedRoleText = asList(params.roleText);
  const pickedPlaces = asList(params.place);
  const roleLabel = [...pickedRoles, ...pickedRoleText].join(", ");
  const placeLabel = city && country ? `${city}, ${country}` : city || country || location;
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (city) query.set("city", city);
  if (country) query.set("country", country);
  if (!city && !country && location) query.set("location", location);
  const returnTo = query.size > 0 ? `/?${query}` : "/";

  const searching = Boolean(
    q || placeLabel || pickedRoles.length || pickedRoleText.length || pickedPlaces.length
  );
  const jobs = await searchJobs({
    q,
    city,
    country,
    location: city || country ? undefined : location,
    roles: pickedRoles,
    roleText: pickedRoleText,
    places: pickedPlaces,
  });
  const previewCount = searching ? SEARCH_PREVIEW_COUNT : PREVIEW_COUNT;
  const visibleJobs = signedIn ? jobs : jobs.slice(0, previewCount);
  const hiddenCount = jobs.length - visibleJobs.length;

  // A search with only a result or two still gets the sign-up card, counting
  // the rest of the board instead.
  let teaserCount = signedIn ? 0 : hiddenCount;
  if (!signedIn && searching && hiddenCount === 0) {
    teaserCount = (await searchJobs({})).length - jobs.length;
  }

  return (
    <div className="flex-1 flex flex-col" style={{ background: "var(--brand-cream)" }}>
      <SiteHeader />

      <JobBoard
        jobs={visibleJobs}
        q={q || roleLabel}
        location={placeLabel || pickedPlaces.join(", ")}
        returnTo={returnTo}
        signedIn={signedIn}
        hiddenCount={signedIn ? undefined : hiddenCount}
        teaserCount={teaserCount}
        cvPromo={cvPromo}
        userEmail={user?.email ?? ""}
        searchRow={
          <SearchForm q={q} placeLabel={placeLabel} city={city} country={country} welcome signedIn={signedIn} />
        }
        searchStacked={
          <SearchForm q={q} placeLabel={placeLabel} city={city} country={country} stacked />
        }
      />

      <footer>
        <div
          className="max-w-3xl mx-auto px-4 py-6 text-xs text-center"
          style={{ color: "var(--brand-logo-green)" }}
        >
          <div className="mb-3 flex justify-center">
            <InstagramLink
              href="https://www.instagram.com/the.goodsort/"
              venueName="The Good Sort"
              color="var(--brand-logo-green)"
            />
          </div>
          Have a question about a specific role? Send a DM and mention the
          role and location.
          <p className="mt-3">
            <Link href="/privacy" className="underline underline-offset-2">
              Privacy policy
            </Link>
            {" · "}
            <Link href="/terms" className="underline underline-offset-2">
              Terms of service
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
