import type { HTMLAttributes } from "react";

export type CardProps = HTMLAttributes<HTMLDivElement>;

/** Render a flat, bordered surface for related content. */
export function Card({ className = "", ...props }: CardProps) {
  return (
    <div
      className={`rounded-sm border border-border bg-surface p-5 ${className}`}
      {...props}
    />
  );
}
