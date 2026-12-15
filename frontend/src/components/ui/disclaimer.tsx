import type { HTMLAttributes } from "react";

export type DisclaimerProps = HTMLAttributes<HTMLParagraphElement>;

/** Render the educational-use disclaimer alongside risk-related content. */
export function Disclaimer({
  className = "",
  ...props
}: DisclaimerProps) {
  return (
    <p
      role="note"
      className={`border-l border-border pl-3 text-xs leading-5 text-muted ${className}`}
      {...props}
    >
      Educational simulation. Not financial advice.
    </p>
  );
}
