import { useId } from "react";
import type { RiskLabel } from "@/lib/api";

interface RiskGaugeProps {
  score: number;
  label: RiskLabel;
}

/** Render an animated semicircular score gauge from zero to one hundred. */
export function RiskGauge({ score, label }: RiskGaugeProps) {
  const descriptionId = useId();
  const clampedScore = Math.min(100, Math.max(0, score));
  const scoreColor = clampedScore > 75 ? "#FF4D4D" : "#FFFFFF";
  const arcLength = Math.PI * 100;

  return (
    <div className="mx-auto w-full max-w-64">
      <svg
        viewBox="0 0 240 145"
        role="img"
        aria-label={`Risk score ${clampedScore} out of 100, ${label}`}
        aria-describedby={descriptionId}
        className="h-auto w-full overflow-visible"
      >
        <desc id={descriptionId}>
          Risk score {clampedScore} out of 100. Severity: {label}.
        </desc>
        <path
          d="M 20 120 A 100 100 0 0 1 220 120"
          fill="none"
          stroke="#262626"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 20 120 A 100 100 0 0 1 220 120"
          fill="none"
          stroke={scoreColor}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={arcLength}
          strokeDashoffset={arcLength * (1 - clampedScore / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
        <g
          style={{
            transform: `rotate(${-90 + clampedScore * 1.8}deg)`,
            transformOrigin: "120px 120px",
            transition: "transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1)",
          }}
        >
          <path
            d="M 120 120 L 120 35"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
        <circle cx="120" cy="120" r="5" fill="#FFFFFF" />
        <text
          x="20"
          y="142"
          fill="#A1A1A1"
          fontSize="10"
          fontFamily="var(--font-geist-mono)"
          textAnchor="middle"
        >
          0
        </text>
        <text
          x="220"
          y="142"
          fill="#A1A1A1"
          fontSize="10"
          fontFamily="var(--font-geist-mono)"
          textAnchor="middle"
        >
          100
        </text>
      </svg>
    </div>
  );
}
