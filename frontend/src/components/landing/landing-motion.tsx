"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { formatNumber } from "@/lib/format";

export interface LandingMotionProps {
  children: ReactNode;
}

/** Add desktop scroll choreography while leaving reduced-motion content static. */
export function LandingMotion({ children }: LandingMotionProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }

    let disposed = false;
    let revertMedia: (() => void) | undefined;
    let revertContext: (() => void) | undefined;
    let refreshFrame: number | undefined;

    void import("@/lib/gsap")
      .then(({ gsap, ScrollTrigger }) => {
        if (disposed) {
          return;
        }

        const context = gsap.context(() => {
          const media = gsap.matchMedia(root);
          revertMedia = () => media.revert();

          media.add("(prefers-reduced-motion: no-preference)", () => {
            const heroTimeline = gsap.timeline({
              defaults: { ease: "power3.out" },
            });
            heroTimeline
              .fromTo(
                "[data-hero-line]",
                { yPercent: 110, opacity: 0 },
                {
                  yPercent: 0,
                  opacity: 1,
                  duration: 0.85,
                  stagger: 0.13,
                },
              )
              .fromTo(
                "[data-hero-subline]",
                { y: 18, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.65 },
                "-=0.35",
              )
              .fromTo(
                "[data-hero-actions]",
                { y: 14, opacity: 0 },
                { y: 0, opacity: 1, duration: 0.55 },
                "-=0.25",
              );

            gsap
              .utils
              .toArray<SVGPathElement>("[data-fan-path]", root)
              .forEach((path, index) => {
                const length = path.getTotalLength();
                gsap.set(path, {
                  strokeDasharray: length,
                  strokeDashoffset: length,
                });
                gsap.to(path, {
                  strokeDashoffset: 0,
                  duration: 1.8,
                  delay: 0.35 + index * 0.12,
                  ease: "power1.inOut",
                });
              });

          });

          media.add(
            "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
            () => {
              const problemSection =
                root.querySelector<HTMLElement>("[data-problem-section]");
              const problemLines = gsap.utils.toArray<HTMLElement>(
                "[data-problem-line]",
                root,
              );
              if (problemSection && problemLines.length > 0) {
                const problemTimeline = gsap.timeline({
                  scrollTrigger: {
                    trigger: problemSection,
                    start: "top top",
                    end: () => `+=${window.innerHeight * 2.4}`,
                    pin: true,
                    pinSpacing: true,
                    scrub: 0.6,
                    anticipatePin: 1,
                    invalidateOnRefresh: true,
                  },
                });
                problemLines.forEach((line, index) => {
                  problemTimeline.fromTo(
                    line,
                    { y: 24, opacity: 0 },
                    { y: 0, opacity: 1, duration: 1, ease: "none" },
                    index * 1.05,
                  );
                });
              }

              const horizontalSection =
                root.querySelector<HTMLElement>("[data-horizontal-section]");
              const horizontalTrack =
                root.querySelector<HTMLElement>("[data-horizontal-track]");
              const progressFill = root.querySelector<HTMLElement>(
                "[data-horizontal-progress-fill]",
              );
              if (horizontalSection && horizontalTrack && progressFill) {
                const horizontalTimeline = gsap.timeline({
                  scrollTrigger: {
                    trigger: horizontalSection,
                    start: "top top",
                    end: () =>
                      `+=${horizontalTrack.scrollWidth - horizontalSection.clientWidth}`,
                    pin: true,
                    pinSpacing: true,
                    scrub: 1,
                    anticipatePin: 1,
                    invalidateOnRefresh: true,
                  },
                });
                horizontalTimeline
                  .to(
                    horizontalTrack,
                    {
                      x: () =>
                        -(horizontalTrack.scrollWidth -
                          horizontalSection.clientWidth),
                      ease: "none",
                    },
                    0,
                  )
                  .fromTo(
                    progressFill,
                    { scaleX: 0 },
                    { scaleX: 1, ease: "none" },
                    0,
                  );
              }
            },
          );

          media.add("(prefers-reduced-motion: no-preference)", () => {
            const demoSection =
              root.querySelector<HTMLElement>("[data-demo-section]");
            const gaugeNeedle =
              demoSection?.querySelector<SVGElement>("[data-gauge-needle]");
            if (demoSection && gaugeNeedle) {
              ScrollTrigger.create({
                trigger: demoSection,
                start: "top 75%",
                once: true,
                onEnter: () => {
                  gsap.fromTo(
                    gaugeNeedle,
                    { rotation: -90, transformOrigin: "120px 120px" },
                    {
                      rotation: 32.4,
                      duration: 1.25,
                      ease: "power2.out",
                    },
                  );

                  gsap
                    .utils
                    .toArray<HTMLElement>("[data-count-up]", demoSection)
                    .forEach((element) => {
                      const target = Number(element.dataset.countUp);
                      const decimals = Number(
                        element.dataset.countDecimals ?? 0,
                      );
                      if (
                        !Number.isFinite(target) ||
                        !Number.isInteger(decimals)
                      ) {
                        return;
                      }
                      const counter = { value: 0 };
                      element.textContent = formatNumber(counter.value, {
                        minimumFractionDigits: decimals,
                        maximumFractionDigits: decimals,
                      });
                      gsap.to(counter, {
                        value: target,
                        duration: 1.15,
                        ease: "power1.out",
                        onUpdate: () => {
                          element.textContent = formatNumber(counter.value, {
                            minimumFractionDigits: decimals,
                            maximumFractionDigits: decimals,
                          });
                        },
                      });
                    });
                },
              });
            }

            const featureSection =
              root.querySelector<HTMLElement>("[data-feature-grid]");
            if (featureSection) {
              gsap.fromTo(
                "[data-feature-card]",
                { y: 24, opacity: 0 },
                {
                  y: 0,
                  opacity: 1,
                  duration: 0.7,
                  stagger: 0.1,
                  ease: "power2.out",
                  scrollTrigger: {
                    trigger: featureSection,
                    start: "top 78%",
                    once: true,
                  },
                },
              );
            }
          });

          refreshFrame = window.requestAnimationFrame(() => {
            refreshFrame = undefined;
            if (!disposed) {
              ScrollTrigger.refresh();
            }
          });
        }, root);

        revertContext = () => context.revert();
      })
      .catch((error: unknown) => {
        if (!disposed) {
          console.error("Unable to initialize landing page animations.", error);
        }
      });

    return () => {
      disposed = true;
      if (refreshFrame !== undefined) {
        window.cancelAnimationFrame(refreshFrame);
      }
      revertMedia?.();
      revertContext?.();
    };
  }, []);

  return <div ref={rootRef}>{children}</div>;
}
