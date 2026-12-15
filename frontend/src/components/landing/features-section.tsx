import { Card } from "@/components/ui/card";
import { TechnicalTerm } from "@/components/ui/technical-term";

const features = [
  {
    number: "01",
    title: "See the loss first",
    description:
      "Review loss probabilities at several thresholds before confirming a paper trade.",
  },
  {
    number: "02",
    title: "Compare possible paths",
    description:
      "A fan chart shows a range of outcomes across the selected time horizon.",
  },
  {
    number: "03",
    title: "Choose the assumptions",
    description:
      "Compare a geometric Brownian motion model with historical-return resampling.",
  },
  {
    number: "04",
    title: "Examine drawdowns",
    description: (
      <>
        See how simulated paths can move from their prior peaks over time:
        {" "}
        <TechnicalTerm term="drawdown">drawdown</TechnicalTerm>.
      </>
    ),
  },
  {
    number: "05",
    title: "Explore stress scenarios",
    description:
      "Use historical market windows or a custom shock to test a virtual portfolio.",
  },
  {
    number: "06",
    title: "Check model calibration",
    description: (
      <>
        Review walk-forward <TechnicalTerm term="var">VaR</TechnicalTerm>{" "}
        breaches and a plain-language{" "}
        <TechnicalTerm term="calibration">calibration</TechnicalTerm> result.
      </>
    ),
  },
] as const;

/** Render six product capabilities as a responsive features grid. */
export function FeaturesSection() {
  return (
    <section className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
      <div className="mb-9 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="max-w-2xl">
          <p className="mb-4 font-mono text-xs uppercase tracking-[0.18em] text-muted">
            Built for perspective
          </p>
          <h2 className="text-3xl font-medium tracking-heading sm:text-5xl">
            More than a single number.
          </h2>
        </div>
        <p className="max-w-sm text-sm leading-6 text-muted">
          Every view is educational, virtual, and explicit about uncertainty.
        </p>
      </div>

      <div
        data-feature-grid
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {features.map((feature) => (
          <Card
            key={feature.number}
            data-feature-card
            className="min-h-52 space-y-10 p-5 sm:p-6"
          >
            <span className="font-mono text-xs tabular-nums text-muted">
              {feature.number}
            </span>
            <div className="space-y-3">
              <h3 className="text-lg font-medium tracking-heading">
                {feature.title}
              </h3>
              <p className="text-sm leading-6 text-muted">
                {feature.description}
              </p>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
