import type { Metadata, Viewport } from "next";
import { Fraunces, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";
import { NavBar } from "@/components/NavBar";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  axes: ["opsz", "SOFT", "WONK"],
});

const grotesk = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-grotesk",
});

export const metadata: Metadata = {
  manifest: "/manifest.json",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "LifeReview" },
  title: "LifeReview — review everything you experience",
  description:
    "One passport for every film, trip, meal, game, and book in your life. Review anything, build your Life Passport.",
};

export const viewport: Viewport = { themeColor: "#0F6B5C" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${grotesk.variable} h-full antialiased`}>
      <body className="min-h-full">
        <NavBar />
        <div className="flex min-h-screen flex-col md:pl-60">
          <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 pb-24 sm:py-8 md:pb-8">
            {children}
          </main>
          <footer className="hidden border-t border-line py-6 text-center text-xs text-muted md:block">
            LifeReview · your life, reviewed
          </footer>
        </div>
        <script src="/pwa.js" defer />
      </body>
    </html>
  );
}
