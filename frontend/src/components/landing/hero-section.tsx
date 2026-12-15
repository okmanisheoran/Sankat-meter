import Link from "next/link";

/** Render the full-viewport headline and decorative uncertainty fan chart. */
export function HeroSection() {
  return (
    <section className="relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden border-b border-border px-5 py-20 sm:px-8">
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute right-[-18%] top-1/2 h-[78%] w-[78%] -translate-y-1/2 opacity-70 sm:right-[-8%] sm:w-[62%]"
        viewBox="0 0 900 600"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
      >
        <path
          data-fan-path
          d="M20 510 C210 450 310 420 450 330 C590 240 710 180 880 130"
          stroke="#262626"
          strokeWidth="1.5"
        />
        <path
          data-fan-path
          d="M20 510 C220 480 320 470 450 410 C600 340 725 260 880 130"
          stroke="#262626"
          strokeWidth="1.5"
        />
        <path
          data-fan-path
          d="M20 510 C220 420 325 360 450 255 C590 145 720 110 880 130"
          stroke="#262626"
          strokeWidth="1.5"
        />
        <path
          d="M20 510 H880"
          stroke="#262626"
          strokeWidth="1"
          strokeDasharray="2 12"
        />
      </svg>

      <div className="relative z-10 mx-auto w-full max-w-7xl">
        <div className="max-w-5xl">
          <p className="mb-7 font-mono text-xs uppercase tracking-[0.18em] text-muted sm:text-sm">
            Risk, made visible
          </p>
          <h1
            aria-label="Know the odds before you trade."
            className="text-5xl font-medium leading-[0.98] tracking-heading sm:text-6xl md:text-7xl lg:text-8xl"
          >
            <span className="block overflow-hidden pb-[0.08em]">
              <span aria-hidden="true" className="inline-block" data-hero-line>
                Know the odds
              </span>
            </span>
            <span className="block overflow-hidden pb-[0.08em]">
              <span aria-hidden="true" className="inline-block" data-hero-line>
                before you trade.
              </span>
            </span>
          </h1>
          <p
            data-hero-subline
            className="mt-7 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8"
          >
            Simulate 10,000 futures for every paper trade. See the risk first.
          </p>
          <div
            data-hero-actions
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Link
              href="/trade"
              prefetch={false}
              className="inline-flex min-h-12 items-center justify-center border border-foreground bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Launch the arena
            </Link>
            <Link
              href="#how-it-works"
              className="inline-flex min-h-12 items-center justify-center border border-border px-5 text-sm font-medium text-foreground transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              How it works
            </Link>
          </div>
        </div>
        <p className="absolute bottom-8 right-0 hidden font-mono text-[10px] uppercase tracking-[0.14em] text-muted lg:block">
          Outcomes, not predictions
        </p>
      </div>
    </section>
  );
}
