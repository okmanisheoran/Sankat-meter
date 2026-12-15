import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclaimer } from "@/components/ui/disclaimer";
import { TechnicalTerm } from "@/components/ui/technical-term";

/** Render an explicitly illustrative risk-card preview with an animated gauge. */
export function DemoPreviewSection() {
  return (
    <section
      data-demo-section
      className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16"
    >
      <div className="max-w-xl space-y-5">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">
          Preview / illustrative values
        </p>
        <h2 className="text-3xl font-medium tracking-heading sm:text-5xl">
          Risk, at a glance.
        </h2>
        <p className="text-sm leading-7 text-muted sm:text-base">
          A compact view of the risk score, loss probability, and tail range.
          Sample values are illustrative and are not a forecast.
        </p>
      </div>

      <Card className="mx-auto w-full max-w-xl p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Sankat Meter / paper simulation
            </p>
            <h3 className="mt-2 text-lg font-medium tracking-heading">
              Illustrative risk preview
            </h3>
          </div>
          <Badge variant="danger">High · sample</Badge>
        </div>

        <div className="mt-5 grid items-center gap-5 sm:grid-cols-[1fr_1fr]">
          <div className="relative mx-auto w-full max-w-64">
            <svg
              role="img"
              aria-label="Illustrative risk gauge displaying a score of 68 out of 100"
              viewBox="0 0 240 145"
              className="block w-full"
              fill="none"
            >
              <path
                d="M20 120 A100 100 0 0 1 220 120"
                stroke="#262626"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M20 120 A100 100 0 0 1 220 120"
                stroke="#FF4D4D"
                strokeWidth="2"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="68 32"
              />
              <g
                data-gauge-needle
                style={{
                  transform: "rotate(32.4deg)",
                  transformOrigin: "120px 120px",
                }}
              >
                <line
                  x1="120"
                  y1="120"
                  x2="120"
                  y2="34"
                  stroke="#FF4D4D"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="120" cy="120" r="5" fill="#FFFFFF" />
              </g>
            </svg>
            <div className="absolute inset-x-0 bottom-0 flex justify-between font-mono text-[10px] tabular-nums text-muted">
              <span>0</span>
              <span>100</span>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <p className="text-xs text-muted">Risk score</p>
              <p className="numeric-display mt-1 text-4xl font-medium tabular-nums">
                <span
                  className="inline-block min-w-[3ch] text-right"
                  data-count-up="68"
                  data-count-decimals="0"
                >
                  68
                </span>
                <span className="ml-1 text-base text-muted">/ 100</span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-border pt-4">
              <div>
                <p className="text-xs text-muted">Loss probability</p>
                <p className="numeric-display mt-1 text-lg tabular-nums">
                  <span
                    data-count-up="42.6"
                    data-count-decimals="1"
                    className="inline-block min-w-[5ch] text-right"
                  >
                    42.6
                  </span>
                  <span>%</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">
                  <TechnicalTerm term="expectedShortfall">
                    Expected shortfall
                  </TechnicalTerm>
                </p>
                <p className="numeric-display mt-1 text-lg tabular-nums">
                  <span
                    data-count-up="15.8"
                    data-count-decimals="1"
                    className="inline-block min-w-[5ch] text-right"
                  >
                    15.8
                  </span>
                  <span>%</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        <Disclaimer className="mt-5" />
      </Card>
    </section>
  );
}
