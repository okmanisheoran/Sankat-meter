import { Card } from "@/components/ui/card";

const steps = [
  {
    number: "01",
    title: "Pick a trade",
    description:
      "Set up a virtual position and choose the assumptions to examine.",
  },
  {
    number: "02",
    title: "Run 10,000 futures",
    description:
      "Explore a distribution of possible outcomes, not a single price target.",
  },
  {
    number: "03",
    title: "Decide with the odds",
    description:
      "Review the loss range and confidence before you choose what to do.",
  },
] as const;

/** Render the horizontal, three-step product explanation. */
export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      data-horizontal-section
      className="mx-auto flex min-h-[78svh] max-w-7xl flex-col justify-center overflow-hidden px-5 py-16 sm:px-8 md:min-h-svh"
    >
      <header className="mb-9 max-w-2xl">
        <p className="mb-4 font-mono text-xs uppercase tracking-[0.18em] text-muted">
          How it works
        </p>
        <h2 className="text-3xl font-medium tracking-heading sm:text-5xl">
          A clearer view, before the click.
        </h2>
      </header>

      <div className="w-full overflow-hidden">
        <div
          data-horizontal-track
          className="flex flex-col gap-4 md:w-[300%] md:flex-row md:gap-0"
        >
          {steps.map((step) => (
            <article
              key={step.number}
              data-horizontal-step
              className="w-full md:w-1/3 md:pr-5"
            >
              <Card className="flex min-h-64 flex-col justify-between p-6 sm:min-h-72 sm:p-8 md:min-h-[54svh] md:p-10">
                <span className="font-mono text-sm tabular-nums text-muted">
                  {step.number} / 03
                </span>
                <div className="max-w-lg space-y-4">
                  <h3 className="text-3xl font-medium tracking-heading sm:text-5xl">
                    {step.title}
                  </h3>
                  <p className="max-w-md text-sm leading-6 text-muted sm:text-base sm:leading-7">
                    {step.description}
                  </p>
                </div>
              </Card>
            </article>
          ))}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-7 h-px w-full bg-border"
        data-horizontal-progress
      >
        <div
          className="h-px w-full origin-left scale-x-0 bg-foreground"
          data-horizontal-progress-fill
        />
      </div>
    </section>
  );
}
