"use client";

import { useEffect, type ReactNode } from "react";

export interface SmoothScrollProviderProps {
  children: ReactNode;
}

/** Synchronize Lenis with GSAP while disabling smoothing for reduced motion. */
export function SmoothScrollProvider({
  children,
}: SmoothScrollProviderProps) {
  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let generation = 0;
    let disposeScroll: (() => void) | undefined;
    let disposed = false;

    const synchronizeMotionPreference = (): void => {
      generation += 1;
      disposeScroll?.();
      disposeScroll = undefined;

      if (motionPreference.matches) {
        return;
      }

      const currentGeneration = generation;
      void Promise.all([import("lenis"), import("@/lib/gsap")])
        .then(([lenisModule, gsapModule]) => {
          if (
            disposed ||
            motionPreference.matches ||
            generation !== currentGeneration
          ) {
            return;
          }

          const lenis = new lenisModule.default({
            autoRaf: false,
            anchors: true,
            respectReducedMotion: true,
          });
          const onScroll = (): void => gsapModule.ScrollTrigger.update();
          const onTick = (time: number): void => lenis.raf(time * 1000);

          lenis.on("scroll", onScroll);
          gsapModule.gsap.ticker.lagSmoothing(0);
          gsapModule.gsap.ticker.add(onTick);
          disposeScroll = () => {
            gsapModule.gsap.ticker.remove(onTick);
            lenis.off("scroll", onScroll);
            lenis.destroy();
          };
        })
        .catch((error: unknown) => {
          if (!disposed && generation === currentGeneration) {
            console.error("Unable to initialize smooth scrolling.", error);
          }
        });
    };

    motionPreference.addEventListener("change", synchronizeMotionPreference);
    synchronizeMotionPreference();

    return () => {
      disposed = true;
      generation += 1;
      motionPreference.removeEventListener(
        "change",
        synchronizeMotionPreference,
      );
      disposeScroll?.();
    };
  }, []);

  return children;
}
