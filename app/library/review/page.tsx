import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readReviewCatalog } from "../../../library/review-catalog";
import { LibraryReview } from "../../../library/review";
import { readBookMetadata } from "../../../library/book-categories";

export const metadata: Metadata = {
  title: "借閱流程・設計預覽",
  robots: { index: false, follow: false },
};

export default function LibraryReviewPage() {
  // The review is generated only on a Vercel preview deployment or an explicit local build.
  // Production uses the real reader at /library/ and has no route into this sandbox.
  if (process.env.VERCEL_ENV !== "preview" && process.env.LIBRARY_UX_PREVIEW !== "true") notFound();
  return <LibraryReview catalog={readReviewCatalog()} bookMetadata={readBookMetadata()} />;
}
