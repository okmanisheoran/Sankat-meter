/** Render the three risk-awareness statements for the pinned scroll sequence. */
export function ProblemSection() {
  return (
    <section
      data-problem-section
      className="mx-auto flex min-h-svh max-w-7xl flex-col justify-center px-5 py-16 sm:px-8"
    >
      <p className="mb-8 font-mono text-xs uppercase tracking-[0.18em] text-muted">
        The problem
      </p>
      <div className="max-w-5xl space-y-5 sm:space-y-7">
        <p
          data-problem-line
          className="text-3xl font-medium leading-tight tracking-heading sm:text-5xl md:text-6xl"
        >
          Beginners lose money to risk they never saw.
        </p>
        <p
          data-problem-line
          className="text-3xl font-medium leading-tight tracking-heading sm:text-5xl md:text-6xl"
        >
          One forecast hides a range of outcomes.
        </p>
        <p
          data-problem-line
          className="text-3xl font-medium leading-tight tracking-heading sm:text-5xl md:text-6xl"
        >
          Decisions need context, not certainty.
        </p>
      </div>
    </section>
  );
}
