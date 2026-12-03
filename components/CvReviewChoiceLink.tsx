"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { trackCvReviewClick } from "@/lib/google-analytics";
import type { ReviewTier } from "@/lib/cv-review-shared";

export function CvReviewChoiceLink({
  tier,
  signedIn,
  className,
  style,
  children,
}: {
  tier: ReviewTier;
  signedIn: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <Link
      href={`/cv-review/start?tier=${tier}`}
      className={className}
      style={style}
      onClick={() => trackCvReviewClick(tier, signedIn)}
    >
      {children}
    </Link>
  );
}
