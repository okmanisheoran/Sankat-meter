"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { TechnicalTerm } from "@/components/ui/technical-term";

const ONBOARDING_KEY = "sankat-meter-onboarding-complete";
const LEGACY_ONBOARDING_KEY = "risk-meter-onboarding-complete";
const ONBOARDING_EVENT = "sankat-meter-onboarding-change";
const LEGACY_ONBOARDING_EVENT = "risk-meter-onboarding-change";

const steps = [
  {
    title: "Read the risk score",
    description:
      "The score summarizes simulated downside. It is not a predicted price or a buy/sell recommendation.",
  },
  {
    title: "Look at the full range",
    description:
      "Fan-chart bands show a spread of outcomes. The confidence badge describes input quality, not certainty.",
  },
  {
    title: "Keep it educational",
    description: (
      <>
        Trades use virtual money. Review model assumptions and{" "}
        <TechnicalTerm term="calibration">calibration</TechnicalTerm> to
        understand where estimates can miss.
      </>
    ),
  },
] as const;

function subscribe(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(ONBOARDING_EVENT, callback);
  window.addEventListener(LEGACY_ONBOARDING_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(ONBOARDING_EVENT, callback);
    window.removeEventListener(LEGACY_ONBOARDING_EVENT, callback);
  };
}

function getSnapshot(): boolean {
  return (
    window.localStorage.getItem(ONBOARDING_KEY) === "true" ||
    window.localStorage.getItem(LEGACY_ONBOARDING_KEY) === "true"
  );
}

function getServerSnapshot(): boolean {
  return false;
}

/** Show a three-step, keyboard-contained introduction once per browser. */
export function OnboardingModal() {
  const completed = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const [stepIndex, setStepIndex] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!completed && !dialog.open) dialog.showModal();
    if (completed && dialog.open) dialog.close();
  }, [completed]);

  const finish = () => {
    window.localStorage.setItem(ONBOARDING_KEY, "true");
    window.localStorage.removeItem(LEGACY_ONBOARDING_KEY);
    window.dispatchEvent(new Event(ONBOARDING_EVENT));
  };

  const step = steps[stepIndex] ?? steps[0];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="onboarding-title"
      aria-describedby="onboarding-description"
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      className="m-auto w-[min(100%-2rem,34rem)] rounded-sm border border-border bg-background p-0 text-foreground backdrop:bg-black/80"
    >
      <div className="space-y-6 p-5 sm:p-8">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-[0.14em] text-muted">
            Sankat Meter / quick introduction
          </p>
          <h2 id="onboarding-title" className="text-2xl font-semibold">
            {step.title}
          </h2>
        </header>

        <p
          id="onboarding-description"
          className="min-h-20 text-sm leading-6 text-muted"
        >
          {step.description}
        </p>

        <ol
          aria-label="Introduction progress"
          className="flex items-center gap-2"
        >
          {steps.map((item, index) => (
            <li
              key={item.title}
              aria-current={index === stepIndex ? "step" : undefined}
              className={`h-1 flex-1 ${
                index <= stepIndex ? "bg-foreground" : "bg-border"
              }`}
            >
              <span className="sr-only">
                Step {index + 1}: {item.title}
              </span>
            </li>
          ))}
        </ol>

        <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
          <Button variant="secondary" onClick={finish}>
            Skip introduction
          </Button>
          <div className="flex justify-end gap-2">
            {stepIndex > 0 ? (
              <Button
                variant="secondary"
                onClick={() => setStepIndex((index) => index - 1)}
              >
                Back
              </Button>
            ) : null}
            {stepIndex < steps.length - 1 ? (
              <Button onClick={() => setStepIndex((index) => index + 1)}>
                Continue
              </Button>
            ) : (
              <Button onClick={finish}>Finish</Button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
