import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TechnicalTerm } from "@/components/ui/technical-term";

/** Explain confidence badges, calibration, and the product's uncertainty policy. */
export function TrustSection() {
  return (
    <section className="mx-auto grid max-w-7xl gap-10 border-y border-border px-5 py-16 sm:px-8 md:grid-cols-[1fr_1fr] md:items-center md:py-24">
      <div className="max-w-xl space-y-5">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">
          Model transparency
        </p>
        <h2 className="text-3xl font-medium tracking-heading sm:text-5xl">
          Honest about uncertainty.
        </h2>
        <p className="text-sm leading-7 text-muted sm:text-base">
          Sankat Meter shows ranges, not a predicted price. A confidence badge
          reflects the amount of history available, recent{" "}
          <TechnicalTerm term="volatility">volatility</TechnicalTerm>, and
          agreement between simulation methods. It describes the quality of
          the model inputs, not the certainty of an outcome.
        </p>
        <Link
          href="/calibration"
          prefetch={false}
          className="inline-flex min-h-10 items-center text-sm text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Explore calibration
        </Link>
      </div>

      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted">
            Confidence example
          </span>
          <Badge>Medium</Badge>
        </div>
        <p className="max-w-md text-xl leading-8 tracking-heading">
          Every estimate comes with context about its history and assumptions.
        </p>
        <div className="space-y-3 border-t border-border pt-5 text-sm leading-6 text-muted">
          <p>More history can strengthen confidence, but never removes risk.</p>
          <p>
            <TechnicalTerm term="calibration">Calibration</TechnicalTerm>{" "}
            compares past forecasts with later outcomes to show how
            often the model missed its stated range.
          </p>
        </div>
      </Card>
    </section>
  );
}
