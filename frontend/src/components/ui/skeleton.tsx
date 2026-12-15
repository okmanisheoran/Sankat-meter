import type { HTMLAttributes } from "react";

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  label?: string;
}

/** Render a non-interactive placeholder and announce its loading state. */
export function Skeleton({
  label = "Loading",
  className = "",
  ...props
}: SkeletonProps) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={`animate-pulse rounded-sm bg-surface-raised ${className}`}
      {...props}
    >
      <span className="sr-only">{label}</span>
    </div>
  );
}
