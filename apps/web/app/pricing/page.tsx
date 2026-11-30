"use client";

import { useEffect, useState } from "react";
import { CREDIT_DEFAULTS } from "@oyokometa/config";

type Product = {
  id: string;
  name: string;
  credits: number;
  price_label: string;
  usd_price_label: string | null;
};

export default function PricingPage() {
  const [products, setProducts] = useState<Product[]>([]);
  useEffect(() => {
    fetch("/api/v1/credits/products")
      .then((r) => r.json())
      .then((j) => setProducts(j.products ?? []));
  }, []);

  return (
    <article className="page">
      <p className="kicker">Pricing</p>
      <h1 className="text-4xl mb-4">Credits, not a paywall on facts</h1>
      <p className="text-muted mb-8 max-w-2xl">
        Quick Scan and Verify are free. New accounts start with {CREDIT_DEFAULTS.signupBonus} credits.
        Creating a record, sending a capture link, Deep Analysis, and reports spend credits.
      </p>
      <ul className="pack-grid mb-10">
        <li className="pack">
          <strong>Quick Scan</strong>
          <p className="text-muted mt-2 mb-0">0 credits</p>
        </li>
        <li className="pack">
          <strong>Deep Analysis</strong>
          <p className="text-muted mt-2 mb-0">Priced in credits on your account</p>
        </li>
        <li className="pack">
          <strong>Report</strong>
          <p className="text-muted mt-2 mb-0">PDF + JSON after Deep Analysis</p>
        </li>
      </ul>
      <h2 className="text-2xl mb-4">Credit packs</h2>
      <ul className="pack-grid">
        {products.map((p) => (
          <li key={p.id} className="pack">
            <strong>{p.name}</strong>
            <p className="mt-2 mb-0">{p.credits} credits</p>
            <p className="text-muted mt-2 mb-0">{p.price_label} by direct bank transfer, free</p>
            {p.usd_price_label ? <p className="text-muted mt-1 mb-0">{p.usd_price_label} online</p> : null}
          </li>
        ))}
      </ul>
      <p className="mt-8 text-muted">
        Direct bank transfer uses the naira price and a unique narration code. There is no fee, and
        credits are added after we confirm the deposit. Online payment uses the US dollar price for
        cards. A bank transfer in that checkout adds a flat 1.5% charge, and credits are added when
        the payment is confirmed. <a href="/credits">Buy credits</a>. <a href="/credits/terms">Credit terms</a>.
      </p>

      <h2 className="text-2xl mb-4 mt-12">Bulk credit for partners</h2>
      <p className="text-muted max-w-2xl">
        Request bulk credit if you watch an election or check public claims. This is a short application, reviewed
        by hand. It is not an enterprise sales process, and it does not open a self-serve organisation checkout.
      </p>
      <ul className="partner-list">
        <li>Accredited election observers</li>
        <li>Civic monitoring groups</li>
        <li>Media and fact-checking teams</li>
        <li>Party situation rooms and academic researchers</li>
      </ul>
      <p className="max-w-2xl">A reviewed request can include:</p>
      <ul className="partner-list">
        <li>Bulk credits at cost, or at a subsidised rate.</li>
        <li>A higher monthly free allowance.</li>
        <li>Priority review, or a shared workspace, where that fits the work.</li>
        <li>An invoice or receipt your funder can file.</li>
      </ul>
      <p className="partner-actions">
        <a className="btn" href="/pricing/bulk">
          Request bulk credit
        </a>
      </p>

      <h2 className="text-2xl mb-4 mt-12">For donors and grant partners</h2>
      <p className="text-muted max-w-2xl">Credits pay for compute and review. They are not a charge for the facts.</p>
      <p className="max-w-2xl">
        Quick Scan, Verify, and the preservation of civic evidence stay free or heavily subsidised for civic use.
        Partner bulk credits are offered at or near cost. Credits bought by individuals cover the remaining use and
        keep the service going. Open tools and fact-checking desks use the same split: the public record stays open,
        and the cost of running the checks is recovered.
      </p>
      <p className="partner-actions">
        <a className="btn" href="/pricing/bulk?as=donor">
          Talk about a grant
        </a>
      </p>
    </article>
  );
}
