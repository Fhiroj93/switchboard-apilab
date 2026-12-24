import type { Metadata, Viewport } from "next";
import { Albert_Sans, Michroma, Spline_Sans_Mono } from "next/font/google";
import { site } from "@/config/site";
import { themeScript } from "@/lib/theme";
import "./globals.css";
import "@/components/parts/controls.css";

const albert = Albert_Sans({ subsets: ["latin"], variable: "--font-albert" });
const michroma = Michroma({ subsets: ["latin"], weight: "400", variable: "--font-michroma" });
const spline = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-spline" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  authors: [{ name: site.author.name, url: site.author.github }],
  creator: site.author.name,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: site.name, title: site.title, description: site.description, locale: "en" },
  twitter: { card: "summary_large_image", title: site.title, description: site.description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#3db4ab" },
    { media: "(prefers-color-scheme: dark)", color: "#0a2023" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" className={`${albert.variable} ${michroma.variable} ${spline.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to the tool
        </a>
        {children}
      </body>
    </html>
  );
}
