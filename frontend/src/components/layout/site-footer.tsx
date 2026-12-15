/** Render the application-wide educational disclaimer footer. */
export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex min-h-14 max-w-7xl items-center px-5 sm:px-8">
        <p className="text-xs text-muted">
          Educational simulation. Not financial advice.
        </p>
      </div>
    </footer>
  );
}
