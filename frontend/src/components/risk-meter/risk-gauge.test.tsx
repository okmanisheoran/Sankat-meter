import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RiskGauge } from "./risk-gauge";

describe("RiskGauge", () => {
  it("announces the score and severity to assistive technology", () => {
    render(<RiskGauge score={68} label="High" />);

    expect(
      screen.getByRole("img", { name: "Risk score 68 out of 100, High" }),
    ).toHaveAccessibleDescription("Risk score 68 out of 100. Severity: High.");
  });

  it("clamps scores to the supported range", () => {
    render(<RiskGauge score={120} label="Extreme" />);

    expect(
      screen.getByRole("img", { name: "Risk score 100 out of 100, Extreme" }),
    ).toBeInTheDocument();
  });
});
