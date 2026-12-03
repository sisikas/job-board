import crypto from "crypto";
import { countReviewSubmissions } from "@/lib/cv-reviews";
import { getAdminJobs, type Job } from "@/lib/jobs";

export type NameCount = { label: string; users: number };

export type JobStat = {
  id: string;
  role: string;
  venue: string;
  city: string;
  country: string;
  postedAt: string;
  status: "open" | "filled";
  views: number;
  visitors: number;
  applyClicks: number;
  applyUsers: number;
};

export type ReturnVisit = {
  label: string;
  people: number;
  visitsEach: number;
};

export type CountStat = {
  users: number;
  percent: number;
  error?: string;
};

export type TrendPoint = {
  label: string;
  title: string;
  count: number;
};

export type TrendUnit = "day" | "hour";

export type CvReviewStats = {
  clicked: CountStat;
  submitted: CountStat;
  viewedOnly: CountStat;
  opened: number;
  countriesClicked: NameCount[];
  countriesSubmitted: NameCount[];
  countriesViewedOnly: NameCount[];
  error?: string;
};

export type AnalyticsReport = {
  start: string;
  end: string;
  trendUnit: TrendUnit;
  visitors: {
    count: number;
    bouncePercent: number;
    averageSeconds: number;
    wallLeft: CountStat;
    wallSignedUp: CountStat;
    sources: NameCount[];
    countries: NameCount[];
    returns: ReturnVisit[];
    returnsError?: string;
    alertClicks: NameCount[];
    alertClicksError?: string;
    trend: TrendPoint[];
    trendError?: string;
    cvReview: CvReviewStats;
  };
  users: {
    count: number;
    searchedAfter: CountStat;
    averageSeconds: number;
    sources: NameCount[];
    countries: NameCount[];
    error?: string;
    trend: TrendPoint[];
    trendError?: string;
    cvReview: CvReviewStats;
  };
  businesses: {
    visitors: number;
    visits: number;
    clicked: CountStat;
    scrolled: CountStat;
    bounced: CountStat;
    error?: string;
  };
  roles: {
    totalViews: number;
    totalVisitors: number;
    totalApplyClicks: number;
    totalApplyUsers: number;
    items: JobStat[];
    error?: string;
  };
};

type GaRow = {
  dimensionValues?: { value?: string }[];
  metricValues?: { value?: string }[];
};

type GaReport = {
  dimensionHeaders?: { name?: string }[];
  metricHeaders?: { name?: string }[];
  rows?: GaRow[];
};

type TokenCache = { token: string; exp: number };
let tokenCache: TokenCache | null = null;
let timeZoneCache: string | null = null;

export function analyticsConfigured() {
  return Boolean(credentials());
}

function credentials() {
  const email = process.env.GA_CLIENT_EMAIL?.trim();
  const propertyId = process.env.GA_PROPERTY_ID?.trim().replace(/^properties\//, "");
  let key = process.env.GA_PRIVATE_KEY?.trim() ?? "";
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1);
  }
  key = key.replace(/\\n/g, "\n");
  if (!email || !key || !propertyId) return null;
  return { email, key, propertyId };
}

function base64url(value: string | Buffer) {
  const buffer = typeof value === "string" ? Buffer.from(value) : value;
  return buffer.toString("base64url");
}

async function accessToken(email: string, key: string) {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.exp > now + 60) return tokenCache.token;

  const unsigned = [
    base64url(JSON.stringify({ alg: "RS256", typ: "JWT" })),
    base64url(
      JSON.stringify({
        iss: email,
        scope: "https://www.googleapis.com/auth/analytics.readonly",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      })
    ),
  ].join(".");
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const assertion = `${unsigned}.${signer.sign(key).toString("base64url")}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const json = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || "Google refused the login.");
  }
  tokenCache = { token: json.access_token, exp: now + (json.expires_in || 3600) };
  return json.access_token;
}

async function runReports(
  propertyId: string,
  token: string,
  requests: Record<string, unknown>[]
) {
  const response = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:batchRunReports`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ requests }),
      cache: "no-store",
    }
  );
  const json = (await response.json()) as {
    reports?: GaReport[];
    error?: { message?: string; status?: string };
  };
  if (!response.ok) {
    const message = json.error?.message || "Google Analytics did not return the numbers.";
    if (json.error?.status === "PERMISSION_DENIED") {
      throw new Error(
        "Google refused this connection. Add the service account email as a Viewer on the Analytics property."
      );
    }
    if (propertyId.startsWith("G-")) {
      throw new Error(
        "Use the property ID from Admin, then Property settings. It is a number, not the G- measurement ID."
      );
    }
    throw new Error(message);
  }
  return json.reports ?? [];
}

type FunnelTable = {
  dimensionHeaders?: { name?: string }[];
  metricHeaders?: { name?: string }[];
  rows?: GaRow[];
};

async function propertyTimeZone(propertyId: string, token: string) {
  if (timeZoneCache) return timeZoneCache;
  const response = await fetch(
    `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        dateRanges: [{ startDate: "today", endDate: "today" }],
        metrics: [{ name: "activeUsers" }],
      }),
      cache: "no-store",
    }
  );
  const json = (await response.json()) as {
    metadata?: { timeZone?: string };
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(json.error?.message || "Google Analytics did not return the numbers.");
  }
  timeZoneCache = json.metadata?.timeZone || "UTC";
  return timeZoneCache;
}

function zonedDateHour(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return {
    date: `${pick("year")}-${pick("month")}-${pick("day")}`,
    dateHour: `${pick("year")}${pick("month")}${pick("day")}${hour}`,
  };
}

function rollingDay(timeZone: string) {
  const now = new Date();
  const hours: string[] = [];
  let start = "";
  let end = "";
  for (let ago = 24; ago >= 0; ago -= 1) {
    const zoned = zonedDateHour(new Date(now.getTime() - ago * 60 * 60 * 1000), timeZone);
    if (!hours.includes(zoned.dateHour)) hours.push(zoned.dateHour);
    if (ago === 24) start = zoned.date;
    if (ago === 0) end = zoned.date;
  }
  return { start, end, hours };
}

function duringHours(hours: string[]) {
  return {
    filter: {
      fieldName: "dateHour",
      inListFilter: { values: hours },
    },
  };
}

function fromAlertEmail() {
  return {
    filter: {
      fieldName: "sessionManualCampaignName",
      stringFilter: { matchType: "EXACT", value: "job-alert", caseSensitive: false },
    },
  };
}

function withoutGreece() {
  return {
    notExpression: {
      filter: {
        fieldName: "country",
        stringFilter: { matchType: "EXACT", value: "Greece", caseSensitive: false },
      },
    },
  };
}

function combineFilters(...filters: (Record<string, unknown> | undefined)[]) {
  const present = filters.filter((filter): filter is Record<string, unknown> => Boolean(filter));
  if (present.length === 0) return undefined;
  if (present.length === 1) return present[0];
  return { andGroup: { expressions: present } };
}

type FunnelEvent = string | { event: string; page: string };

function funnelStep(step: FunnelEvent) {
  const eventName = typeof step === "string" ? step : step.event;
  const page = typeof step === "string" ? "" : step.page;
  return {
    name: page || eventName,
    filterExpression: {
      funnelEventFilter: {
        eventName,
        ...(page
          ? {
              funnelParameterFilterExpression: {
                funnelParameterFilter: {
                  eventParameterName: "page_location",
                  stringFilter: {
                    matchType: "ENDS_WITH",
                    value: page,
                    caseSensitive: false,
                  },
                },
              },
            }
          : {}),
      },
    },
  };
}

async function runFunnel(
  propertyId: string,
  token: string,
  dateRanges: { startDate: string; endDate: string }[],
  events: FunnelEvent[],
  dimensionFilter?: Record<string, unknown>,
  breakdown?: string
) {
  const response = await fetch(
    `https://analyticsdata.googleapis.com/v1alpha/properties/${propertyId}:runFunnelReport`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        dateRanges,
        ...(dimensionFilter ? { dimensionFilter } : {}),
        ...(breakdown
          ? { funnelBreakdown: { breakdownDimension: { name: breakdown }, limit: 8 } }
          : {}),
        funnel: {
          steps: events.map(funnelStep),
        },
      }),
      cache: "no-store",
    }
  );
  const json = (await response.json()) as {
    funnelTable?: FunnelTable;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(json.error?.message || "Sign-up numbers could not be loaded.");
  }
  return json.funnelTable;
}

function funnelStepUsers(table: FunnelTable | undefined, step: number) {
  const dimension = headerIndex(table?.dimensionHeaders, "funnelStepName");
  const metric = headerIndex(table?.metricHeaders, "activeUsers");
  const row = table?.rows?.find((item) =>
    (item.dimensionValues?.[dimension]?.value ?? "").startsWith(`${step}.`)
  );
  if (!row || metric < 0) return 0;
  const value = Number(row.metricValues?.[metric]?.value ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function headerIndex(headers: { name?: string }[] | undefined, name: string) {
  return headers?.findIndex((header) => header.name === name) ?? -1;
}

function metricValue(report: GaReport | undefined, row: GaRow | undefined, name: string) {
  const index = headerIndex(report?.metricHeaders, name);
  if (!row || index < 0) return 0;
  const value = Number(row.metricValues?.[index]?.value ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function dimensionValue(report: GaReport | undefined, row: GaRow, name: string) {
  const index = headerIndex(report?.dimensionHeaders, name);
  if (index < 0) return "";
  return row.dimensionValues?.[index]?.value ?? "";
}

function percent(part: number, whole: number) {
  if (!whole || !part) return 0;
  return Math.round((part / whole) * 100);
}

function rateOf(value: number) {
  if (!value) return 0;
  return value <= 1 ? value : value / 100;
}

function pagePath(path: string) {
  return {
    filter: {
      fieldName: "pagePath",
      stringFilter: { matchType: "EXACT", value: path, caseSensitive: false },
    },
  };
}

function jobPagesPrefix() {
  return {
    filter: {
      fieldName: "pagePath",
      stringFilter: { matchType: "BEGINS_WITH", value: "/jobs/", caseSensitive: false },
    },
  };
}

function jobIdFromPath(path: string): string | null {
  const match = /^\/jobs\/([^/?#]+)\/?$/i.exec(path.trim());
  return match ? match[1].toLowerCase() : null;
}

function buildRoleStats(
  jobs: Job[],
  viewsReport: GaReport | undefined,
  applyReport: GaReport | undefined
): JobStat[] {
  const viewsByJob = new Map<string, { views: number; visitors: number }>();
  for (const row of viewsReport?.rows ?? []) {
    const id = jobIdFromPath(dimensionValue(viewsReport, row, "pagePath"));
    if (!id) continue;
    const prev = viewsByJob.get(id) ?? { views: 0, visitors: 0 };
    viewsByJob.set(id, {
      views: prev.views + metricValue(viewsReport, row, "screenPageViews"),
      visitors: Math.max(prev.visitors, metricValue(viewsReport, row, "activeUsers")),
    });
  }

  const applyByJob = new Map<string, { clicks: number; users: number }>();
  for (const row of applyReport?.rows ?? []) {
    const id = jobIdFromPath(dimensionValue(applyReport, row, "pagePath"));
    if (!id) continue;
    const prev = applyByJob.get(id) ?? { clicks: 0, users: 0 };
    applyByJob.set(id, {
      clicks: prev.clicks + metricValue(applyReport, row, "eventCount"),
      users: Math.max(prev.users, metricValue(applyReport, row, "activeUsers")),
    });
  }

  const items: JobStat[] = jobs.map((job) => {
    const key = job.id.toLowerCase();
    const viewStat = viewsByJob.get(key);
    const applyStat = applyByJob.get(key);
    return {
      id: job.id,
      role: job.role,
      venue: job.venue,
      city: job.city,
      country: job.country,
      postedAt: job.postedAt,
      status: job.status,
      views: viewStat?.views ?? 0,
      visitors: viewStat?.visitors ?? 0,
      applyClicks: applyStat?.clicks ?? 0,
      applyUsers: applyStat?.users ?? 0,
    };
  });

  items.sort((a, b) => {
    if (b.views !== a.views) return b.views - a.views;
    if (b.visitors !== a.visitors) return b.visitors - a.visitors;
    if (b.applyClicks !== a.applyClicks) return b.applyClicks - a.applyClicks;
    if (b.postedAt !== a.postedAt) return b.postedAt.localeCompare(a.postedAt);
    return a.role.localeCompare(b.role);
  });

  return items;
}

function asError(error: unknown, fallback: string) {
  return error instanceof Error ? error : new Error(fallback);
}

function placeLabel(raw: string) {
  if (raw === "(direct) / (none)" || raw === "(none)") return "Direct visit";
  if (raw === "(not set)" || !raw) return "Unknown";
  return raw;
}

function breakdownCounts(table: FunnelTable | undefined, dimension: string): NameCount[] {
  const stepIndex = headerIndex(table?.dimensionHeaders, "funnelStepName");
  const nameIndex = headerIndex(table?.dimensionHeaders, dimension);
  const metric = headerIndex(table?.metricHeaders, "activeUsers");
  const counts: NameCount[] = [];
  for (const row of table?.rows ?? []) {
    const step = row.dimensionValues?.[stepIndex]?.value ?? "";
    const raw = row.dimensionValues?.[nameIndex]?.value ?? "";
    if (!step.startsWith("1.") || raw === "RESERVED_TOTAL" || metric < 0) continue;
    const users = Number(row.metricValues?.[metric]?.value ?? 0);
    counts.push({ label: placeLabel(raw), users: Number.isFinite(users) ? users : 0 });
  }
  counts.sort((a, b) => b.users - a.users);
  return counts;
}

const RETURN_LABELS: Record<string, string> = {
  new: "First visit",
  returning: "Came back",
};

export function returnVisits(report: GaReport | undefined): ReturnVisit[] {
  return ["new", "returning"].map((kind) => {
    const row = report?.rows?.find(
      (item) => dimensionValue(report, item, "newVsReturning") === kind
    );
    const people = metricValue(report, row, "activeUsers");
    const sessions = metricValue(report, row, "sessions");
    const visitsEach = people ? Math.round((sessions / people) * 10) / 10 : 0;
    return { label: RETURN_LABELS[kind], people, visitsEach };
  });
}

function eachDate(start: string, end: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(last.getTime()) || cursor > last) return dates;
  while (cursor <= last && dates.length < 400) {
    dates.push(cursor.toISOString().slice(0, 10).replaceAll("-", ""));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function dayTitle(yyyymmdd: string, withYear: boolean): string {
  const year = Number(yyyymmdd.slice(0, 4));
  const month = Number(yyyymmdd.slice(4, 6));
  const day = Number(yyyymmdd.slice(6, 8));
  if (!year || !month || !day) return yyyymmdd;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function buildTrend(
  report: GaReport | undefined,
  dimension: "date" | "dateHour",
  buckets: string[],
  withYear: boolean
): TrendPoint[] {
  const counts = new Map<string, number>();
  for (const row of report?.rows ?? []) {
    counts.set(dimensionValue(report, row, dimension), metricValue(report, row, "activeUsers"));
  }
  return buckets.map((bucket) => {
    const count = counts.get(bucket) ?? 0;
    if (dimension === "dateHour") {
      const day = dayTitle(bucket.slice(0, 8), withYear);
      const hour = `${bucket.slice(8, 10)}:00`;
      return { label: hour, title: `${day}, ${hour}`, count };
    }
    const title = dayTitle(bucket, withYear);
    return { label: title, title, count };
  });
}

function nameCounts(report: GaReport | undefined, dimension: string): NameCount[] {
  return (report?.rows ?? []).map((row) => ({
    label: placeLabel(dimensionValue(report, row, dimension)),
    users: metricValue(report, row, "activeUsers"),
  }));
}

function engagementSeconds(report: GaReport | undefined, users: number) {
  const row = report?.rows?.[0];
  const total = metricValue(report, row, "userEngagementDuration");
  if (!users) return 0;
  return Math.round(total / users);
}

function eventIs(name: string) {
  return {
    filter: {
      fieldName: "eventName",
      stringFilter: { matchType: "EXACT", value: name },
    },
  };
}

function eventIsOneOf(names: string[]) {
  return {
    filter: {
      fieldName: "eventName",
      inListFilter: { values: names, caseSensitive: false },
    },
  };
}

function pageLocationContains(value: string) {
  return {
    filter: {
      fieldName: "pageLocation",
      stringFilter: { matchType: "CONTAINS", value, caseSensitive: false },
    },
  };
}

function tierFormOpen() {
  return {
    andGroup: {
      expressions: [
        eventIs("page_view"),
        pagePath("/cv-review/start"),
        {
          orGroup: {
            expressions: [pageLocationContains("tier=quick"), pageLocationContains("tier=full")],
          },
        },
      ],
    },
  };
}

function formViewed() {
  return {
    orGroup: {
      expressions: [
        eventIsOneOf(["cv_review_view", "cv_review_view_user"]),
        { andGroup: { expressions: [eventIs("page_view"), pagePath("/cv-review/start")] } },
      ],
    },
  };
}

type CvReviewRaw = {
  clicked: number;
  opened: number;
  countriesClicked: NameCount[];
  countriesOpened: NameCount[];
  countriesSubmitted: NameCount[];
  error?: string;
};

function emptyCvRaw(error?: string): CvReviewRaw {
  return {
    clicked: 0,
    opened: 0,
    countriesClicked: [],
    countriesOpened: [],
    countriesSubmitted: [],
    error,
  };
}

function subtractCountries(opened: NameCount[], submitted: NameCount[]): NameCount[] {
  const sent = new Map(submitted.map((row) => [row.label, row.users]));
  return opened
    .map((row) => ({
      label: row.label,
      users: Math.max(0, row.users - (sent.get(row.label) ?? 0)),
    }))
    .filter((row) => row.users > 0)
    .sort((a, b) => b.users - a.users);
}

function buildCvReviewStats(
  raw: CvReviewRaw,
  submitted: number,
  audience: number,
  submitError?: string
): CvReviewStats {
  const opened = raw.opened;
  const left = submitError ? 0 : Math.max(0, opened - submitted);
  return {
    clicked: {
      users: raw.clicked,
      percent: percent(raw.clicked, audience),
      error: raw.error,
    },
    submitted: {
      users: submitError ? 0 : submitted,
      percent: submitError ? 0 : opened ? percent(submitted, opened) : percent(submitted, audience),
      error: submitError,
    },
    viewedOnly: {
      users: left,
      percent: submitError || !opened ? 0 : percent(left, opened),
      error: submitError,
    },
    opened,
    countriesClicked: raw.countriesClicked,
    countriesSubmitted: raw.countriesSubmitted,
    countriesViewedOnly:
      submitError || (submitted > 0 && raw.countriesSubmitted.length === 0)
        ? []
        : subtractCountries(raw.countriesOpened, raw.countriesSubmitted),
    error: raw.error || submitError,
  };
}

function cvAudienceReports(
  dateRanges: { startDate: string; endDate: string }[],
  clickFilter: Record<string, unknown>,
  viewFilter: Record<string, unknown>,
  submitFilter: Record<string, unknown>,
  countryFilter?: Record<string, unknown>,
  hourFilter?: Record<string, unknown>
) {
  const scoped = (filter: Record<string, unknown>) =>
    combineFilters(filter, countryFilter, hourFilter);
  const countryReport = (filter: Record<string, unknown>) => ({
    dateRanges,
    dimensions: [{ name: "country" }],
    metrics: [{ name: "activeUsers" }],
    dimensionFilter: scoped(filter),
    orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
    limit: "8",
  });
  return [
    { dateRanges, metrics: [{ name: "activeUsers" }], dimensionFilter: scoped(clickFilter) },
    countryReport(clickFilter),
    { dateRanges, metrics: [{ name: "activeUsers" }], dimensionFilter: scoped(viewFilter) },
    countryReport(viewFilter),
    countryReport(submitFilter),
  ];
}

function readCvRaw(reports: GaReport[] | undefined, error?: string): CvReviewRaw {
  if (error || !reports) return emptyCvRaw(error);
  const total = (report: GaReport | undefined) =>
    metricValue(report, report?.rows?.[0], "activeUsers");
  return {
    clicked: total(reports[0]),
    opened: total(reports[2]),
    countriesClicked: nameCounts(reports[1], "country"),
    countriesOpened: nameCounts(reports[3], "country"),
    countriesSubmitted: nameCounts(reports[4], "country"),
  };
}

async function loadCvReviewStats(
  propertyId: string,
  token: string,
  dateRanges: { startDate: string; endDate: string }[],
  countryFilter: Record<string, unknown> | undefined,
  hourFilter: Record<string, unknown> | undefined,
  start: string,
  end: string
): Promise<{
  visitors: CvReviewRaw;
  users: CvReviewRaw;
  submitted: { all: number; signedIn: number } | Error;
}> {
  const visitorReports = runReports(
    propertyId,
    token,
    cvAudienceReports(
      dateRanges,
      {
        orGroup: {
          expressions: [eventIsOneOf(["cv_review_click", "cv_review_click_user"]), tierFormOpen()],
        },
      },
      formViewed(),
      eventIsOneOf(["cv_review_submit", "cv_review_submit_user"]),
      countryFilter,
      hourFilter
    )
  ).catch((error: unknown) => asError(error, "CV review visits could not be loaded."));
  const userReports = runReports(
    propertyId,
    token,
    cvAudienceReports(
      dateRanges,
      eventIs("cv_review_click_user"),
      eventIs("cv_review_view_user"),
      eventIs("cv_review_submit_user"),
      countryFilter,
      hourFilter
    )
  ).catch((error: unknown) => asError(error, "CV review visits could not be loaded."));
  const submissions = countReviewSubmissions(start, end).catch((error: unknown) =>
    asError(error, "CV review submissions could not be loaded.")
  );

  const [visitorResult, userResult, submitted] = await Promise.all([
    visitorReports,
    userReports,
    submissions,
  ]);
  return {
    visitors:
      visitorResult instanceof Error ? emptyCvRaw(visitorResult.message) : readCvRaw(visitorResult),
    users: userResult instanceof Error ? emptyCvRaw(userResult.message) : readCvRaw(userResult),
    submitted,
  };
}

export async function getAnalyticsReport(
  start: string,
  end: string,
  options?: { excludeGreece?: boolean; last24Hours?: boolean }
): Promise<AnalyticsReport> {
  const creds = credentials();
  if (!creds) {
    throw new Error("Google Analytics is not connected yet.");
  }
  if (creds.propertyId.startsWith("G-")) {
    throw new Error(
      "Use the property ID from Admin, then Property settings. It is a number, not the G- measurement ID."
    );
  }

  const token = await accessToken(creds.email, creds.key);
  let hourFilter: Record<string, unknown> | undefined;
  let hours: string[] | null = null;
  if (options?.last24Hours) {
    const window = rollingDay(await propertyTimeZone(creds.propertyId, token));
    start = window.start;
    end = window.end;
    hours = window.hours;
    hourFilter = duringHours(window.hours);
  }
  const dateRanges = [{ startDate: start, endDate: end }];
  const countryFilter = options?.excludeGreece ? withoutGreece() : undefined;
  const cvReviewPromise = loadCvReviewStats(
    creds.propertyId,
    token,
    dateRanges,
    countryFilter,
    hourFilter,
    start,
    end
  );
  const visitorFilter = combineFilters(countryFilter, hourFilter);
  const eventFilter = combineFilters(
    {
      filter: {
        fieldName: "eventName",
        stringFilter: { matchType: "EXACT", value: "sign_up" },
      },
    },
    countryFilter
  );

  const main = runReports(creds.propertyId, token, [
    {
      dateRanges,
      metrics: [
        { name: "activeUsers" },
        { name: "bounceRate" },
        { name: "userEngagementDuration" },
      ],
      ...(visitorFilter ? { dimensionFilter: visitorFilter } : {}),
    },
    {
      dateRanges,
      dimensions: [{ name: "eventName" }],
      metrics: [{ name: "activeUsers" }, { name: "userEngagementDuration" }],
      dimensionFilter: combineFilters(eventFilter, hourFilter),
    },
    {
      dateRanges,
      dimensions: [{ name: "sessionSourceMedium" }],
      metrics: [{ name: "activeUsers" }],
      orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
      limit: "8",
      ...(visitorFilter ? { dimensionFilter: visitorFilter } : {}),
    },
    {
      dateRanges,
      dimensions: [{ name: "country" }],
      metrics: [{ name: "activeUsers" }],
      orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
      limit: "8",
      ...(visitorFilter ? { dimensionFilter: visitorFilter } : {}),
    },
  ]);
  const welcomeFunnel = runFunnel(
    creds.propertyId,
    token,
    dateRanges,
    ["welcome_search", "sign_up"],
    visitorFilter
  )
    .then((table) => ({
      searched: funnelStepUsers(table, 1),
      signedUp: funnelStepUsers(table, 2),
    }))
    .catch((error: unknown) => asError(error, "The sign-up wall numbers could not be loaded."));
  const searchedAfterFunnel = runFunnel(
    creds.propertyId,
    token,
    dateRanges,
    ["sign_up", "search"],
    visitorFilter
  )
    .then((table) => ({
      users: funnelStepUsers(table, 1),
      searched: funnelStepUsers(table, 2),
    }))
    .catch((error: unknown) => asError(error, "The user numbers could not be loaded."));
  const userSourcesFunnel = runFunnel(
    creds.propertyId,
    token,
    dateRanges,
    ["sign_up"],
    visitorFilter,
    "sessionSourceMedium"
  )
    .then((table) => breakdownCounts(table, "sessionSourceMedium"))
    .catch((error: unknown) => asError(error, "Where users came from could not be loaded."));
  const userCountriesFunnel = runFunnel(
    creds.propertyId,
    token,
    dateRanges,
    ["sign_up"],
    visitorFilter,
    "country"
  )
    .then((table) => breakdownCounts(table, "country"))
    .catch((error: unknown) => asError(error, "Where users came from could not be loaded."));

  const returnsReport = runReports(creds.propertyId, token, [
    {
      dateRanges,
      dimensions: [{ name: "newVsReturning" }],
      metrics: [{ name: "activeUsers" }, { name: "sessions" }],
      ...(visitorFilter ? { dimensionFilter: visitorFilter } : {}),
    },
  ])
    .then((reports) => returnVisits(reports[0]))
    .catch((error: unknown) => asError(error, "Return visits could not be loaded."));
  const alertClicksReport = runReports(creds.propertyId, token, [
    {
      dateRanges,
      dimensions: [{ name: "sessionManualAdContent" }],
      metrics: [{ name: "activeUsers" }],
      dimensionFilter: combineFilters(fromAlertEmail(), countryFilter, hourFilter),
      orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
      limit: "8",
    },
  ])
    .then((reports) => nameCounts(reports[0], "sessionManualAdContent"))
    .catch((error: unknown) => asError(error, "Alert clicks could not be loaded."));

  const trendDimension = hours ? "dateHour" : "date";
  const trendBuckets = hours ?? eachDate(start, end);
  const trendWithYear = start.slice(0, 4) !== end.slice(0, 4);
  const trendReport = runReports(creds.propertyId, token, [
    {
      dateRanges,
      dimensions: [{ name: trendDimension }],
      metrics: [{ name: "activeUsers" }],
      ...(visitorFilter ? { dimensionFilter: visitorFilter } : {}),
      limit: "400",
    },
    {
      dateRanges,
      dimensions: [{ name: trendDimension }],
      metrics: [{ name: "activeUsers" }],
      dimensionFilter: combineFilters(eventFilter, hourFilter),
      limit: "400",
    },
  ])
    .then(([visitorTrend, userTrend]) => ({
      visitors: buildTrend(visitorTrend, trendDimension, trendBuckets, trendWithYear),
      users: buildTrend(userTrend, trendDimension, trendBuckets, trendWithYear),
    }))
    .catch((error: unknown) => asError(error, "The line could not be loaded."));
  const hiringVisits = runReports(creds.propertyId, token, [
    {
      dateRanges,
      metrics: [{ name: "activeUsers" }, { name: "sessions" }, { name: "bounceRate" }],
      dimensionFilter: combineFilters(pagePath("/for-kitchens"), countryFilter, hourFilter),
    },
    {
      dateRanges,
      metrics: [{ name: "activeUsers" }],
      dimensionFilter: combineFilters(
        {
          filter: {
            fieldName: "eventName",
            stringFilter: { matchType: "EXACT", value: "scroll_end" },
          },
        },
        pagePath("/for-kitchens"),
        countryFilter,
        hourFilter
      ),
    },
  ]).catch((error: unknown) => asError(error, "The hiring page numbers could not be loaded."));
  const hiringClicks = runFunnel(
    creds.propertyId,
    token,
    dateRanges,
    [
      { event: "page_view", page: "/for-kitchens" },
      { event: "page_view", page: "/post-a-job" },
    ],
    visitorFilter
  )
    .then((table) => funnelStepUsers(table, 2))
    .catch((error: unknown) => asError(error, "Post a job clicks could not be loaded."));

  const applyClickFilter = {
    filter: {
      fieldName: "eventName",
      stringFilter: { matchType: "EXACT", value: "apply_click" },
    },
  };
  const rolesReport = runReports(creds.propertyId, token, [
    {
      dateRanges,
      metrics: [{ name: "screenPageViews" }, { name: "activeUsers" }],
      dimensionFilter: combineFilters(jobPagesPrefix(), countryFilter, hourFilter),
    },
    {
      dateRanges,
      metrics: [{ name: "eventCount" }, { name: "activeUsers" }],
      dimensionFilter: combineFilters(jobPagesPrefix(), applyClickFilter, countryFilter, hourFilter),
    },
    {
      dateRanges,
      dimensions: [{ name: "pagePath" }],
      metrics: [{ name: "screenPageViews" }, { name: "activeUsers" }],
      dimensionFilter: combineFilters(jobPagesPrefix(), countryFilter, hourFilter),
      orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
      limit: "500",
    },
    {
      dateRanges,
      dimensions: [{ name: "pagePath" }],
      metrics: [{ name: "eventCount" }, { name: "activeUsers" }],
      dimensionFilter: combineFilters(jobPagesPrefix(), applyClickFilter, countryFilter, hourFilter),
      limit: "500",
    },
  ]).catch((error: unknown) => asError(error, "The role view numbers could not be loaded."));
  const jobsPromise = getAdminJobs().catch((error: unknown) =>
    asError(error, "The roles list could not be loaded.")
  );

  const [overview, events, sources, countries] = await main;
  const returns = await returnsReport;
  const alertClicks = await alertClicksReport;
  const trend = await trendReport;
  const overviewRow = overview?.rows?.[0];
  const visitors = metricValue(overview, overviewRow, "activeUsers");
  const bounce = metricValue(overview, overviewRow, "bounceRate");
  const signupRow = events?.rows?.[0];
  const signupEventUsers = metricValue(events, signupRow, "activeUsers");
  const welcomeResult = await welcomeFunnel;
  const searchedAfter = await searchedAfterFunnel;
  const userSources = await userSourcesFunnel;
  const userCountries = await userCountriesFunnel;
  const wallFailed = welcomeResult instanceof Error;
  const wallLeft = wallFailed
    ? 0
    : Math.min(visitors, Math.max(welcomeResult.searched - welcomeResult.signedUp, 0));
  const wallSignedUp = wallFailed ? 0 : Math.min(visitors, welcomeResult.signedUp);
  const userCount = searchedAfter instanceof Error ? signupEventUsers : searchedAfter.users;
  const searchedAfterUsers =
    searchedAfter instanceof Error
      ? 0
      : Math.min(userCount, searchedAfter.searched);
  const trendFailed = trend instanceof Error;
  const hiring = await hiringVisits;
  const clicked = await hiringClicks;
  const hiringFailed = hiring instanceof Error;
  const hiringRow = hiringFailed ? undefined : hiring[0]?.rows?.[0];
  const hiringReport = hiringFailed ? undefined : hiring[0];
  const scrollReport = hiringFailed ? undefined : hiring[1];
  const hiringVisitors = metricValue(hiringReport, hiringRow, "activeUsers");
  const hiringSessions = metricValue(hiringReport, hiringRow, "sessions");
  const bounceRate = rateOf(metricValue(hiringReport, hiringRow, "bounceRate"));
  const bouncedVisits = Math.round(hiringSessions * bounceRate);
  const scrolledUsers = metricValue(scrollReport, scrollReport?.rows?.[0], "activeUsers");
  const clickedUsers = clicked instanceof Error ? 0 : Math.min(hiringVisitors || clicked, clicked);
  const rolesData = await rolesReport;
  const jobsList = await jobsPromise;
  const rolesError =
    rolesData instanceof Error
      ? rolesData.message
      : jobsList instanceof Error
        ? jobsList.message
        : undefined;
  const roleViewsTotalReport = rolesData instanceof Error ? undefined : rolesData[0];
  const roleApplyTotalReport = rolesData instanceof Error ? undefined : rolesData[1];
  const roleViewsByPathReport = rolesData instanceof Error ? undefined : rolesData[2];
  const roleApplyByPathReport = rolesData instanceof Error ? undefined : rolesData[3];
  const roleItems =
    rolesData instanceof Error || jobsList instanceof Error
      ? []
      : buildRoleStats(jobsList, roleViewsByPathReport, roleApplyByPathReport);
  const cvReview = await cvReviewPromise;
  const submitError = cvReview.submitted instanceof Error ? cvReview.submitted.message : undefined;
  const sent = cvReview.submitted instanceof Error ? { all: 0, signedIn: 0 } : cvReview.submitted;
  const visitorCv = buildCvReviewStats(cvReview.visitors, sent.all, visitors, submitError);
  const userCv = buildCvReviewStats(cvReview.users, sent.signedIn, userCount, submitError);
  return {
    start,
    end,
    trendUnit: hours ? "hour" : "day",
    visitors: {
      count: visitors,
      bouncePercent: Math.round((bounce <= 1 ? bounce * 100 : bounce) * 10) / 10,
      averageSeconds: engagementSeconds(overview, visitors),
      wallLeft: {
        users: wallLeft,
        percent: wallFailed ? 0 : percent(wallLeft, visitors),
        error: wallFailed ? welcomeResult.message : undefined,
      },
      wallSignedUp: {
        users: wallSignedUp,
        percent: wallFailed ? 0 : percent(wallSignedUp, visitors),
        error: wallFailed ? welcomeResult.message : undefined,
      },
      sources: nameCounts(sources, "sessionSourceMedium"),
      countries: nameCounts(countries, "country"),
      returns: returns instanceof Error ? [] : returns,
      returnsError: returns instanceof Error ? returns.message : undefined,
      alertClicks: alertClicks instanceof Error ? [] : alertClicks,
      alertClicksError: alertClicks instanceof Error ? alertClicks.message : undefined,
      trend: trendFailed ? [] : trend.visitors,
      trendError: trendFailed ? trend.message : undefined,
      cvReview: visitorCv,
    },
    users: {
      count: userCount,
      searchedAfter: {
        users: searchedAfterUsers,
        percent: searchedAfter instanceof Error ? 0 : percent(searchedAfterUsers, userCount),
        error: searchedAfter instanceof Error ? searchedAfter.message : undefined,
      },
      averageSeconds: userCount
        ? Math.round(metricValue(events, signupRow, "userEngagementDuration") / userCount)
        : 0,
      sources: userSources instanceof Error ? [] : userSources,
      countries: userCountries instanceof Error ? [] : userCountries,
      error:
        userSources instanceof Error
          ? userSources.message
          : userCountries instanceof Error
            ? userCountries.message
            : undefined,
      trend: trendFailed ? [] : trend.users,
      trendError: trendFailed ? trend.message : undefined,
      cvReview: userCv,
    },
    businesses: {
      visitors: hiringVisitors,
      visits: hiringSessions,
      clicked: {
        users: clickedUsers,
        percent: clicked instanceof Error ? 0 : percent(clickedUsers, hiringVisitors),
        error: clicked instanceof Error ? clicked.message : undefined,
      },
      scrolled: {
        users: scrolledUsers,
        percent: hiringFailed ? 0 : percent(scrolledUsers, hiringVisitors),
        error: hiringFailed ? hiring.message : undefined,
      },
      bounced: {
        users: bouncedVisits,
        percent: hiringFailed ? 0 : percent(bouncedVisits, hiringSessions),
        error: hiringFailed ? hiring.message : undefined,
      },
      error: hiringFailed ? hiring.message : undefined,
    },
    roles: {
      totalViews: metricValue(
        roleViewsTotalReport,
        roleViewsTotalReport?.rows?.[0],
        "screenPageViews"
      ),
      totalVisitors: metricValue(
        roleViewsTotalReport,
        roleViewsTotalReport?.rows?.[0],
        "activeUsers"
      ),
      totalApplyClicks: metricValue(
        roleApplyTotalReport,
        roleApplyTotalReport?.rows?.[0],
        "eventCount"
      ),
      totalApplyUsers: metricValue(
        roleApplyTotalReport,
        roleApplyTotalReport?.rows?.[0],
        "activeUsers"
      ),
      items: roleItems,
      error: rolesError,
    },
  };
}
