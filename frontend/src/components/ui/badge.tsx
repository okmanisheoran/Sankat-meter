import type { HTMLAttributes } from "react";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "danger";
}

/** Render a compact state label with an accessible text name. */
export function Badge({
  variant = "default",
  className = "",
  ...props
}: BadgeProps) {
  const variantClass =
    variant === "danger"
      ? "border-danger/50 text-danger"
      : "border-border text-muted";

  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-sm border px-2.5 font-mono text-[11px] ${variantClass} ${className}`}
      {...props}
    />
  );
}
