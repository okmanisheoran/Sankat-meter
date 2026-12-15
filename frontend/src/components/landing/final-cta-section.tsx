import Link from "next/link";
import { Disclaimer } from "@/components/ui/disclaimer";

/** Render a restrained final call to action with the educational disclaimer. */
export function FinalCtaSection() {
  return (
    <section className="mx-auto max-w-7xl px-5 pb-20 pt-8 sm:px-8 sm:pb-28">
      <div className="flex flex-col items-start justify-between gap-8 border border-border bg-surface p-6 sm:p-10 md:flex-row md:items-end">
        <div className="max-w-2xl space-y-4">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">
            Your next paper trade
          </p>
          <h2 className="text-3xl font-medium tracking-heading sm:text-5xl">
            Start with the risk.
          </h2>
          <Disclaimer />
        </div>
        <Link
          href="/trade"
          prefetch={false}
          className="inline-flex min-h-12 shrink-0 items-center justify-center border border-foreground bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Launch the arena
        </Link>
      </div>
    </section>
  );
}
