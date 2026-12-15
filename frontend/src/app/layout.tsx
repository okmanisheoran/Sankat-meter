import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { OnboardingModal } from "@/components/providers/onboarding-modal";
import { SmoothScrollProvider } from "@/components/providers/smooth-scroll-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sankat Meter",
  description:
    "An educational paper-trading simulator for exploring risk and uncertainty.",
};

/** Apply global fonts and the application shell to every route. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <SmoothScrollProvider>
          <a
            href="#main-content"
            className="sr-only z-50 border border-foreground bg-background p-3 text-sm text-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            Skip to main content
          </a>
          <SiteHeader />
          <main id="main-content" className="w-full flex-1">
            {children}
          </main>
          <SiteFooter />
          <OnboardingModal />
        </SmoothScrollProvider>
      </body>
    </html>
  );
}
