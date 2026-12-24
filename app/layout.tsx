import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Roboto } from "next/font/google";
import Providers from "./providers";
import "./globals.css";

// Roboto asli (400/500/700) ala YouTube, self-hosted oleh Next/Vercel:
// tanpa ini Windows jatuh ke Arial dan bobot 600 jadi bold sintetis.
const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-roboto",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CCTVID — CCTV Publik Indonesia Live",
  description: "CCTV publik, tol, media, TV, dan radio live. Tanpa login.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={roboto.variable} data-theme="dark" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
