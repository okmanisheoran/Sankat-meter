import type { ReactNode } from "react";
import { Tooltip } from "@/components/ui/tooltip";

const DEFINITIONS = {
  var: {
    label: "Value at Risk (VaR)",
    description:
      "Estimated loss threshold that worse outcomes exceed in 5% of simulated cases.",
  },
  expectedShortfall: {
    label: "Expected Shortfall",
    description: "Average loss among the worst 5% of simulated outcomes.",
  },
  drawdown: {
    label: "Drawdown",
    description: "Largest decline from a path's peak value to a later low.",
  },
  volatility: {
    label: "Volatility",
    description:
      "How widely returns have varied; larger swings mean less predictable outcomes.",
  },
  correlation: {
    label: "Correlation",
    description:
      "How two assets' returns moved together historically; it cannot predict future movement.",
  },
  calibration: {
    label: "Calibration",
    description:
      "A historical check of whether predicted loss rates matched observed loss rates.",
  },
} as const;

export type TechnicalTermName = keyof typeof DEFINITIONS;

interface TechnicalTermProps {
  term: TechnicalTermName;
  children: ReactNode;
}

/** Pair a technical label with a short, keyboard-accessible plain-language definition. */
export function TechnicalTerm({ term, children }: TechnicalTermProps) {
  const definition = DEFINITIONS[term];

  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <Tooltip
        label={`Explain ${definition.label}`}
        content={definition.description}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-3.5"
          fill="none"
        >
          <circle cx="8" cy="8" r="6.25" stroke="currentColor" />
          <path
            d="M8 7.25v3.5M8 5.25h.01"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.5"
          />
        </svg>
      </Tooltip>
    </span>
  );
}
