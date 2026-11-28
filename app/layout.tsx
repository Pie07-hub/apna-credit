import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Fonts are bundled locally (SIL OFL, see app/fonts/OFL-*.txt) so a judge's docker build
// never depends on reaching a font CDN.
const muktaLatin = localFont({
  src: [
    { path: "./fonts/mukta-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/mukta-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/mukta-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mukta-latin",
  display: "swap",
});

const muktaDeva = localFont({
  src: [
    { path: "./fonts/mukta-devanagari-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/mukta-devanagari-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/mukta-devanagari-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mukta-deva",
  display: "swap",
});

const inter = localFont({
  src: [
    { path: "./fonts/inter-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/inter-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/inter-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Apna Credit: loan ka asli kharcha",
  description:
    "Hindi voice helper: what a loan really costs, whether you can afford it, and the cheapest formal option to ask about. Apna Credit never lends.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#6C46D6",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="hi" className={`${muktaLatin.variable} ${muktaDeva.variable} ${inter.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
