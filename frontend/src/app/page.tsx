import { DemoPreviewSection } from "@/components/landing/demo-preview-section";
import { FeaturesSection } from "@/components/landing/features-section";
import { FinalCtaSection } from "@/components/landing/final-cta-section";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { LandingMotion } from "@/components/landing/landing-motion";
import { ProblemSection } from "@/components/landing/problem-section";
import { TrustSection } from "@/components/landing/trust-section";

/** Render the public landing page and its animated product-story sections. */
export default function Home() {
  return (
    <LandingMotion>
      <div className="space-y-24 sm:space-y-32">
        <HeroSection />
        <ProblemSection />
        <HowItWorksSection />
        <DemoPreviewSection />
        <FeaturesSection />
        <TrustSection />
        <FinalCtaSection />
      </div>
    </LandingMotion>
  );
}
