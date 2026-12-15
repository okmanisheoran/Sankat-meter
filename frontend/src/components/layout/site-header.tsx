import Link from "next/link";

const navigationLinks = [
  { label: "Trade", href: "/trade" },
  { label: "Portfolio", href: "/portfolio" },
  { label: "Calibration", href: "/calibration" },
  { label: "Review", href: "/review" },
] as const;

/** Render the application navigation and primary launch link. */
export function SiteHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-3 sm:px-8 md:flex-nowrap md:py-0">
        <Link
          href="/"
          aria-label="Sankat Meter home"
          className="inline-flex shrink-0 items-center gap-1 font-mono text-sm font-semibold tracking-[0.12em] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <span>SANKAT</span>
          <span className="text-muted">/</span>
          <span>METER</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="order-3 flex basis-full items-center justify-between gap-5 overflow-x-auto whitespace-nowrap text-xs text-muted md:order-0 md:basis-auto md:justify-center md:overflow-visible"
        >
          {navigationLinks.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              prefetch={false}
              className="py-2 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          href="/trade"
          prefetch={false}
          className="inline-flex min-h-9 shrink-0 items-center justify-center border border-foreground bg-foreground px-3 text-xs font-medium text-background transition-colors hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          Launch app
        </Link>
      </div>
    </header>
  );
}
