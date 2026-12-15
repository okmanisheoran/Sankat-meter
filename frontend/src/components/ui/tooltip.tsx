import { useId, type ReactNode } from "react";

export interface TooltipProps {
  label: string;
  content: string;
  children: ReactNode;
}

/** Show an accessible tooltip when its keyboard-focusable trigger is active. */
export function Tooltip({ label, content, children }: TooltipProps) {
  const tooltipId = useId();

  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-describedby={tooltipId}
        className="inline-flex size-8 items-center justify-center rounded-full border border-border text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        {children}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full right-0 z-10 mb-2 w-56 max-w-[calc(100vw-2rem)] rounded-sm border border-border bg-surface-raised p-3 text-xs leading-5 text-foreground opacity-0 transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
      >
        {content}
      </span>
    </span>
  );
}
