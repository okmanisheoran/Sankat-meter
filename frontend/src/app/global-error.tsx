"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Render the root error boundary with a safe retry action. */
export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <main className="mx-auto flex min-h-screen w-full max-w-7xl items-center px-5 py-14 sm:px-8">
          <Card className="max-w-xl space-y-5 p-6 sm:p-8" role="alert">
            <p className="numeric-display text-xs uppercase tracking-[0.14em] text-muted">
              Application error
            </p>
            <h1 className="text-3xl font-semibold">
              Sankat Meter could not load this view.
            </h1>
            <p className="text-sm leading-6 text-muted">
              Something went wrong while rendering this view. Try loading it
              again.
            </p>
            <Button onClick={reset}>Try again</Button>
          </Card>
        </main>
      </body>
    </html>
  );
}
