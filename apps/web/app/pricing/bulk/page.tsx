import type { Metadata } from "next";
import { Suspense } from "react";
import { BulkCreditForm } from "@/components/BulkCreditForm";

export const metadata: Metadata = {
  title: "Request bulk credit | Oyokometa",
  description:
    "Ask Oyokometa for bulk credits at or near cost. For accredited observers, civic groups, newsrooms, researchers, and donors.",
  alternates: { canonical: "/pricing/bulk" },
  openGraph: {
    title: "Request bulk credit | Oyokometa",
    description:
      "Ask Oyokometa for bulk credits at or near cost. For accredited observers, civic groups, newsrooms, researchers, and donors.",
    url: "/pricing/bulk",
    images: ["/favicon.png"],
  },
};

export default function BulkCreditPage() {
  return (
    <article className="page about-page">
      <header className="about-hero">
        <p className="kicker">Credits</p>
        <h1>Request bulk credit.</h1>
        <p className="lede">
          For accredited election observers, civic monitoring groups, media and fact-checking teams, party
          situation rooms, academic researchers, and donors. Tell us who you are and what the work needs.
        </p>
      </header>
      <p>A reviewed request can include:</p>
      <ul className="partner-list">
        <li>Bulk credits at cost, or at a subsidised rate.</li>
        <li>A higher monthly free allowance.</li>
        <li>Priority review, or a shared workspace, where that fits the work.</li>
        <li>An invoice or receipt a funder can file.</li>
      </ul>
      <p className="text-muted">
        We read the request and add credits by hand. This is not a self-serve organisation checkout. See{" "}
        <a href="/pricing">pricing</a> for how individual credits recover the cost of compute.
      </p>
      <Suspense fallback={<p>Loading the form.</p>}>
        <BulkCreditForm />
      </Suspense>
    </article>
  );
}
