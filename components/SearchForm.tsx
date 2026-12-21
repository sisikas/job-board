import { getLocations } from "@/lib/jobs";
import { LocationFilter } from "@/components/LocationFilter";
import { TrackSearchForm } from "@/components/GoogleAnalytics";

export async function SearchForm({
  q = "",
  placeLabel = "",
  city = "",
  country = "",
  stacked = false,
  welcome = false,
  signedIn = false,
}: {
  q?: string;
  placeLabel?: string;
  city?: string;
  country?: string;
  stacked?: boolean;
  welcome?: boolean;
  signedIn?: boolean;
}) {
  const locations = await getLocations();

  return (
    <TrackSearchForm
      method="get"
      action="/"
      welcome={welcome}
      signedIn={signedIn}
      className={
        stacked ? "flex flex-col gap-3" : "tgs-hard-shadow flex flex-col gap-2.5 rounded-2xl p-2.5 sm:flex-row"
      }
      style={stacked ? undefined : { background: "var(--brand-card)", border: "1.5px solid var(--brand-ink)" }}
    >
      <LocationFilter
        groups={locations.groups}
        placeLabel={placeLabel}
        city={city}
        country={country}
        fullWidth={stacked}
      />
      <input
        type="text"
        name="q"
        defaultValue={q}
        placeholder="Search by role or business"
        className="min-w-0 flex-1 rounded-xl px-4 py-3 text-base focus:outline-none focus:ring-2"
        style={{
          background: "var(--brand-card)",
          border: "1px solid var(--brand-input-border)",
          color: "var(--brand-ink)",
        }}
      />
      <button
        type="submit"
        className="rounded-[10px] px-6 py-3 text-base font-bold text-white transition-opacity hover:opacity-90"
        style={{ background: "var(--brand-brick-dark)" }}
      >
        Search jobs
      </button>
    </TrackSearchForm>
  );
}
