import Link from "next/link";
import { Card } from "@/components/ui/card";

/** Render a branded not-found state with a clear route back into the app. */
export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-7xl items-center px-5 py-14 sm:px-8">
      <Card className="max-w-xl space-y-5 p-6 sm:p-8">
        <p className="numeric-display text-xs uppercase tracking-[0.14em] text-muted">
          Error 404
        </p>
        <h1 className="text-3xl font-semibold">This page is not here.</h1>
        <p className="text-sm leading-6 text-muted">
          The address may be outdated, or the page may have moved.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center border border-foreground bg-foreground px-4 text-sm font-medium text-background transition-colors hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Return to Sankat Meter
        </Link>
      </Card>
    </div>
  );
}
