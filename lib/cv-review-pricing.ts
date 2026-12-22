import { headers } from "next/headers";
import { isCvReviewRegionalCountry, STRIPE_CV_REVIEW_URL } from "@/lib/cv-review-shared";

export type CvReviewPricing = {
  regional: boolean;
  paymentUrl: string;
};

/**
 * Two-letter country from Vercel's IP lookup. `next dev` gets no such header,
 * so there `?country=IN` stands in for it; production ignores the parameter.
 */
export async function visitorCountry(preview?: string | string[]): Promise<string> {
  if (process.env.NODE_ENV !== "production" && typeof preview === "string" && /^[a-z]{2}$/i.test(preview)) {
    return preview.toUpperCase();
  }
  return ((await headers()).get("x-vercel-ip-country") ?? "").toUpperCase();
}

/** Until STRIPE_CV_REVIEW_REGIONAL_URL is set, regional visitors pay through the standard link. */
export function regionalPaymentUrl(): string {
  const url = process.env.STRIPE_CV_REVIEW_REGIONAL_URL?.trim() ?? "";
  return url.startsWith("https://") ? url : STRIPE_CV_REVIEW_URL;
}

export async function cvReviewPricing(preview?: string | string[]): Promise<CvReviewPricing> {
  const regional = isCvReviewRegionalCountry(await visitorCountry(preview));
  return { regional, paymentUrl: regional ? regionalPaymentUrl() : STRIPE_CV_REVIEW_URL };
}
