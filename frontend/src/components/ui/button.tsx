import type { ButtonHTMLAttributes } from "react";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary";
  size?: "small" | "medium";
}

/** Render an accessible primary or outlined button. */
export function Button({
  variant = "primary",
  size = "medium",
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  const variantClass =
    variant === "primary"
      ? "border border-foreground bg-foreground text-background hover:bg-transparent hover:text-foreground"
      : "border border-border bg-transparent text-foreground hover:border-foreground";
  const sizeClass =
    size === "small" ? "min-h-9 px-3 text-xs" : "min-h-11 px-4 text-sm";

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 ${sizeClass} ${variantClass} ${className}`}
      {...props}
    />
  );
}
