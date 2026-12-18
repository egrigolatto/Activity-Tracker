import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  "https://activity-tracker-delta-sand.vercel.app";
const SITE_DESCRIPTION =
  "Seguimiento de actividades personales: retomá donde lo dejaste y medí tu tiempo real de concentración.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Activity Tracker", template: "%s" },
  description: SITE_DESCRIPTION,
  applicationName: "Activity Tracker",
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: "Activity Tracker",
    url: "/",
    title: "Activity Tracker",
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Activity Tracker: retomá donde lo dejaste. Dashboard de inactividad y temporizador Pomodoro.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Activity Tracker",
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-black focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white dark:focus:bg-white dark:focus:text-black"
        >
          Saltar al contenido principal
        </a>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
